// Dịch vụ gọi Gemini AI qua Cloudflare Worker Proxy (giấu API key phía server)
// Tích hợp cooldown chống spam, retry 1 lần khi cold-start và cache cục bộ

const OAUTH_WORKER_URL = (import.meta.env.VITE_OAUTH_WORKER_URL || 'https://fuel-tracker-dpne03.dpn-e103a.workers.dev').trim().replace(/\/+$/, '');
const AI_COOLDOWN_MS = 5000;
const TIRE_CACHE_KEY = 'ai_tire_advice_cache_v1';
const TIRE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày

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
    const isTransient = !firstErr.status || firstErr.status >= 500 || firstErr.code === 'timeout';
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
    notes: trimmedNotes.slice(0, 250),
    category: category || '',
    amount: amount ? Number(amount) : null,
    odometer: odometer ? Number(odometer) : null,
    vehicleName: (vehicleName || '').slice(0, 80),
    vehicleType: vehicleType === 'Car' ? 'Car' : 'Motorcycle'
  });
}

function readTireCache() {
  try {
    const raw = localStorage.getItem(TIRE_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeTireCache(cacheObj) {
  try {
    // Giữ tối đa 25 mục gần nhất tránh phình localStorage
    const entries = Object.entries(cacheObj)
      .sort((a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0))
      .slice(0, 25);
    localStorage.setItem(TIRE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy
  }
}

/**
 * Tra cứu gợi ý áp suất lốp chuyên sâu theo dòng xe bằng Gemini AI (có cache 30 ngày)
 */
export async function fetchTireAdviceWithAI({ vehicleName, vehicleType, weightKg, loadId, usageId, forceRefresh = false }) {
  const cleanName = (vehicleName || '').trim().slice(0, 80);
  if (!cleanName) {
    const err = new Error('Chưa có tên xe để tra cứu AI.');
    err.code = 'invalid_input';
    throw err;
  }

  const cacheKey = `${cleanName.toLowerCase()}|${vehicleType}|${weightKg || ''}|${loadId}|${usageId}`;
  const cache = readTireCache();

  if (!forceRefresh && cache[cacheKey] && Date.now() - cache[cacheKey].cachedAt < TIRE_CACHE_TTL_MS) {
    return { ...cache[cacheKey].data, fromCache: true };
  }

  enforceClientCooldown();

  const data = await postWorkerJson('/vehicle-advice', {
    vehicleName: cleanName,
    vehicleType: vehicleType === 'Car' ? 'Car' : 'Motorcycle',
    weightKg: weightKg ? Number(weightKg) : null,
    loadId,
    usageId
  });

  cache[cacheKey] = {
    cachedAt: Date.now(),
    data
  };
  writeTireCache(cache);

  return { ...data, fromCache: false };
}
