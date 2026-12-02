/**
 * Cloudflare Worker: OAuth Token Exchange/Refresh & Gemini Vision ODO OCR Proxy cho AI Fuel Tracker
 *
 * Biến môi trường (Runtime Secrets) cần cấu hình trên Cloudflare Dashboard (Settings -> Variables and Secrets):
 * - GOOGLE_CLIENT_ID: OAuth 2.0 Client ID của ứng dụng web
 * - GOOGLE_CLIENT_SECRET: OAuth 2.0 Client Secret (giữ kín trên Worker, không đưa vào frontend)
 * - GEMINI_API_KEY: (Tùy chọn) API Key miễn phí từ Google AI Studio để bật quét ODO bằng Gemini Vision AI
 *
 * Biến môi trường (Text Variables):
 * - ALLOWED_ORIGINS: Danh sách origin được phép gọi (cách nhau bằng dấu phẩy),
 *   ví dụ: "https://dpnk186.github.io,http://localhost:5173"
 * - GEMINI_MODEL: (Tùy chọn) Mặc định "gemini-3.5-flash-lite"
 */

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MAX_BASE64_LENGTH = 450000; // ~330KB ảnh nhị phân
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Prompt được cố định phía server để chỉ đọc số ODO, chống bị lạm dụng làm proxy chat AI
const ODO_SYSTEM_PROMPT = [
  'You are an odometer reading extractor for motorcycles and cars.',
  'Read ONLY the total odometer (ODO) integer kilometer value shown in the cropped image.',
  'Ignore trip meters (TRIP A/B), speed (km/h), clock time, gear indicators, and decimal tenths digit (often in a different color box on analog odometers).',
  'Return ONLY a valid JSON object matching this exact schema: {"odo": "<digits_only_or_empty_string>", "confidence": <integer_0_to_100>}.',
  'If no odometer number is readable, return {"odo": "", "confidence": 0}.'
].join(' ');

function getAllowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:4173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isOriginAllowed(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (!origin) return false;
  const allowedList = getAllowedOrigins(env);
  return allowedList.includes(origin);
}

function buildCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowedList = getAllowedOrigins(env);
  const isAllowed = allowedList.includes('*') || allowedList.includes(origin);

  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : allowedList[0] || '',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}

function jsonResponse(body, status, corsHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders
    }
  });
}

export default {
  async fetch(request, env) {
    const corsHeaders = buildCorsHeaders(request, env);

    // Xử lý CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    // Kiểm tra trạng thái hoạt động của Worker
    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse(
        {
          ok: true,
          configured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          geminiConfigured: Boolean(env.GEMINI_API_KEY)
        },
        200,
        corsHeaders
      );
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400, corsHeaders);
    }

    // 1. Nhận diện chỉ số ODO bằng Gemini Vision AI (giấu GEMINI_API_KEY trên Worker)
    if (url.pathname === '/ocr-odo') {
      // Khóa chặt Origin để tránh bị trang web/script lạ lợi dụng gọi chùa
      if (!isOriginAllowed(request, env)) {
        return jsonResponse(
          { error: 'Origin không được phép truy cập endpoint này', code: 'forbidden_origin' },
          403,
          corsHeaders
        );
      }

      if (!env.GEMINI_API_KEY) {
        return jsonResponse(
          { error: 'Worker chưa cấu hình GEMINI_API_KEY', code: 'ai_not_configured' },
          503,
          corsHeaders
        );
      }

      const { imageBase64, mimeType = 'image/jpeg' } = payload || {};
      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        return jsonResponse({ error: 'Thiếu dữ liệu ảnh imageBase64', code: 'invalid_image' }, 400, corsHeaders);
      }

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return jsonResponse({ error: 'Định dạng ảnh không được hỗ trợ', code: 'invalid_mime' }, 400, corsHeaders);
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
      if (cleanBase64.length > MAX_BASE64_LENGTH) {
        return jsonResponse(
          { error: 'Ảnh vượt quá kích thước cho phép (tối đa ~300KB sau khi cắt)', code: 'payload_too_large' },
          413,
          corsHeaders
        );
      }

      const model = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

      const geminiBody = {
        contents: [
          {
            role: 'user',
            parts: [
              { text: ODO_SYSTEM_PROMPT },
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 40,
          responseMimeType: 'application/json'
        }
      };

      let geminiRes;
      try {
        geminiRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY
          },
          body: JSON.stringify(geminiBody)
        });
      } catch {
        return jsonResponse(
          { error: 'Không thể kết nối tới Gemini API', code: 'upstream_network_error' },
          502,
          corsHeaders
        );
      }

      const geminiData = await geminiRes.json().catch(() => ({}));

      if (geminiRes.status === 429) {
        return jsonResponse(
          { error: 'Đã đạt giới hạn miễn phí tạm thời của Gemini AI', code: 'quota_exceeded' },
          429,
          corsHeaders
        );
      }

      if (!geminiRes.ok) {
        return jsonResponse(
          {
            error: geminiData?.error?.message || 'Gemini API trả về lỗi',
            code: 'gemini_error'
          },
          geminiRes.status,
          corsHeaders
        );
      }

      const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            parsed = JSON.parse(jsonMatch[0]);
          } catch {
            parsed = null;
          }
        }
      }

      const rawOdo = parsed?.odo !== undefined && parsed?.odo !== null ? String(parsed.odo) : rawText;
      const digitsOnly = rawOdo.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 7);
      const rawConf = Number(parsed?.confidence);
      const confidence = Number.isFinite(rawConf)
        ? Math.max(0, Math.min(100, Math.round(rawConf)))
        : digitsOnly ? 90 : 0;

      return jsonResponse(
        {
          odo: digitsOnly,
          confidence,
          model
        },
        200,
        corsHeaders
      );
    }

    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return jsonResponse(
        { error: 'Worker chưa cấu hình GOOGLE_CLIENT_ID hoặc GOOGLE_CLIENT_SECRET' },
        500,
        corsHeaders
      );
    }

    // 2. Đổi Authorization Code lấy access_token + refresh_token
    if (url.pathname === '/exchange') {
      const { code, redirect_uri } = payload || {};
      if (!code) {
        return jsonResponse({ error: 'Thiếu tham số code' }, 400, corsHeaders);
      }

      const params = new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirect_uri || 'postmessage',
        grant_type: 'authorization_code'
      });

      const googleRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });

      const data = await googleRes.json();
      if (!googleRes.ok) {
        return jsonResponse(
          { error: data.error_description || data.error || 'Không thể đổi mã xác thực Google' },
          googleRes.status,
          corsHeaders
        );
      }

      return jsonResponse(
        {
          access_token: data.access_token,
          expires_in: data.expires_in,
          refresh_token: data.refresh_token || null,
          scope: data.scope,
          token_type: data.token_type
        },
        200,
        corsHeaders
      );
    }

    // 3. Dùng refresh_token để lấy access_token mới hoàn toàn ngầm
    if (url.pathname === '/refresh') {
      const { refresh_token } = payload || {};
      if (!refresh_token) {
        return jsonResponse({ error: 'Thiếu tham số refresh_token' }, 400, corsHeaders);
      }

      const params = new URLSearchParams({
        refresh_token,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        grant_type: 'refresh_token'
      });

      const googleRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });

      const data = await googleRes.json();
      if (!googleRes.ok) {
        return jsonResponse(
          {
            error: data.error_description || data.error || 'Không thể gia hạn token',
            code: data.error || 'refresh_failed'
          },
          googleRes.status,
          corsHeaders
        );
      }

      return jsonResponse(
        {
          access_token: data.access_token,
          expires_in: data.expires_in,
          scope: data.scope,
          token_type: data.token_type
        },
        200,
        corsHeaders
      );
    }

    return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
  }
};
