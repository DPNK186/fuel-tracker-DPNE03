import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/db';
import Dashboard from './components/Dashboard';
import { useRegisterSW } from 'virtual:pwa-register/react'; // Import hook đăng ký SW chủ động
import { normalizePlate, trackDeletedVehicle } from './utils/vehicleSyncUtils';
import { 
  LayoutDashboard, 
  Fuel, 
  Wrench, 
  Gauge,
  Cloud, 
  Car, 
  Bike, 
  Plus, 
  X, 
  RefreshCw,
  Check,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  Smartphone,
  Share
} from 'lucide-react';

const RefuelingForm = lazy(() => import('./components/RefuelingForm'));
const ExpenseForm = lazy(() => import('./components/ExpenseForm'));
const UtilitiesView = lazy(() => import('./components/UtilitiesView'));
const SyncBackup = lazy(() => import('./components/SyncBackup'));

function TabSkeleton() {
  return (
    <div className="space-y-4 max-w-lg mx-auto pb-24 animate-pulse" role="status" aria-label="Đang tải nội dung">
      <div className="surface-card rounded-3xl h-20" />
      <div className="surface-card rounded-3xl h-44" />
      <div className="surface-card rounded-3xl h-32" />
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showAddEditVehicleModal, setShowAddEditVehicleModal] = useState(false);

  // Điều phối mở rộng form & prefill chi phí bảo dưỡng từ tab Tiện ích / Tổng quan
  const [expandRefuel, setExpandRefuel] = useState(false);
  const [expandExpense, setExpandExpense] = useState(false);
  const [expensePrefill, setExpensePrefill] = useState(null);
  const [utilitiesSubTab, setUtilitiesSubTab] = useState('tire');

  // Đồng bộ Google Drive
  const [syncState, setSyncState] = useState('idle'); // 'idle' | 'syncing' | 'success' | 'error'
  const [conflictData, setConflictData] = useState(null);
  const [lastSyncedTime, setLastSyncedTime] = useState(localStorage.getItem('google_drive_last_synced') || null);
  const [hasUnsynced, setHasUnsynced] = useState(localStorage.getItem('google_drive_unsynced_changes') === 'true');
  const syncStartTimeRef = useRef(0);
  const isSyncingRef = useRef(false);

  // Định dạng thời gian tương đối cho nhãn Last Sync trên Header
  const formatLastSyncHeader = (isoString) => {
    if (!isoString) return 'Chưa sync';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return 'Chưa sync';
      const now = new Date();
      const diffMs = now.getTime() - d.getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      const diffMins = Math.floor(diffSecs / 60);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffSecs < 60) return 'vừa xong';
      if (diffMins < 60) return `${diffMins}p trước`;
      if (diffHours < 24) return `${diffHours}h trước`;
      if (diffDays < 7) return `${diffDays} ngày trước`;

      const pad = (n) => n.toString().padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
    } catch {
      return 'Chưa sync';
    }
  };

  // Xe
  const vehicles = useLiveQuery(() => db.vehicles.toArray());
  const [currentVehicleId, setCurrentVehicleId] = useState(localStorage.getItem('active_vehicle_id') || '');
  const [newVehicleName, setNewVehicleName] = useState('');
  const [newVehicleType, setNewVehicleType] = useState('Motorcycle');
  const [newVehiclePlate, setNewVehiclePlate] = useState('');
  const [newVehicleTankCapacity, setNewVehicleTankCapacity] = useState('');

  // State quản lý gợi ý phương tiện tự động (lazy-load danh sách xe mẫu khi mở modal)
  const [vehicleSuggestions, setVehicleSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [quickPopularVehicles, setQuickPopularVehicles] = useState([]);
  const popularVehiclesModuleRef = useRef(null);

  const loadPopularVehiclesModule = useCallback(async () => {
    if (popularVehiclesModuleRef.current) return popularVehiclesModuleRef.current;
    const mod = await import('./data/popularVehicles');
    popularVehiclesModuleRef.current = mod;
    setQuickPopularVehicles(mod.QUICK_POPULAR_VEHICLES);
    return mod;
  }, []);

  useEffect(() => {
    if (showAddEditVehicleModal && !popularVehiclesModuleRef.current) {
      loadPopularVehiclesModule().catch(() => {});
    }
  }, [showAddEditVehicleModal, loadPopularVehiclesModule]);

  // Chuỗi ID các xe để tối ưu hóa dependencies cho useEffect (chống render lặp vô hạn)
  const vehicleIdsString = useMemo(() => {
    return vehicles ? vehicles.map(v => v.id).join(',') : '';
  }, [vehicles]);

  // Chế độ chỉnh sửa thông tin xe
  const [editingVehicleId, setEditingVehicleId] = useState(null);

  // Các state dành cho gợi ý cài đặt PWA
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showPwaBanner, setShowPwaBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  // Lắng nghe sự kiện cập nhật PWA chủ động qua Service Worker Prompt
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  // Quản lý trạng thái Đồng bộ Google Drive & Header Sync Badge
  useEffect(() => {
    let successTimeout;

    const updateSyncHeaderState = () => {
      setLastSyncedTime(localStorage.getItem('google_drive_last_synced') || null);
      setHasUnsynced(localStorage.getItem('google_drive_unsynced_changes') === 'true');
    };

    updateSyncHeaderState();

    const handleSyncStart = () => {
      syncStartTimeRef.current = Date.now();
      setSyncState('syncing');
      isSyncingRef.current = true;
    };

    const handleSyncSuccess = () => {
      isSyncingRef.current = false;
      updateSyncHeaderState();
      const elapsedTime = Date.now() - syncStartTimeRef.current;
      const minDuration = 1000; // Tối thiểu 1 giây xoay
      const delay = Math.max(0, minDuration - elapsedTime);

      setTimeout(() => {
        setSyncState('success');
        
        successTimeout = setTimeout(() => {
          setSyncState('idle');
        }, 3000);
      }, delay);
    };

    const handleSyncError = (e) => {
      isSyncingRef.current = false;
      const elapsedTime = Date.now() - syncStartTimeRef.current;
      const minDuration = 1000;
      const delay = Math.max(0, minDuration - elapsedTime);

      setTimeout(() => {
        const errorMsg = e?.detail || '';
        if (errorMsg === 'Phiên đăng nhập hết hạn' || errorMsg === 'Chưa đăng nhập Google') {
          setSyncState('needs_reauth');
        } else {
          setSyncState('error');
        }
      }, delay);
    };

    window.addEventListener('google-drive-sync-start', handleSyncStart);
    window.addEventListener('google-drive-sync-success', handleSyncSuccess);
    window.addEventListener('google-drive-sync-error', handleSyncError);
    window.addEventListener('unsynced-changes-updated', updateSyncHeaderState);

    // Cập nhật nhãn thời gian tương đối mỗi 30 giây
    const interval = setInterval(() => {
      setLastSyncedTime(localStorage.getItem('google_drive_last_synced') || null);
      setHasUnsynced(localStorage.getItem('google_drive_unsynced_changes') === 'true');
    }, 30000);

    return () => {
      window.removeEventListener('google-drive-sync-start', handleSyncStart);
      window.removeEventListener('google-drive-sync-success', handleSyncSuccess);
      window.removeEventListener('google-drive-sync-error', handleSyncError);
      window.removeEventListener('unsynced-changes-updated', updateSyncHeaderState);
      clearInterval(interval);
      clearTimeout(successTimeout);
    };
  }, []);

  // Online-first Bootstrap: Trì hoãn warmup Cloudflare Worker sau first paint để không tranh băng thông LCP
  // và tự động Auto-Sync Backup nền tối thiểu mỗi 1 giờ (chống spam, nhường quyền cho Sync thủ công)
  useEffect(() => {
    let cancelled = false;
    let idleId = null;
    let fallbackTimer = null;

    const bootstrapOnlineServices = async (forceWarmup = false) => {
      if (cancelled || !navigator.onLine) return;
      const { googleDriveService } = await import('./services/googleDrive');
      if (cancelled) return;
      await googleDriveService.warmupWorker(forceWarmup);
      if (cancelled) return;
      await googleDriveService.runBackgroundAutoSync();
    };

    // Chạy sau frame sơn đầu tiên để /health & chunk googleDrive không nằm trên critical path
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(() => {
        bootstrapOnlineServices(true);
      }, { timeout: 2000 });
    } else {
      fallbackTimer = setTimeout(() => {
        bootstrapOnlineServices(true);
      }, 1500);
    }

    const handleOnline = () => {
      bootstrapOnlineServices(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        bootstrapOnlineServices(false);
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Kiểm tra định kỳ mỗi 15 phút nếu người dùng để mở app liên tục (chỉ sync thực tế khi đã đủ >= 1 giờ)
    const autoSyncCheckTimer = setInterval(async () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        const { googleDriveService } = await import('./services/googleDrive');
        if (!cancelled) {
          googleDriveService.runBackgroundAutoSync();
        }
      }
    }, 15 * 60 * 1000);

    return () => {
      cancelled = true;
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
      }
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(autoSyncCheckTimer);
    };
  }, []);

  // Thiết lập xe hiện hành mặc định khi tải trang hoặc khi danh sách xe thay đổi
  useEffect(() => {
    if (vehicles && vehicles.length > 0) {
      const storedId = localStorage.getItem('active_vehicle_id');
      const hasCurrent = currentVehicleId && vehicles.some(v => v.id.toString() === currentVehicleId);
      const hasStored = storedId && vehicles.some(v => v.id.toString() === storedId);

      if (hasCurrent) {
        if (storedId !== currentVehicleId) {
          localStorage.setItem('active_vehicle_id', currentVehicleId);
        }
      } else if (hasStored) {
        setCurrentVehicleId(storedId);
      } else {
        const defaultId = vehicles[0].id.toString();
        setCurrentVehicleId(defaultId);
        localStorage.setItem('active_vehicle_id', defaultId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleIdsString]);

  // Kiểm tra trạng thái Standalone & Snooze 7 ngày của PWA Banner
  useEffect(() => {
    // 1. Kiểm tra xem ứng dụng có đang chạy ở chế độ standalone (đã cài đặt) không
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches 
      || window.navigator.standalone 
      || document.referrer.includes('android-app://');

    if (isStandalone) {
      setShowPwaBanner(false);
      return;
    }

    // 2. Kiểm tra xem người dùng có tắt banner trong vòng 7 ngày qua không
    const dismissedAt = localStorage.getItem('pwa_banner_dismissed_at');
    if (dismissedAt) {
      const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;
      if (new Date().getTime() - parseInt(dismissedAt) < sevenDaysInMs) {
        setShowPwaBanner(false);
        return;
      }
    }

    // 3. Kiểm tra xem có phải thiết bị iOS không
    const iosCheck = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    setIsIOS(iosCheck);

    // Nếu là iOS, hiển thị banner hướng dẫn thủ công vì không có sự kiện beforeinstallprompt
    if (iosCheck) {
      setShowPwaBanner(true);
    }

    // Lắng nghe sự kiện cài đặt PWA trên Android/Desktop
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowPwaBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallPwa = () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        setShowPwaBanner(false);
      }
      setDeferredPrompt(null);
    });
  };

  const handleDismissPwaBanner = () => {
    setShowPwaBanner(false);
    // Lưu mốc thời gian tắt banner để ẩn trong vòng 7 ngày tiếp theo
    localStorage.setItem('pwa_banner_dismissed_at', new Date().getTime().toString());
  };

  const handleSelectVehicle = (id) => {
    setCurrentVehicleId(id.toString());
    localStorage.setItem('active_vehicle_id', id.toString());
    setShowVehicleModal(false);
  };

  const handleEditVehicle = (vehicle) => {
    setEditingVehicleId(vehicle.id);
    setNewVehicleName(vehicle.name);
    setNewVehicleType(vehicle.type);
    setNewVehiclePlate(vehicle.plateNumber || '');
    setNewVehicleTankCapacity(vehicle.tankCapacity ? vehicle.tankCapacity.toString() : '');
    setShowSuggestions(false);
    setShowVehicleModal(false);
    setShowAddEditVehicleModal(true);
  };

  // Xử lý khi gõ tên xe để tìm kiếm gợi ý
  const handleVehicleNameChange = (val) => {
    setNewVehicleName(val);
    if (val.trim().length > 0) {
      const mod = popularVehiclesModuleRef.current;
      if (mod) {
        const matches = mod.searchVehicles(val);
        setVehicleSuggestions(matches);
        setShowSuggestions(matches.length > 0);
      } else {
        loadPopularVehiclesModule()
          .then((loaded) => {
            const matches = loaded.searchVehicles(val);
            setVehicleSuggestions(matches);
            setShowSuggestions(matches.length > 0);
          })
          .catch(() => {});
      }
    } else {
      setVehicleSuggestions([]);
      setShowSuggestions(false);
    }
  };

  // Xử lý chọn xe từ gợi ý / Quick Chips
  const handleSelectSuggestedVehicle = (v) => {
    setNewVehicleName(v.name);
    setNewVehicleType(v.type);
    setNewVehicleTankCapacity(v.tankCapacity.toString());
    setShowSuggestions(false);
  };

  const handleAddVehicle = async (e) => {
    e.preventDefault();
    if (!newVehicleName) return;

    const data = {
      name: newVehicleName,
      type: newVehicleType,
      plateNumber: newVehiclePlate,
      tankCapacity: newVehicleTankCapacity ? parseFloat(newVehicleTankCapacity) : null,
      updatedAt: new Date().toISOString()
    };

    try {
      if (editingVehicleId) {
        // Chế độ Chỉnh sửa xe
        if (newVehiclePlate && vehicles && vehicles.length > 0) {
          const inputNorm = normalizePlate(newVehiclePlate);
          const targetVehicle = vehicles.find(v => (v.id !== editingVehicleId) && normalizePlate(v.plateNumber) === inputNorm);

          if (targetVehicle) {
            // Người dùng sửa biển số trùng với một xe đã tạo trước đó -> Kích hoạt luồng HỢP NHẤT XE
            const confirmMerge = confirm(
              `Biển số "${newVehiclePlate}" đã có ở xe "${targetVehicle.name}".\n` +
              `Gộp toàn bộ lịch sử đổ xăng và chi phí vào xe "${targetVehicle.name}"?`
            );

            if (!confirmMerge) return;

            // 1. Thu thập và Xác minh dữ liệu Odometer theo chuỗi thời gian
            const [refuelingsA, refuelingsB, expensesB] = await Promise.all([
              db.refuelings.where('vehicleId').equals(targetVehicle.id).toArray(),
              db.refuelings.where('vehicleId').equals(editingVehicleId).toArray(),
              db.expenses.where('vehicleId').equals(editingVehicleId).toArray()
            ]);

            // Gộp và lọc bản ghi trùng lặp
            const mapRefuelings = new Map();
            [...refuelingsA, ...refuelingsB].forEach(r => {
              const sig = `sig_${r.date}_${r.odometer}_${r.totalCost}`;
              if (!mapRefuelings.has(sig)) {
                mapRefuelings.set(sig, r);
              }
            });

            const sortedRefuelings = Array.from(mapRefuelings.values());
            sortedRefuelings.sort((a, b) => new Date(a.date) - new Date(b.date) || a.odometer - b.odometer);

            // Kiểm tra tính hợp lệ Odometer tăng dần theo mốc ngày
            let odoAnomaly = null;
            for (let i = 1; i < sortedRefuelings.length; i++) {
              const prev = sortedRefuelings[i - 1];
              const curr = sortedRefuelings[i];
              if (curr.date > prev.date && Number(curr.odometer) < Number(prev.odometer)) {
                odoAnomaly = { prev, curr };
                break;
              }
            }

            if (odoAnomaly) {
              const formatDateStr = (dStr) => {
                if (!dStr) return '';
                const [y, m, d] = dStr.split('-');
                return `${d}/${m}/${y}`;
              };
              const warnConfirm = confirm(
                `Cảnh báo lệch ODO:\n` +
                `Ngày ${formatDateStr(odoAnomaly.curr.date)} (${Number(odoAnomaly.curr.odometer).toLocaleString()} km) nhỏ hơn ngày ${formatDateStr(odoAnomaly.prev.date)} (${Number(odoAnomaly.prev.odometer).toLocaleString()} km).\n` +
                `Vẫn tiếp tục gộp dữ liệu?`
              );
              if (!warnConfirm) return;
            }

            // 2. Thực hiện Hợp nhất trong một Transaction nguyên tử
            await db.transaction('rw', db.vehicles, db.refuelings, db.expenses, async () => {
              // Cập nhật tất cả bản ghi đổ xăng của xe bị gộp sang xe mục tiêu
              if (refuelingsB.length > 0) {
                await Promise.all(
                  refuelingsB.map(r => db.refuelings.update(r.id, { vehicleId: targetVehicle.id }))
                );
              }
              // Cập nhật tất cả bản ghi chi phí của xe bị gộp sang xe mục tiêu
              if (expensesB.length > 0) {
                await Promise.all(
                  expensesB.map(e => db.expenses.update(e.id, { vehicleId: targetVehicle.id }))
                );
              }
              // Cập nhật thông tin xe mục tiêu với tên/dung tích mới nhất nếu có
              await db.vehicles.update(targetVehicle.id, {
                name: newVehicleName || targetVehicle.name,
                plateNumber: newVehiclePlate || targetVehicle.plateNumber,
                tankCapacity: data.tankCapacity || targetVehicle.tankCapacity
              });
              // Xóa xe bị gộp
              await db.vehicles.delete(editingVehicleId);
            });

            // Chuyển sang chọn xe mục tiêu
            setCurrentVehicleId(targetVehicle.id.toString());
            localStorage.setItem('active_vehicle_id', targetVehicle.id.toString());

            setNewVehicleName('');
            setNewVehiclePlate('');
            setNewVehicleTankCapacity('');
            setShowVehicleModal(false);
            setShowAddEditVehicleModal(false);
            setShowSuggestions(false);
            setEditingVehicleId(null);
            alert(`Đã gộp dữ liệu vào xe "${targetVehicle.name}".`);
            return;
          }
        }

        // Trường hợp sửa xe bình thường không trùng biển số khác
        await db.vehicles.update(editingVehicleId, data);
        setEditingVehicleId(null);
      } else {
        // Chế độ Thêm mới xe
        if (newVehiclePlate && vehicles && vehicles.length > 0) {
          const inputNorm = normalizePlate(newVehiclePlate);
          const duplicateVehicle = vehicles.find(v => normalizePlate(v.plateNumber) === inputNorm);
          if (duplicateVehicle) {
            alert(`Biển số "${newVehiclePlate}" đã có ở xe "${duplicateVehicle.name}". Đã chuyển sang xe này.`);
            setCurrentVehicleId(duplicateVehicle.id.toString());
            localStorage.setItem('active_vehicle_id', duplicateVehicle.id.toString());
            setNewVehicleName('');
            setNewVehiclePlate('');
            setNewVehicleTankCapacity('');
            setShowVehicleModal(false);
            setShowAddEditVehicleModal(false);
            setShowSuggestions(false);
            setEditingVehicleId(null);
            return;
          }
        }

        // Thêm mới xe (Bọc dọn dẹp và thêm mới trong một Transaction nguyên tử)
        let newId;
        await db.transaction('rw', db.vehicles, db.refuelings, db.expenses, async () => {
          const sampleVehicle = await db.vehicles.where('plateNumber').equals('29A-123.45').first();
          if (sampleVehicle) {
            const sampleId = sampleVehicle.id;
            await Promise.all([
              db.vehicles.delete(sampleId),
              db.refuelings.where('vehicleId').equals(sampleId).delete(),
              db.expenses.where('vehicleId').equals(sampleId).delete()
            ]);
          }
          newId = await db.vehicles.add(data);
        });

        if (newId) {
          setCurrentVehicleId(newId.toString());
          localStorage.setItem('active_vehicle_id', newId.toString());
        }
      }

      setNewVehicleName('');
      setNewVehiclePlate('');
      setNewVehicleTankCapacity('');
      setShowVehicleModal(false);
      setShowAddEditVehicleModal(false);
      setShowSuggestions(false);
      setVehicleSuggestions([]);

      // Bật cờ báo có dữ liệu mới chưa đồng bộ
      localStorage.setItem('google_drive_unsynced_changes', 'true');
      window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
    } catch (err) {
      console.error('Lỗi khi thao tác phương tiện:', err);
      alert('Không thể lưu thông tin xe: ' + err.message);
    }
  };

  // Xác định thông tin xe hiện tại đang chọn
  const activeVehicle = useMemo(() => {
    if (!vehicles || !currentVehicleId) return null;
    return vehicles.find(v => v.id.toString() === currentVehicleId) || vehicles[0];
  }, [vehicles, currentVehicleId]);

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col w-full max-w-md sm:max-w-xl md:max-w-2xl mx-auto relative border-x border-slate-800/80 transition-all duration-300">
      {/* Top Header */}
      <header className="sticky top-0 z-50 bg-slate-950/90 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b border-slate-800 transition-all duration-300">
        <div className="flex items-center gap-2.5">
          <img 
            src="/fuel-tracker-DPNE03/icon-128.png" 
            alt="Logo Xăng Xe" 
            width="36"
            height="36"
            className="w-9 h-9 rounded-xl object-cover border border-brand-400/25"
          />
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-50 leading-tight">Xăng Xe</h1>
            <span className="text-[11px] text-slate-400 font-medium block leading-tight">By ĐPNE03</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Online/Offline Status / Sync Status */}
          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            aria-label="Mở tab Đồng bộ Google Drive"
            className="min-h-[44px] flex items-center transition-all duration-200 active:scale-95 text-right shrink-0"
            title="Nhấp để chuyển sang tab Đồng bộ"
          >
            {syncState === 'syncing' ? (
              <span className="flex flex-col items-end text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-xl border border-amber-400/30 whitespace-nowrap">
                <span className="flex items-center gap-1 text-[11px] font-bold leading-tight">
                  <RefreshCw className="w-3 h-3 animate-spin text-amber-300" />
                  Đang đồng bộ
                </span>
                <span className="text-[11px] font-medium text-amber-200/90 leading-tight">
                  Vui lòng chờ
                </span>
              </span>
            ) : hasUnsynced ? (
              <span className="flex flex-col items-end text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-xl border border-amber-400/30 whitespace-nowrap">
                <span className="flex items-center gap-1 text-[11px] font-bold leading-tight">
                  <Cloud className="w-3 h-3 text-amber-300" />
                  Chưa đồng bộ
                </span>
                <span className="text-[11px] font-medium text-amber-200/90 leading-tight">
                  Có thay đổi
                </span>
              </span>
            ) : (
              <span className="flex flex-col items-end text-brand-300 bg-brand-400/15 px-2.5 py-1 rounded-xl border border-brand-400/25 whitespace-nowrap">
                <span className="flex items-center gap-1 text-[11px] font-bold leading-tight">
                  <Cloud className="w-3 h-3 text-brand-400" />
                  <Check className="w-2.5 h-2.5 text-brand-400" />
                  Đã đồng bộ
                </span>
                <span className="text-[11px] font-medium text-slate-300 leading-tight num-tabular">
                  {formatLastSyncHeader(lastSyncedTime)}
                </span>
              </span>
            )}
          </button>

          {/* Manage Vehicle Button */}
          <button 
            type="button"
            onClick={() => setShowVehicleModal(true)}
            aria-label="Quản lý phương tiện"
            className="min-h-[44px] min-w-[96px] justify-center bg-surface-elevated hover:bg-slate-700 py-2 px-3 rounded-xl text-slate-100 border border-slate-700 transition flex items-center gap-1.5 text-xs font-bold active:scale-95"
            title="Thay đổi / Quản lý phương tiện"
          >
            {activeVehicle?.type === 'Motorcycle' ? (
              <Bike className="w-4 h-4 text-brand-400 flex-shrink-0" />
            ) : (
              <Car className="w-4 h-4 text-sky-400 flex-shrink-0" />
            )}
            <span className="max-w-[84px] truncate">{activeVehicle?.name || 'Chọn xe'}</span>
          </button>
        </div>
      </header>

      {/* Main App Workspace */}
      <main className="flex-1 px-4 py-3.5 overflow-y-auto">
        {activeTab === 'dashboard' && (
          <Dashboard 
            currentVehicleId={currentVehicleId}
            onQuickAction={(tab, expand) => {
              setActiveTab(tab);
              if (tab === 'refueling') setExpandRefuel(expand);
              if (tab === 'expenses') setExpandExpense(expand);
            }} 
            onOpenVehicleManager={() => setShowVehicleModal(true)}
            onOpenMaintenance={() => {
              setUtilitiesSubTab('maintenance');
              setActiveTab('utilities');
            }}
            onLogMaintenance={(prefill) => {
              setExpensePrefill(prefill);
              setExpandExpense(true);
              setActiveTab('expenses');
            }}
          />
        )}
        {activeTab === 'refueling' && (
          <Suspense fallback={<TabSkeleton />}>
            <RefuelingForm 
              currentVehicleId={currentVehicleId}
              expandForm={expandRefuel} 
              setExpandForm={setExpandRefuel} 
            />
          </Suspense>
        )}
        {activeTab === 'expenses' && (
          <Suspense fallback={<TabSkeleton />}>
            <ExpenseForm 
              currentVehicleId={currentVehicleId}
              expandForm={expandExpense} 
              setExpandForm={setExpandExpense}
              prefillData={expensePrefill}
              onClearPrefill={() => setExpensePrefill(null)}
            />
          </Suspense>
        )}
        {activeTab === 'utilities' && (
          <Suspense fallback={<TabSkeleton />}>
            <UtilitiesView
              currentVehicleId={currentVehicleId}
              initialSubTab={utilitiesSubTab}
              onLogMaintenance={(prefill) => {
                setExpensePrefill(prefill);
                setExpandExpense(true);
                setActiveTab('expenses');
              }}
            />
          </Suspense>
        )}
        {activeTab === 'sync' && (
          <Suspense fallback={<TabSkeleton />}>
            <SyncBackup />
          </Suspense>
        )}
      </main>

      {/* Smart Floating PWA Install Banner */}
      {showPwaBanner && !offlineReady && !needRefresh && (
        <div className="fixed bottom-[78px] left-4 right-4 max-w-[calc(100%-2rem)] sm:max-w-[544px] md:max-w-[640px] mx-auto z-40 bg-surface-card border border-brand-400/25 p-4 rounded-2xl shadow-2xl shadow-black/80 flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-brand-400 flex-shrink-0" />
              <span>Cài đặt ứng dụng Xăng Xe PWA</span>
            </p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {isIOS ? (
                <span className="inline-flex items-center flex-wrap gap-1">
                  Nhấp nút <strong className="text-slate-200 inline-flex items-center gap-0.5"><Share className="w-3 h-3" /> Chia sẻ</strong> trên Safari → chọn <strong className="text-slate-200">Thêm vào MH chính</strong>.
                </span>
              ) : (
                <span>Cài lên màn hình chính để dùng toàn màn hình và mở ngoại tuyến không cần mạng.</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {!isIOS && deferredPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="min-h-[40px] text-xs font-bold text-slate-950 bg-brand-400 hover:bg-brand-300 px-3.5 py-2 rounded-xl transition active:scale-95"
              >
                Cài đặt
              </button>
            )}
            <button
              type="button"
              onClick={handleDismissPwaBanner}
              aria-label="Ẩn gợi ý cài đặt trong 7 ngày"
              className="btn-icon"
              title="Ẩn gợi ý trong 7 ngày"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Smart Floating PWA Update Toast - Kích hoạt khi phát hiện phiên bản mới hoặc sẵn sàng Offline */}
      {(offlineReady || needRefresh) && (
        <div className="fixed bottom-[78px] left-4 right-4 max-w-[calc(100%-2rem)] sm:max-w-[544px] md:max-w-[640px] mx-auto z-50 bg-surface-card border border-brand-400/35 p-4 rounded-2xl shadow-2xl shadow-black/80 flex flex-col gap-3 animate-fade-in">
          <div>
            <p className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              {offlineReady ? (
                <>
                  <Smartphone className="w-4 h-4 text-brand-400" />
                  <span>Đã sẵn sàng chạy Ngoại tuyến</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-brand-400" />
                  <span>Có phiên bản mới</span>
                </>
              )}
            </p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {offlineReady 
                ? 'Ứng dụng đã được lưu vào bộ nhớ đệm và sẵn sàng sử dụng offline không cần mạng.' 
                : 'Ứng dụng Xăng Xe vừa có bản cập nhật mới. Bấm Cập nhật ngay để nạp tính năng mới nhất.'}
            </p>
          </div>
          <div className="flex gap-2 justify-end">
            {needRefresh && (
              <button
                type="button"
                onClick={() => updateServiceWorker(true)}
                className="min-h-[40px] text-xs font-bold text-slate-950 bg-brand-400 hover:bg-brand-300 px-4 py-2 rounded-xl transition active:scale-95"
              >
                Cập nhật ngay
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOfflineReady(false);
                setNeedRefresh(false);
              }}
              className="min-h-[40px] text-xs font-semibold text-slate-200 bg-surface-elevated hover:bg-slate-700 border border-slate-700 px-4 py-2 rounded-xl transition active:scale-95"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabbar (5 mục — chỉ hiện nhãn chữ cho tab đang chọn) */}
      <nav aria-label="Điều hướng chính" className="fixed bottom-0 left-0 right-0 max-w-md sm:max-w-xl md:max-w-2xl mx-auto bg-slate-950/95 backdrop-blur-md border-t border-slate-800 rounded-t-3xl tab-bar-safe z-50">
        <div className="flex items-center justify-around gap-1 pt-2 px-2">
          {/* Dashboard Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            aria-label="Tổng quan"
            title="Tổng quan"
            aria-current={activeTab === 'dashboard' ? 'page' : undefined}
            className={`min-h-[48px] min-w-[48px] flex items-center justify-center gap-1.5 rounded-2xl transition-all duration-200 ${
              activeTab === 'dashboard'
                ? 'px-3.5 text-brand-400 bg-brand-400/15 border border-brand-400/25'
                : 'px-2 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <LayoutDashboard className="w-5 h-5 flex-shrink-0" />
            {activeTab === 'dashboard' && (
              <span className="text-xs font-bold whitespace-nowrap">Tổng quan</span>
            )}
          </button>

          {/* Refuel Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('refueling')}
            aria-label="Đổ xăng"
            title="Đổ xăng"
            aria-current={activeTab === 'refueling' ? 'page' : undefined}
            className={`min-h-[48px] min-w-[48px] flex items-center justify-center gap-1.5 rounded-2xl transition-all duration-200 ${
              activeTab === 'refueling'
                ? 'px-3.5 text-brand-400 bg-brand-400/15 border border-brand-400/25'
                : 'px-2 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Fuel className="w-5 h-5 flex-shrink-0" />
            {activeTab === 'refueling' && (
              <span className="text-xs font-bold whitespace-nowrap">Đổ xăng</span>
            )}
          </button>

          {/* Expense Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            aria-label="Chi phí"
            title="Chi phí"
            aria-current={activeTab === 'expenses' ? 'page' : undefined}
            className={`min-h-[48px] min-w-[48px] flex items-center justify-center gap-1.5 rounded-2xl transition-all duration-200 ${
              activeTab === 'expenses'
                ? 'px-3.5 text-rose-400 bg-rose-400/15 border border-rose-400/25'
                : 'px-2 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Wrench className="w-5 h-5 flex-shrink-0" />
            {activeTab === 'expenses' && (
              <span className="text-xs font-bold whitespace-nowrap">Chi phí</span>
            )}
          </button>

          {/* Utilities Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('utilities')}
            aria-label="Tiện ích"
            title="Tiện ích"
            aria-current={activeTab === 'utilities' ? 'page' : undefined}
            className={`min-h-[48px] min-w-[48px] flex items-center justify-center gap-1.5 rounded-2xl transition-all duration-200 ${
              activeTab === 'utilities'
                ? 'px-3.5 text-sky-400 bg-sky-400/15 border border-sky-400/25'
                : 'px-2 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Gauge className="w-5 h-5 flex-shrink-0" />
            {activeTab === 'utilities' && (
              <span className="text-xs font-bold whitespace-nowrap">Tiện ích</span>
            )}
          </button>

          {/* Cloud Sync Tab */}
          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            aria-label="Đồng bộ"
            title="Đồng bộ"
            aria-current={activeTab === 'sync' ? 'page' : undefined}
            className={`min-h-[48px] min-w-[48px] flex items-center justify-center gap-1.5 rounded-2xl transition-all duration-200 ${
              activeTab === 'sync'
                ? 'px-3.5 text-brand-400 bg-brand-400/15 border border-brand-400/25'
                : 'px-2 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Cloud className="w-5 h-5 flex-shrink-0" />
            {activeTab === 'sync' && (
              <span className="text-xs font-bold whitespace-nowrap">Đồng bộ</span>
            )}
          </button>
        </div>
      </nav>

      {/* Vehicle Manager Modal - Chỉ hiển thị danh sách xe và nút mở Modal Thêm mới */}
      {showVehicleModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card rounded-3xl w-full max-w-sm p-6 space-y-5 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2 text-slate-100">
                  <Car className="w-5 h-5 text-brand-400" />
                  Quản lý phương tiện
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">Chọn xe đang dùng hoặc thêm xe mới</p>
              </div>
              <button 
                onClick={() => {
                  setShowVehicleModal(false);
                  setEditingVehicleId(null);
                }}
                className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List Vehicles */}
            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider pl-1">
                Danh sách xe của bạn ({vehicles?.length || 0})
              </p>
              {vehicles?.map(v => (
                <div 
                  key={v.id} 
                  onClick={() => handleSelectVehicle(v.id)}
                  className={`bg-slate-900 border rounded-2xl p-3.5 flex justify-between items-center cursor-pointer transition active:scale-98 ${
                    v.id.toString() === currentVehicleId 
                      ? 'border-brand-500 bg-brand-500/10' 
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      {v.type === 'Motorcycle' ? (
                        <Bike className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      ) : (
                        <Car className="w-4 h-4 text-sky-400 flex-shrink-0" />
                      )}
                      <p className="text-sm font-bold text-slate-100 truncate">{v.name}</p>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Biển số: <span className="text-slate-300 font-medium">{v.plateNumber || 'Chưa có'}</span> • Bình xăng: <span className="text-emerald-400 font-semibold">{v.tankCapacity ? `${v.tankCapacity}L` : 'Chưa nhập'}</span>
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {/* Nút sửa xe */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEditVehicle(v);
                      }}
                      className="text-[11px] text-sky-400 hover:text-sky-300 font-bold px-2.5 py-1.5 hover:bg-slate-800 rounded-lg transition active:scale-95"
                    >
                      Sửa
                    </button>

                    {v.id.toString() === currentVehicleId ? (
                      <span className="text-[9px] font-bold text-brand-400 bg-brand-500/10 px-2 py-1 rounded-md border border-brand-500/20">
                        Đang chọn
                      </span>
                    ) : (
                      vehicles.length > 1 && (
                        <button 
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (confirm(`Xóa xe "${v.name}"? Toàn bộ lịch sử đổ xăng và chi phí của xe này sẽ bị xóa vĩnh viễn.`)) {
                              await db.vehicles.delete(v.id);
                              await db.refuelings.where('vehicleId').equals(v.id).delete();
                              await db.expenses.where('vehicleId').equals(v.id).delete();
                              // Ghi nhận lưu vết xe đã xóa để đối soát khi đồng bộ Cloud
                              trackDeletedVehicle(v);
                              localStorage.setItem('google_drive_unsynced_changes', 'true');
                              window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
                            }
                          }}
                          className="text-[10px] text-rose-500 hover:text-rose-400 font-bold px-2 py-1.5 hover:bg-rose-950/20 rounded-lg transition active:scale-95"
                        >
                          Xóa
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Nút mở Modal thêm phương tiện mới */}
            <button
              type="button"
              onClick={() => {
                setEditingVehicleId(null);
                setNewVehicleName('');
                setNewVehiclePlate('');
                setNewVehicleTankCapacity('');
                setShowSuggestions(false);
                setShowVehicleModal(false);
                setShowAddEditVehicleModal(true);
              }}
              className="w-full btn-primary"
            >
              <Plus className="w-5 h-5" />
              <span>Thêm phương tiện mới</span>
            </button>
          </div>
        </div>
      )}

      {/* Dedicated Add/Edit Vehicle Modal - Mở riêng biệt, tối ưu cho bàn phím Mobile */}
      {showAddEditVehicleModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto pt-6 sm:pt-4">
          <div className="glass-card rounded-3xl w-full max-w-sm p-5 sm:p-6 space-y-4 animate-fade-in my-auto border-brand-500/20 shadow-2xl">
            <div className="flex items-center justify-between pb-1 border-b border-slate-900">
              <div className="flex items-center gap-2">
                {vehicles && vehicles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddEditVehicleModal(false);
                      setShowVehicleModal(true);
                      setShowSuggestions(false);
                    }}
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition"
                    title="Quay lại danh sách xe"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <h2 className="text-base font-bold text-slate-100 flex items-center gap-1.5">
                  <Car className="w-4.5 h-4.5 text-brand-400" />
                  <span>{editingVehicleId ? 'Sửa thông tin xe' : 'Thêm phương tiện mới'}</span>
                </h2>
              </div>
              <button 
                type="button"
                onClick={() => {
                  setShowAddEditVehicleModal(false);
                  setEditingVehicleId(null);
                  setNewVehicleName('');
                  setNewVehiclePlate('');
                  setNewVehicleTankCapacity('');
                  setShowSuggestions(false);
                }}
                className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Chips Gợi ý xe phổ biến (chỉ hiện khi thêm mới) */}
            {!editingVehicleId && (
              <div className="space-y-1.5">
                <p className="text-[10px] text-slate-400 font-medium pl-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>Chọn nhanh mẫu xe phổ biến (1 chạm):</span>
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pb-1">
                  {quickPopularVehicles.map((qv, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectSuggestedVehicle(qv)}
                      className="text-[10px] font-medium bg-slate-900 hover:bg-brand-500/20 text-slate-300 hover:text-brand-300 border border-slate-800 hover:border-brand-500/40 px-2 py-1 rounded-lg transition active:scale-95 flex items-center gap-1"
                    >
                      {qv.type === 'Motorcycle' ? (
                        <Bike className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Car className="w-3 h-3 text-sky-400" />
                      )}
                      <span>{qv.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Form Thêm/Sửa xe */}
            <form onSubmit={handleAddVehicle} className="space-y-3 pt-1">
              <div className="flex flex-col gap-2.5">
                {/* Ô Tên xe với Autocomplete */}
                <div className="relative">
                  <label className="text-xs text-slate-400 font-medium mb-1 pl-1 block">Tên phương tiện *</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Honda Winner X, SH, Vios..."
                    value={newVehicleName}
                    onChange={(e) => handleVehicleNameChange(e.target.value)}
                    onFocus={() => {
                      if (newVehicleName.trim().length > 0) {
                        const mod = popularVehiclesModuleRef.current;
                        if (mod) {
                          const matches = mod.searchVehicles(newVehicleName);
                          setVehicleSuggestions(matches);
                          setShowSuggestions(matches.length > 0);
                        } else {
                          loadPopularVehiclesModule()
                            .then((loaded) => {
                              const matches = loaded.searchVehicles(newVehicleName);
                              setVehicleSuggestions(matches);
                              setShowSuggestions(matches.length > 0);
                            })
                            .catch(() => {});
                        }
                      }
                    }}
                    onBlur={() => {
                      setTimeout(() => setShowSuggestions(false), 200);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setShowSuggestions(false);
                      }
                    }}
                    className="glass-input text-sm py-2.5 w-full pr-8"
                    required
                  />

                  {/* Nút xóa nhanh tên xe nếu đang nhập */}
                  {newVehicleName && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewVehicleName('');
                        setShowSuggestions(false);
                        setVehicleSuggestions([]);
                      }}
                      className="absolute right-2.5 top-8 p-0.5 text-slate-500 hover:text-slate-300 transition"
                      title="Xóa nội dung"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Dropdown Gợi ý khi gõ */}
                  {showSuggestions && vehicleSuggestions.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-slate-900/98 backdrop-blur-md border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden animate-fade-in divide-y divide-slate-800/80 max-h-52 overflow-y-auto">
                      <div className="p-2 px-3 bg-slate-950/90 border-b border-slate-800/80 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                        <span>Gợi ý theo tên xe ({vehicleSuggestions.length}):</span>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setShowSuggestions(false);
                          }}
                          className="text-slate-500 hover:text-slate-300 text-[10px] px-1 py-0.5 rounded transition"
                        >
                          Đóng ✕
                        </button>
                      </div>
                      {vehicleSuggestions.map((v, idx) => (
                        <div
                          key={idx}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestedVehicle(v);
                          }}
                          className="p-2.5 hover:bg-slate-800/80 cursor-pointer flex items-center justify-between transition group"
                        >
                          <div className="flex items-center gap-2">
                            {v.type === 'Motorcycle' ? (
                              <Bike className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                            ) : (
                              <Car className="w-4 h-4 text-sky-400 flex-shrink-0" />
                            )}
                            <div>
                              <p className="text-xs font-semibold text-slate-200 group-hover:text-brand-400 transition">
                                {v.name}
                              </p>
                              <span className="text-[10px] text-slate-500">
                                {v.type === 'Motorcycle' ? 'Xe máy' : 'Ô tô'}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                            {v.tankCapacity}L
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-slate-400 font-medium mb-1 pl-1 block">Loại xe</label>
                    <select
                      value={newVehicleType}
                      onChange={(e) => setNewVehicleType(e.target.value)}
                      className="glass-input text-sm py-2 w-full"
                    >
                      <option value="Motorcycle" className="bg-slate-900">Xe máy</option>
                      <option value="Car" className="bg-slate-900">Ô tô</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-medium mb-1 pl-1 block">Biển số xe</label>
                    <input
                      type="text"
                      placeholder="VD: 29A-123.45"
                      value={newVehiclePlate}
                      onChange={(e) => setNewVehiclePlate(e.target.value)}
                      className="glass-input text-sm py-2 w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-medium mb-1 pl-1 block">Dung tích bình xăng</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Ví dụ: 4.5"
                      value={newVehicleTankCapacity}
                      onChange={(e) => setNewVehicleTankCapacity(e.target.value)}
                      className="glass-input text-sm py-2 w-full"
                    />
                    {newVehicleTankCapacity && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-500 pointer-events-none">
                        Lít
                      </span>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="submit"
                  className="w-full btn-primary"
                >
                  <Plus className="w-4 h-4" />
                  {editingVehicleId ? 'Lưu cập nhật' : 'Thêm xe mới'}
                </button>
                {editingVehicleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVehicleId(null);
                      setNewVehicleName('');
                      setNewVehiclePlate('');
                      setNewVehicleTankCapacity('');
                      setShowSuggestions(false);
                      setShowAddEditVehicleModal(false);
                      setShowVehicleModal(true);
                    }}
                    className="w-full btn-secondary"
                  >
                    Hủy chỉnh sửa
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Conflict Resolution Modal */}
      {conflictData && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card rounded-3xl w-full max-w-sm p-6 space-y-5 animate-fade-in border-amber-500/20">
            <div className="flex items-center gap-2 text-amber-400">
              <AlertCircle className="w-6 h-6 flex-shrink-0 animate-pulse" />
              <h2 className="text-lg font-bold text-slate-100">Xung đột dữ liệu đám mây</h2>
            </div>
            
            <p className="text-xs text-slate-300 leading-relaxed">
              Phát hiện bản sao lưu trên Google Drive không khớp với thiết bị hiện tại (do được cập nhật từ thiết bị khác). Hãy chọn phiên bản bạn muốn giữ lại:
            </p>

            <div className="space-y-3">
              {/* Option Cloud */}
              <button
                type="button"
                onClick={async () => {
                  try {
                    const { importToDB } = await import('./services/googleDrive');
                    await importToDB(conflictData.cloudData);
                    const syncTime = new Date().toISOString();
                    localStorage.setItem('google_drive_last_synced', syncTime);
                    localStorage.setItem('google_drive_last_synced_cloud_timestamp', conflictData.cloudTime);
                    localStorage.removeItem('google_drive_unsynced_changes');
                    setConflictData(null);
                    window.dispatchEvent(new CustomEvent('google-drive-sync-success', { detail: syncTime }));
                    alert('Đã khôi phục dữ liệu từ Google Drive.');
                  } catch (err) {
                    alert('Khôi phục thất bại: ' + err.message);
                  }
                }}
                className="w-full bg-slate-900/80 border border-slate-800 hover:border-brand-500/30 p-3.5 rounded-2xl text-left transition duration-200 group active:scale-98"
              >
                <p className="text-xs font-bold text-slate-200 group-hover:text-brand-400 transition">1. Sử dụng dữ liệu trên Đám mây</p>
                <p className="text-[10px] text-slate-500 mt-1">Cập nhật lúc: {new Date(conflictData.cloudTime).toLocaleString('vi-VN')}</p>
                <p className="text-[9px] text-slate-500 mt-0.5 italic">(Ghi đè và xóa dữ liệu hiện tại trên thiết bị này)</p>
              </button>

              {/* Option Local */}
              <button
                type="button"
                onClick={async () => {
                  setConflictData(null);
                  try {
                    const localVehicles = await db.vehicles.toArray();
                    const localRefuelings = await db.refuelings.toArray();
                    const localExpenses = await db.expenses.toArray();
                    const { googleDriveService, exportUtilitiesData } = await import('./services/googleDrive');
                    const payload = {
                      version: 1,
                      timestamp: new Date().toISOString(),
                      vehicles: localVehicles,
                      refuelings: localRefuelings,
                      expenses: localExpenses,
                      utilitiesData: exportUtilitiesData()
                    };
                    await googleDriveService.backup(payload);
                    const syncTime = payload.timestamp;
                    localStorage.setItem('google_drive_last_synced', syncTime);
                    localStorage.setItem('google_drive_last_synced_cloud_timestamp', syncTime);
                    localStorage.removeItem('google_drive_unsynced_changes');
                    window.dispatchEvent(new CustomEvent('google-drive-sync-success', { detail: syncTime }));
                    alert('Đã cập nhật dữ liệu lên Google Drive.');
                  } catch (err) {
                    alert('Cập nhật thất bại: ' + err.message);
                  }
                }}
                className="w-full bg-slate-900/80 border border-slate-800 hover:border-amber-500/30 p-3.5 rounded-2xl text-left transition duration-200 group active:scale-98"
              >
                <p className="text-xs font-bold text-slate-200 group-hover:text-amber-400 transition">2. Sử dụng dữ liệu trên Thiết bị</p>
                <p className="text-[10px] text-slate-500 mt-1">Cập nhật lúc: {conflictData.localTime ? new Date(conflictData.localTime).toLocaleString('vi-VN') : 'Chưa xác định'}</p>
                <p className="text-[9px] text-slate-500 mt-0.5 italic">(Ghi đè và thay thế bản sao lưu trên đám mây bằng thiết bị này)</p>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConflictData(null)}
              className="w-full bg-slate-800 hover:bg-slate-750 text-slate-400 py-2.5 rounded-xl text-xs font-semibold transition active:scale-95"
            >
              Để sau (Tạm dừng đồng bộ)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
