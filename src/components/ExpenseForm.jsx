import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Wrench, Calendar, Compass, Coins, PlusCircle, Trash2, Edit2, Camera, Image as ImageIcon, ScanLine, X, Sparkles, Loader2, Check } from 'lucide-react';
import OdoScannerModal from './OdoScannerModal';
import { getMaintenanceCatalogForVehicle, MAINTENANCE_CATALOG } from '../data/vehicleUtilities';
import { normalizeExpenseWithAI, isAiAssistantAvailable } from '../services/aiAssistant';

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
  const [image, setImage] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [zoomedImage, setZoomedImage] = useState(null);
  const [showOdoScanner, setShowOdoScanner] = useState(false);

  // State chuẩn hóa dữ liệu bằng Gemini AI
  const [aiNormalizing, setAiNormalizing] = useState(false);
  const [aiStatus, setAiStatus] = useState(null); // { type: 'success' | 'error', text: string }
  const lastNormalizedNotesRef = useRef('');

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
    setAiStatus(null);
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

  // Nén ảnh bằng canvas trước khi lưu vào IndexedDB
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 600;
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH) {
          height = (MAX_WIDTH / width) * height;
          width = MAX_WIDTH;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        setImage(compressedBase64);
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

  const handleNormalizeWithAI = async () => {
    const trimmed = notes.trim();
    if (trimmed.length < 3) {
      setAiStatus({ type: 'error', text: 'Hãy nhập mô tả chi phí (VD: thay nhot 150k + loc gio 80k) rồi bấm Chuẩn hóa.' });
      return;
    }

    if (lastNormalizedNotesRef.current === trimmed) {
      setAiStatus({ type: 'success', text: 'Nội dung này vừa được chuẩn hóa rồi.' });
      return;
    }

    setAiNormalizing(true);
    setAiStatus(null);
    try {
      const res = await normalizeExpenseWithAI({
        notes: trimmed,
        category,
        amount: amount || null,
        odometer: odometer || null,
        vehicleName: selectedVehicle?.name || '',
        vehicleType: selectedVehicle?.type || 'Motorcycle'
      });

      if (res.category && CATEGORIES.includes(res.category)) {
        setCategory(res.category);
      }
      if (res.normalizedNotes) {
        setNotes(res.normalizedNotes);
        lastNormalizedNotesRef.current = res.normalizedNotes.trim();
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

      const tagCount = Array.isArray(res.maintenanceItems) ? res.maintenanceItems.length : 0;
      setAiStatus({
        type: 'success',
        text: tagCount > 0
          ? `Đã chuẩn hóa dữ liệu & gắn ${tagCount} hạng mục bảo dưỡng.`
          : 'Đã chuẩn hóa danh mục và ghi chú bằng Gemini AI.'
      });
    } catch (err) {
      setAiStatus({ type: 'error', text: err.message || 'Không thể chuẩn hóa bằng AI lúc này.' });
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

    const data = {
      vehicleId: parseInt(vehicleId),
      date,
      category,
      amount: parseFloat(amount),
      odometer: odometer ? parseInt(odometer) : null,
      notes,
      maintenanceItems:
        (category === 'Bảo dưỡng' || category === 'Sửa chữa') && maintenanceItems.length > 0
          ? maintenanceItems
          : [],
      image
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
      setAiStatus(null);
      lastNormalizedNotesRef.current = '';
      setImage(null);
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
    setAiStatus(null);
    lastNormalizedNotesRef.current = '';
    setImage(log.image || null);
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
                    onChange={(e) => setDate(e.target.value)}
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
                <div className="relative w-full h-32 rounded-xl overflow-hidden border border-slate-800 bg-slate-900 flex items-center justify-center">
                  <img src={image} alt="Preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImage(null)}
                    className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 rounded-lg text-slate-300 hover:text-rose-500 transition"
                    title="Xóa ảnh"
                  >
                    <X className="w-4 h-4" />
                  </button>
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
                placeholder="Nhập tự do (VD: thay nhot motul 150k + loc gio 80k) rồi bấm Chuẩn hóa AI..."
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (aiStatus) setAiStatus(null);
                }}
                maxLength={250}
                className="glass-input h-20 resize-none focus:border-rose-500 focus:ring-rose-500/20"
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
            </div>

            {/* Chọn nhanh hạng mục bảo dưỡng (Offline 1 chạm, đồng bộ với tab Tiện ích) */}
            {(category === 'Bảo dưỡng' || category === 'Sửa chữa') && (
              <div className="flex flex-col space-y-1.5">
                <label className="text-xs text-slate-400 font-medium pl-1">
                  Hạng mục bảo dưỡng (dùng để nhắc mốc ở tab Tiện ích)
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
                  {Array.isArray(log.maintenanceItems) && log.maintenanceItems.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {log.maintenanceItems.map((mId) => {
                        const found = MAINTENANCE_CATALOG.find((c) => c.id === mId);
                        if (!found) return null;
                        return (
                          <span
                            key={mId}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-brand-400/10 text-brand-300 border border-brand-400/25"
                          >
                            {found.shortLabel}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {log.notes && (
                    <p className="text-xs italic text-slate-400 mt-1.5 bg-slate-900/70 p-2 rounded-lg truncate">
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
      <OdoScannerModal
        isOpen={showOdoScanner}
        onClose={() => setShowOdoScanner(false)}
        onConfirm={(val) => setOdometer(val)}
        accentColor="rose"
      />
    </div>
  );
}
