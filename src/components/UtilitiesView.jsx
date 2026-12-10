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
  SlidersHorizontal
} from 'lucide-react';
import {
  TIRE_PROFILES,
  LOAD_OPTIONS,
  USAGE_OPTIONS,
  detectVehicleProfile,
  calculateTirePressure,
  evaluateMaintenanceSchedule
} from '../data/vehicleUtilities';
import { fetchTireAdviceWithAI, isAiAssistantAvailable } from '../services/aiAssistant';

export default function UtilitiesView({ currentVehicleId, onLogMaintenance }) {
  const vehicles = useLiveQuery(() => db.vehicles.toArray());
  const refuelings = useLiveQuery(() => db.refuelings.toArray());
  const expenses = useLiveQuery(() => db.expenses.toArray());

  const [subTab, setSubTab] = useState('tire'); // 'tire' | 'maintenance'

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

  // Tự động đồng bộ phân khúc & tải trọng khi đổi xe
  useEffect(() => {
    setProfileId(detected.profileId);
    setLoadId(vehicleType === 'Car' ? 'standard' : 'solo');
    setCustomWeightKg('');
    setAiAdvice(null);
    setAiError('');
    setOverrideOdo('');
    setEditingIntervalId(null);
    setIntervalDraft('');
  }, [activeVehicle?.id, detected.profileId, vehicleType]);

  // Xóa kết quả AI cũ khi đổi thông số tải/nhu cầu/trọng lượng
  useEffect(() => {
    setAiAdvice(null);
    setAiError('');
  }, [profileId, loadId, usageId, customWeightKg]);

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
      } catch {
        // Bỏ qua nếu bộ nhớ đầy
      }
      return next;
    });
  };

  const maintenanceList = useMemo(
    () => evaluateMaintenanceSchedule(activeVehicle, effectiveOdo, vehicleExpenses, activeCustomIntervals),
    [activeVehicle, effectiveOdo, vehicleExpenses, activeCustomIntervals]
  );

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

  const handleAskAiTire = async () => {
    if (!activeVehicle) return;
    setAiLoading(true);
    setAiError('');
    try {
      const weightToSend = customWeightKg
        ? Number(customWeightKg)
        : tireResult.profile?.defaultWeightKg || null;

      const data = await fetchTireAdviceWithAI({
        vehicleName: activeVehicle.name,
        vehicleType,
        weightKg: weightToSend,
        loadId,
        usageId
      });
      setAiAdvice(data);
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

  const displayedFrontBar = aiAdvice ? aiAdvice.frontBar : tireResult.frontBar;
  const displayedRearBar = aiAdvice ? aiAdvice.rearBar : tireResult.rearBar;
  const displayedFrontPsi = aiAdvice ? aiAdvice.frontPsi : tireResult.frontPsi;
  const displayedRearPsi = aiAdvice ? aiAdvice.rearPsi : tireResult.rearPsi;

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
                    onClick={handleAskAiTire}
                    disabled={aiLoading}
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-surface-elevated hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-100 flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-brand-400" />
                        <span>Đang tra cứu Gemini AI...</span>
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
                      onClick={() => setAiAdvice(null)}
                      className="btn-icon bg-surface-input border border-slate-800"
                      title="Quay lại bảng chuẩn offline"
                      aria-label="Quay lại bảng chuẩn offline"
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
      {/* TAB CON 2: GỢI Ý MỐC BẢO DƯỠNG THEO ODO           */}
      {/* ================================================= */}
      {subTab === 'maintenance' && (
        <div className="space-y-4 animate-fade-in">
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
  );
}
