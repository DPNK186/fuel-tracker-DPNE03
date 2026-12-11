import { db } from '../db/db';
import { secureTokenStore } from './secureTokenStore';

// Di trú an toàn token cũ từ localStorage sang bộ nhớ RAM + WebCrypto Vault
secureTokenStore.migrateLegacyTokens().catch(() => {});

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '425147321997-ojjgks40prnbj1npse9c7o4jqjms4gp9.apps.googleusercontent.com';
const OAUTH_WORKER_URL = (import.meta.env.VITE_OAUTH_WORKER_URL || 'https://fuel-tracker-dpne03.dpn-e103a.workers.dev').trim().replace(/\/+$/, '');
const SCOPES = 'https://www.googleapis.com/auth/drive.appdata';
const AUTO_SYNC_INTERVAL_MS = 60 * 60 * 1000; // Tối thiểu 1 giờ giữa các lần auto-sync nền
const WORKER_WARMUP_TTL_MS = 5 * 60 * 1000;   // Cache trạng thái warm-up Worker trong 5 phút
const LAST_AUTO_SYNC_KEY = 'google_drive_last_auto_sync';

const EXTRA_SPECS_KEY = 'vehicle_extra_specs_v1';
const CUSTOM_INTERVALS_KEY = 'maintenance_custom_intervals_v1';
const TIRE_CACHE_KEY = 'ai_tire_advice_cache_v2';
const MAINTENANCE_CACHE_KEY = 'ai_maintenance_advice_cache_v1';
const UTILITIES_UPDATED_AT_KEY = 'utilities_last_updated_at';

function readStorageJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function exportUtilitiesData() {
  return {
    extraSpecsByVehicle: readStorageJson(EXTRA_SPECS_KEY),
    customIntervalsByVehicle: readStorageJson(CUSTOM_INTERVALS_KEY),
    tireAdviceCache: readStorageJson(TIRE_CACHE_KEY),
    maintenanceAdviceCache: readStorageJson(MAINTENANCE_CACHE_KEY),
    updatedAt: localStorage.getItem(UTILITIES_UPDATED_AT_KEY) || null
  };
}

function applyUtilitiesData(utilitiesData) {
  if (!utilitiesData || typeof utilitiesData !== 'object') return;
  try {
    if (utilitiesData.extraSpecsByVehicle && typeof utilitiesData.extraSpecsByVehicle === 'object') {
      localStorage.setItem(EXTRA_SPECS_KEY, JSON.stringify(utilitiesData.extraSpecsByVehicle));
    }
    if (utilitiesData.customIntervalsByVehicle && typeof utilitiesData.customIntervalsByVehicle === 'object') {
      localStorage.setItem(CUSTOM_INTERVALS_KEY, JSON.stringify(utilitiesData.customIntervalsByVehicle));
    }
    if (utilitiesData.tireAdviceCache && typeof utilitiesData.tireAdviceCache === 'object') {
      localStorage.setItem(TIRE_CACHE_KEY, JSON.stringify(utilitiesData.tireAdviceCache));
    }
    if (utilitiesData.maintenanceAdviceCache && typeof utilitiesData.maintenanceAdviceCache === 'object') {
      localStorage.setItem(MAINTENANCE_CACHE_KEY, JSON.stringify(utilitiesData.maintenanceAdviceCache));
    }
    if (utilitiesData.updatedAt) {
      localStorage.setItem(UTILITIES_UPDATED_AT_KEY, utilitiesData.updatedAt);
    }
    window.dispatchEvent(new CustomEvent('utilities-data-updated'));
  } catch (err) {
    console.warn('Không thể ghi dữ liệu Tiện ích vào localStorage:', err);
  }
}

function parseTimestampMs(iso) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function mergeUtilitiesData(localUtils = {}, cloudUtils = {}, vehicleIdRemap = new Map(), contentDecisions = {}) {
  const remapVehicleKey = (vKey) => {
    const mapped = vehicleIdRemap.get(vKey) ?? vehicleIdRemap.get(Number(vKey)) ?? vKey;
    return mapped !== undefined && mapped !== null ? mapped.toString() : vKey;
  };

  const localTs = parseTimestampMs(localUtils?.updatedAt);
  const cloudTs = parseTimestampMs(cloudUtils?.updatedAt);
  const explicitChoice = contentDecisions?.utilities_config;
  const preferCloud =
    explicitChoice === 'use_cloud'
      ? true
      : explicitChoice === 'use_local'
      ? false
      : cloudTs > localTs;

  const mergeByVehicleId = (localMap = {}, cloudMap = {}) => {
    const out = {};
    const first = preferCloud ? localMap : cloudMap;
    const second = preferCloud ? cloudMap : localMap;

    Object.entries(first || {}).forEach(([vKey, val]) => {
      if (!val || typeof val !== 'object') return;
      const targetKey = remapVehicleKey(vKey);
      out[targetKey] = { ...(out[targetKey] || {}), ...val };
    });
    Object.entries(second || {}).forEach(([vKey, val]) => {
      if (!val || typeof val !== 'object') return;
      const targetKey = remapVehicleKey(vKey);
      out[targetKey] = { ...(out[targetKey] || {}), ...val };
    });
    return out;
  };

  const mergeCacheMaps = (localCache = {}, cloudCache = {}) => {
    const out = { ...(cloudCache || {}) };
    Object.entries(localCache || {}).forEach(([key, localEntry]) => {
      if (!localEntry || typeof localEntry !== 'object') return;
      const cloudEntry = out[key];
      if (!cloudEntry || (Number(localEntry.cachedAt) || 0) >= (Number(cloudEntry.cachedAt) || 0)) {
        out[key] = localEntry;
      }
    });
    const entries = Object.entries(out)
      .sort((a, b) => (Number(b[1]?.cachedAt) || 0) - (Number(a[1]?.cachedAt) || 0))
      .slice(0, 25);
    return Object.fromEntries(entries);
  };

  const bestUpdatedAt =
    explicitChoice === 'use_cloud'
      ? cloudUtils?.updatedAt || new Date().toISOString()
      : explicitChoice === 'use_local'
      ? localUtils?.updatedAt || new Date().toISOString()
      : [localUtils?.updatedAt, cloudUtils?.updatedAt]
          .filter(Boolean)
          .sort((a, b) => parseTimestampMs(b) - parseTimestampMs(a))[0] || new Date().toISOString();

  return {
    extraSpecsByVehicle: mergeByVehicleId(localUtils?.extraSpecsByVehicle, cloudUtils?.extraSpecsByVehicle),
    customIntervalsByVehicle: mergeByVehicleId(localUtils?.customIntervalsByVehicle, cloudUtils?.customIntervalsByVehicle),
    tireAdviceCache: mergeCacheMaps(localUtils?.tireAdviceCache, cloudUtils?.tireAdviceCache),
    maintenanceAdviceCache: mergeCacheMaps(localUtils?.maintenanceAdviceCache, cloudUtils?.maintenanceAdviceCache),
    updatedAt: bestUpdatedAt
  };
}

// Hàm trợ giúp đọc thông tin lỗi an toàn
async function parseErrorResponse(response) {
  try {
    const rawText = await response.text();
    try {
      const errData = JSON.parse(rawText);
      return errData.error?.message || response.statusText || 'Lỗi không xác định';
    } catch {
      return rawText || response.statusText || 'Lỗi không xác định';
    }
  } catch {
    return response.statusText || 'Lỗi không xác định';
  }
}

// Thực hiện ghi dữ liệu đã restore vào Dexie
export async function importToDB(data) {
  // 1. Xác thực cấu trúc dữ liệu nghiêm ngặt (Schema Validation) trước khi xóa dữ liệu cũ
  if (!data || data.version !== 1 || !Array.isArray(data.vehicles) || !Array.isArray(data.refuelings) || !Array.isArray(data.expenses)) {
    throw new Error('Định dạng dữ liệu không hợp lệ hoặc thiếu thông tin phiên bản.');
  }

  // Tương thích ngược: Đảm bảo các phương tiện đều có updatedAt khi nhập vào máy
  const nowIso = new Date().toISOString();
  const sanitizedVehicles = data.vehicles.map(v => ({
    ...v,
    updatedAt: v.updatedAt || nowIso
  }));

  // 2. Thực hiện xóa và thêm mới trong một Transaction để đảm bảo tính nguyên tử
  await db.transaction('rw', db.vehicles, db.refuelings, db.expenses, async () => {
    // Xóa song song dữ liệu cũ (Tối ưu hóa hiệu năng)
    await Promise.all([
      db.vehicles.clear(),
      db.refuelings.clear(),
      db.expenses.clear()
    ]);

    // Thêm song song dữ liệu mới (Tối ưu hóa hiệu năng)
    await Promise.all([
      db.vehicles.bulkAdd(sanitizedVehicles),
      db.refuelings.bulkAdd(data.refuelings),
      db.expenses.bulkAdd(data.expenses)
    ]);
  });

  // 3. Khôi phục thông tin xe bổ sung, mốc bảo dưỡng & cache AI (nếu có)
  if (data.utilitiesData) {
    applyUtilitiesData(data.utilitiesData);
  }
}

// Kiểm tra xem cơ sở dữ liệu IndexedDB hiện tại đang trống hoặc chỉ chứa dữ liệu mẫu
export async function isLocalDBEmptyOrSample() {
  try {
    const vehicles = await db.vehicles.toArray();
    if (vehicles.length === 0) return true;
    if (vehicles.length === 1) {
      const v = vehicles[0];
      // Xe Honda Vision có biển số '29A-123.45' là xe mẫu mặc định được populate
      if (v.plateNumber === '29A-123.45') {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

// Chuẩn hóa biển số xe (Xóa khoảng trắng, dấu chấm, dấu gạch ngang và đưa về chữ hoa)
export function normalizePlate(plate) {
  if (!plate) return '';
  return plate.toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const DELETED_VEHICLES_KEY = 'fuel_tracker_deleted_vehicles';

// Lấy danh sách các xe đã bị xóa tại thiết bị
export function getDeletedVehicles() {
  try {
    const raw = localStorage.getItem(DELETED_VEHICLES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Lưu vết một xe vừa bị xóa tại thiết bị
export function trackDeletedVehicle(vehicle) {
  if (!vehicle) return;
  try {
    const list = getDeletedVehicles();
    const normPlate = normalizePlate(vehicle.plateNumber);
    // Loại bỏ mục cũ nếu có để cập nhật mốc thời gian deletedAt mới nhất
    const filtered = list.filter(item => {
      const matchId = (vehicle.id && (item.id === vehicle.id || item.id?.toString() === vehicle.id?.toString()));
      const matchPlate = (normPlate && normalizePlate(item.plateNumber) === normPlate);
      return !matchId && !matchPlate;
    });

    filtered.push({
      id: vehicle.id,
      name: vehicle.name || 'Phương tiện không tên',
      plateNumber: vehicle.plateNumber || '',
      type: vehicle.type || 'Motorcycle',
      tankCapacity: vehicle.tankCapacity || null,
      deletedAt: new Date().toISOString()
    });

    localStorage.setItem(DELETED_VEHICLES_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error('Lỗi lưu vết xe đã xóa:', e);
  }
}

// Dọn dẹp một xe khỏi danh sách theo dõi xe đã xóa (sau khi đã xóa trên Cloud hoặc khôi phục về máy)
export function removeDeletedVehicle(identifier) {
  if (!identifier) return;
  try {
    let list = getDeletedVehicles();
    const normInput = typeof identifier === 'string' ? normalizePlate(identifier) : '';
    list = list.filter(item => {
      if (item.id === identifier || item.id?.toString() === identifier?.toString()) return false;
      if (normInput && normalizePlate(item.plateNumber) === normInput) return false;
      return true;
    });
    localStorage.setItem(DELETED_VEHICLES_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Lỗi dọn dẹp xe đã xóa:', e);
  }
}

// Xóa sạch danh sách theo dõi xe đã xóa
export function clearDeletedVehicles() {
  localStorage.removeItem(DELETED_VEHICLES_KEY);
}

// Hợp nhất danh sách xe từ Local và Cloud (Tự động gộp các xe có cùng biển số xe)
function mergeVehicles(localList = [], cloudList = []) {
  const mergedVehiclesMap = new Map();
  const vehicleIdRemap = new Map();

  const allVehicles = [...cloudList, ...localList].filter(Boolean);

  allVehicles.forEach(v => {
    if (!v || !v.id) return;
    const vId = v.id;
    const normPlate = normalizePlate(v.plateNumber);

    let canonicalVehicle = null;

    if (normPlate) {
      canonicalVehicle = Array.from(mergedVehiclesMap.values()).find(
        existing => normalizePlate(existing.plateNumber) === normPlate
      );
    }

    if (!canonicalVehicle && mergedVehiclesMap.has(vId)) {
      canonicalVehicle = mergedVehiclesMap.get(vId);
    }

    if (canonicalVehicle) {
      const canonicalId = canonicalVehicle.id;
      vehicleIdRemap.set(vId, canonicalId);
      vehicleIdRemap.set(vId.toString(), canonicalId);
      if (!isNaN(Number(vId))) vehicleIdRemap.set(Number(vId), canonicalId);

      const bestUpdatedAt = [canonicalVehicle.updatedAt, v.updatedAt]
        .filter(Boolean)
        .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

      const mergedObj = {
        ...canonicalVehicle,
        ...v,
        id: canonicalId,
        name: canonicalVehicle.name || v.name,
        plateNumber: canonicalVehicle.plateNumber || v.plateNumber,
        tankCapacity: canonicalVehicle.tankCapacity || v.tankCapacity,
        updatedAt: bestUpdatedAt
      };
      mergedVehiclesMap.set(canonicalId, mergedObj);
    } else {
      mergedVehiclesMap.set(vId, { ...v });
      vehicleIdRemap.set(vId, vId);
      vehicleIdRemap.set(vId.toString(), vId);
      if (!isNaN(Number(vId))) vehicleIdRemap.set(Number(vId), vId);
    }
  });

  return {
    vehicles: Array.from(mergedVehiclesMap.values()),
    vehicleIdRemap
  };
}

// Hợp nhất lịch sử đổ xăng từ Local và Cloud
function mergeRefuelings(localList = [], cloudList = [], vehicleIdRemap = new Map()) {
  const map = new Map();

  const getCanonicalVehicleId = (vId) => {
    if (!vId) return vId;
    return vehicleIdRemap.get(vId) ?? vehicleIdRemap.get(Number(vId)) ?? vehicleIdRemap.get(vId.toString()) ?? vId;
  };

  const processItem = (item) => {
    if (!item) return null;
    const canonicalVehicleId = getCanonicalVehicleId(item.vehicleId);
    return { ...item, vehicleId: canonicalVehicleId };
  };

  const getRefuelingSignature = (item) => {
    if (!item) return '';
    if (item.id) return `id_${item.id}`;
    return `sig_${item.vehicleId}_${item.date}_${item.odometer}_${item.totalCost}`;
  };

  cloudList.forEach(rawItem => {
    const item = processItem(rawItem);
    if (!item) return;
    const key = getRefuelingSignature(item);
    if (key) map.set(key, { ...item });
  });

  localList.forEach(rawItem => {
    const item = processItem(rawItem);
    if (!item) return;
    const key = getRefuelingSignature(item);
    const existing = map.get(key);
    if (existing) {
      map.set(key, { ...existing, ...item });
    } else {
      const foundMatching = Array.from(map.values()).find(c => 
        c.vehicleId?.toString() === item.vehicleId?.toString() &&
        c.date === item.date &&
        Math.abs(Number(c.odometer || 0) - Number(item.odometer || 0)) < 0.1 &&
        Math.abs(Number(c.totalCost || 0) - Number(item.totalCost || 0)) < 1
      );
      if (foundMatching) {
        const foundKey = getRefuelingSignature(foundMatching);
        map.set(foundKey, { ...foundMatching, ...item, id: foundMatching.id });
      } else {
        map.set(key, { ...item });
      }
    }
  });

  const merged = Array.from(map.values());
  merged.sort((a, b) => new Date(a.date) - new Date(b.date));
  return merged;
}

function countExpenseTags(exp) {
  const m = Array.isArray(exp?.maintenanceItems) ? exp.maintenanceItems.length : 0;
  const r = Array.isArray(exp?.repairCategories) ? exp.repairCategories.length : 0;
  const c = Array.isArray(exp?.customTags) ? exp.customTags.length : 0;
  return m + r + c;
}

function normalizeTagList(list) {
  return Array.isArray(list) ? [...new Set(list)].sort() : [];
}

function areExpensesDifferent(a, b) {
  if (!a || !b) return false;
  if ((a.notes || '').trim() !== (b.notes || '').trim()) return true;
  if (a.category !== b.category) return true;
  if (Math.abs(Number(a.amount || 0) - Number(b.amount || 0)) >= 1) return true;
  if ((Number(a.odometer) || 0) !== (Number(b.odometer) || 0)) return true;
  if (JSON.stringify(normalizeTagList(a.maintenanceItems)) !== JSON.stringify(normalizeTagList(b.maintenanceItems))) return true;
  if (JSON.stringify(normalizeTagList(a.repairCategories)) !== JSON.stringify(normalizeTagList(b.repairCategories))) return true;
  if (JSON.stringify(normalizeTagList(a.customTags)) !== JSON.stringify(normalizeTagList(b.customTags))) return true;
  return false;
}

function resolveExpensePair(cloudItem, localItem, explicitChoice) {
  if (explicitChoice === 'use_cloud') {
    return { ...localItem, ...cloudItem, id: cloudItem.id ?? localItem.id };
  }
  if (explicitChoice === 'use_local') {
    return { ...cloudItem, ...localItem, id: cloudItem.id ?? localItem.id };
  }

  const cloudTs = parseTimestampMs(cloudItem.updatedAt);
  const localTs = parseTimestampMs(localItem.updatedAt);

  // Nếu có mốc thời gian updatedAt -> bản mới hơn thắng
  if (cloudTs > 0 || localTs > 0) {
    if (cloudTs > localTs) {
      return { ...localItem, ...cloudItem, id: cloudItem.id ?? localItem.id };
    }
    if (localTs > cloudTs) {
      return { ...cloudItem, ...localItem, id: cloudItem.id ?? localItem.id };
    }
  }

  // Không có updatedAt rõ ràng -> bảo toàn thẻ phân loại đầy đủ hơn (không để mảng rỗng đè mảng có thẻ)
  const cloudTags = countExpenseTags(cloudItem);
  const localTags = countExpenseTags(localItem);
  const base = cloudTags >= localTags ? { ...localItem, ...cloudItem } : { ...cloudItem, ...localItem };
  return {
    ...base,
    id: cloudItem.id ?? localItem.id,
    maintenanceItems: Array.from(new Set([...(cloudItem.maintenanceItems || []), ...(localItem.maintenanceItems || [])])),
    repairCategories: Array.from(new Set([...(cloudItem.repairCategories || []), ...(localItem.repairCategories || [])])),
    customTags: Array.from(new Set([...(cloudItem.customTags || []), ...(localItem.customTags || [])])).slice(0, 4)
  };
}

// Hợp nhất các khoản chi phí từ Local và Cloud (tôn trọng updatedAt và quyết định đối soát)
function mergeExpenses(localList = [], cloudList = [], vehicleIdRemap = new Map(), contentDecisions = {}) {
  const map = new Map();

  const getCanonicalVehicleId = (vId) => {
    if (!vId) return vId;
    return vehicleIdRemap.get(vId) ?? vehicleIdRemap.get(Number(vId)) ?? vehicleIdRemap.get(vId.toString()) ?? vId;
  };

  const processItem = (item) => {
    if (!item) return null;
    const canonicalVehicleId = getCanonicalVehicleId(item.vehicleId);
    return { ...item, vehicleId: canonicalVehicleId };
  };

  const getExpenseSignature = (item) => {
    if (!item) return '';
    if (item.id) return `id_${item.id}`;
    return `sig_${item.vehicleId}_${item.date}_${item.amount}_${item.category}`;
  };

  cloudList.forEach(rawItem => {
    const item = processItem(rawItem);
    if (!item) return;
    const key = getExpenseSignature(item);
    if (key) map.set(key, { ...item });
  });

  localList.forEach(rawItem => {
    const item = processItem(rawItem);
    if (!item) return;
    const key = getExpenseSignature(item);
    const existing = map.get(key);
    if (existing) {
      const conflictKey = `expense_${key}`;
      map.set(key, resolveExpensePair(existing, item, contentDecisions[conflictKey]));
    } else {
      const foundMatching = Array.from(map.values()).find(c =>
        c.vehicleId?.toString() === item.vehicleId?.toString() &&
        c.date === item.date &&
        c.category === item.category &&
        Math.abs(Number(c.amount || 0) - Number(item.amount || 0)) < 1
      );
      if (foundMatching) {
        const foundKey = getExpenseSignature(foundMatching);
        const conflictKey = `expense_${foundKey}`;
        map.set(foundKey, resolveExpensePair(foundMatching, item, contentDecisions[conflictKey]));
      } else {
        map.set(key, { ...item });
      }
    }
  });

  const merged = Array.from(map.values());
  merged.sort((a, b) => new Date(a.date) - new Date(b.date));
  return merged;
}

export const googleDriveService = {
  // Timer lưu trữ retry ngầm
  retryTimer: null,

  // Timer duy trì token ngầm
  proactiveRefreshTimer: null,

  // Google GIS Token Client (Fallback khi chưa cấu hình Cloudflare Worker)
  tokenClient: null,

  // Google GIS Code Client (Dùng khi đã cấu hình Cloudflare Worker để giữ Refresh Token vĩnh viễn)
  codeClient: null,

  // Các Promise resolve khi nhận callback từ GIS
  pendingResolvers: [],

  // Trạng thái Online-first Worker Warm-up & Kiểm soát đồng bộ song song (Manual ưu tiên cao hơn Auto)
  workerWarmupPromise: null,
  lastWorkerWarmupAt: 0,
  workerHealth: { ok: false, configured: false, geminiConfigured: false },
  autoSyncPromise: null,
  abortAutoSyncRequested: false,
  manualSyncInProgress: false,

  // Đánh thức Cloudflare Worker (Online-first) để sẵn sàng cho cả Gemini AI và Google Drive Sync
  async warmupWorker(force = false) {
    if (!OAUTH_WORKER_URL || !navigator.onLine) {
      return this.workerHealth;
    }

    const now = Date.now();
    if (!force && this.workerHealth.ok && (now - this.lastWorkerWarmupAt) < WORKER_WARMUP_TTL_MS) {
      return this.workerHealth;
    }

    if (this.workerWarmupPromise) {
      return this.workerWarmupPromise;
    }

    this.workerWarmupPromise = (async () => {
      const pingOnce = async (timeoutMs) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(`${OAUTH_WORKER_URL}/health`, {
            method: 'GET',
            cache: 'no-store',
            signal: controller.signal
          });
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      // Thử ping lần 1 (6s), nếu cold-start chậm thì retry thêm 1 lần nữa (8s)
      let data = await pingOnce(6000);
      if (!data && navigator.onLine) {
        data = await pingOnce(8000);
      }

      if (data && data.ok) {
        this.workerHealth = {
          ok: true,
          configured: Boolean(data.configured),
          geminiConfigured: Boolean(data.geminiConfigured)
        };
        this.lastWorkerWarmupAt = Date.now();
        window.dispatchEvent(new CustomEvent('worker-status-updated', { detail: this.workerHealth }));

        // Chủ động gia hạn access_token ngầm ngay khi Worker thức dậy nếu đã kết nối Drive
        if (this.isConnected() && !this.getAccessToken() && this.hasRefreshToken()) {
          await this.refreshTokenViaWorker();
        }
      }

      return this.workerHealth;
    })().finally(() => {
      this.workerWarmupPromise = null;
    });

    return this.workerWarmupPromise;
  },

  // Kiểm tra xem đã đủ điều kiện chạy Auto-Sync nền chưa (tối thiểu 1 giờ kể từ lần đồng bộ gần nhất)
  shouldRunBackgroundAutoSync() {
    if (!navigator.onLine) return false;
    if (!this.isConnected()) return false;
    if (this.manualSyncInProgress || this.autoSyncPromise) return false;

    const lastAuto = parseInt(localStorage.getItem(LAST_AUTO_SYNC_KEY) || '0', 10);
    const lastSyncedIso = localStorage.getItem('google_drive_last_synced');
    const lastSyncedMs = lastSyncedIso ? new Date(lastSyncedIso).getTime() : 0;
    const latestSyncMs = Math.max(
      Number.isFinite(lastAuto) ? lastAuto : 0,
      Number.isFinite(lastSyncedMs) ? lastSyncedMs : 0
    );

    if (latestSyncMs > 0 && (Date.now() - latestSyncMs) < AUTO_SYNC_INTERVAL_MS) {
      return false;
    }

    return true;
  },

  // Đánh dấu bắt đầu thao tác Sync thủ công: ưu tiên cao hơn Auto-sync, preempt hoặc chờ gọn nếu Auto-sync đang ghi
  async beginManualSync() {
    this.manualSyncInProgress = true;
    this.abortAutoSyncRequested = true;

    if (this.autoSyncPromise) {
      // Fallback an toàn: chờ Auto-sync hiện tại thoát sớm hoặc hoàn tất ghi DB (tối đa 8 giây) để tránh xung đột Dexie/Drive
      await Promise.race([
        this.autoSyncPromise.catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 8000))
      ]);
    }
  },

  endManualSync() {
    this.manualSyncInProgress = false;
    this.abortAutoSyncRequested = false;
  },

  // Auto-sync Backup chạy ngầm (tối thiểu 1 giờ/lần, không bật popup, nhường quyền ngay nếu người dùng bấm Sync thủ công)
  async runBackgroundAutoSync() {
    if (!this.shouldRunBackgroundAutoSync()) {
      return { skipped: true };
    }

    this.abortAutoSyncRequested = false;

    this.autoSyncPromise = (async () => {
      try {
        // 1. Đảm bảo có token hợp lệ hoàn toàn ngầm (không mở popup)
        const token = await this.ensureValidToken();
        if (!token || this.abortAutoSyncRequested || this.manualSyncInProgress) {
          return { skipped: true, reason: 'preempted_or_no_token' };
        }

        // 2. Đối chiếu chênh lệch xe trước khi tự động gộp
        const checkResult = await this.inspectDiscrepancies();
        if (this.abortAutoSyncRequested || this.manualSyncInProgress) {
          return { skipped: true, reason: 'preempted_before_write' };
        }

        // 3. Nếu phát hiện chênh lệch xe HOẶC vênh nội dung chi phí/tiện ích -> dừng an toàn, không tự ý ghi đè ngầm
        if (
          (checkResult.discrepancies && checkResult.discrepancies.length > 0) ||
          (checkResult.contentConflicts && checkResult.contentConflicts.length > 0)
        ) {
          localStorage.setItem(LAST_AUTO_SYNC_KEY, Date.now().toString());
          localStorage.setItem('google_drive_unsynced_changes', 'true');
          window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
          return { skipped: true, reason: 'discrepancies_need_manual_review' };
        }

        // 4. Không có xung đột 2 chiều -> tự động hợp nhất (Fast-forward) và sao lưu ngầm
        const result = await this.executeMergeWithDecisions(
          checkResult.cloudData,
          checkResult.localData,
          [],
          checkResult.autoContentDecisions || {}
        );
        localStorage.setItem(LAST_AUTO_SYNC_KEY, Date.now().toString());
        return { synced: true, result };
      } catch (err) {
        console.warn('Background auto-sync skipped:', err?.message || err);
        return { skipped: true, error: err?.message };
      } finally {
        this.autoSyncPromise = null;
      }
    })();

    return this.autoSyncPromise;
  },

  // Kiểm tra xem app có đang bật chế độ gia hạn tự động qua Cloudflare Worker không
  isWorkerAuthEnabled() {
    return Boolean(OAUTH_WORKER_URL);
  },

  // Kiểm tra xem đã lưu refresh_token bảo mật trong Vault để tự gia hạn ngầm chưa
  hasRefreshToken() {
    return secureTokenStore.hasRefreshTokenSync();
  },

  // Lưu thông tin token bảo mật (Access Token trong RAM, Refresh Token mã hóa AES-GCM trong IndexedDB Vault)
  async saveTokenSession(accessToken, expiresIn, refreshToken = null) {
    const ttlSeconds = parseInt(expiresIn, 10) || 3600;

    secureTokenStore.setAccessToken(accessToken, ttlSeconds);
    localStorage.setItem('google_logged_in', 'true');
    if (refreshToken) {
      await secureTokenStore.saveRefreshToken(refreshToken);
    }

    this.scheduleProactiveRefresh(ttlSeconds);
  },

  // Chờ thư viện Google GIS SDK sẵn sàng qua sự kiện load (không dùng polling setInterval)
  waitForGoogleSDK(timeoutMs = 5000) {
    return new Promise((resolve) => {
      if (window.google?.accounts?.oauth2) {
        resolve(true);
        return;
      }

      if (typeof document === 'undefined') {
        resolve(false);
        return;
      }

      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (scriptEl) {
          scriptEl.removeEventListener('load', onLoad);
          scriptEl.removeEventListener('error', onError);
        }
        resolve(ok);
      };

      const onLoad = () => finish(Boolean(window.google?.accounts?.oauth2));
      const onError = () => finish(false);

      const timer = setTimeout(() => {
        finish(Boolean(window.google?.accounts?.oauth2));
      }, timeoutMs);

      let scriptEl = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.src = 'https://accounts.google.com/gsi/client';
        scriptEl.async = true;
        scriptEl.defer = true;
        document.head.appendChild(scriptEl);
      }

      scriptEl.addEventListener('load', onLoad, { once: true });
      scriptEl.addEventListener('error', onError, { once: true });
    });
  },

  // Khởi tạo Google Token Client (GIS Token Model)
  initTokenClient() {
    if (this.tokenClient) return this.tokenClient;
    if (!window.google?.accounts?.oauth2) return null;

    this.tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: async (tokenResponse) => {
        const isError = !!tokenResponse.error;
        if (!isError) {
          await this.saveTokenSession(tokenResponse.access_token, tokenResponse.expires_in);
          window.dispatchEvent(new CustomEvent('google-drive-login-success'));
        } else {
          console.error('Google OAuth Callback Error:', tokenResponse.error);
        }

        const resolvers = [...this.pendingResolvers];
        this.pendingResolvers = [];
        resolvers.forEach(resolve => resolve(!isError));
      }
    });

    return this.tokenClient;
  },

  // Khởi tạo Google Code Client (GIS Code Model + Cloudflare Worker để giữ Refresh Token)
  initCodeClient() {
    if (this.codeClient) return this.codeClient;
    if (!window.google?.accounts?.oauth2 || !OAUTH_WORKER_URL) return null;

    this.codeClient = window.google.accounts.oauth2.initCodeClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      ux_mode: 'popup',
      access_type: 'offline',
      prompt: 'consent',
      callback: async (codeResponse) => {
        if (codeResponse.error || !codeResponse.code) {
          console.error('Google OAuth Code Error:', codeResponse.error);
          return;
        }

        try {
          const res = await fetch(`${OAUTH_WORKER_URL}/exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              code: codeResponse.code,
              redirect_uri: 'postmessage'
            })
          });

          const data = await res.json();
          if (!res.ok || !data.access_token) {
            throw new Error(data.error || 'Không thể đổi mã xác thực từ Cloudflare Worker');
          }

          await this.saveTokenSession(data.access_token, data.expires_in, data.refresh_token);
          window.dispatchEvent(new CustomEvent('google-drive-login-success'));
        } catch (err) {
          console.error('Cloudflare Worker token exchange failed:', err);
          alert('Đăng nhập Google thất bại: ' + err.message);
        }
      }
    });

    return this.codeClient;
  },

  // Gia hạn access_token hoàn toàn ngầm thông qua Cloudflare Worker + Refresh Token đã mã hóa
  async refreshTokenViaWorker() {
    if (!OAUTH_WORKER_URL) return false;
    const refreshToken = await secureTokenStore.getRefreshToken();
    if (!refreshToken) return false;

    try {
      const res = await fetch(`${OAUTH_WORKER_URL}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken })
      });

      const data = await res.json();
      if (!res.ok || !data.access_token) {
        if (data.code === 'invalid_grant') {
          // Refresh token đã bị thu hồi hoặc hết hạn (chế độ Testing > 7 ngày)
          await secureTokenStore.clearRefreshToken();
        }
        return false;
      }

      await this.saveTokenSession(data.access_token, data.expires_in);
      window.dispatchEvent(new CustomEvent('google-drive-login-success'));
      return true;
    } catch (err) {
      console.error('Worker silent refresh failed:', err);
      return false;
    }
  },

  // Đặt lịch làm mới token ngầm trước khi token hết hạn 15 phút (hoặc tối thiểu 30 giây)
  scheduleProactiveRefresh(expiresInSeconds) {
    if (this.proactiveRefreshTimer) {
      clearTimeout(this.proactiveRefreshTimer);
      this.proactiveRefreshTimer = null;
    }

    // Thời điểm làm mới: Trước khi hết hạn 15 phút (900s), tối thiểu sau 30 giây
    const refreshDelayMs = Math.max(30000, (expiresInSeconds - 900) * 1000);

    this.proactiveRefreshTimer = setTimeout(() => {
      if (this.isConnected()) {
        this.refreshTokenSilently();
      }
    }, refreshDelayMs);
  },

  // Lấy Access Token từ bộ nhớ RAM (chỉ trả về nếu còn hạn tối thiểu 60 giây)
  getAccessToken() {
    return secureTokenStore.getAccessToken();
  },

  // Đảm bảo lấy được Access Token hợp lệ (tự động thử gia hạn ngầm trước khi trả về null)
  async ensureValidToken() {
    const existing = this.getAccessToken();
    if (existing) return existing;

    if (this.isConnected()) {
      const refreshed = await this.refreshTokenSilently();
      if (refreshed) {
        return this.getAccessToken();
      }
    }

    return null;
  },

  // Gọi đăng nhập Google hiển thị Popup
  async login() {
    if (!CLIENT_ID) {
      alert('Thiếu cấu hình VITE_GOOGLE_CLIENT_ID.');
      return;
    }

    const sdkReady = await this.waitForGoogleSDK(5000);
    if (!sdkReady) {
      alert('Không tải được thư viện đăng nhập Google. Kiểm tra mạng rồi thử lại.');
      return;
    }

    if (this.isWorkerAuthEnabled()) {
      const codeClient = this.initCodeClient();
      if (codeClient) {
        codeClient.requestCode();
        return;
      }
    }

    const client = this.initTokenClient();
    if (client) {
      // prompt: '' giúp Google bỏ qua màn hình chọn tài khoản/xác nhận quyền nếu trình duyệt đã nhớ phiên
      client.requestAccessToken({ prompt: '' });
    }
  },

  // Làm mới token ngầm không hiện popup (ưu tiên Cloudflare Worker, fallback GIS prompt: 'none')
  async refreshTokenSilently() {
    if (this.isWorkerAuthEnabled() && this.hasRefreshToken()) {
      const ok = await this.refreshTokenViaWorker();
      if (ok) return true;
    }

    const sdkReady = await this.waitForGoogleSDK(5000);
    if (!sdkReady) {
      return false;
    }

    return new Promise((resolve) => {
      const client = this.initTokenClient();
      if (!client) {
        resolve(false);
        return;
      }

      let settled = false;
      const done = (result) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          resolve(result);
        }
      };

      // Timeout an toàn 4 giây tránh treo nếu trình duyệt chặn third-party cookie
      const timeoutId = setTimeout(() => {
        this.pendingResolvers = this.pendingResolvers.filter(r => r !== done);
        done(false);
      }, 4000);

      this.pendingResolvers.push(done);
      client.requestAccessToken({ prompt: 'none' });
    });
  },

  logout() {
    if (this.proactiveRefreshTimer) {
      clearTimeout(this.proactiveRefreshTimer);
      this.proactiveRefreshTimer = null;
    }

    const currentToken = secureTokenStore.getAccessToken();
    if (currentToken && window.google?.accounts?.oauth2?.revoke) {
      try {
        window.google.accounts.oauth2.revoke(currentToken, () => {});
      } catch {
        // Bỏ qua lỗi revoke khi offline
      }
    }
    if (window.google?.accounts?.id?.disableAutoSelect) {
      try {
        window.google.accounts.id.disableAutoSelect();
      } catch {
        // Bỏ qua
      }
    }

    secureTokenStore.clearAccessToken();
    secureTokenStore.clearRefreshToken().catch(() => {});

    localStorage.removeItem('google_logged_in');
    localStorage.removeItem('google_drive_last_synced');
    localStorage.removeItem('google_drive_last_synced_cloud_timestamp');
    localStorage.removeItem('google_drive_unsynced_changes');
    localStorage.removeItem(LAST_AUTO_SYNC_KEY);
    window.dispatchEvent(new CustomEvent('google-drive-logout'));
  },

  // Kiểm tra xem đã kết nối tài khoản chưa (dựa trên cờ logged_in)
  isConnected() {
    return localStorage.getItem('google_logged_in') === 'true';
  },

  // Đồng bộ: Sao lưu dữ liệu lên Google Drive AppData
  async backup(data) {
    const token = await this.ensureValidToken();
    if (!token) throw new Error('Chưa đăng nhập Google');

    const fileName = 'fuel_tracker_backup.json';
    
    // 1. Tìm kiếm xem file backup đã tồn tại chưa trong appDataFolder
    const query = `name='${fileName}' and 'appDataFolder' in parents`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&spaces=appDataFolder`;
    const searchResponse = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    if (!searchResponse.ok) {
      const errMsg = await parseErrorResponse(searchResponse);
      throw new Error(`Kiểm tra file trên Drive thất bại: ${errMsg}`);
    }
    
    const searchResult = await searchResponse.json();
    const existingFile = searchResult.files && searchResult.files[0];
    
    // Chuẩn bị dữ liệu và metadata
    const fileContent = JSON.stringify(data, null, 2);
    const metadata = {
      name: fileName,
      parents: ['appDataFolder']
    };
    
    let uploadUrl = '';
    let method = 'POST';
    
    if (existingFile) {
      // Nếu đã có file, thực hiện cập nhật (update)
      uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${existingFile.id}?uploadType=media`;
      method = 'PATCH';
    } else {
      // Nếu chưa có file, thực hiện tạo mới (create)
      uploadUrl = `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;
      method = 'POST';
    }

    if (method === 'PATCH') {
      // Cập nhật nội dung file hiện tại
      const response = await fetch(uploadUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: fileContent
      });
      
      if (!response.ok) {
        const errMsg = await parseErrorResponse(response);
        throw new Error(`Cập nhật file sao lưu thất bại: ${errMsg}`);
      }
      
      const result = await response.json();
      localStorage.setItem('google_drive_last_synced', new Date().toISOString());
      if (data && data.timestamp) {
        localStorage.setItem('google_drive_last_synced_cloud_timestamp', data.timestamp);
      }
      localStorage.removeItem('google_drive_unsynced_changes');
      return result;
    } else {
      // Multipart upload cho file mới
      const boundary = 'foo_bar_boundary';
      const multipartBody = 
        `\r\n--${boundary}\r\n` +
        `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\n` +
        `Content-Type: application/json\r\n\r\n` +
        `${fileContent}\r\n` +
        `--${boundary}--`;
        
      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body: multipartBody
      });
      
      if (!response.ok) {
        const errMsg = await parseErrorResponse(response);
        throw new Error(`Tạo file sao lưu mới thất bại: ${errMsg}`);
      }
      
      const result = await response.json();
      localStorage.setItem('google_drive_last_synced', new Date().toISOString());
      if (data && data.timestamp) {
        localStorage.setItem('google_drive_last_synced_cloud_timestamp', data.timestamp);
      }
      localStorage.removeItem('google_drive_unsynced_changes');
      return result;
    }
  },

  // Đồng bộ: Phục hồi dữ liệu từ Google Drive
  async restore() {
    const token = await this.ensureValidToken();
    if (!token) throw new Error('Chưa đăng nhập Google');

    const fileName = 'fuel_tracker_backup.json';
    
    // Tìm kiếm file backup
    const query = `name='${fileName}' and 'appDataFolder' in parents`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&spaces=appDataFolder`;
    const searchResponse = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    if (!searchResponse.ok) {
      const errMsg = await parseErrorResponse(searchResponse);
      throw new Error(`Tìm kiếm dữ liệu trên Drive thất bại: ${errMsg}`);
    }
    
    const searchResult = await searchResponse.json();
    const existingFile = searchResult.files && searchResult.files[0];
    
    if (!existingFile) {
      throw new Error('Không tìm thấy bản sao lưu nào trên Google Drive');
    }
    
    // Tải nội dung file bằng ID
    const downloadUrl = `https://www.googleapis.com/drive/v3/files/${existingFile.id}?alt=media`;
    const downloadResponse = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });
    
    if (!downloadResponse.ok) {
      const errMsg = await parseErrorResponse(downloadResponse);
      throw new Error(`Tải file sao lưu thất bại: ${errMsg}`);
    }
    
    return await downloadResponse.json();
  }
};

// Định dạng giờ an toàn không bao giờ throw hoặc sinh ra "Invalid Date"
export function formatSafeTime(dateVal, fallback = 'Không rõ giờ') {
  if (!dateVal) return fallback;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return fallback;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

// Định dạng ngày giờ an toàn
export function formatSafeDateTime(dateVal, fallback = 'Không rõ thời gian') {
  if (!dateVal) return fallback;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return fallback;
  return d.toLocaleString('vi-VN');
}

// Tìm mốc thời gian bản ghi gần nhất (dành cho dữ liệu cũ không có timestamp/updatedAt)
export function getLatestRecordDate(records = [], vehicleId = null) {
  let latestTime = 0;
  let latestDateStr = '';
  
  if (!Array.isArray(records)) return { latestTime: 0, latestDateStr: '' };

  records.forEach(r => {
    if (!r) return;
    if (vehicleId && r.vehicleId?.toString() !== vehicleId?.toString()) return;
    
    if (r.updatedAt) {
      const t = new Date(r.updatedAt).getTime();
      if (!isNaN(t) && t > latestTime) {
        latestTime = t;
        latestDateStr = r.updatedAt;
      }
    }
    if (r.date) {
      const t = new Date(r.date + 'T23:59:59').getTime();
      if (!isNaN(t) && t > latestTime) {
        latestTime = t;
        latestDateStr = r.date;
      }
    }
  });

  return { latestTime, latestDateStr };
}

// Ước tính mốc thời gian gần nhất của một gói dữ liệu backup (nếu data.timestamp bị thiếu)
export function getEstimatedBackupTimestamp(data) {
  if (!data) return 0;
  if (data.timestamp) {
    const t = new Date(data.timestamp).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  const refuelLatest = getLatestRecordDate(data.refuelings);
  const expenseLatest = getLatestRecordDate(data.expenses);
  return Math.max(refuelLatest.latestTime, expenseLatest.latestTime);
}

// Đối chiếu chênh lệch danh sách phương tiện 2 chiều giữa Local và Cloud kèm gợi ý thông minh
export function inspectSyncDiscrepancies(cloudData, localVehicles = [], localRefuelings = [], localExpenses = []) {
  if (!cloudData || !Array.isArray(cloudData.vehicles)) {
    return [];
  }

  const cloudVehicles = cloudData.vehicles;
  const explicitCloudTime = cloudData.timestamp ? new Date(cloudData.timestamp).getTime() : 0;
  const estimatedCloudTime = (explicitCloudTime && !isNaN(explicitCloudTime)) ? explicitCloudTime : getEstimatedBackupTimestamp(cloudData);
  const cloudTimestamp = estimatedCloudTime;
  const hasExplicitCloudTimestamp = !!(explicitCloudTime && !isNaN(explicitCloudTime) && explicitCloudTime > 0);

  const deletedVehicles = getDeletedVehicles();
  const hasEverSynced = !!localStorage.getItem('google_drive_last_synced');

  const discrepancies = [];

  // 1. Kiểm tra Chiều A: Xe có trên Cloud nhưng KHÔNG có ở Local (Missing on Local)
  cloudVehicles.forEach(cv => {
    if (!cv) return;
    const normCloudPlate = normalizePlate(cv.plateNumber);
    const existsLocally = localVehicles.some(lv => {
      const normLocalPlate = normalizePlate(lv.plateNumber);
      return (normCloudPlate && normLocalPlate === normCloudPlate) ||
             (lv.id && cv.id && lv.id.toString() === cv.id.toString());
    });

    if (!existsLocally) {
      // Tìm xem xe này có trong danh sách vừa xóa tại Local không
      const deletedRecord = deletedVehicles.find(dv => {
        const normDelPlate = normalizePlate(dv.plateNumber);
        return (normCloudPlate && normDelPlate === normCloudPlate) ||
               (dv.id && cv.id && dv.id.toString() === cv.id.toString());
      });

      const cloudRefuelings = (cloudData.refuelings || []).filter(r => r.vehicleId?.toString() === cv.id?.toString());
      const cloudExpenses = (cloudData.expenses || []).filter(e => e.vehicleId?.toString() === cv.id?.toString());
      const cloudRefuelingCount = cloudRefuelings.length;
      const cloudExpenseCount = cloudExpenses.length;

      let suggestedAction = 'restore_local';
      let suggestedReason = 'Xe có trên Cloud nhưng chưa có tại máy này.';
      let timeDiffText = '';

      if (deletedRecord) {
        const deletedTime = deletedRecord.deletedAt ? new Date(deletedRecord.deletedAt).getTime() : 0;
        
        if (deletedTime && cloudTimestamp && !isNaN(deletedTime)) {
          if (deletedTime >= cloudTimestamp) {
            suggestedAction = 'delete_cloud';
            const cloudTimeStr = hasExplicitCloudTimestamp ? formatSafeTime(cloudData.timestamp) : 'mốc Cloud';
            suggestedReason = `Bạn vừa xóa xe này trên máy (${formatSafeTime(deletedRecord.deletedAt)}) sau ${cloudTimeStr}.`;
            timeDiffText = `Đã xóa trên máy lúc ${formatSafeDateTime(deletedRecord.deletedAt)}`;
          } else {
            suggestedAction = 'restore_local';
            const cloudTimeStr = hasExplicitCloudTimestamp ? formatSafeDateTime(cloudData.timestamp) : 'mới hơn';
            suggestedReason = `Bản sao lưu trên Cloud (${cloudTimeStr}) có cập nhật mới hơn mốc bạn xóa xe.`;
            timeDiffText = hasExplicitCloudTimestamp 
              ? `Cloud cập nhật lúc ${formatSafeDateTime(cloudData.timestamp)}`
              : 'Cloud có cập nhật mới hơn';
          }
        } else {
          // Trường hợp dữ liệu cũ: xe đã xóa trên máy nhưng thiếu mốc giờ so sánh
          // Quyết định an toàn: người dùng đã chủ động xóa trên máy này -> Gợi ý xóa trên Cloud
          suggestedAction = 'delete_cloud';
          suggestedReason = 'Xe đã từng bị xóa trên máy này trước đó (bản ghi cũ). Gợi ý xóa đồng bộ khỏi Cloud.';
          timeDiffText = deletedRecord.deletedAt 
            ? `Đã xóa trên máy lúc ${formatSafeDateTime(deletedRecord.deletedAt)}` 
            : 'Đã xóa trên thiết bị này (trước v1.3.3)';
        }
      } else {
        // Xe có trên Cloud, chưa từng bị xóa tại máy này
        suggestedAction = 'restore_local';
        suggestedReason = 'Xe có trên Cloud nhưng chưa có tại thiết bị này. Gợi ý tải về để bảo toàn dữ liệu.';
        if (hasExplicitCloudTimestamp) {
          timeDiffText = `Lưu trên Cloud lúc ${formatSafeDateTime(cloudData.timestamp)}`;
        } else {
          const { latestDateStr } = getLatestRecordDate([...cloudRefuelings, ...cloudExpenses]);
          timeDiffText = latestDateStr 
            ? `Dữ liệu Cloud cũ (Gần nhất: ${latestDateStr})` 
            : 'Dữ liệu có sẵn trên Cloud (phiên bản cũ)';
        }
      }

      discrepancies.push({
        id: cv.id,
        name: cv.name,
        plateNumber: cv.plateNumber,
        type: cv.type || 'Motorcycle',
        tankCapacity: cv.tankCapacity,
        direction: 'cloud_only', // Có trên Cloud, thiếu ở Local
        cloudRefuelingCount,
        cloudExpenseCount,
        localRefuelingCount: 0,
        localExpenseCount: 0,
        wasDeletedLocally: !!deletedRecord,
        deletedAt: deletedRecord?.deletedAt || null,
        cloudTimestamp: cloudData.timestamp || null,
        timeDiffText,
        suggestedAction,
        suggestedReason,
        selectedAction: suggestedAction
      });
    }
  });

  // 2. Kiểm tra Chiều B: Xe có ở Local nhưng KHÔNG có trên Cloud (Missing on Cloud)
  if (cloudVehicles.length > 0 || cloudData.timestamp) {
    localVehicles.forEach(lv => {
      if (!lv) return;
      const normLocalPlate = normalizePlate(lv.plateNumber);
      const existsOnCloud = cloudVehicles.some(cv => {
        const normCloudPlate = normalizePlate(cv.plateNumber);
        return (normLocalPlate && normCloudPlate === normLocalPlate) ||
               (lv.id && cv.id && lv.id.toString() === cv.id.toString());
      });

      if (!existsOnCloud) {
        const matchingRefuelings = localRefuelings.filter(r => r.vehicleId?.toString() === lv.id?.toString());
        const matchingExpenses = localExpenses.filter(e => e.vehicleId?.toString() === lv.id?.toString());
        const localRefuelingCount = matchingRefuelings.length;
        const localExpenseCount = matchingExpenses.length;

        const localTime = lv.updatedAt ? new Date(lv.updatedAt).getTime() : 0;
        const hasLocalUpdatedAt = !!(lv.updatedAt && !isNaN(localTime) && localTime > 0);

        let suggestedAction = 'upload_cloud';
        let suggestedReason = 'Xe trên thiết bị chưa có trên Cloud.';
        let timeDiffText = '';

        if (hasLocalUpdatedAt) {
          // Xe có timestamp cụ thể
          if (hasEverSynced && cloudTimestamp && localTime < cloudTimestamp) {
            // Thiết bị này đã từng sync, xe được tạo trước mốc Cloud mới nhất -> Đã bị xóa trên Cloud từ máy khác
            suggestedAction = 'delete_local';
            const cloudTimeStr = hasExplicitCloudTimestamp ? formatSafeTime(cloudData.timestamp) : 'mới hơn';
            suggestedReason = `Xe đã bị xóa khỏi Cloud từ thiết bị khác (${cloudTimeStr}).`;
            timeDiffText = hasExplicitCloudTimestamp 
              ? `Cloud cập nhật mới hơn (${formatSafeDateTime(cloudData.timestamp)})` 
              : 'Cloud có cập nhật mới hơn';
          } else {
            suggestedAction = 'upload_cloud';
            suggestedReason = `Xe được tạo/cập nhật trên máy lúc ${formatSafeTime(lv.updatedAt)} (mới hơn Cloud).`;
            timeDiffText = `Tạo/sửa trên máy lúc ${formatSafeDateTime(lv.updatedAt)}`;
          }
        } else {
          // DỮ LIỆU CŨ: Xe trên máy tạo từ các phiên bản trước (chưa có trường updatedAt)
          // NGUYÊN TẮC BẢO TOÀN DỮ LIỆU: Tuyệt đối KHÔNG tự động gợi ý delete_local với data cũ!
          suggestedAction = 'upload_cloud';
          const { latestDateStr } = getLatestRecordDate([...matchingRefuelings, ...matchingExpenses]);
          suggestedReason = 'Dữ liệu xe sẵn có trên thiết bị (phiên bản trước chưa có tem giờ). Gợi ý giữ lại và tải lên Cloud.';
          timeDiffText = latestDateStr 
            ? `Dữ liệu trên máy (Gần nhất: ${latestDateStr})` 
            : 'Dữ liệu trên thiết bị hiện tại (trước v1.3.3)';
        }

        discrepancies.push({
          id: lv.id,
          name: lv.name,
          plateNumber: lv.plateNumber,
          type: lv.type || 'Motorcycle',
          tankCapacity: lv.tankCapacity,
          direction: 'local_only', // Có ở Local, thiếu trên Cloud
          cloudRefuelingCount: 0,
          cloudExpenseCount: 0,
          localRefuelingCount,
          localExpenseCount,
          wasDeletedLocally: false,
          deletedAt: null,
          localUpdatedAt: lv.updatedAt || null,
          cloudTimestamp: cloudData.timestamp || null,
          timeDiffText,
          suggestedAction,
          suggestedReason,
          selectedAction: suggestedAction
        });
      }
    });
  }

  return discrepancies;
}

// Khảo sát các mục vênh nội dung Chi phí & Cấu hình Tiện ích giữa Local và Cloud (tránh âm thầm ghi đè)
export function inspectContentConflicts(cloudData, localData) {
  if (!cloudData || !localData) return [];

  const conflicts = [];
  const { vehicles: mergedVehicles, vehicleIdRemap } = mergeVehicles(localData.vehicles || [], cloudData.vehicles || []);
  const vehicleNameById = new Map(mergedVehicles.map((v) => [v.id?.toString(), v.name]));

  const getCanonicalVehicleId = (vId) => {
    if (!vId) return vId;
    return vehicleIdRemap.get(vId) ?? vehicleIdRemap.get(Number(vId)) ?? vehicleIdRemap.get(vId.toString()) ?? vId;
  };

  const getExpenseSig = (item) => {
    if (!item) return '';
    if (item.id) return `id_${item.id}`;
    return `sig_${getCanonicalVehicleId(item.vehicleId)}_${item.date}_${item.amount}_${item.category}`;
  };

  const cloudMap = new Map();
  (cloudData.expenses || []).forEach((e) => {
    const canonical = { ...e, vehicleId: getCanonicalVehicleId(e.vehicleId) };
    const sig = getExpenseSig(canonical);
    if (sig) cloudMap.set(sig, canonical);
  });

  const formatTimeShort = (iso) => {
    if (!iso) return 'Chưa có mốc giờ';
    try {
      return new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    } catch {
      return 'Chưa có mốc giờ';
    }
  };

  (localData.expenses || []).forEach((rawLocal) => {
    const localExp = { ...rawLocal, vehicleId: getCanonicalVehicleId(rawLocal.vehicleId) };
    const sig = getExpenseSig(localExp);
    let cloudExp = cloudMap.get(sig);
    let matchedKey = sig;

    if (!cloudExp) {
      for (const [cKey, cVal] of cloudMap.entries()) {
        if (
          cVal.vehicleId?.toString() === localExp.vehicleId?.toString() &&
          cVal.date === localExp.date &&
          cVal.category === localExp.category &&
          Math.abs(Number(cVal.amount || 0) - Number(localExp.amount || 0)) < 1
        ) {
          cloudExp = cVal;
          matchedKey = cKey;
          break;
        }
      }
    }

    if (!cloudExp || !areExpensesDifferent(cloudExp, localExp)) return;

    const cloudTs = parseTimestampMs(cloudExp.updatedAt);
    const localTs = parseTimestampMs(localExp.updatedAt);
    const cloudTags = countExpenseTags(cloudExp);
    const localTags = countExpenseTags(localExp);

    let suggestedAction = 'use_cloud';
    let suggestedReason = '';

    if (cloudTs > localTs) {
      suggestedAction = 'use_cloud';
      suggestedReason = `Khuyến cáo dùng Đám mây (cập nhật mới hơn lúc ${formatTimeShort(cloudExp.updatedAt)}, ${cloudTags} thẻ phân loại).`;
    } else if (localTs > cloudTs) {
      suggestedAction = 'use_local';
      suggestedReason = `Khuyến cáo dùng Thiết bị (cập nhật mới hơn lúc ${formatTimeShort(localExp.updatedAt)}, ${localTags} thẻ phân loại).`;
    } else if (cloudTags > localTags) {
      suggestedAction = 'use_cloud';
      suggestedReason = `Khuyến cáo dùng Đám mây (có nhiều thẻ phân loại hơn: ${cloudTags} vs ${localTags} thẻ).`;
    } else if (localTags > cloudTags) {
      suggestedAction = 'use_local';
      suggestedReason = `Khuyến cáo dùng Thiết bị (có nhiều thẻ phân loại hơn: ${localTags} vs ${cloudTags} thẻ).`;
    } else {
      suggestedAction = 'use_cloud';
      suggestedReason = 'Cả 2 thiết bị đều có nội dung khác nhau và chưa có mốc giờ rõ. Vui lòng kiểm tra kỹ trước khi chọn.';
    }

    const vName = vehicleNameById.get(localExp.vehicleId?.toString()) || 'Xe';
    conflicts.push({
      conflictKey: `expense_${matchedKey}`,
      kind: 'expense',
      title: `${vName} • ${localExp.category} (${localExp.date || ''})`,
      localUpdatedAt: localExp.updatedAt || null,
      cloudUpdatedAt: cloudExp.updatedAt || cloudData.timestamp || null,
      localSummary: `${Number(localExp.amount || 0).toLocaleString('vi-VN')} đ • ${localTags} thẻ • ${(localExp.notes || 'Không ghi chú').slice(0, 80)}`,
      cloudSummary: `${Number(cloudExp.amount || 0).toLocaleString('vi-VN')} đ • ${cloudTags} thẻ • ${(cloudExp.notes || 'Không ghi chú').slice(0, 80)}`,
      suggestedAction,
      suggestedReason
    });
  });

  // Kiểm tra vênh cấu hình Tiện ích (đời xe, loại nhớt, mốc bảo dưỡng tùy chỉnh)
  const localUtils = localData.utilitiesData || {};
  const cloudUtils = cloudData.utilitiesData || {};
  const localConfigJson = JSON.stringify({
    specs: localUtils.extraSpecsByVehicle || {},
    intervals: localUtils.customIntervalsByVehicle || {}
  });
  const cloudConfigJson = JSON.stringify({
    specs: cloudUtils.extraSpecsByVehicle || {},
    intervals: cloudUtils.customIntervalsByVehicle || {}
  });

  const hasLocalConfig =
    Object.keys(localUtils.extraSpecsByVehicle || {}).length > 0 ||
    Object.keys(localUtils.customIntervalsByVehicle || {}).length > 0;
  const hasCloudConfig =
    Object.keys(cloudUtils.extraSpecsByVehicle || {}).length > 0 ||
    Object.keys(cloudUtils.customIntervalsByVehicle || {}).length > 0;

  if (hasLocalConfig && hasCloudConfig && localConfigJson !== cloudConfigJson) {
    const localTs = parseTimestampMs(localUtils.updatedAt);
    const cloudTs = parseTimestampMs(cloudUtils.updatedAt || cloudData.timestamp);
    const suggestedAction = cloudTs >= localTs ? 'use_cloud' : 'use_local';
    const suggestedReason =
      suggestedAction === 'use_cloud'
        ? `Khuyến cáo dùng Đám mây (cập nhật Tiện ích mới hơn lúc ${formatTimeShort(cloudUtils.updatedAt || cloudData.timestamp)}).`
        : `Khuyến cáo dùng Thiết bị (cập nhật Tiện ích mới hơn lúc ${formatTimeShort(localUtils.updatedAt)}).`;

    const localIntervalCount = Object.values(localUtils.customIntervalsByVehicle || {}).reduce(
      (sum, m) => sum + Object.keys(m || {}).length,
      0
    );
    const cloudIntervalCount = Object.values(cloudUtils.customIntervalsByVehicle || {}).reduce(
      (sum, m) => sum + Object.keys(m || {}).length,
      0
    );

    conflicts.push({
      conflictKey: 'utilities_config',
      kind: 'utilities',
      title: 'Cài đặt Tiện ích (Đời xe & Mốc bảo dưỡng tùy chỉnh)',
      localUpdatedAt: localUtils.updatedAt || null,
      cloudUpdatedAt: cloudUtils.updatedAt || cloudData.timestamp || null,
      localSummary: `${Object.keys(localUtils.extraSpecsByVehicle || {}).length} thông tin xe • ${localIntervalCount} mốc bảo dưỡng tùy chỉnh`,
      cloudSummary: `${Object.keys(cloudUtils.extraSpecsByVehicle || {}).length} thông tin xe • ${cloudIntervalCount} mốc bảo dưỡng tùy chỉnh`,
      suggestedAction,
      suggestedReason
    });
  }

  return conflicts;
}

// Thực thi hợp nhất dữ liệu thông minh theo các quyết định đối soát của người dùng
export async function executeSmartMergeWithDecisions(cloudData, localData, decisions = [], contentDecisions = {}) {
  let workingCloudData = cloudData ? JSON.parse(JSON.stringify(cloudData)) : { version: 1, timestamp: new Date().toISOString(), vehicles: [], refuelings: [], expenses: [] };
  let workingLocalVehicles = [...localData.vehicles];
  let workingLocalRefuelings = [...localData.refuelings];
  let workingLocalExpenses = [...localData.expenses];

  decisions.forEach(d => {
    const normPlate = normalizePlate(d.plateNumber);
    const matchesVehicle = (v) => {
      if (!v) return false;
      if (d.id && v.id && v.id.toString() === d.id.toString()) return true;
      if (normPlate && normalizePlate(v.plateNumber) === normPlate) return true;
      return false;
    };

    if (d.selectedAction === 'delete_cloud') {
      // 1. Tìm các xe trên Cloud khớp để lấy ID
      const matchedCloudVehicles = (workingCloudData.vehicles || []).filter(matchesVehicle);
      const matchedCloudIds = new Set(matchedCloudVehicles.map(v => v.id?.toString()));

      // Loại bỏ xe khỏi Cloud
      workingCloudData.vehicles = (workingCloudData.vehicles || []).filter(v => !matchesVehicle(v));
      // Loại bỏ refuelings và expenses tương ứng khỏi Cloud
      workingCloudData.refuelings = (workingCloudData.refuelings || []).filter(r => !matchedCloudIds.has(r.vehicleId?.toString()));
      workingCloudData.expenses = (workingCloudData.expenses || []).filter(e => !matchedCloudIds.has(e.vehicleId?.toString()));

      // Dọn dẹp khỏi danh sách theo dõi xe đã xóa
      removeDeletedVehicle(d.id || d.plateNumber);
    } 
    else if (d.selectedAction === 'restore_local') {
      // Giữ lại trên Cloud để merge vào Local, dọn dẹp khỏi danh sách xe đã xóa
      removeDeletedVehicle(d.id || d.plateNumber);
    }
    else if (d.selectedAction === 'delete_local') {
      // 2. Tìm các xe trên Local khớp để loại bỏ khỏi Local merge
      const matchedLocalVehicles = workingLocalVehicles.filter(matchesVehicle);
      const matchedLocalIds = new Set(matchedLocalVehicles.map(v => v.id?.toString()));

      workingLocalVehicles = workingLocalVehicles.filter(v => !matchesVehicle(v));
      workingLocalRefuelings = workingLocalRefuelings.filter(r => !matchedLocalIds.has(r.vehicleId?.toString()));
      workingLocalExpenses = workingLocalExpenses.filter(e => !matchedLocalIds.has(e.vehicleId?.toString()));

      removeDeletedVehicle(d.id || d.plateNumber);
    }
    else if (d.selectedAction === 'upload_cloud') {
      // Xe local sẽ được merge lên Cloud bình thường
      removeDeletedVehicle(d.id || d.plateNumber);
    }
  });

  // Hợp nhất dữ liệu sau khi đã xử lý các quyết định
  const { vehicles: mergedVehicles, vehicleIdRemap } = mergeVehicles(workingLocalVehicles, workingCloudData.vehicles || []);
  const mergedRefuelings = mergeRefuelings(workingLocalRefuelings, workingCloudData.refuelings || [], vehicleIdRemap);
  const mergedExpenses = mergeExpenses(workingLocalExpenses, workingCloudData.expenses || [], vehicleIdRemap, contentDecisions);
  const mergedUtilitiesData = mergeUtilitiesData(
    exportUtilitiesData(),
    workingCloudData.utilitiesData || {},
    vehicleIdRemap,
    contentDecisions
  );

  const nowIso = new Date().toISOString();
  const mergedPayload = {
    version: 1,
    timestamp: nowIso,
    vehicles: mergedVehicles.map(v => ({
      ...v,
      updatedAt: v.updatedAt || nowIso
    })),
    refuelings: mergedRefuelings,
    expenses: mergedExpenses,
    utilitiesData: mergedUtilitiesData
  };

  // Cập nhật Local Dexie DB
  await importToDB(mergedPayload);

  // Đẩy lên Google Drive AppData
  await googleDriveService.backup(mergedPayload);

  const syncTime = mergedPayload.timestamp;
  localStorage.setItem('google_drive_last_synced', syncTime);
  localStorage.setItem('google_drive_last_synced_cloud_timestamp', syncTime);
  localStorage.setItem(LAST_AUTO_SYNC_KEY, Date.now().toString());
  localStorage.removeItem('google_drive_unsynced_changes');

  window.dispatchEvent(new CustomEvent('google-drive-sync-success', { detail: syncTime }));
  window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));

  return {
    vehiclesCount: mergedVehicles.length,
    refuelingsCount: mergedRefuelings.length,
    expensesCount: mergedExpenses.length,
    timestamp: syncTime
  };
}

// Thêm các phương thức khảo sát và thực thi vào googleDriveService
googleDriveService.inspectDiscrepancies = async function() {
  const token = await this.ensureValidToken();
  if (!token) throw new Error('Chưa đăng nhập Google');

  let cloudData = null;
  try {
    cloudData = await this.restore();
  } catch (e) {
    console.log('Chưa có file backup trên Cloud hoặc lỗi tải:', e.message);
  }

  const localVehicles = await db.vehicles.toArray();
  const localRefuelings = await db.refuelings.toArray();
  const localExpenses = await db.expenses.toArray();

  const discrepancies = inspectSyncDiscrepancies(cloudData, localVehicles, localRefuelings, localExpenses);
  const localData = {
    vehicles: localVehicles,
    refuelings: localRefuelings,
    expenses: localExpenses,
    utilitiesData: exportUtilitiesData()
  };
  const rawContentConflicts = inspectContentConflicts(cloudData, localData);
  const lastSyncedCloudTs = localStorage.getItem('google_drive_last_synced_cloud_timestamp');
  const hasLocalUnsynced = localStorage.getItem('google_drive_unsynced_changes') === 'true';

  // 3-way Fast-Forward check:
  // 1) Cloud không đổi kể từ lần sync trước -> mọi khác biệt đều từ máy này vừa sửa -> tự động đẩy lên (use_local)
  // 2) Máy này chưa sửa gì (!hasLocalUnsynced) & Cloud có bản mới hơn -> tự động kéo từ Cloud về (use_cloud)
  // 3) Còn lại -> xung đột thật sự giữa 2 thiết bị -> bật Modal Đối soát kèm khuyến cáo
  const cloudTs = cloudData?.timestamp || null;
  const cloudUnchanged = Boolean(cloudTs && lastSyncedCloudTs && cloudTs === lastSyncedCloudTs);
  const localCleanCloudNewer = Boolean(cloudTs && lastSyncedCloudTs && cloudTs !== lastSyncedCloudTs && !hasLocalUnsynced);

  let contentConflicts = rawContentConflicts;
  const autoContentDecisions = {};

  if (cloudUnchanged) {
    rawContentConflicts.forEach((c) => {
      autoContentDecisions[c.conflictKey] = 'use_local';
    });
    contentConflicts = [];
  } else if (localCleanCloudNewer) {
    rawContentConflicts.forEach((c) => {
      autoContentDecisions[c.conflictKey] = 'use_cloud';
    });
    contentConflicts = [];
  }

  return {
    cloudData,
    localData,
    discrepancies,
    contentConflicts,
    autoContentDecisions
  };
};

googleDriveService.executeMergeWithDecisions = async function(cloudData, localData, decisions = [], contentDecisions = {}) {
  const token = await this.ensureValidToken();
  if (!token) throw new Error('Chưa đăng nhập Google');

  window.dispatchEvent(new CustomEvent('google-drive-sync-start'));

  try {
    return await executeSmartMergeWithDecisions(cloudData, localData, decisions, contentDecisions);
  } catch (err) {
    console.error('Smart backup error:', err);
    window.dispatchEvent(new CustomEvent('google-drive-sync-error', { detail: err.message }));
    throw err;
  }
};

googleDriveService.smartBackupAndMerge = async function() {
  const check = await this.inspectDiscrepancies();
  return await this.executeMergeWithDecisions(
    check.cloudData,
    check.localData,
    [],
    check.autoContentDecisions || {}
  );
};


