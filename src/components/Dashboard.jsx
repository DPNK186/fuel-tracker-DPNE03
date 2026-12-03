import React, { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Fuel, Coins, Compass, TrendingUp, BarChart3, Car, Bike, Plus, Sparkles } from 'lucide-react';

export default function Dashboard({ currentVehicleId, onQuickAction, onOpenVehicleManager }) {
  const refuelings = useLiveQuery(() => db.refuelings.orderBy('odometer').toArray());
  const expenses = useLiveQuery(() => db.expenses.orderBy('date').toArray());
  const vehicles = useLiveQuery(() => db.vehicles.toArray());

  // Lọc dữ liệu đổ xăng và chi phí theo phương tiện hiện hành được chọn
  const activeRefuelings = useMemo(() => {
    if (!refuelings || !currentVehicleId) return [];
    return refuelings.filter(r => r.vehicleId === parseInt(currentVehicleId));
  }, [refuelings, currentVehicleId]);

  const activeExpenses = useMemo(() => {
    if (!expenses || !currentVehicleId) return [];
    return expenses.filter(e => e.vehicleId === parseInt(currentVehicleId));
  }, [expenses, currentVehicleId]);

  // Xác định phương tiện hiện hành
  const activeVehicle = useMemo(() => {
    if (!vehicles || !currentVehicleId) return null;
    return vehicles.find(v => v.id.toString() === currentVehicleId) || vehicles[0];
  }, [vehicles, currentVehicleId]);

  // 1. Tính toán hiệu suất tiêu thụ nhiên liệu (km/L) cho từng điểm đổ đầy bình của xe hiện hành
  const efficiencyPoints = useMemo(() => {
    if (activeRefuelings.length < 2) return [];

    const points = [];
    let accumulatedLiters = 0;
    let lastFullRefueling = null;

    const sorted = [...activeRefuelings].sort((a, b) => a.odometer - b.odometer);

    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      const isFull = item.fullTank !== false;

      if (isFull) {
        if (lastFullRefueling !== null) {
          const distance = item.odometer - lastFullRefueling.odometer;
          const totalLiters = accumulatedLiters + item.liters;

          if (distance > 0 && totalLiters > 0) {
            const kmPerLiter = distance / totalLiters;
            points.push({
              id: item.id,
              date: item.date,
              odometer: item.odometer,
              kmPerLiter: parseFloat(kmPerLiter.toFixed(2)),
              distance,
              liters: totalLiters
            });
          }
          accumulatedLiters = 0;
        }
        lastFullRefueling = item;
      } else {
        accumulatedLiters += item.liters;
      }
    }

    return points;
  }, [activeRefuelings]);

  // 2. Tính toán các thống kê tổng quan của xe hiện hành
  const stats = useMemo(() => {
    if (activeRefuelings.length === 0 && activeExpenses.length === 0) return {
      totalFuelCost: 0,
      totalExpenseCost: 0,
      totalCost: 0,
      totalLiters: 0,
      distance: 0,
      avgEfficiency: 0
    };

    const totalFuelCost = activeRefuelings.reduce((sum, item) => sum + item.totalCost, 0);
    const totalExpenseCost = activeExpenses.reduce((sum, item) => sum + item.amount, 0);
    const totalCost = totalFuelCost + totalExpenseCost;
    const totalLiters = activeRefuelings.reduce((sum, item) => sum + item.liters, 0);

    let avgEfficiency = 0;
    let totalDistanceForEfficiency = 0;

    const sortedRefuelings = [...activeRefuelings].sort((a, b) => a.odometer - b.odometer);
    const fullRefuelings = sortedRefuelings.filter(r => r.fullTank !== false);

    if (fullRefuelings.length >= 2) {
      const firstFull = fullRefuelings[0];
      const lastFull = fullRefuelings[fullRefuelings.length - 1];
      
      const distance = lastFull.odometer - firstFull.odometer;
      totalDistanceForEfficiency = distance;

      if (distance > 0) {
        const firstFullIndex = sortedRefuelings.findIndex(r => r.id === firstFull.id);
        const lastFullIndex = sortedRefuelings.findIndex(r => r.id === lastFull.id);
        
        const litersConsumed = sortedRefuelings
          .slice(firstFullIndex + 1, lastFullIndex + 1)
          .reduce((sum, item) => sum + item.liters, 0);

        if (litersConsumed > 0) {
          avgEfficiency = distance / litersConsumed;
        }
      }
    }

    return {
      totalFuelCost,
      totalExpenseCost,
      totalCost,
      totalLiters,
      distance: totalDistanceForEfficiency,
      avgEfficiency: avgEfficiency ? parseFloat(avgEfficiency.toFixed(2)) : 0
    };
  }, [activeRefuelings, activeExpenses]);

  // 3. Chuẩn bị dữ liệu vẽ biểu đồ hiệu suất (km/L)
  const chartData = useMemo(() => {
    if (efficiencyPoints.length < 1) return [];

    const recent = efficiencyPoints.slice(-7);
    const efficiencies = recent.map(p => p.kmPerLiter);
    
    const minEff = Math.min(...efficiencies) * 0.9;
    const maxEff = Math.max(...efficiencies) * 1.1;
    const effRange = (maxEff - minEff) || 1;

    const width = 500;
    const height = 150;
    const padding = 30;

    const points = recent.map((item, index) => {
      const x = padding + (index * (width - padding * 2)) / (recent.length === 1 ? 1 : recent.length - 1);
      const y = height - padding - ((item.kmPerLiter - minEff) * (height - padding * 2)) / effRange;
      return { x, y, value: item.kmPerLiter, date: item.date.slice(5) };
    });

    let pathD = '';
    if (points.length > 0) {
      if (points.length === 1) {
        pathD = `M ${points[0].x - 20} ${points[0].y} L ${points[0].x + 20} ${points[0].y}`;
      } else {
        pathD = `M ${points[0].x} ${points[0].y} ` + points.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
      }
    }

    let areaD = '';
    if (points.length > 0) {
      if (points.length === 1) {
        areaD = `M ${points[0].x - 20} ${points[0].y} L ${points[0].x + 20} ${points[0].y} L ${points[0].x + 20} ${height - padding} L ${points[0].x - 20} ${height - padding} Z`;
      } else {
        areaD = `${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
      }
    }

    return { points, pathD, areaD, width, height, padding };
  }, [efficiencyPoints]);

  const isNoVehicles = !vehicles || vehicles.length === 0;

  // Kiểm tra xem ứng dụng chỉ có đúng xe mẫu mặc định ban đầu
  const isOnlySampleVehicle = useMemo(() => {
    if (!vehicles || vehicles.length !== 1) return false;
    return vehicles[0].plateNumber === '29A-123.45';
  }, [vehicles]);

  if (isNoVehicles) {
    return (
      <div className="space-y-5 max-w-lg mx-auto pb-24">
        <div className="surface-card rounded-3xl p-8 text-center space-y-5 animate-fade-in border-dashed border-slate-700">
          <div className="bg-surface-elevated w-16 h-16 rounded-2xl flex items-center justify-center mx-auto text-brand-400 border border-slate-700">
            <Car className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h3 className="text-base font-bold text-slate-100">Chưa có phương tiện nào</h3>
            <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
              Vui lòng thêm phương tiện cá nhân của bạn (Xe máy hoặc Ô tô) để bắt đầu ghi nhận và theo dõi hiệu suất nhiên liệu.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVehicleManager}
            className="w-full btn-primary"
          >
            <Plus className="w-4 h-4" />
            Thêm phương tiện đầu tiên
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-lg mx-auto pb-24">
      {/* Banner Onboarding gợi ý thêm xe riêng khi dùng xe mẫu */}
      {isOnlySampleVehicle && (
        <button
          type="button"
          onClick={onOpenVehicleManager}
          className="w-full text-left surface-card rounded-2xl p-4 border-brand-400/30 bg-brand-400/10 hover:bg-brand-400/15 active:scale-[0.98] transition flex items-center justify-between gap-3 animate-fade-in"
        >
          <div className="flex-1">
            <h4 className="text-xs font-bold text-brand-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand-400" />
              Bắt đầu quản lý xe của bạn
            </h4>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Đang hiển thị dữ liệu mẫu. Bấm để thêm xe cá nhân và theo dõi chính xác.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-950 bg-brand-400 px-3 py-2 rounded-xl flex-shrink-0">
            Thêm ngay
          </span>
        </button>
      )}

      {/* Vehicle Info Card - Đồng bộ động theo xe hiện tại */}
      <div className="surface-card rounded-3xl p-4 sm:p-5 flex items-center justify-between animate-fade-in">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-brand-400/15 p-3 rounded-2xl flex-shrink-0">
            {activeVehicle?.type === 'Motorcycle' ? (
              <Bike className="w-6 h-6 text-brand-400" />
            ) : (
              <Car className="w-6 h-6 text-sky-400" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-slate-100 truncate">{activeVehicle?.name || 'Xe của tôi'}</h3>
            <p className="text-xs text-slate-400 num-tabular">{activeVehicle?.plateNumber || 'Chưa cập nhật biển số'}</p>
          </div>
        </div>
        <span className="text-xs font-semibold bg-brand-400/15 text-brand-300 border border-brand-400/25 px-3 py-1 rounded-full flex-shrink-0">
          {activeVehicle?.type === 'Motorcycle' ? 'Xe máy' : 'Ô tô'}
        </span>
      </div>

      {/* Quick Actions Buttons (Đạt tương phản AAA/AA+) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 animate-fade-in">
        <button
          type="button"
          onClick={() => onQuickAction && onQuickAction('refueling', true)}
          className="btn-primary w-full"
        >
          <Plus className="w-5 h-5" />
          <span>Đổ xăng</span>
        </button>
        <button
          type="button"
          onClick={() => onQuickAction && onQuickAction('expenses', true)}
          className="btn-expense w-full"
        >
          <Plus className="w-5 h-5" />
          <span>Chi phí</span>
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {/* Total Cost */}
        <div className="surface-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-300 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide">Tổng chi phí</span>
            <Coins className="w-4 h-4 text-brand-400 flex-shrink-0" />
          </div>
          <div className="text-xl font-bold text-slate-50 num-tabular tracking-tight">
            {stats.totalCost.toLocaleString('vi-VN')}
            <span className="text-xs font-medium text-slate-400 ml-1">đ</span>
          </div>
          <div className="text-xs text-slate-400 mt-1.5 num-tabular">
            Xăng: {stats.totalFuelCost.toLocaleString('vi-VN')} đ
          </div>
        </div>

        {/* Efficiency */}
        <div className="surface-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-300 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide">Hiệu suất</span>
            <TrendingUp className="w-4 h-4 text-brand-400 flex-shrink-0" />
          </div>
          <div className="text-xl font-bold text-brand-400 num-tabular tracking-tight flex items-baseline gap-1">
            {stats.avgEfficiency > 0 ? stats.avgEfficiency : '--'}
            {stats.avgEfficiency > 0 && <span className="text-xs font-medium text-slate-400">km/L</span>}
          </div>
          <div className="text-xs text-slate-400 mt-1.5 num-tabular">
            Trên {stats.distance.toLocaleString('vi-VN')} km đầy bình
          </div>
        </div>

        {/* Total Fuel */}
        <div className="surface-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-300 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide">Nhiên liệu</span>
            <Fuel className="w-4 h-4 text-brand-400 flex-shrink-0" />
          </div>
          <div className="text-xl font-bold text-slate-50 num-tabular tracking-tight flex items-baseline gap-1">
            {stats.totalLiters.toFixed(1)}
            <span className="text-xs font-medium text-slate-400">Lít</span>
          </div>
          <div className="text-xs text-slate-400 mt-1.5 num-tabular">
            Số lần đổ: {activeRefuelings?.length || 0}
          </div>
        </div>

        {/* Distance */}
        <div className="surface-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-300 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide">Quãng đường</span>
            <Compass className="w-4 h-4 text-brand-400 flex-shrink-0" />
          </div>
          <div className="text-xl font-bold text-slate-50 num-tabular tracking-tight flex items-baseline gap-1">
            {stats.distance > 0 ? stats.distance.toLocaleString('vi-VN') : '--'}
            {stats.distance > 0 && <span className="text-xs font-medium text-slate-400">km</span>}
          </div>
          <div className="text-xs text-slate-400 mt-1.5">
            Từ lần đầu đầy bình
          </div>
        </div>
      </div>

      {/* SVG Chart Card */}
      <div className="surface-card rounded-3xl p-5">
        <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wide mb-4 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-brand-400" />
          Hiệu suất nhiên liệu (km/L)
        </h3>

        {chartData.length === 0 ? (
          <div className="h-32 flex items-center justify-center border border-dashed border-slate-700 rounded-2xl">
            <p className="text-xs text-slate-400 text-center px-4">
              Cần ít nhất 2 lần đổ đầy bình xăng mới đủ dữ liệu vẽ biểu đồ tiêu hao
            </p>
          </div>
        ) : (
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              role="img"
              aria-label="Biểu đồ hiệu suất nhiên liệu theo km mỗi lít"
              className="w-full overflow-visible"
            >
              <defs>
                <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a3e635" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#a3e635" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line
                x1={chartData.padding}
                y1={chartData.height - chartData.padding}
                x2={chartData.width - chartData.padding}
                y2={chartData.height - chartData.padding}
                stroke="#334155"
                strokeWidth="1.5"
              />
              <line
                x1={chartData.padding}
                y1={chartData.padding}
                x2={chartData.width - chartData.padding}
                y2={chartData.padding}
                stroke="#1e293b"
                strokeDasharray="4 4"
              />

              {/* Gradient Area */}
              <path d={chartData.areaD} fill="url(#chartGradient)" />

              {/* Line Path */}
              <path
                d={chartData.pathD}
                fill="none"
                stroke="#a3e635"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Data Points */}
              {chartData.points.map((p, idx) => (
                <g key={idx}>
                  <circle cx={p.x} cy={p.y} r="7" fill="#a3e635" opacity="0.2" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="4"
                    fill="#a3e635"
                    stroke="#0b0f19"
                    strokeWidth="1.5"
                  />
                  <text
                    x={p.x}
                    y={p.y - 11}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {p.value}
                  </text>
                  <text
                    x={p.x}
                    y={chartData.height - 9}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="10"
                  >
                    {p.date}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}
      </div>

      {/* Chi phí theo danh mục */}
      <div className="surface-card rounded-3xl p-5">
        <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wide mb-4">
          Phân tích chi tiêu
        </h3>
        
        <div className="space-y-4">
          {/* Đổ xăng */}
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-400 inline-block"></span>
                Nhiên liệu (Xăng/Dầu)
              </span>
              <span className="text-slate-100 font-bold num-tabular">
                {stats.totalFuelCost.toLocaleString('vi-VN')} đ (
                {stats.totalCost > 0 ? ((stats.totalFuelCost / stats.totalCost) * 100).toFixed(0) : 0}%)
              </span>
            </div>
            <div className="w-full bg-surface-input rounded-full h-2.5 overflow-hidden border border-slate-800">
              <div
                className="bg-brand-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.totalCost > 0 ? (stats.totalFuelCost / stats.totalCost) * 100 : 0}%` }}
              ></div>
            </div>
          </div>

          {/* Chi phí khác */}
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-semibold flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block"></span>
                Dịch vụ & Chi phí khác
              </span>
              <span className="text-slate-100 font-bold num-tabular">
                {stats.totalExpenseCost.toLocaleString('vi-VN')} đ (
                {stats.totalCost > 0 ? ((stats.totalExpenseCost / stats.totalCost) * 100).toFixed(0) : 0}%)
              </span>
            </div>
            <div className="w-full bg-surface-input rounded-full h-2.5 overflow-hidden border border-slate-800">
              <div
                className="bg-rose-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.totalCost > 0 ? (stats.totalExpenseCost / stats.totalCost) * 100 : 0}%` }}
              ></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
