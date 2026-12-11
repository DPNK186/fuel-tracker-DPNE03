// Dịch vụ gọi Gemini AI qua Cloudflare Worker Proxy (giấu API key phía server)
// Tích hợp cooldown chống spam, retry 1 lần khi cold-start và cache cục bộ

const OAUTH_WORKER_URL = (import.meta.env.VITE_OAUTH_WORKER_URL || 'https://fuel-tracker-dpne03.dpn-e103a.workers.dev').trim().replace(/\/+$/, '');
const AI_COOLDOWN_MS = 5000;
const TIRE_CACHE_KEY = 'ai_tire_advice_cache_v2';
const MAINTENANCE_CACHE_KEY = 'ai_maintenance_advice_cache_v1';

let lastAiCallAt = 0;

export function isAiAssistantAvailable() {
  return Boolean(OAUTH_WORKER_URL);
}

function enforceClientCooldown() {
  const now = Date.now();
  const elapsed = now - lastAiCallAt;
  if (elapsed < AI_COOLDOWN_MS) {
    const waitSec = Math.ceil((AI_COOLDOWN_MS - elapsed) / 1000);
    const err = new Error(`Vui lòng chờ ${waitSec} giây trước khi gọi AI tiếp.`);
    err.code = 'client_cooldown';
    throw err;
  }
  lastAiCallAt = now;
}

async function postWorkerJson(path, body, timeoutMs = 15000) {
  if (!OAUTH_WORKER_URL) {
    const err = new Error('Chưa cấu hình máy chủ AI.');
    err.code = 'worker_not_configured';
    throw err;
  }

  if (!navigator.onLine) {
    const err = new Error('Đang ngoại tuyến. Vui lòng kết nối mạng để dùng AI.');
    err.code = 'offline';
    throw err;
  }

  const attempt = async (ms) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);

    try {
      const res = await fetch(`${OAUTH_WORKER_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Lỗi dịch vụ AI (HTTP ${res.status})`);
        err.code = data.code || (res.status === 429 ? 'rate_limited' : 'ai_error');
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        const timeoutErr = new Error('Hết thời gian chờ phản hồi từ Gemini AI.');
        timeoutErr.code = 'timeout';
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt(timeoutMs);
  } catch (firstErr) {
    // Chỉ retry 1 lần cho lỗi mạng tạm thời / 5xx (KHÔNG retry khi timeout để tránh đốt gấp đôi quota)
    const isTransient = (!firstErr.status || firstErr.status >= 500) && firstErr.code !== 'timeout';
    if (isTransient && navigator.onLine) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return await attempt(timeoutMs + 3000);
    }
    throw firstErr;
  }
}

/**
 * Chuẩn hóa dữ liệu nhập Chi phí bằng Gemini AI
 */
export async function normalizeExpenseWithAI({ notes, category, amount, odometer, vehicleName, vehicleType }) {
  const trimmedNotes = (notes || '').trim();
  if (trimmedNotes.length < 3) {
    const err = new Error('Hãy nhập ít nhất vài từ mô tả chi phí trước khi chuẩn hóa.');
    err.code = 'invalid_input';
    throw err;
  }

  enforceClientCooldown();

  return await postWorkerJson('/normalize-expense', {
    notes: trimmedNotes.slice(0, 350),
    category: category || '',
    amount: amount ? Number(amount) : null,
    odometer: odometer ? Number(odometer) : null,
    vehicleName: (vehicleName || '').slice(0, 80),
    vehicleType: vehicleType === 'Car' ? 'Car' : 'Motorcycle'
  });
}

/**
 * Phân loại hàng loạt tối đa 25 bản ghi bảo dưỡng/sửa chữa cũ trong 1 lần gọi AI (không sửa notes gốc)
 */
export async function classifyExpensesBatchWithAI({ vehicleName, vehicleType, expenses }) {
  const validList = (Array.isArray(expenses) ? expenses : [])
    .filter((e) => e && e.id && typeof e.notes === 'string' && e.notes.trim().length >= 2)
    .slice(0, 25)
    .map((e) => ({
      id: e.id,
      category: e.category || 'Bảo dưỡng',
      notes: e.notes.trim().slice(0, 240)
    }));

  if (validList.length === 0) {
    const err = new Error('Không có bản ghi lịch sử nào có ghi chú để phân loại.');
    err.code = 'invalid_input';
    throw err;
  }

  enforceClientCooldown();

  return await postWorkerJson(
    '/classify-expenses-batch',
    {
      vehicleName: (vehicleName || '').slice(0, 80),
      vehicleType: vehicleType === 'Car' ? 'Car' : 'Motorcycle',
      expenses: validList
    },
    22000
  );
}

/**
 * Quét ảnh hóa đơn bảo dưỡng / sửa chữa bằng Gemini Vision AI
 */
export async function scanReceiptWithAI({ imageDataUrl, vehicleName, vehicleType }) {
  if (typeof imageDataUrl !== 'string' || !imageDataUrl.trim()) {
    const err = new Error('Chưa có ảnh hóa đơn để đọc.');
    err.code = 'invalid_input';
    throw err;
  }

  let mimeType = 'image/jpeg';
  let imageBase64 = imageDataUrl.trim();
  const dataUrlMatch = imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1];
    imageBase64 = dataUrlMatch[2].trim();
  }

  if (!imageBase64) {
    const err = new Error('Dữ liệu ảnh hóa đơn không hợp lệ.');
    err.code = 'invalid_input';
    throw err;
  }

  enforceClientCooldown();

  return await postWorkerJson(
    '/scan-receipt',
    {
      imageBase64,
      mimeType,
      vehicleName: (vehicleName || '').slice(0, 80),
      vehicleType: vehicleType === 'Car' ? 'Car' : 'Motorcycle'
    },
    22000
  );
}

function readCache(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeCache(storageKey, cacheObj) {
  try {
    // Giữ tối đa 25 mục gần nhất tránh phình localStorage
    const entries = Object.entries(cacheObj)
      .sort((a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0))
      .slice(0, 25);
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(entries)));
    localStorage.setItem('google_drive_unsynced_changes', 'true');
    window.dispatchEvent(new CustomEvent('unsynced-changes-updated'));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy
  }
}

export function getCachedTireAdvice({ vehicleName, vehicleType }) {
  const cleanName = (vehicleName || '').trim().toLowerCase();
  if (!cleanName) return null;
  const cacheKey = `${cleanName}|${vehicleType === 'Car' ? 'Car' : 'Motorcycle'}`;
  const cache = readCache(TIRE_CACHE_KEY);
  const entry = cache[cacheKey];
  if (entry?.data?.matrix) {
    return { ...entry.data, fromCache: true };
  }
  return null;
}

/**
 * Tra cứu trọn bộ trọng lượng xe & ma trận áp suất lốp (tải × nhu cầu) bằng Gemini AI (cache vô thời hạn)
 */
export async function fetchTireAdviceWithAI({ vehicleName, vehicleType, loadId, usageId, forceRefresh = false }) {
  const cleanName = (vehicleName || '').trim().slice(0, 80);
  if (!cleanName) {
    const err = new Error('Chưa có tên xe để tra cứu AI.');
    err.code = 'invalid_input';
    throw err;
  }

  const normalizedType = vehicleType === 'Car' ? 'Car' : 'Motorcycle';
  const cacheKey = `${cleanName.toLowerCase()}|${normalizedType}`;
  const cache = readCache(TIRE_CACHE_KEY);

  if (!forceRefresh && cache[cacheKey]?.data?.matrix) {
    return { ...cache[cacheKey].data, fromCache: true };
  }

  enforceClientCooldown();

  const data = await postWorkerJson(
    '/vehicle-advice',
    {
      vehicleName: cleanName,
      vehicleType: normalizedType,
      loadId,
      usageId
    },
    30000
  );

  cache[cacheKey] = {
    cachedAt: Date.now(),
    data
  };
  writeCache(TIRE_CACHE_KEY, cache);

  return { ...data, fromCache: false };
}

/**
 * Gợi ý trọn bộ mốc bảo dưỡng theo dòng xe, đời xe & loại nhớt bằng Gemini AI (cache vô thời hạn)
 */
export async function fetchMaintenanceAdviceWithAI({
  vehicleName,
  vehicleType,
  modelYear,
  subtype,
  oilGrade,
  itemIds,
  forceRefresh = false
}) {
  const cleanName = (vehicleName || '').trim().slice(0, 80);
  if (cleanName.length < 2) {
    const err = new Error('Vui lòng nhập tên dòng xe cụ thể hơn.');
    err.code = 'invalid_input';
    throw err;
  }

  const parsedYear = modelYear ? Number(modelYear) : null;
  const idsKey = Array.isArray(itemIds) ? itemIds.join(',') : '';
  const cacheKey = `${cleanName.toLowerCase()}|${vehicleType}|${parsedYear || ''}|${subtype || ''}|${oilGrade || 'standard'}|${idsKey}`;
  const cache = readCache(MAINTENANCE_CACHE_KEY);

  if (!forceRefresh && cache[cacheKey]?.data) {
    return { ...cache[cacheKey].data, fromCache: true };
  }

  enforceClientCooldown();

  const data = await postWorkerJson(
    '/maintenance-advice',
    {
      vehicleName: cleanName,
      vehicleType: vehicleType === 'Car' ? 'Car' : 'Motorcycle',
      modelYear: parsedYear,
      subtype: subtype || '',
      oilGrade: oilGrade || 'standard',
      itemIds
    },
    30000
  );

  cache[cacheKey] = {
    cachedAt: Date.now(),
    data
  };
  writeCache(MAINTENANCE_CACHE_KEY, cache);

  return { ...data, fromCache: false };
}
