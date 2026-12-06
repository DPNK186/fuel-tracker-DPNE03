// Dịch vụ nhận diện chỉ số ODO Hybrid:
// 1. Gemini Vision AI qua Cloudflare Worker Proxy (độ chính xác cao, giấu API Key phía Worker)
// 2. Fallback hoàn toàn offline trên trình duyệt (Canvas + Tesseract.js)

const OAUTH_WORKER_URL = (import.meta.env.VITE_OAUTH_WORKER_URL || 'https://fuel-tracker-dpne03.dpn-e103a.workers.dev').trim().replace(/\/+$/, '');

let workerPromise = null;
let progressCallback = null;

// Kiểm tra xem app có cấu hình Cloudflare Worker để dùng Gemini Vision AI không
export function isAiOdoAvailable() {
  return Boolean(OAUTH_WORKER_URL);
}

/**
 * Xoay và cắt đúng vùng khung số ODO, nén JPEG nhẹ (~20-60KB) để gửi lên Gemini AI
 * (không gửi ảnh toàn cảnh nhằm bảo vệ quyền riêng tư và tăng tốc độ/độ chính xác)
 */
export function prepareOdoImageForAI(img, cropBox, options = {}) {
  const { rotation = 0 } = options;

  const isQuarterTurn = rotation === 90 || rotation === 270;
  const rotWidth = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
  const rotHeight = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

  const rotatedCanvas = document.createElement('canvas');
  rotatedCanvas.width = rotWidth;
  rotatedCanvas.height = rotHeight;
  const rotCtx = rotatedCanvas.getContext('2d');

  rotCtx.translate(rotWidth / 2, rotHeight / 2);
  rotCtx.rotate((rotation * Math.PI) / 180);
  rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  const sx = Math.max(0, Math.floor(cropBox.x * rotWidth));
  const sy = Math.max(0, Math.floor(cropBox.y * rotHeight));
  const sw = Math.max(10, Math.floor(cropBox.width * rotWidth));
  const sh = Math.max(10, Math.floor(cropBox.height * rotHeight));

  const MAX_WIDTH = 720;
  const scale = sw > MAX_WIDTH ? MAX_WIDTH / sw : 1;
  const targetWidth = Math.max(80, Math.round(sw * scale));
  const targetHeight = Math.max(40, Math.round(sh * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetWidth;
  outCanvas.height = targetHeight;
  const ctx = outCanvas.getContext('2d');
  ctx.drawImage(rotatedCanvas, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);

  const mimeType = 'image/jpeg';
  const dataUrl = outCanvas.toDataURL(mimeType, 0.82);
  const base64 = dataUrl.split(',')[1] || '';

  return { dataUrl, base64, mimeType };
}

/**
 * Gửi ảnh vùng ODO đã cắt lên Cloudflare Worker để Gemini Vision AI đọc số
 * Có cơ chế tự thử lại 1 lần nếu Worker vừa cold-start hoặc gặp lỗi mạng thoáng qua
 */
export async function recognizeOdoWithAI(base64, mimeType = 'image/jpeg') {
  if (!OAUTH_WORKER_URL) {
    const err = new Error('Chưa cấu hình VITE_OAUTH_WORKER_URL');
    err.code = 'worker_not_configured';
    throw err;
  }

  const attemptRequest = async (timeoutMs) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`${OAUTH_WORKER_URL}/ocr-odo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
        signal: controller.signal
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Lỗi AI OCR (HTTP ${res.status})`);
        err.code = data.code || (res.status === 429 ? 'quota_exceeded' : 'ai_error');
        err.status = res.status;
        throw err;
      }

      const value = (data.odo || '').toString().replace(/[^0-9]/g, '');
      return {
        value,
        candidates: value ? [value] : [],
        confidence: typeof data.confidence === 'number' ? data.confidence : (value ? 90 : 0),
        engine: 'gemini'
      };
    } catch (err) {
      if (err.name === 'AbortError') {
        const timeoutErr = new Error('Quá thời gian chờ phản hồi từ Gemini AI');
        timeoutErr.code = 'timeout';
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  try {
    return await attemptRequest(15000);
  } catch (firstErr) {
    // Chỉ retry 1 lần cho lỗi mạng / timeout / 5xx (không retry 400/403/413/429)
    const isTransient = !firstErr.status || firstErr.status >= 500 || firstErr.code === 'timeout';
    if (isTransient && navigator.onLine) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return await attemptRequest(18000);
    }
    throw firstErr;
  }
}

// Tính ngưỡng Otsu để chuyển ảnh xám sang nhị phân đen-trắng sắc nét
function computeOtsuThreshold(grayData) {
  const histogram = new Int32Array(256);
  const total = grayData.length;

  for (let i = 0; i < total; i++) {
    histogram[grayData[i]]++;
  }

  let sum = 0;
  for (let i = 0; i < 256; i++) {
    sum += i * histogram[i];
  }

  let sumB = 0;
  let wB = 0;
  let wF = 0;
  let maxVariance = 0;
  let threshold = 128;

  for (let i = 0; i < 256; i++) {
    wB += histogram[i];
    if (wB === 0) continue;

    wF = total - wB;
    if (wF === 0) break;

    sumB += i * histogram[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVariance = wB * wF * (mB - mF) * (mB - mF);

    if (betweenVariance > maxVariance) {
      maxVariance = betweenVariance;
      threshold = i;
    }
  }

  return threshold;
}

/**
 * Tiền xử lý ảnh vùng ODO: xoay, cắt khung, phóng to, grayscale, tăng tương phản, đảo màu LCD (nếu cần), nhị phân hóa
 * @param {HTMLImageElement} img
 * @param {{ x: number, y: number, width: number, height: number }} cropBox - Tỷ lệ 0..1
 * @param {{ rotation?: number, invert?: boolean, highContrast?: boolean }} options
 */
export function preprocessOdoCanvas(img, cropBox, options = {}) {
  const { rotation = 0, invert = false, highContrast = true } = options;

  // Bước 1: Vẽ ảnh gốc đã xoay vào canvas trung gian
  const isQuarterTurn = rotation === 90 || rotation === 270;
  const rotWidth = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
  const rotHeight = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

  const rotatedCanvas = document.createElement('canvas');
  rotatedCanvas.width = rotWidth;
  rotatedCanvas.height = rotHeight;
  const rotCtx = rotatedCanvas.getContext('2d');

  rotCtx.translate(rotWidth / 2, rotHeight / 2);
  rotCtx.rotate((rotation * Math.PI) / 180);
  rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  // Bước 2: Cắt vùng khung ngắm ODO
  const sx = Math.max(0, Math.floor(cropBox.x * rotWidth));
  const sy = Math.max(0, Math.floor(cropBox.y * rotHeight));
  const sw = Math.max(10, Math.floor(cropBox.width * rotWidth));
  const sh = Math.max(10, Math.floor(cropBox.height * rotHeight));

  // Chuẩn hóa chiều cao chữ số khoảng 140-220px để Tesseract nhận diện tốt nhất
  const targetHeight = Math.min(240, Math.max(140, sh));
  const scale = targetHeight / sh;
  const targetWidth = Math.min(900, Math.max(120, Math.round(sw * scale)));

  const padding = 20;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetWidth + padding * 2;
  outCanvas.height = targetHeight + padding * 2;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });

  // Nền trắng để làm viền đệm cho OCR
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

  // Vẽ vùng cắt vào giữa
  ctx.drawImage(rotatedCanvas, sx, sy, sw, sh, padding, padding, targetWidth, targetHeight);

  // Bước 3: Xử lý pixel vùng ảnh vừa cắt
  const imageData = ctx.getImageData(padding, padding, targetWidth, targetHeight);
  const data = imageData.data;
  const pixelCount = targetWidth * targetHeight;
  const gray = new Uint8Array(pixelCount);

  let minVal = 255;
  let maxVal = 0;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    let lum = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    if (invert) {
      lum = 255 - lum;
    }
    gray[i] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
  }

  // Kéo giãn tương phản (Contrast Stretching)
  const range = Math.max(1, maxVal - minVal);
  for (let i = 0; i < pixelCount; i++) {
    gray[i] = Math.round(((gray[i] - minVal) / range) * 255);
  }

  // Nhị phân hóa bằng ngưỡng Otsu nếu bật chế độ tương phản cao
  const threshold = highContrast ? computeOtsuThreshold(gray) : null;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const val = threshold !== null ? (gray[i] >= threshold ? 255 : 0) : gray[i];
    data[idx] = val;
    data[idx + 1] = val;
    data[idx + 2] = val;
    data[idx + 3] = 255;
  }

  ctx.putImageData(imageData, padding, padding);

  return {
    canvas: outCanvas,
    dataUrl: outCanvas.toDataURL('image/png')
  };
}

// Khởi tạo lazy Tesseract worker (tải 1 lần, tự cache offline trong IndexedDB của trình duyệt)
async function getOcrWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, PSM } = await import('tesseract.js');
      const worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (progressCallback) {
            progressCallback(m);
          }
        }
      });

      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: PSM.SINGLE_LINE
      });

      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }

  return workerPromise;
}

/**
 * Trích xuất chỉ số ODO tốt nhất từ chuỗi OCR thô
 */
function parseOdoCandidates(rawText) {
  if (!rawText) return { value: '', candidates: [] };

  const cleaned = rawText.replace(/[^0-9\s]/g, ' ').trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const joinedDigits = tokens.join('');

  const candidateSet = new Set();

  // Thêm các nhóm chữ số riêng lẻ (từ 2 đến 7 chữ số)
  tokens.forEach((tok) => {
    const normalized = tok.replace(/^0+(?=\d)/, '');
    if (normalized.length >= 2 && normalized.length <= 7) {
      candidateSet.add(normalized);
    }
  });

  // Thêm chuỗi gộp nếu có khoảng trắng nhỏ giữa các số đồng hồ cơ/LCD
  if (joinedDigits.length >= 2 && joinedDigits.length <= 7) {
    const normalizedJoined = joinedDigits.replace(/^0+(?=\d)/, '');
    if (normalizedJoined) {
      candidateSet.add(normalizedJoined);
    }
  }

  const candidates = Array.from(candidateSet);

  // Ưu tiên chuỗi có độ dài hợp lý của ODO xe máy / ô tô (4-6 chữ số), sau đó đến chuỗi dài nhất
  candidates.sort((a, b) => {
    const aIdeal = a.length >= 4 && a.length <= 6 ? 1 : 0;
    const bIdeal = b.length >= 4 && b.length <= 6 ? 1 : 0;
    if (aIdeal !== bIdeal) return bIdeal - aIdeal;
    return b.length - a.length;
  });

  return {
    value: candidates[0] || joinedDigits.slice(0, 7) || '',
    candidates
  };
}

/**
 * Gợi ý nhanh vị trí vùng số ODO trên ảnh bằng Tesseract offline (dùng ảnh thu nhỏ để chạy nhanh)
 * Trả về { cx, cy, suggestedWidth } theo tỷ lệ 0..1 hoặc null nếu không tìm thấy vùng số rõ ràng
 */
export async function detectOdoCenterOffline(img, options = {}) {
  const { rotation = 0 } = options;
  if (!img || !img.naturalWidth) return null;

  try {
    const isQuarterTurn = rotation === 90 || rotation === 270;
    const rotWidth = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
    const rotHeight = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

    const MAX_DETECT_W = 480;
    const scale = rotWidth > MAX_DETECT_W ? MAX_DETECT_W / rotWidth : 1;
    const w = Math.max(120, Math.round(rotWidth * scale));
    const h = Math.max(120, Math.round(rotHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.translate(w / 2, h / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(
      img,
      (-img.naturalWidth * scale) / 2,
      (-img.naturalHeight * scale) / 2,
      img.naturalWidth * scale,
      img.naturalHeight * scale
    );

    const { PSM } = await import('tesseract.js');
    const worker = await getOcrWorker();

    let bestBox = null;
    try {
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: PSM.SPARSE_TEXT
      });

      const { data } = await worker.recognize(canvas);
      const words = Array.isArray(data?.words) ? data.words : [];

      let bestScore = -1;
      for (const word of words) {
        const digits = (word.text || '').replace(/[^0-9]/g, '');
        if (digits.length < 3 || digits.length > 7) continue;

        const bbox = word.bbox;
        if (!bbox) continue;
        const bw = bbox.x1 - bbox.x0;
        const bh = bbox.y1 - bbox.y0;
        if (bw <= 8 || bh <= 6) continue;

        // Ưu tiên chuỗi 4-6 chữ số, confidence tốt và nằm gần khu vực trung tâm ảnh
        const lengthBonus = digits.length >= 4 && digits.length <= 6 ? 40 : 15;
        const confScore = Number(word.confidence) || 0;
        const sizeScore = Math.min(30, (bw / w) * 80);
        const totalScore = lengthBonus + confScore + sizeScore;

        if (totalScore > bestScore) {
          bestScore = totalScore;
          bestBox = {
            cx: Math.min(0.92, Math.max(0.08, (bbox.x0 + bbox.x1) / 2 / w)),
            cy: Math.min(0.92, Math.max(0.08, (bbox.y0 + bbox.y1) / 2 / h)),
            suggestedWidth: Math.min(0.85, Math.max(0.38, (bw / w) * 1.6))
          };
        }
      }
    } finally {
      // Khôi phục lại chế độ SINGLE_LINE cho các lần OCR cắt vùng chính xác
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: PSM.SINGLE_LINE
      });
    }

    return bestBox;
  } catch (err) {
    console.warn('Offline ODO position detect skipped:', err);
    return null;
  }
}

/**
 * Chạy nhận diện ODO offline từ canvas đã tiền xử lý
 */
export async function recognizeOdoFromCanvas(canvas, onProgress) {
  progressCallback = onProgress || null;
  try {
    const worker = await getOcrWorker();
    const { data } = await worker.recognize(canvas);
    const rawText = data?.text || '';
    const confidence = Math.round(data?.confidence || 0);
    const { value, candidates } = parseOdoCandidates(rawText);

    return {
      value,
      candidates,
      confidence,
      rawText: rawText.trim()
    };
  } finally {
    progressCallback = null;
  }
}
