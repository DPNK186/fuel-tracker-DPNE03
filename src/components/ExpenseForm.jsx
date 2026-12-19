import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Wrench, Calendar, Compass, Coins, PlusCircle, Trash2, Edit2, Camera, Image as ImageIcon, ScanLine, X, Sparkles, Loader2, Check } from 'lucide-react';
import { getMaintenanceCatalogForVehicle, MAINTENANCE_CATALOG, REPAIR_CATALOG } from '../data/vehicleUtilities';
import { normalizeExpenseWithAI, scanReceiptWithAI, isAiAssistantAvailable } from '../services/aiAssistant';

const OdoScannerModal = lazy(() => import('./OdoScannerModal'));

const CATEGORIES = [
  'Bảo dưỡng',
  'Sửa chữa',
  'Phí gửi xe',
  'Rửa xe',
  'Phí cầu đường',
  'Bảo hiểm',
  'Khác'
];

export default function ExpenseForm({ currentVehicleId, expandForm, setExpandForm, prefillData, onClearPrefill }) {
  const vehicles = useLiveQuery(() => db.vehicles.toArray());
  const expenses = useLiveQuery(() => db.expenses.orderBy('date').reverse().toArray());

  const [vehicleId, setVehicleId] = useState(currentVehicleId || '');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [odometer, setOdometer] = useState('');
  const [notes, setNotes] = useState('');
  const [maintenanceItems, setMaintenanceItems] = useState([]);
  const [repairCategories, setRepairCategories] = useState([]);
  const [customTags, setCustomTags] = useState([]);
  const [image, setImage] = useState(null);
  const [receiptAiImage, setReceiptAiImage] = useState(null); // Ảnh nét hơn giữ tạm trong RAM cho Vision AI
  const [editingId, setEditingId] = useState(null);
  const [zoomedImage, setZoomedImage] = useState(null);
  const [showOdoScanner, setShowOdoScanner] = useState(false);

  // State chuẩn hóa & đọc hóa đơn bằng Gemini AI (KHÔNG tự ghi đè dữ liệu nhập tay)
  const [aiNormalizing, setAiNormalizing] = useState(false);
  const [receiptScanning, setReceiptScanning] = useState(false);
  const [aiStatus, setAiStatus] = useState(null); // { type: 'success' | 'error', text: string }
  const [aiSuggestedNotes, setAiSuggestedNotes] = useState('');
  const [receiptSuggestedText, setReceiptSuggestedText] = useState('');
  const [aiSuggestedIntervals, setAiSuggestedIntervals] = useState([]);
  const lastNormalizedNotesRef = useRef('');
  const dateManuallyEditedRef = useRef(false);

  const dateInputRef = useRef(null);

  // Xe đang chọn trên form
  const selectedVehicle = useMemo(() => {
    if (!vehicles || vehicles.length === 0) return null;
    return vehicles.find((v) => v.id.toString() === vehicleId.toString()) || vehicles[0];
  }, [vehicles, vehicleId]);

  const maintenanceCatalog = useMemo(
    () => getMaintenanceCatalogForVehicle(selectedVehicle),
    [selectedVehicle]
  );

  // Áp dụng dữ liệu điền sẵn khi đi từ tab Tiện ích (Ghi nhận bảo dưỡng)
  useEffect(() => {
    if (!prefillData) return;
    setEditingId(null);
    if (prefillData.category && CATEGORIES.includes(prefillData.category)) {
      setCategory(prefillData.category);
    }
    if (prefillData.odometer) {
      setOdometer(prefillData.odometer.toString());
    }
    if (prefillData.notes) {
      setNotes(prefillData.notes);
    }
    if (Array.isArray(prefillData.maintenanceItems)) {
      setMaintenanceItems(prefillData.maintenanceItems);
    }
    setRepairCategories(Array.isArray(prefillData.repairCategories) ? prefillData.repairCategories : []);
    setCustomTags([]);
    setAiStatus(null);
    setAiSuggestedNotes('');
    setReceiptSuggestedText('');
    setAiSuggestedIntervals([]);
    setReceiptAiImage(null);
    dateManuallyEditedRef.current = false;
    setExpandForm(true);
    if (onClearPrefill) onClearPrefill();
  }, [prefillData, setExpandForm, onClearPrefill]);

  // Đồng bộ mặc định xe của Form theo xe hiện hành được chọn ngoài Header
  useEffect(() => {
    if (currentVehicleId) {
      setVehicleId(currentVehicleId);
    }
  }, [currentVehicleId]);

  // Lọc lịch sử chi phí theo phương tiện hiện hành được chọn
  const activeExpenses = useMemo(() => {
    if (!expenses || !currentVehicleId) return [];
    return expenses.filter(log => log.vehicleId === parseInt(currentVehicleId));
  }, [expenses, currentVehicleId]);

  // Hàm chuyển YYYY-MM-DD sang DD/MM/YYYY
  const formatDateToDisplay = (dateStr) => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
  };

  // Nén ảnh bằng canvas: bản nhẹ 600px lưu IndexedDB + bản tạm 1200px trong RAM để AI đọc hóa đơn
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const compressToJpeg = (img, maxWidth, quality) => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      if (width > maxWidth) {
        height = (maxWidth / width) * height;
        width = maxWidth;
      }
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', quality);
    };

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const compressedBase64 = compressToJpeg(img, 600, 0.7);
        setImage(compressedBase64);

        // Tạo bản sắc nét tạm trong RAM cho Vision AI nhưng giữ dưới ~500KB base64
        let hiRes = compressToJpeg(img, 1200, 0.8);
        if ((hiRes.split(',')[1] || '').length > 500000) {
          hiRes = compressToJpeg(img, 1000, 0.65);
        }
        if ((hiRes.split(',')[1] || '').length > 500000) {
          hiRes = compressedBase64;
        }
        setReceiptAiImage(hiRes);
        setReceiptSuggestedText('');
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleMaintenanceItem = (id) => {
    setMaintenanceItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleRepairCategory = (id) => {
    setRepairCategories((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleApplySuggestedInterval = (entry) => {
    if (!selectedVehicle || !entry?.id || !entry?.intervalKm) return;
    try {
      const raw = localStorage.getItem('maintenance_custom_intervals_v1');
      const all = raw ? JSON.parse(raw) : {};
      const vKey = selectedVehicle.id.toString();
      all[vKey] = { ...(all[vKey] || {}), [entry.id]: entry.intervalKm };
      localStorage.setItem('maintenance_custom_intervals_v1', JSON.stringify(all));
      localStorage.setItem('utilities_last_updated_at', new Date().toISOString());
      localStorage.setItem('google_drive_unsynced_changes', 'true');
      window.dispatchEvent(new CustomEvent('utilities-data-updated'));
      window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));

      setAiSuggestedIntervals((prev) => prev.filter((item) => item.id !== entry.id));
      const found = MAINTENANCE_CATALOG.find((c) => c.id === entry.id);
      setAiStatus({
        type: 'success',
        text: `Đã cập nhật chu kỳ ${found?.shortLabel || entry.id} thành ${entry.intervalKm.toLocaleString('vi-VN')} km.`
      });
    } catch {
      setAiStatus({ type: 'error', text: 'Không thể lưu chu kỳ tùy chỉnh lúc này.' });
    }
  };

  const handleScanReceiptWithAI = async () => {
    const targetImage = receiptAiImage || image;
    if (!targetImage) return;

    setReceiptScanning(true);
    setAiStatus(null);
    setReceiptSuggestedText('');
    try {
      const res = await scanReceiptWithAI({
        imageDataUrl: targetImage,
        vehicleName: selectedVehicle?.name || '',
        vehicleType: selectedVehicle?.type || 'Motorcycle'
      });

      if (res.category && CATEGORIES.includes(res.category)) {
        setCategory(res.category);
      }
      if (!amount && res.amount) {
        setAmount(res.amount.toString());
      }
      if (!odometer && res.odometer) {
        setOdometer(res.odometer.toString());
      }
      if (res.date && /^\d{4}-\d{2}-\d{2}$/.test(res.date) && !editingId && !dateManuallyEditedRef.current) {
        setDate(res.date);
      }
      if (res.itemsText) {
        if (!notes.trim()) {
          setNotes(res.itemsText);
          lastNormalizedNotesRef.current = res.itemsText;
        } else if (notes.trim() !== res.itemsText.trim()) {
          setReceiptSuggestedText(res.itemsText);
        }
      }
      if (Array.isArray(res.maintenanceItems) && res.maintenanceItems.length > 0) {
        setMaintenanceItems((prev) => Array.from(new Set([...prev, ...res.maintenanceItems])));
      }
      if (Array.isArray(res.repairCategories) && res.repairCategories.length > 0) {
        setRepairCategories((prev) => Array.from(new Set([...prev, ...res.repairCategories])));
      }
      if (Array.isArray(res.customTags) && res.customTags.length > 0) {
        setCustomTags((prev) => Array.from(new Set([...prev, ...res.customTags])).slice(0, 4));
      }
      if (Array.isArray(res.suggestedIntervals) && res.suggestedIntervals.length > 0) {
        setAiSuggestedIntervals(res.suggestedIntervals);
      }

      const tagCount =
        (res.maintenanceItems?.length || 0) +
        (res.repairCategories?.length || 0) +
        (res.customTags?.length || 0);
      setAiStatus({
        type: 'success',
        text: tagCount > 0
          ? `Đã đọc hóa đơn & gắn ${tagCount} thẻ (giữ nguyên các ô bạn đã nhập).`
          : 'Đã trích xuất thông tin từ hóa đơn bằng Gemini Vision.'
      });
    } catch (err) {
      setAiStatus({ type: 'error', text: err.message || 'Không thể đọc hóa đơn bằng AI lúc này.' });
    } finally {
      setReceiptScanning(false);
    }
  };

  const handleNormalizeWithAI = async () => {
    const trimmed = notes.trim();
    if (trimmed.length < 3) {
      setAiStatus({ type: 'error', text: 'Hãy nhập mô tả chi phí trước khi phân loại bằng AI.' });
      return;
    }

    if (lastNormalizedNotesRef.current === trimmed) {
      setAiStatus({ type: 'success', text: 'Nội dung này vừa được phân loại rồi (ghi chú gốc vẫn được giữ nguyên).' });
      return;
    }

    setAiNormalizing(true);
    setAiStatus(null);
    setAiSuggestedNotes('');
    setAiSuggestedIntervals([]);
    try {
      const res = await normalizeExpenseWithAI({
        notes: trimmed,
        category,
        amount: amount || null,
        odometer: odometer || null,
        vehicleName: selectedVehicle?.name || '',
        vehicleType: selectedVehicle?.type || 'Motorcycle'
      });

      lastNormalizedNotesRef.current = trimmed;

      if (res.category && CATEGORIES.includes(res.category)) {
        setCategory(res.category);
      }
      // TUYỆT ĐỐI KHÔNG tự động ghi đè ghi chú nhập tay của người dùng; chỉ đưa ra gợi ý tùy chọn
      if (res.normalizedNotes && res.normalizedNotes.trim() !== trimmed) {
        setAiSuggestedNotes(res.normalizedNotes.trim());
      }
      if (!amount && res.amount) {
        setAmount(res.amount.toString());
      }
      if (!odometer && res.odometer) {
        setOdometer(res.odometer.toString());
      }
      if (Array.isArray(res.maintenanceItems) && res.maintenanceItems.length > 0) {
        setMaintenanceItems((prev) => Array.from(new Set([...prev, ...res.maintenanceItems])));
      }
      if (Array.isArray(res.repairCategories) && res.repairCategories.length > 0) {
        setRepairCategories((prev) => Array.from(new Set([...prev, ...res.repairCategories])));
      }
      if (Array.isArray(res.customTags) && res.customTags.length > 0) {
        setCustomTags((prev) => Array.from(new Set([...prev, ...res.customTags])).slice(0, 4));
      }
      if (Array.isArray(res.suggestedIntervals) && res.suggestedIntervals.length > 0) {
        setAiSuggestedIntervals(res.suggestedIntervals);
      }

      const maintCount = Array.isArray(res.maintenanceItems) ? res.maintenanceItems.length : 0;
      const repairCount = Array.isArray(res.repairCategories) ? res.repairCategories.length : 0;
      const customCount = Array.isArray(res.customTags) ? res.customTags.length : 0;
      const totalTags = maintCount + repairCount + customCount;
      setAiStatus({
        type: 'success',
        text: totalTags > 0
          ? `Đã phân loại & gắn ${totalTags} thẻ (giữ nguyên ghi chú gốc của bạn).`
          : 'Đã phân tích danh mục (giữ nguyên ghi chú gốc của bạn).'
      });
    } catch (err) {
      setAiStatus({ type: 'error', text: err.message || 'Không thể phân loại bằng AI lúc này.' });
    } finally {
      setAiNormalizing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!vehicleId || !amount || !category) {
      alert('Hãy chọn danh mục và nhập số tiền.');
      return;
    }

    const isServiceCat = category === 'Bảo dưỡng' || category === 'Sửa chữa';
    const data = {
      vehicleId: parseInt(vehicleId),
      date,
      category,
      amount: parseFloat(amount),
      odometer: odometer ? parseInt(odometer) : null,
      notes,
      maintenanceItems: isServiceCat && maintenanceItems.length > 0 ? maintenanceItems : [],
      repairCategories: isServiceCat && repairCategories.length > 0 ? repairCategories : [],
      customTags: isServiceCat && customTags.length > 0 ? customTags : [],
      image,
      updatedAt: new Date().toISOString()
    };

    try {
      if (editingId) {
        await db.expenses.update(editingId, data);
        setEditingId(null);
      } else {
        await db.expenses.add(data);
      }

      // Reset form
      setAmount('');
      setOdometer('');
      setNotes('');
      setMaintenanceItems([]);
      setRepairCategories([]);
      setCustomTags([]);
      setAiStatus(null);
      setAiSuggestedNotes('');
      setReceiptSuggestedText('');
      setAiSuggestedIntervals([]);
      lastNormalizedNotesRef.current = '';
      dateManuallyEditedRef.current = false;
      setImage(null);
      setReceiptAiImage(null);
      setCategory(CATEGORIES[0]);
      setDate(new Date().toISOString().split('T')[0]);
      setExpandForm(false);

      // Đặt cờ báo có dữ liệu mới chưa đồng bộ
      localStorage.setItem('google_drive_unsynced_changes', 'true');
      window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
    } catch (err) {
      console.error('Error saving expense log:', err);
    }
  };

  const handleEdit = (log) => {
    setEditingId(log.id);
    setVehicleId(log.vehicleId.toString());
    setDate(log.date);
    setCategory(log.category);
    setAmount(log.amount.toString());
    setOdometer(log.odometer ? log.odometer.toString() : '');
    setNotes(log.notes || '');
    setMaintenanceItems(Array.isArray(log.maintenanceItems) ? log.maintenanceItems : []);
    setRepairCategories(Array.isArray(log.repairCategories) ? log.repairCategories : []);
    setCustomTags(Array.isArray(log.customTags) ? log.customTags : []);
    setAiStatus(null);
    setAiSuggestedNotes('');
    setReceiptSuggestedText('');
    setAiSuggestedIntervals([]);
    lastNormalizedNotesRef.current = '';
    dateManuallyEditedRef.current = false;
    setImage(log.image || null);
    setReceiptAiImage(null);
    setExpandForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (confirm('Xóa khoản chi phí này?')) {
      await db.expenses.delete(id);
      localStorage.setItem('google_drive_unsynced_changes', 'true');
      window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
    }
  };

  return (
    <div className="space-y-6 max-w-lg mx-auto pb-24">
      {/* Form Card (Cam/Đỏ) */}
      {expandForm ? (
        <div className="glass-card rounded-3xl p-6 animate-fade-in border-rose-500/20">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Wrench className="text-rose-500 w-6 h-6" />
              {editingId ? 'Sửa chi phí xe' : 'Ghi nhận chi phí xe'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setExpandForm(false);
                setEditingId(null);
              }}
              aria-label="Đóng biểu mẫu chi phí"
              className="btn-icon"
              title="Đóng form"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-col">
              <label className="text-xs text-slate-400 font-medium mb-1 pl-1">Xe sử dụng</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="glass-input"
              >
                {vehicles?.map(v => (
                  <option key={v.id} value={v.id} className="bg-slate-900">{v.name} ({v.plateNumber})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col">
                <label className="text-xs text-slate-400 font-medium mb-1 pl-1">Danh mục *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="glass-input"
                  required
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat} className="bg-slate-900">{cat}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col">
                <label className="text-xs text-slate-400 font-medium mb-1 pl-1">Ngày chi *</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10 pointer-events-none" />
                  <input
                    type="text"
                    readOnly
                    value={formatDateToDisplay(date)}
                    onClick={() => dateInputRef.current && dateInputRef.current.showPicker()}
                    className="glass-input !pl-10 w-full cursor-pointer text-left focus:border-rose-500 focus:ring-rose-500/20"
                    placeholder="Chọn ngày"
                  />
                  <input
                    type="date"
                    ref={dateInputRef}
                    value={date}
                    onChange={(e) => {
                      dateManuallyEditedRef.current = true;
                      setDate(e.target.value);
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full pointer-events-none"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col">
                <label className="text-xs text-slate-400 font-medium mb-1 pl-1">Số tiền (VND) *</label>
                <div className="relative">
                  <Coins className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10 pointer-events-none" />
                  <input
                    type="number"
                    placeholder="Ví dụ: 150000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="glass-input !pl-9 w-full focus:border-rose-500 focus:ring-rose-500/20"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col">
                <label className="text-xs text-slate-400 font-medium mb-1 pl-1">Chỉ số ODO (km - tùy chọn)</label>
                <div className="relative">
                  <Compass className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 z-10 pointer-events-none" />
                  <input
                    type="number"
                    placeholder="Ví dụ: 12050"
                    value={odometer}
                    onChange={(e) => setOdometer(e.target.value)}
                    className="glass-input !pl-10 !pr-10 w-full focus:border-rose-500 focus:ring-rose-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOdoScanner(true)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 transition active:scale-95"
                    title="Quét ODO từ ảnh"
                  >
                    <ScanLine className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Chọn / Chụp ảnh */}
            <div className="flex flex-col">
              <label className="text-xs text-slate-400 font-medium mb-1 pl-1">Ảnh hóa đơn/Biên lai</label>
              {image ? (
                <div className="space-y-2">
                  <div className="relative w-full h-32 rounded-xl overflow-hidden border border-slate-800 bg-slate-900 flex items-center justify-center">
                    <img src={image} alt="Preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setImage(null);
                        setReceiptAiImage(null);
                        setReceiptSuggestedText('');
                      }}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 rounded-lg text-slate-300 hover:text-rose-500 transition"
                      title="Xóa ảnh"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {isAiAssistantAvailable() && (
                    <button
                      type="button"
                      onClick={handleScanReceiptWithAI}
                      disabled={receiptScanning || aiNormalizing}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-sky-400/15 hover:bg-sky-400/25 border border-sky-400/35 text-sky-300 text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
                    >
                      {receiptScanning ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang đọc hóa đơn bằng Gemini Vision...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Đọc hóa đơn AI</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      id="expense-photo-capture"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                    <label
                      htmlFor="expense-photo-capture"
                      className="w-full h-16 bg-slate-900/60 border border-dashed border-slate-800 hover:border-rose-500/40 rounded-xl flex items-center justify-center gap-2 cursor-pointer text-slate-400 hover:text-slate-200 transition active:scale-95"
                    >
                      <Camera className="w-5 h-5 text-rose-400" />
                      <span className="text-xs font-semibold">Chụp ảnh</span>
                    </label>
                  </div>

                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      id="expense-photo-gallery"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                    <label
                      htmlFor="expense-photo-gallery"
                      className="w-full h-16 bg-slate-900/60 border border-dashed border-slate-800 hover:border-slate-600 rounded-xl flex items-center justify-center gap-2 cursor-pointer text-slate-400 hover:text-slate-200 transition active:scale-95"
                    >
                      <ImageIcon className="w-5 h-5 text-slate-400" />
                      <span className="text-xs font-semibold">Chọn từ thư viện</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-1 pl-1">
                <label className="text-xs text-slate-400 font-medium">Ghi chú</label>
                {isAiAssistantAvailable() && (
                  <button
                    type="button"
                    onClick={handleNormalizeWithAI}
                    disabled={aiNormalizing || notes.trim().length < 3}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-brand-400/15 hover:bg-brand-400/25 border border-brand-400/30 text-brand-300 disabled:opacity-40 transition active:scale-95"
                    title="Dùng Gemini AI chuẩn hóa danh mục, số tiền, ODO, ghi chú và gắn thẻ bảo dưỡng"
                  >
                    {aiNormalizing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang chuẩn hóa...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Chuẩn hóa AI</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              <textarea
                placeholder="Ghi rõ mã phụ tùng, khuyến cáo hãng, chu kỳ... (AI sẽ giữ nguyên ghi chú này của bạn)"
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (aiStatus) setAiStatus(null);
                }}
                maxLength={500}
                className="glass-input h-24 resize-y focus:border-rose-500 focus:ring-rose-500/20"
              />
              {aiStatus && (
                <p
                  className={`text-[11px] mt-1.5 px-2.5 py-1.5 rounded-lg border ${
                    aiStatus.type === 'success'
                      ? 'bg-brand-400/10 border-brand-400/25 text-brand-300'
                      : 'bg-amber-500/10 border-amber-400/25 text-amber-300'
                  }`}
                >
                  {aiStatus.text}
                </p>
              )}

              {/* Gợi ý cập nhật chu kỳ phụ tùng phát hiện từ ghi chú (chỉ lưu khi user bấm) */}
              {aiSuggestedIntervals.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {aiSuggestedIntervals.map((entry) => {
                    const found = MAINTENANCE_CATALOG.find((c) => c.id === entry.id);
                    return (
                      <div
                        key={entry.id}
                        className="bg-sky-400/10 border border-sky-400/30 rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 text-[11px]">
                          <p className="font-bold text-sky-300">
                            Phát hiện chu kỳ: {found?.shortLabel || entry.id} → {entry.intervalKm.toLocaleString('vi-VN')} km
                          </p>
                          {entry.reason && <p className="text-slate-400 truncate">{entry.reason}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplySuggestedInterval(entry)}
                          className="px-2.5 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-bold flex-shrink-0 transition"
                        >
                          Áp dụng
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Nội dung đọc từ hóa đơn (chỉ gợi ý nếu bạn đã nhập sẵn ghi chú) */}
              {receiptSuggestedText && (
                <div className="mt-2 bg-sky-950/30 border border-sky-400/35 rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold text-sky-300 uppercase">Nội dung đọc từ hóa đơn</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const combined = notes.trim()
                            ? `${notes.trim()}\n${receiptSuggestedText}`
                            : receiptSuggestedText;
                          setNotes(combined);
                          setReceiptSuggestedText('');
                        }}
                        className="text-[11px] font-bold text-sky-200 hover:text-sky-100 px-2 py-0.5 rounded bg-sky-400/20"
                      >
                        Nối vào cuối ghi chú
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotes(receiptSuggestedText);
                          lastNormalizedNotesRef.current = receiptSuggestedText;
                          setReceiptSuggestedText('');
                        }}
                        className="text-[11px] font-bold text-brand-300 hover:text-brand-200 px-2 py-0.5 rounded bg-brand-400/15"
                      >
                        Thay ghi chú
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptSuggestedText('')}
                        className="text-[11px] text-slate-400 hover:text-slate-200 px-1"
                        title="Bỏ qua"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-200 leading-snug whitespace-pre-line">{receiptSuggestedText}</p>
                </div>
              )}

              {/* Bản gợi ý viết gọn tùy chọn — không tự ghi đè */}
              {aiSuggestedNotes && (
                <div className="mt-2 bg-slate-900/80 border border-slate-700 rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Gợi ý viết gọn (tùy chọn)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setNotes(aiSuggestedNotes);
                          lastNormalizedNotesRef.current = aiSuggestedNotes;
                          setAiSuggestedNotes('');
                        }}
                        className="text-[11px] font-bold text-brand-300 hover:text-brand-200 px-2 py-0.5 rounded bg-brand-400/15"
                      >
                        Chép thay ghi chú
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiSuggestedNotes('')}
                        className="text-[11px] text-slate-400 hover:text-slate-200 px-1"
                        title="Bỏ qua"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-snug">{aiSuggestedNotes}</p>
                </div>
              )}
            </div>

            {/* Chọn nhanh hạng mục bảo dưỡng & sửa chữa (Offline 1 chạm, đồng bộ tab Tiện ích) */}
            {(category === 'Bảo dưỡng' || category === 'Sửa chữa') && (
              <div className="flex flex-col space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 font-medium pl-1">
                    Hạng mục bảo dưỡng định kỳ (nhắc mốc ODO)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {maintenanceCatalog.map((item) => {
                      const active = maintenanceItems.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleMaintenanceItem(item.id)}
                          className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-xl border inline-flex items-center gap-1 transition active:scale-95 ${
                            active
                              ? 'bg-brand-400/15 border-brand-400/40 text-brand-300'
                              : 'bg-surface-input border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{item.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400 font-medium pl-1">
                    Nhóm sửa chữa / nâng cấp (lưu Sổ tổng hợp, không nhắc kỳ)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {REPAIR_CATALOG.map((item) => {
                      const active = repairCategories.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleRepairCategory(item.id)}
                          className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-xl border inline-flex items-center gap-1 transition active:scale-95 ${
                            active
                              ? 'bg-sky-400/15 border-sky-400/40 text-sky-300'
                              : 'bg-surface-input border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{item.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {customTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="text-[11px] text-slate-400">Thẻ AI thêm:</span>
                    {customTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setCustomTags((prev) => prev.filter((t) => t !== tag))}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 inline-flex items-center gap-1"
                        title="Bấm để bỏ thẻ"
                      >
                        <span>{tag}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className="w-full mt-2 btn-expense"
            >
              <PlusCircle className="w-5 h-5" />
              {editingId ? 'Lưu thay đổi' : 'Ghi nhận chi phí'}
            </button>
          </form>
        </div>
      ) : (
        /* Nút thêm mới */
        <button
          type="button"
          onClick={() => setExpandForm(true)}
          className="w-full btn-expense animate-fade-in"
        >
          <PlusCircle className="w-5 h-5" />
          Thêm chi phí xe mới
        </button>
      )}

      {/* Expense History List */}
      <div className="surface-card rounded-3xl p-5 animate-fade-in">
        <h3 className="text-lg font-bold mb-4 text-slate-100">Chi phí khác</h3>
        <div className="space-y-3">
          {activeExpenses.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">Chưa có chi phí nào của xe này được ghi lại</p>
          ) : (
            activeExpenses.map((log) => (
              <div
                key={log.id}
                className="bg-surface-input border border-slate-800 rounded-2xl p-4 flex justify-between items-center hover:border-slate-700 transition"
              >
                <div className="flex-1 min-w-0 pr-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="bg-rose-400/15 text-rose-300 border border-rose-400/25 font-semibold px-2.5 py-0.5 rounded-lg text-xs">
                      {log.category}
                    </span>
                    <span className="font-bold text-slate-100 text-sm num-tabular">
                      {log.amount.toLocaleString('vi-VN')} VND
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1.5 flex gap-3 num-tabular">
                    <span>{formatDateToDisplay(log.date)}</span>
                    {log.odometer && <span>• ODO: {log.odometer.toLocaleString('vi-VN')} km</span>}
                  </div>
                  {((Array.isArray(log.maintenanceItems) && log.maintenanceItems.length > 0) ||
                    (Array.isArray(log.repairCategories) && log.repairCategories.length > 0) ||
                    (Array.isArray(log.customTags) && log.customTags.length > 0)) && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {(log.maintenanceItems || []).map((mId) => {
                        const found = MAINTENANCE_CATALOG.find((c) => c.id === mId);
                        if (!found) return null;
                        return (
                          <span
                            key={`m_${mId}`}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-brand-400/10 text-brand-300 border border-brand-400/25"
                          >
                            {found.shortLabel}
                          </span>
                        );
                      })}
                      {(log.repairCategories || []).map((rId) => {
                        const found = REPAIR_CATALOG.find((c) => c.id === rId);
                        if (!found) return null;
                        return (
                          <span
                            key={`r_${rId}`}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-sky-400/10 text-sky-300 border border-sky-400/25"
                          >
                            {found.shortLabel}
                          </span>
                        );
                      })}
                      {(log.customTags || []).map((tag) => (
                        <span
                          key={`c_${tag}`}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-400/10 text-amber-300 border border-amber-400/25"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {log.notes && (
                    <p className="text-xs italic text-slate-300 mt-1.5 bg-slate-900/70 p-2 rounded-lg whitespace-pre-line leading-relaxed">
                      {log.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {log.image && (
                    <button
                      type="button"
                      onClick={() => setZoomedImage(log.image)}
                      aria-label="Xem ảnh hóa đơn phóng to"
                      className="w-12 h-12 rounded-xl overflow-hidden border border-slate-700 bg-slate-950 flex items-center justify-center hover:opacity-85 transition cursor-zoom-in"
                      title="Xem ảnh hóa đơn"
                    >
                      <img src={log.image} alt="Hóa đơn" className="w-full h-full object-cover" />
                    </button>
                  )}

                  <div className="flex flex-col sm:flex-row gap-1">
                    <button
                      type="button"
                      onClick={() => handleEdit(log)}
                      aria-label="Sửa khoản chi phí"
                      className="btn-icon hover:text-sky-400"
                      title="Sửa"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(log.id)}
                      aria-label="Xóa khoản chi phí"
                      className="btn-icon hover:text-rose-400"
                      title="Xóa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Zoom Ảnh */}
      {zoomedImage && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative max-w-sm w-full glass-card border border-slate-800 p-3 rounded-3xl flex flex-col items-center">
            <button
              onClick={() => setZoomedImage(null)}
              className="absolute -top-3 -right-3 p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-full text-slate-300 hover:text-rose-500 transition shadow-lg"
              title="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-full h-80 rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center">
              <img src={zoomedImage} alt="Hóa đơn phóng to" className="w-full h-full object-contain" />
            </div>
            <p className="text-[10px] text-slate-500 mt-2.5 uppercase font-semibold">Ảnh hóa đơn đã lưu</p>
          </div>
        </div>
      )}
      {/* Modal Quét ODO Offline */}
      {showOdoScanner && (
        <Suspense fallback={null}>
          <OdoScannerModal
            isOpen={showOdoScanner}
            onClose={() => setShowOdoScanner(false)}
            onConfirm={(val) => setOdometer(val)}
            accentColor="rose"
          />
        </Suspense>
      )}
    </div>
  );
}
