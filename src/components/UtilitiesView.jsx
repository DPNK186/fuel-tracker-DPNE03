import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
  Gauge,
  Wrench,
  Sparkles,
  Users,
  Compass,
  Scale,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  PlusCircle,
  Loader2,
  RefreshCw,
  Car,
  Bike,
  SlidersHorizontal,
  Check,
  X,
  ClipboardList,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  TIRE_PROFILES,
  LOAD_OPTIONS,
  USAGE_OPTIONS,
  MAINTENANCE_CATALOG,
  REPAIR_CATALOG,
  detectVehicleProfile,
  calculateTirePressure,
  evaluateMaintenanceSchedule,
  getMaintenanceCatalogForVehicle,
  buildServiceLedger
} from '../data/vehicleUtilities';
import {
  fetchTireAdviceWithAI,
  getCachedTireAdvice,
  fetchMaintenanceAdviceWithAI,
  classifyExpensesBatchWithAI,
  isAiAssistantAvailable
} from '../services/aiAssistant';

const SUBTYPE_OPTIONS = {
  Motorcycle: [
    { id: 'underbone', label: 'Xe số phổ thông' },
    { id: 'scooter', label: 'Xe tay ga' },
    { id: 'manual_clutch', label: 'Xe côn tay / Mô tô' }
  ],
  Car: [
    { id: 'sedan_hatch', label: 'Sedan / Hatchback' },
    { id: 'cuv_suv', label: 'CUV / SUV' },
    { id: 'mpv_pickup', label: 'MPV / Bán tải' }
  ]
};

const OIL_GRADE_OPTIONS = [
  { id: 'standard', label: 'Nhớt hãng / Bán tổng hợp' },
  { id: 'synthetic', label: 'Tổng hợp toàn phần (Racing/Motul...)' }
];

export default function UtilitiesView({ currentVehicleId, onLogMaintenance, initialSubTab = 'tire' }) {
  const vehicles = useLiveQuery(() => db.vehicles.toArray());
  const refuelings = useLiveQuery(() => db.refuelings.toArray());
  const expenses = useLiveQuery(() => db.expenses.toArray());

  const [subTab, setSubTab] = useState(initialSubTab); // 'tire' | 'maintenance'

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Xác định xe đang chọn
  const activeVehicle = useMemo(() => {
    if (!vehicles || vehicles.length === 0) return null;
    return vehicles.find((v) => v.id.toString() === currentVehicleId) || vehicles[0];
  }, [vehicles, currentVehicleId]);

  const vehicleType = activeVehicle?.type === 'Car' ? 'Car' : 'Motorcycle';
  const detected = useMemo(() => detectVehicleProfile(activeVehicle), [activeVehicle]);

  // State cho Áp suất lốp
  const [profileId, setProfileId] = useState(detected.profileId);
  const [loadId, setLoadId] = useState(vehicleType === 'Car' ? 'standard' : 'solo');
  const [usageId, setUsageId] = useState('standard');
  const [customWeightKg, setCustomWeightKg] = useState('');
  const [unit, setUnit] = useState('bar'); // 'bar' | 'psi'

  // State cho tra cứu Gemini AI áp suất lốp
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAdvice, setAiAdvice] = useState(null);
  const [aiError, setAiError] = useState('');

  // State cho ODO ghi đè tạm thời ở tab Bảo dưỡng
  const [overrideOdo, setOverrideOdo] = useState('');

  // State tùy chỉnh chu kỳ km theo từng xe & hạng mục (lưu localStorage)
  const [customIntervalsByVehicle, setCustomIntervalsByVehicle] = useState(() => {
    try {
      const raw = localStorage.getItem('maintenance_custom_intervals_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [editingIntervalId, setEditingIntervalId] = useState(null);
  const [intervalDraft, setIntervalDraft] = useState('');

  // Thông tin xe mở rộng (dòng xe chi tiết, đời xe, phân loại, loại nhớt) để AI gợi ý chuẩn xác
  const [extraSpecsByVehicle, setExtraSpecsByVehicle] = useState(() => {
    try {
      const raw = localStorage.getItem('vehicle_extra_specs_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [showSpecsForm, setShowSpecsForm] = useState(false);
  const [specModelName, setSpecModelName] = useState('');
  const [specModelYear, setSpecModelYear] = useState('');
  const [specSubtype, setSpecSubtype] = useState('scooter');
  const [specOilGrade, setSpecOilGrade] = useState('standard');

  // State gợi ý toàn bộ mốc bảo dưỡng từ Gemini AI
  const [maintAiLoading, setMaintAiLoading] = useState(false);
  const [maintAiPreview, setMaintAiPreview] = useState(null);
  const [maintAiError, setMaintAiError] = useState('');
  const [maintAiAppliedMsg, setMaintAiAppliedMsg] = useState('');

  // Chế độ xem trong tab Mốc bảo dưỡng: 'schedule' (Nhắc mốc ODO) | 'ledger' (Sổ tổng hợp Bảo dưỡng & Sửa chữa)
  const [maintenanceViewMode, setMaintenanceViewMode] = useState('schedule');
  const [expandedLedgerGroups, setExpandedLedgerGroups] = useState({});
  const [batchAiLoading, setBatchAiLoading] = useState(false);
  const [batchAiMsg, setBatchAiMsg] = useState(null); // { type: 'success' | 'error', text: string }

  // Lắng nghe đồng bộ dữ liệu Tiện ích từ Google Drive / khôi phục JSON
  useEffect(() => {
    const handleUtilitiesUpdated = () => {
      try {
        const rawIntervals = localStorage.getItem('maintenance_custom_intervals_v1');
        setCustomIntervalsByVehicle(rawIntervals ? JSON.parse(rawIntervals) : {});
      } catch {
        // Bỏ qua
      }
      try {
        const rawSpecs = localStorage.getItem('vehicle_extra_specs_v1');
        setExtraSpecsByVehicle(rawSpecs ? JSON.parse(rawSpecs) : {});
      } catch {
        // Bỏ qua
      }
      if (activeVehicle) {
        const cached = getCachedTireAdvice({ vehicleName: activeVehicle.name, vehicleType });
        if (cached) {
          setAiAdvice(cached);
          setCustomWeightKg(cached.weightKg ? String(cached.weightKg) : '');
        }
      }
    };

    window.addEventListener('utilities-data-updated', handleUtilitiesUpdated);
    return () => window.removeEventListener('utilities-data-updated', handleUtilitiesUpdated);
  }, [activeVehicle, vehicleType]);

  // Tự động đồng bộ phân khúc, tải trọng & nạp cache AI áp suất lốp (nếu có) khi đổi xe
  useEffect(() => {
    setProfileId(detected.profileId);
    setLoadId(vehicleType === 'Car' ? 'standard' : 'solo');
    setAiError('');
    setOverrideOdo('');
    setEditingIntervalId(null);
    setIntervalDraft('');
    setShowSpecsForm(false);
    setMaintAiPreview(null);
    setMaintAiError('');
    setMaintAiAppliedMsg('');

    const cached = activeVehicle
      ? getCachedTireAdvice({ vehicleName: activeVehicle.name, vehicleType })
      : null;
    if (cached) {
      setAiAdvice(cached);
      setCustomWeightKg(cached.weightKg ? String(cached.weightKg) : '');
    } else {
      setAiAdvice(null);
      setCustomWeightKg('');
    }
  }, [activeVehicle, detected.profileId, vehicleType]);

  const profilesForType = useMemo(
    () => Object.values(TIRE_PROFILES).filter((p) => p.vehicleType === vehicleType),
    [vehicleType]
  );

  const tireResult = useMemo(
    () =>
      calculateTirePressure({
        profileId,
        loadId,
        usageId,
        customWeightKg
      }),
    [profileId, loadId, usageId, customWeightKg]
  );

  // Lọc lịch sử xe hiện hành & tính ODO hiện tại
  const vehicleExpenses = useMemo(() => {
    if (!expenses || !activeVehicle) return [];
    return expenses.filter((e) => e.vehicleId === activeVehicle.id);
  }, [expenses, activeVehicle]);

  const detectedOdo = useMemo(() => {
    if (!activeVehicle) return 0;
    const refuelOdos = (refuelings || [])
      .filter((r) => r.vehicleId === activeVehicle.id && Number(r.odometer) > 0)
      .map((r) => Number(r.odometer));
    const expenseOdos = vehicleExpenses
      .filter((e) => Number(e.odometer) > 0)
      .map((e) => Number(e.odometer));
    const all = [...refuelOdos, ...expenseOdos];
    return all.length > 0 ? Math.max(...all) : 0;
  }, [refuelings, vehicleExpenses, activeVehicle]);

  const effectiveOdo = useMemo(() => {
    const parsed = Number(overrideOdo);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : detectedOdo;
  }, [overrideOdo, detectedOdo]);

  const activeCustomIntervals = useMemo(() => {
    if (!activeVehicle) return {};
    return customIntervalsByVehicle[activeVehicle.id.toString()] || {};
  }, [customIntervalsByVehicle, activeVehicle]);

  const updateCustomInterval = (itemId, kmValue) => {
    if (!activeVehicle) return;
    const vKey = activeVehicle.id.toString();
    setCustomIntervalsByVehicle((prev) => {
      const next = { ...prev };
      const vehicleMap = { ...(next[vKey] || {}) };
      if (kmValue === null) {
        delete vehicleMap[itemId];
      } else {
        vehicleMap[itemId] = kmValue;
      }
      if (Object.keys(vehicleMap).length === 0) {
        delete next[vKey];
      } else {
        next[vKey] = vehicleMap;
      }
      try {
        localStorage.setItem('maintenance_custom_intervals_v1', JSON.stringify(next));
        localStorage.setItem('utilities_last_updated_at', new Date().toISOString());
        localStorage.setItem('google_drive_unsynced_changes', 'true');
        window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
      } catch {
        // Bỏ qua nếu bộ nhớ đầy
      }
      return next;
    });
  };

  const activeExtraSpecs = useMemo(() => {
    if (!activeVehicle) return null;
    return extraSpecsByVehicle[activeVehicle.id.toString()] || null;
  }, [extraSpecsByVehicle, activeVehicle]);

  const defaultSubtypeForVehicle = useMemo(() => {
    if (vehicleType === 'Motorcycle') {
      return detected.motoSubtype || 'scooter';
    }
    if (detected.profileId === 'car_mpv' || detected.profileId === 'car_heavy_suv_pickup') return 'mpv_pickup';
    if (detected.profileId === 'car_cuv_suv') return 'cuv_suv';
    return 'sedan_hatch';
  }, [vehicleType, detected]);

  const openSpecsForm = () => {
    setSpecModelName(activeExtraSpecs?.modelName || activeVehicle?.name || '');
    setSpecModelYear(activeExtraSpecs?.modelYear ? String(activeExtraSpecs.modelYear) : '');
    setSpecSubtype(activeExtraSpecs?.subtype || defaultSubtypeForVehicle);
    setSpecOilGrade(activeExtraSpecs?.oilGrade || 'standard');
    setMaintAiError('');
    setShowSpecsForm(true);
  };

  const saveExtraSpecs = (specs) => {
    if (!activeVehicle) return;
    const vKey = activeVehicle.id.toString();
    setExtraSpecsByVehicle((prev) => {
      const next = { ...prev, [vKey]: specs };
      try {
        localStorage.setItem('vehicle_extra_specs_v1', JSON.stringify(next));
        localStorage.setItem('utilities_last_updated_at', new Date().toISOString());
        localStorage.setItem('google_drive_unsynced_changes', 'true');
        window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
      } catch {
        // Bỏ qua nếu bộ nhớ đầy
      }
      return next;
    });
  };

  const applyAllCustomIntervals = (intervalMap) => {
    if (!activeVehicle) return;
    const vKey = activeVehicle.id.toString();
    setCustomIntervalsByVehicle((prev) => {
      const next = { ...prev };
      if (!intervalMap || Object.keys(intervalMap).length === 0) {
        delete next[vKey];
      } else {
        next[vKey] = { ...(next[vKey] || {}), ...intervalMap };
      }
      try {
        localStorage.setItem('maintenance_custom_intervals_v1', JSON.stringify(next));
        localStorage.setItem('utilities_last_updated_at', new Date().toISOString());
        localStorage.setItem('google_drive_unsynced_changes', 'true');
        window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
      } catch {
        // Bỏ qua nếu bộ nhớ đầy
      }
      return next;
    });
  };

  const runMaintenanceAi = async (specs) => {
    if (!activeVehicle) return;
    setMaintAiLoading(true);
    setMaintAiError('');
    setMaintAiAppliedMsg('');
    try {
      const catalogForVehicle = getMaintenanceCatalogForVehicle({
        ...activeVehicle,
        name: specs.modelName || activeVehicle.name
      });
      const itemIds = catalogForVehicle.map((c) => c.id);

      const data = await fetchMaintenanceAdviceWithAI({
        vehicleName: specs.modelName || activeVehicle.name,
        vehicleType,
        modelYear: specs.modelYear,
        subtype: specs.subtype,
        oilGrade: specs.oilGrade,
        itemIds
      });
      setMaintAiPreview(data);
      setShowSpecsForm(false);
    } catch (err) {
      setMaintAiError(err.message || 'Không thể lấy gợi ý bảo dưỡng từ Gemini AI.');
    } finally {
      setMaintAiLoading(false);
    }
  };

  const handleRequestAiMaintenance = () => {
    if (!activeVehicle) return;
    // Nếu chưa có đời xe hoặc chưa xác nhận loại nhớt -> hỏi bổ sung trước khi gọi AI
    if (!activeExtraSpecs?.modelYear || !activeExtraSpecs?.modelName) {
      openSpecsForm();
      return;
    }
    runMaintenanceAi(activeExtraSpecs);
  };

  const handleSpecsSubmit = (e) => {
    e.preventDefault();
    const cleanName = specModelName.trim();
    const parsedYear = Number(specModelYear);
    if (cleanName.length < 2) {
      setMaintAiError('Vui lòng nhập tên dòng xe cụ thể (VD: Honda Winner V1).');
      return;
    }
    if (!Number.isFinite(parsedYear) || parsedYear < 1980 || parsedYear > 2027) {
      setMaintAiError('Vui lòng nhập đời xe hợp lệ (1980–2027) để AI gợi ý chính xác.');
      return;
    }

    const specs = {
      modelName: cleanName.slice(0, 80),
      modelYear: Math.round(parsedYear),
      subtype: specSubtype,
      oilGrade: specOilGrade
    };
    saveExtraSpecs(specs);
    runMaintenanceAi(specs);
  };

  const handleApplyAllAiIntervals = () => {
    if (!maintAiPreview?.items) return;
    const map = {};
    for (const entry of maintAiPreview.items) {
      map[entry.id] = entry.intervalKm;
    }
    applyAllCustomIntervals(map);
    setMaintAiPreview(null);
    setMaintAiAppliedMsg(`Đã áp dụng ${Object.keys(map).length} mốc bảo dưỡng từ Gemini AI.`);
  };

  const maintenanceList = useMemo(
    () => evaluateMaintenanceSchedule(activeVehicle, effectiveOdo, vehicleExpenses, activeCustomIntervals),
    [activeVehicle, effectiveOdo, vehicleExpenses, activeCustomIntervals]
  );

  const serviceLedger = useMemo(() => buildServiceLedger(vehicleExpenses), [vehicleExpenses]);

  const toggleLedgerGroup = (groupId) => {
    setExpandedLedgerGroups((prev) => ({
      ...prev,
      [groupId]: prev[groupId] === undefined ? false : !prev[groupId]
    }));
  };

  const handleBatchClassifyHistory = async () => {
    if (!activeVehicle) return;
    const serviceList = vehicleExpenses.filter(
      (e) => (e.category === 'Bảo dưỡng' || e.category === 'Sửa chữa') && e.notes && e.notes.trim().length >= 2
    );
    if (serviceList.length === 0) {
      setBatchAiMsg({ type: 'error', text: 'Chưa có bản ghi Bảo dưỡng / Sửa chữa nào có ghi chú để phân loại.' });
      return;
    }

    setBatchAiLoading(true);
    setBatchAiMsg(null);
    try {
      const res = await classifyExpensesBatchWithAI({
        vehicleName: activeVehicle.name,
        vehicleType,
        expenses: serviceList
      });

      const results = Array.isArray(res?.results) ? res.results : [];
      if (results.length === 0) {
        setBatchAiMsg({ type: 'error', text: 'AI không tìm thấy hạng mục mới để cập nhật.' });
        return;
      }

      const byId = new Map(serviceList.map((e) => [String(e.id), e]));
      let updatedCount = 0;

      await db.transaction('rw', db.expenses, async () => {
        for (const item of results) {
          const orig = byId.get(String(item.id));
          if (!orig) continue;
          const mergedMaint = Array.from(new Set([...(orig.maintenanceItems || []), ...(item.maintenanceItems || [])]));
          const mergedRepair = Array.from(new Set([...(orig.repairCategories || []), ...(item.repairCategories || [])]));
          const mergedCustom = Array.from(new Set([...(orig.customTags || []), ...(item.customTags || [])])).slice(0, 4);

          // Chỉ cập nhật tags phân loại + mốc updatedAt mới, TUYỆT ĐỐI KHÔNG động vào notes gốc
          await db.expenses.update(orig.id, {
            maintenanceItems: mergedMaint,
            repairCategories: mergedRepair,
            customTags: mergedCustom,
            updatedAt: new Date().toISOString()
          });
          updatedCount += 1;
        }
      });

      if (updatedCount > 0) {
        localStorage.setItem('google_drive_unsynced_changes', 'true');
        window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
      }

      setBatchAiMsg({
        type: 'success',
        text: `Đã phân loại & gắn thẻ cho ${updatedCount} bản ghi lịch sử (giữ nguyên 100% ghi chú gốc).`
      });
    } catch (err) {
      setBatchAiMsg({ type: 'error', text: err.message || 'Không thể phân loại lịch sử bằng AI lúc này.' });
    } finally {
      setBatchAiLoading(false);
    }
  };

  const maintenanceSummary = useMemo(() => {
    return maintenanceList.reduce(
      (acc, item) => {
        if (item.status === 'overdue') acc.overdue += 1;
        else if (item.status === 'due_soon') acc.dueSoon += 1;
        else if (item.status === 'ok') acc.ok += 1;
        return acc;
      },
      { overdue: 0, dueSoon: 0, ok: 0 }
    );
  }, [maintenanceList]);

  const handleAskAiTire = async (forceRefresh = false) => {
    if (!activeVehicle) return;
    setAiLoading(true);
    setAiError('');
    try {
      const data = await fetchTireAdviceWithAI({
        vehicleName: activeVehicle.name,
        vehicleType,
        loadId,
        usageId,
        forceRefresh
      });
      setAiAdvice(data);
      if (data.weightKg) {
        setCustomWeightKg(String(data.weightKg));
      }
    } catch (err) {
      setAiError(err.message || 'Không thể kết nối Gemini AI lúc này.');
    } finally {
      setAiLoading(false);
    }
  };

  const formatDateDisplay = (dateStr) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const activeAiCell = useMemo(() => {
    if (!aiAdvice) return null;
    return aiAdvice.matrix?.[loadId]?.[usageId] || null;
  }, [aiAdvice, loadId, usageId]);

  const displayedFrontBar = activeAiCell ? activeAiCell.frontBar : (aiAdvice?.frontBar ?? tireResult.frontBar);
  const displayedRearBar = activeAiCell ? activeAiCell.rearBar : (aiAdvice?.rearBar ?? tireResult.rearBar);
  const displayedFrontPsi = activeAiCell ? activeAiCell.frontPsi : (aiAdvice?.frontPsi ?? tireResult.frontPsi);
  const displayedRearPsi = activeAiCell ? activeAiCell.rearPsi : (aiAdvice?.rearPsi ?? tireResult.rearPsi);

  return (
    <div className="space-y-5 max-w-lg mx-auto pb-24 animate-fade-in">
      {/* Header giới thiệu xe đang áp dụng */}
      <div className="surface-card rounded-3xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-sky-400/15 border border-sky-400/25 flex items-center justify-center flex-shrink-0">
            {vehicleType === 'Car' ? (
              <Car className="w-5 h-5 text-sky-400" />
            ) : (
              <Bike className="w-5 h-5 text-brand-400" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-100 truncate">
              Tiện ích cho {activeVehicle?.name || 'xe của bạn'}
            </h2>
            <p className="text-xs text-slate-400 num-tabular">
              {vehicleType === 'Car' ? 'Ô tô' : 'Xe máy'} • ODO hiện tại:{' '}
              <span className="text-slate-200 font-semibold">
                {effectiveOdo > 0 ? `${effectiveOdo.toLocaleString('vi-VN')} km` : 'Chưa có'}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Bộ chuyển 2 công cụ: Áp suất lốp & Bảo dưỡng */}
      <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-card border border-slate-800 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('tire')}
          className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
            subTab === 'tire'
              ? 'bg-sky-400/15 text-sky-300 border border-sky-400/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Gauge className="w-4 h-4" />
          <span>Áp suất lốp</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('maintenance')}
          className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition relative ${
            subTab === 'maintenance'
              ? 'bg-brand-400/15 text-brand-300 border border-brand-400/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Mốc bảo dưỡng</span>
          {(maintenanceSummary.overdue > 0 || maintenanceSummary.dueSoon > 0) && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold num-tabular ${
                maintenanceSummary.overdue > 0
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {maintenanceSummary.overdue + maintenanceSummary.dueSoon}
            </span>
          )}
        </button>
      </div>

      {/* ================================================= */}
      {/* TAB CON 1: GỢI Ý ÁP SUẤT LỐP TRƯỚC / SAU          */}
      {/* ================================================= */}
      {subTab === 'tire' && (
        <div className="space-y-4 animate-fade-in">
          {/* Kết quả áp suất lốp trước / sau */}
          <div className="surface-card rounded-3xl p-5 border-sky-400/20 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="w-5 h-5 text-sky-400" />
                <h3 className="text-sm font-bold text-slate-100">Áp suất khuyến nghị</h3>
                {aiAdvice && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-400/15 text-brand-300 border border-brand-400/30">
                    <Sparkles className="w-3 h-3" />
                    Gemini AI
                  </span>
                )}
              </div>

              {/* Đổi đơn vị kg/cm² <-> PSI */}
              <div className="inline-flex bg-surface-input border border-slate-800 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => setUnit('bar')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    unit === 'bar' ? 'bg-sky-400 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  kg/cm²
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('psi')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    unit === 'psi' ? 'bg-sky-400 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PSI
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Lốp trước */}
              <div className="bg-surface-input border border-slate-800 rounded-2xl p-4 text-center">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Lốp trước</p>
                <p className="text-3xl font-extrabold text-sky-300 mt-1.5 num-tabular">
                  {unit === 'bar' ? displayedFrontBar.toFixed(2) : displayedFrontPsi}
                </p>
                <p className="text-xs text-slate-400 mt-1 num-tabular">
                  {unit === 'bar'
                    ? `kg/cm² (${displayedFrontPsi} PSI)`
                    : `PSI (${displayedFrontBar.toFixed(2)} kg/cm²)`}
                </p>
              </div>

              {/* Lốp sau */}
              <div className="bg-surface-input border border-slate-800 rounded-2xl p-4 text-center">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Lốp sau</p>
                <p className="text-3xl font-extrabold text-brand-400 mt-1.5 num-tabular">
                  {unit === 'bar' ? displayedRearBar.toFixed(2) : displayedRearPsi}
                </p>
                <p className="text-xs text-slate-400 mt-1 num-tabular">
                  {unit === 'bar'
                    ? `kg/cm² (${displayedRearPsi} PSI)`
                    : `PSI (${displayedRearBar.toFixed(2)} kg/cm²)`}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 bg-slate-900/70 border border-slate-800/80 rounded-xl p-3 leading-relaxed flex items-start gap-2">
              <Info className="w-4 h-4 text-sky-400 flex-shrink-0 mt-0.5" />
              <span>{aiAdvice?.tip || tireResult.usageNote}</span>
            </p>

            {/* Nút hỏi Gemini AI cho đúng mẫu xe */}
            {isAiAssistantAvailable() && activeVehicle && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAskAiTire(false)}
                    disabled={aiLoading}
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-surface-elevated hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-100 flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-brand-400" />
                        <span>Đang tra cứu Gemini AI...</span>
                      </>
                    ) : aiAdvice ? (
                      <>
                        <Check className="w-4 h-4 text-brand-400" />
                        <span>Đã lưu cache đầy đủ cho “{activeVehicle.name}”</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-brand-400" />
                        <span>Tra cứu sâu theo xe “{activeVehicle.name}”</span>
                      </>
                    )}
                  </button>
                  {aiAdvice && (
                    <button
                      type="button"
                      onClick={() => handleAskAiTire(true)}
                      disabled={aiLoading}
                      className="btn-icon bg-surface-input border border-slate-800"
                      title="Hỏi lại Gemini AI (làm mới cache)"
                      aria-label="Hỏi lại Gemini AI"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {aiError && (
                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                    {aiError}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Tùy chọn thông số: Trọng lượng / Phân khúc, Số người, Nhu cầu */}
          <div className="surface-card rounded-3xl p-5 space-y-4">
            {/* Phân khúc & Trọng lượng xe */}
            <div className="space-y-2">
              <label className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-sky-400" />
                <span>Phân khúc & Trọng lượng xe</span>
              </label>
              <select
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                className="glass-input w-full text-sm"
              >
                {profilesForType.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900">
                    {p.label} ({p.weightRange})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={vehicleType === 'Car' ? 700 : 70}
                  max={vehicleType === 'Car' ? 3500 : 350}
                  placeholder={`Trọng lượng không tải thực tế (mặc định ~${tireResult.profile.defaultWeightKg} kg)`}
                  value={customWeightKg}
                  onChange={(e) => setCustomWeightKg(e.target.value)}
                  className="glass-input w-full text-sm"
                />
                <span className="text-xs font-semibold text-slate-400 flex-shrink-0">kg</span>
              </div>
            </div>

            {/* Số người ngồi / Tải trọng */}
            <div className="space-y-2">
              <label className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-brand-400" />
                <span>Số người ngồi / Tải trọng</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(LOAD_OPTIONS[vehicleType] || LOAD_OPTIONS.Motorcycle).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLoadId(opt.id)}
                    className={`min-h-[52px] px-2 py-2 rounded-xl border text-center transition active:scale-[0.98] ${
                      loadId === opt.id
                        ? 'bg-brand-400/15 border-brand-400/40 text-brand-300'
                        : 'bg-surface-input border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-bold leading-tight">{opt.label}</span>
                    <span className="block text-[10px] text-slate-400 mt-0.5">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Nhu cầu di chuyển */}
            <div className="space-y-2">
              <label className="text-xs text-slate-400 font-semibold flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-amber-400" />
                <span>Nhu cầu vận hành</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {USAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUsageId(opt.id)}
                    className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-bold transition active:scale-[0.98] ${
                      usageId === opt.id
                        ? 'bg-sky-400/15 border-sky-400/40 text-sky-300'
                        : 'bg-surface-input border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-slate-800/80">
              Lưu ý: Nên bơm khi lốp nguội (chạy dưới 2 km) và kiểm tra mỗi 2–4 tuần. Luôn ưu tiên thông số trên tem nhà sản xuất dán ở khung cửa lái (ô tô) hoặc chắn xích/cốp xe (xe máy).
            </p>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* TAB CON 2: GỢI Ý MỐC BẢO DƯỠNG & SỔ TỔNG HỢP      */}
      {/* ================================================= */}
      {subTab === 'maintenance' && (
        <div className="space-y-4 animate-fade-in">
          {/* Chuyển đổi nhanh: Nhắc mốc ODO <-> Sổ tổng hợp Bảo dưỡng & Sửa chữa */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-surface-input border border-slate-800 rounded-2xl">
            <button
              type="button"
              onClick={() => setMaintenanceViewMode('schedule')}
              className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                maintenanceViewMode === 'schedule'
                  ? 'bg-brand-400/15 text-brand-300 border border-brand-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Nhắc mốc ODO</span>
            </button>
            <button
              type="button"
              onClick={() => setMaintenanceViewMode('ledger')}
              className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                maintenanceViewMode === 'ledger'
                  ? 'bg-sky-400/15 text-sky-300 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Sổ tổng hợp ({serviceLedger.totalRecords})</span>
            </button>
          </div>

          {maintenanceViewMode === 'ledger' ? (
            /* CHẾ ĐỘ 2: SỔ TỔNG HỢP 100% BẢO DƯỠNG & SỬA CHỮA THEO NHÓM */
            <div className="space-y-4 animate-fade-in">
              <div className="surface-card rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-400 font-semibold">Tổng hợp Bảo dưỡng & Sửa chữa</p>
                    <p className="text-xl font-extrabold text-sky-300 num-tabular mt-0.5">
                      {serviceLedger.totalAmount.toLocaleString('vi-VN')} đ
                    </p>
                    <p className="text-[11px] text-slate-400 num-tabular">
                      {serviceLedger.totalRecords} lần thực hiện • {serviceLedger.groups.length} nhóm hạng mục
                    </p>
                  </div>
                </div>

                {isAiAssistantAvailable() && activeVehicle && serviceLedger.totalRecords > 0 && (
                  <button
                    type="button"
                    onClick={handleBatchClassifyHistory}
                    disabled={batchAiLoading}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-brand-400/15 hover:bg-brand-400/25 border border-brand-400/35 text-brand-300 text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {batchAiLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang phân loại lịch sử bằng AI...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Phân loại lịch sử cũ bằng AI (1 lần)</span>
                      </>
                    )}
                  </button>
                )}

                {batchAiMsg && (
                  <p
                    className={`text-xs px-3 py-2 rounded-xl border ${
                      batchAiMsg.type === 'success'
                        ? 'bg-brand-400/10 border-brand-400/25 text-brand-300'
                        : 'bg-amber-500/10 border-amber-400/25 text-amber-300'
                    }`}
                  >
                    {batchAiMsg.text}
                  </p>
                )}
              </div>

              {serviceLedger.groups.length === 0 ? (
                <div className="surface-card rounded-3xl p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-300">Chưa có lịch sử Bảo dưỡng hoặc Sửa chữa</p>
                  <p className="text-xs text-slate-400">
                    Mọi khoản chi phí thuộc danh mục Bảo dưỡng hoặc Sửa chữa sẽ tự động tổng hợp theo nhóm tại đây.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {serviceLedger.groups.map((group) => {
                    const isOpen = expandedLedgerGroups[group.id] !== false;
                    return (
                      <div key={group.id} className="surface-card rounded-2xl border border-slate-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleLedgerGroup(group.id)}
                          className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition"
                        >
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-slate-100">{group.label}</h4>
                            <p className="text-[11px] text-slate-400 mt-0.5 num-tabular">
                              {group.records.length} lần • {group.totalAmount.toLocaleString('vi-VN')} đ
                              {group.lastOdo ? ` • Gần nhất: ${group.lastOdo.toLocaleString('vi-VN')} km` : ''}
                            </p>
                          </div>
                          <span className="p-1.5 rounded-lg bg-surface-input text-slate-400 flex-shrink-0">
                            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="px-4 pb-4 space-y-2.5 border-t border-slate-800/80 pt-3">
                            {group.records.map((rec) => (
                              <div
                                key={`${group.id}_${rec.id}`}
                                className="bg-surface-input border border-slate-800/90 rounded-xl p-3 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs num-tabular">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                        rec.category === 'Sửa chữa'
                                          ? 'bg-rose-400/15 text-rose-300 border-rose-400/25'
                                          : 'bg-brand-400/15 text-brand-300 border-brand-400/25'
                                      }`}
                                    >
                                      {rec.category}
                                    </span>
                                    <span className="text-slate-300 font-semibold">{formatDateDisplay(rec.date)}</span>
                                    {rec.odometer && (
                                      <span className="text-slate-400">• {Number(rec.odometer).toLocaleString('vi-VN')} km</span>
                                    )}
                                  </div>
                                  <span className="font-bold text-slate-100 flex-shrink-0">
                                    {Number(rec.amount || 0).toLocaleString('vi-VN')} đ
                                  </span>
                                </div>

                                {(rec.resolvedMaintenanceItems.length > 0 ||
                                  rec.resolvedRepairCategories.length > 0 ||
                                  rec.resolvedCustomTags.length > 0) && (
                                  <div className="flex flex-wrap gap-1">
                                    {rec.resolvedMaintenanceItems.map((mId) => {
                                      const found = MAINTENANCE_CATALOG.find((c) => c.id === mId);
                                      if (!found) return null;
                                      return (
                                        <span
                                          key={`lm_${mId}`}
                                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-400/10 text-brand-300 border border-brand-400/20"
                                        >
                                          {found.shortLabel}
                                        </span>
                                      );
                                    })}
                                    {rec.resolvedRepairCategories.map((rId) => {
                                      const found = REPAIR_CATALOG.find((c) => c.id === rId);
                                      if (!found) return null;
                                      return (
                                        <span
                                          key={`lr_${rId}`}
                                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-400/10 text-sky-300 border border-sky-400/20"
                                        >
                                          {found.shortLabel}
                                        </span>
                                      );
                                    })}
                                    {rec.resolvedCustomTags.map((tag) => (
                                      <span
                                        key={`lc_${tag}`}
                                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300 border border-amber-400/20"
                                      >
                                        {tag}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {rec.notes && (
                                  <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed bg-slate-900/60 rounded-lg p-2">
                                    {rec.notes}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* CHẾ ĐỘ 1: NHẮC MỐC BẢO DƯỠNG ĐỊNH KỲ THEO ODO */
            <div className="space-y-4">
              {/* Khối ODO hiện tại & tổng quan trạng thái */}
              <div className="surface-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400 font-semibold">ODO đối chiếu hiện tại</p>
                <p className="text-2xl font-extrabold text-brand-400 num-tabular mt-0.5">
                  {effectiveOdo > 0 ? `${effectiveOdo.toLocaleString('vi-VN')} km` : 'Chưa có ODO'}
                </p>
              </div>
              <div className="w-40">
                <input
                  type="number"
                  placeholder="Nhập ODO tạm..."
                  value={overrideOdo}
                  onChange={(e) => setOverrideOdo(e.target.value)}
                  className="glass-input w-full text-xs !min-h-[40px] !py-1.5 num-tabular"
                  aria-label="Nhập ODO tạm để kiểm tra bảo dưỡng"
                />
              </div>
            </div>

            {/* Thống kê 3 nhóm trạng thái */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-rose-500/10 border border-rose-400/25 rounded-2xl p-2.5 text-center">
                <p className="text-lg font-extrabold text-rose-300 num-tabular">{maintenanceSummary.overdue}</p>
                <p className="text-[11px] font-semibold text-rose-200/80">Quá hạn</p>
              </div>
              <div className="bg-amber-500/10 border border-amber-400/25 rounded-2xl p-2.5 text-center">
                <p className="text-lg font-extrabold text-amber-300 num-tabular">{maintenanceSummary.dueSoon}</p>
                <p className="text-[11px] font-semibold text-amber-200/80">Sắp đến</p>
              </div>
              <div className="bg-brand-400/10 border border-brand-400/25 rounded-2xl p-2.5 text-center">
                <p className="text-lg font-extrabold text-brand-300 num-tabular">{maintenanceSummary.ok}</p>
                <p className="text-[11px] font-semibold text-brand-200/80">Ổn định</p>
              </div>
            </div>
          </div>

          {/* Gợi ý trọn bộ mốc bảo dưỡng theo dòng & đời xe từ Gemini AI */}
          {isAiAssistantAvailable() && activeVehicle && (
            <div className="surface-card rounded-3xl p-4 space-y-3 border-brand-400/20">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-brand-400 flex-shrink-0" />
                    <span>Gợi ý mốc chuẩn theo dòng & đời xe</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {activeExtraSpecs?.modelYear
                      ? `${activeExtraSpecs.modelName} (${activeExtraSpecs.modelYear}) • ${
                          activeExtraSpecs.oilGrade === 'synthetic' ? 'Nhớt tổng hợp' : 'Nhớt thường/hãng'
                        }`
                      : 'Chưa có đời xe & loại nhớt — bấm để bổ sung & lấy gợi ý 1 chạm'}
                  </p>
                </div>
                {activeExtraSpecs?.modelYear && (
                  <button
                    type="button"
                    onClick={openSpecsForm}
                    className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 px-2 py-1 rounded-lg hover:bg-slate-800 flex-shrink-0 transition"
                  >
                    Sửa info
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRequestAiMaintenance}
                  disabled={maintAiLoading}
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-brand-400/15 hover:bg-brand-400/25 border border-brand-400/35 text-brand-300 text-xs font-bold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
                >
                  {maintAiLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang phân tích mốc bảo dưỡng...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Gợi ý mốc từ AI</span>
                    </>
                  )}
                </button>

                {Object.keys(activeCustomIntervals).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      applyAllCustomIntervals(null);
                      setMaintAiAppliedMsg('');
                    }}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-surface-elevated hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-300 transition"
                    title="Đặt lại toàn bộ chu kỳ về mặc định"
                  >
                    Đặt lại
                  </button>
                )}
              </div>

              {/* Form hỏi bổ sung thông tin xe nếu còn thiếu */}
              {showSpecsForm && (
                <form
                  onSubmit={handleSpecsSubmit}
                  className="bg-surface-input border border-slate-700 rounded-2xl p-3.5 space-y-3 animate-fade-in"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">Bổ sung thông tin xe</span>
                    <button
                      type="button"
                      onClick={() => setShowSpecsForm(false)}
                      className="p-1 text-slate-400 hover:text-slate-200"
                      aria-label="Đóng form thông tin xe"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="text-[11px] text-slate-400 block mb-1">Dòng xe chi tiết *</label>
                      <input
                        type="text"
                        value={specModelName}
                        onChange={(e) => setSpecModelName(e.target.value)}
                        placeholder="VD: Honda Winner V1"
                        maxLength={80}
                        className="glass-input w-full text-xs !min-h-[40px] !py-1.5"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Đời xe *</label>
                      <input
                        type="number"
                        min={1980}
                        max={2027}
                        value={specModelYear}
                        onChange={(e) => setSpecModelYear(e.target.value)}
                        placeholder="2017"
                        className="glass-input w-full text-xs !min-h-[40px] !py-1.5 num-tabular"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Phân loại xe</label>
                      <select
                        value={specSubtype}
                        onChange={(e) => setSpecSubtype(e.target.value)}
                        className="glass-input w-full text-xs !min-h-[40px] !py-1.5"
                      >
                        {(SUBTYPE_OPTIONS[vehicleType] || SUBTYPE_OPTIONS.Motorcycle).map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-slate-900">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">Loại nhớt đang dùng</label>
                      <select
                        value={specOilGrade}
                        onChange={(e) => setSpecOilGrade(e.target.value)}
                        className="glass-input w-full text-xs !min-h-[40px] !py-1.5"
                      >
                        {OIL_GRADE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-slate-900">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={maintAiLoading}
                    className="w-full min-h-[40px] rounded-xl bg-brand-400 hover:bg-brand-300 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Lưu & Lấy gợi ý Gemini AI</span>
                  </button>
                </form>
              )}

              {maintAiError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                  {maintAiError}
                </p>
              )}

              {maintAiAppliedMsg && (
                <p className="text-xs text-brand-300 bg-brand-400/10 border border-brand-400/25 rounded-xl px-3 py-2 flex items-center gap-1.5">
                  <Check className="w-4 h-4 flex-shrink-0" />
                  <span>{maintAiAppliedMsg}</span>
                </p>
              )}

              {/* Bảng xem trước kết quả AI + Nút Áp dụng 1 chạm */}
              {maintAiPreview && (
                <div className="bg-surface-input border border-brand-400/35 rounded-2xl p-3.5 space-y-3 animate-fade-in">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-200 leading-relaxed">{maintAiPreview.summary}</p>
                    <button
                      type="button"
                      onClick={() => setMaintAiPreview(null)}
                      className="p-1 text-slate-400 hover:text-slate-200 flex-shrink-0"
                      aria-label="Đóng xem trước AI"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                    {maintAiPreview.items.map((aiItem) => {
                      const matched = maintenanceList.find((m) => m.id === aiItem.id);
                      if (!matched) return null;
                      const changed = matched.intervalKm !== aiItem.intervalKm;
                      return (
                        <div
                          key={aiItem.id}
                          className="flex items-center justify-between gap-2 text-xs bg-slate-900/70 rounded-xl px-2.5 py-2 border border-slate-800"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-100 truncate">{matched.shortLabel}</p>
                            {aiItem.reason && (
                              <p className="text-[10px] text-slate-400 truncate">{aiItem.reason}</p>
                            )}
                          </div>
                          <div className="text-right flex-shrink-0 num-tabular">
                            {changed && (
                              <span className="text-[10px] text-slate-500 line-through mr-1.5">
                                {matched.intervalKm.toLocaleString('vi-VN')}
                              </span>
                            )}
                            <span className="font-bold text-brand-300">
                              {aiItem.intervalKm.toLocaleString('vi-VN')} km
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyAllAiIntervals}
                    className="w-full min-h-[42px] rounded-xl bg-brand-400 hover:bg-brand-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                  >
                    <Check className="w-4 h-4" />
                    <span>Áp dụng tất cả (1 chạm)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Danh sách từng hạng mục bảo dưỡng */}
          <div className="space-y-3">
            {maintenanceList.map((item) => {
              const isOverdue = item.status === 'overdue';
              const isDueSoon = item.status === 'due_soon';
              const isOk = item.status === 'ok';

              const badgeStyle = isOverdue
                ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                : isDueSoon
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                : isOk
                ? 'bg-brand-400/15 text-brand-300 border-brand-400/30'
                : 'bg-slate-800 text-slate-300 border-slate-700';

              const barColor = isOverdue
                ? 'bg-rose-400'
                : isDueSoon
                ? 'bg-amber-400'
                : isOk
                ? 'bg-brand-400'
                : 'bg-slate-500';

              return (
                <div
                  key={item.id}
                  className="surface-card rounded-2xl p-4 space-y-3 border border-slate-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-100">{item.label}</h4>
                      <div className="flex items-center flex-wrap gap-2 mt-0.5">
                        <p className="text-[11px] text-slate-400 num-tabular">
                          Chu kỳ:{' '}
                          <span className="text-slate-200 font-semibold">
                            {item.intervalKm.toLocaleString('vi-VN')} km
                          </span>
                          {item.isCustomInterval && (
                            <span className="ml-1.5 text-[10px] font-bold text-sky-300 bg-sky-400/15 px-1.5 py-0.5 rounded-md">
                              Tùy chỉnh
                            </span>
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingIntervalId === item.id) {
                              setEditingIntervalId(null);
                            } else {
                              setEditingIntervalId(item.id);
                              setIntervalDraft(item.intervalKm.toString());
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-brand-300 px-1.5 py-0.5 rounded-md hover:bg-slate-800 transition"
                          title="Tùy chỉnh chu kỳ theo loại nhớt / phụ tùng đang dùng"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Chỉnh</span>
                        </button>
                      </div>
                    </div>

                    <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border flex-shrink-0 ${badgeStyle}`}>
                      {isOverdue && <AlertTriangle className="w-3.5 h-3.5" />}
                      {isDueSoon && <Clock className="w-3.5 h-3.5" />}
                      {isOk && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {isOverdue
                        ? 'Quá hạn'
                        : isDueSoon
                        ? 'Sắp đến'
                        : isOk
                        ? 'Ổn định'
                        : 'Chưa ghi nhận'}
                    </span>
                  </div>

                  {/* Khung chỉnh chu kỳ inline theo loại nhớt / phụ tùng thực tế */}
                  {editingIntervalId === item.id && (
                    <div className="bg-surface-input border border-brand-400/30 rounded-xl p-3 space-y-2.5 animate-fade-in">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={500}
                          max={200000}
                          step={500}
                          value={intervalDraft}
                          onChange={(e) => setIntervalDraft(e.target.value)}
                          className="glass-input !min-h-[38px] !py-1.5 text-xs flex-1 num-tabular"
                          placeholder="Số km chu kỳ"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(intervalDraft);
                            if (Number.isFinite(val) && val >= 500 && val <= 200000) {
                              updateCustomInterval(item.id, Math.round(val));
                              setEditingIntervalId(null);
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-brand-400 hover:bg-brand-300 text-slate-950 text-xs font-bold transition"
                        >
                          Lưu
                        </button>
                        {item.isCustomInterval && (
                          <button
                            type="button"
                            onClick={() => {
                              updateCustomInterval(item.id, null);
                              setEditingIntervalId(null);
                            }}
                            className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                          >
                            Mặc định
                          </button>
                        )}
                      </div>
                      {item.presets && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.presets.map((presetKm) => (
                            <button
                              key={presetKm}
                              type="button"
                              onClick={() => {
                                updateCustomInterval(item.id, presetKm);
                                setEditingIntervalId(null);
                              }}
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border num-tabular transition ${
                                item.intervalKm === presetKm
                                  ? 'bg-brand-400/20 border-brand-400/40 text-brand-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              {presetKm.toLocaleString('vi-VN')} km
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Thanh tiến độ */}
                  <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.max(4, item.progressPercent)}%` }}
                    />
                  </div>

                  {/* Chi tiết lần gần nhất & mốc tiếp theo */}
                  <div className="grid grid-cols-2 gap-2 text-xs bg-surface-input rounded-xl p-2.5 border border-slate-800/80 num-tabular">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Lần gần nhất</span>
                      {item.lastOdo ? (
                        <span className="font-semibold text-slate-200">
                          {item.lastOdo.toLocaleString('vi-VN')} km
                          {item.lastDate ? ` (${formatDateDisplay(item.lastDate)})` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-500">Chưa có lịch sử</span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Mốc tiếp theo</span>
                      <span className={`font-bold ${isOverdue ? 'text-rose-300' : isDueSoon ? 'text-amber-300' : 'text-slate-100'}`}>
                        {item.nextOdo.toLocaleString('vi-VN')} km
                      </span>
                      {item.remainingKm !== null && (
                        <span className={`block text-[10px] ${isOverdue ? 'text-rose-400' : 'text-slate-400'}`}>
                          {item.remainingKm <= 0
                            ? `Vượt ${Math.abs(item.remainingKm).toLocaleString('vi-VN')} km`
                            : `Còn ${item.remainingKm.toLocaleString('vi-VN')} km`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <p className="text-[11px] text-slate-400 leading-snug flex-1">{item.tip}</p>
                    {onLogMaintenance && (
                      <button
                        type="button"
                        onClick={() =>
                          onLogMaintenance({
                            category: 'Bảo dưỡng',
                            odometer: effectiveOdo > 0 ? effectiveOdo.toString() : '',
                            notes: item.label,
                            maintenanceItems: [item.id]
                          })
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-brand-400/15 hover:bg-brand-400/25 border border-brand-400/30 text-brand-300 text-xs font-bold inline-flex items-center gap-1.5 flex-shrink-0 transition active:scale-95"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Ghi nhận</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
