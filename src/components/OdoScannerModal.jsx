import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Camera,
  Image as ImageIcon,
  X,
  RotateCw,
  ScanLine,
  RefreshCw,
  Check,
  Contrast,
  Sparkles,
  WifiOff,
  Crosshair,
  Send
} from 'lucide-react';
import {
  isAiOdoAvailable,
  prepareOdoImageForAI,
  recognizeOdoWithAI,
  detectOdoCenterOffline,
  preprocessOdoCanvas,
  recognizeOdoFromCanvas
} from '../services/odoOcr';
import { googleDriveService } from '../services/googleDrive';

const ASPECT_RATIO = 5; // Ô chữ nhật tỉ lệ cố định 5:1 (Rộng : Cao)
const DEFAULT_CENTER = { cx: 0.5, cy: 0.5 };
const DEFAULT_BOX_WIDTH = 0.68;

export default function OdoScannerModal({ isOpen, onClose, onConfirm, accentColor = 'brand' }) {
  const aiSupported = isAiOdoAvailable();

  const [scanMode, setScanMode] = useState(() => (aiSupported && navigator.onLine ? 'ai' : 'offline'));
  const [imageSrc, setImageSrc] = useState(null);
  const [imgDims, setImgDims] = useState({ w: 4, h: 3 });
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [boxWidth, setBoxWidth] = useState(DEFAULT_BOX_WIDTH);
  const [rotation, setRotation] = useState(0);
  const [invertLcd, setInvertLcd] = useState(false);
  const [highContrast, setHighContrast] = useState(true);

  const [isDetectingPos, setIsDetectingPos] = useState(false);
  const [posHintText, setPosHintText] = useState('');
  const [processedPreview, setProcessedPreview] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const [ocrResult, setOcrResult] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [confidence, setConfidence] = useState(null);
  const [engineUsed, setEngineUsed] = useState(null); // 'gemini' | 'offline' | null
  const [fallbackNotice, setFallbackNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const imgRef = useRef(null);
  const stageRef = useRef(null);
  const isDraggingRef = useRef(false);
  const userTouchedRef = useRef(false);

  const isRose = accentColor === 'rose';

  // Tính toán cropBox { x, y, width, height } (0..1) đảm bảo đúng tỉ lệ 5:1 theo kích thước pixel thực tế
  const cropBox = useMemo(() => {
    const isQuarter = rotation === 90 || rotation === 270;
    const effW = isQuarter ? imgDims.h : imgDims.w;
    const effH = isQuarter ? imgDims.w : imgDims.h;

    const wFrac = Math.min(0.96, Math.max(0.24, boxWidth));
    // pixelHeight = pixelWidth / 5 => hFrac = (wFrac * effW / 5) / effH
    const rawHFrac = (wFrac * effW) / (ASPECT_RATIO * Math.max(1, effH));
    const hFrac = Math.min(0.85, Math.max(0.08, rawHFrac));

    const clampedCx = Math.min(1 - wFrac / 2, Math.max(wFrac / 2, center.cx));
    const clampedCy = Math.min(1 - hFrac / 2, Math.max(hFrac / 2, center.cy));

    return {
      x: clampedCx - wFrac / 2,
      y: clampedCy - hFrac / 2,
      width: wFrac,
      height: hFrac
    };
  }, [center, boxWidth, imgDims, rotation]);

  const resetState = useCallback(() => {
    setImageSrc(null);
    setImgDims({ w: 4, h: 3 });
    setCenter(DEFAULT_CENTER);
    setBoxWidth(DEFAULT_BOX_WIDTH);
    setRotation(0);
    setInvertLcd(false);
    setHighContrast(true);
    setIsDetectingPos(false);
    setPosHintText('');
    setProcessedPreview(null);
    setIsScanning(false);
    setScanStatus('');
    setScanProgress(0);
    setOcrResult('');
    setCandidates([]);
    setConfidence(null);
    setEngineUsed(null);
    setFallbackNotice('');
    setErrorMsg('');
    userTouchedRef.current = false;
    isDraggingRef.current = false;
    setScanMode(aiSupported && navigator.onLine ? 'ai' : 'offline');
  }, [aiSupported]);

  useEffect(() => {
    if (!isOpen) {
      resetState();
    } else if (aiSupported && navigator.onLine) {
      // Đảm bảo Cloudflare Worker thức sẵn ngay khi mở modal quét ODO
      setScanMode('ai');
      googleDriveService.warmupWorker();
    }
  }, [isOpen, resetState, aiSupported]);

  // Chạy gợi ý vị trí tâm số ODO bằng OCR offline (chỉ di chuyển khung nếu người dùng chưa tự chạm)
  const runAutoLocate = useCallback(async (imgEl, rot) => {
    if (!imgEl || !imgEl.naturalWidth) return;
    setIsDetectingPos(true);
    setPosHintText('Đang gợi ý vị trí số ODO...');

    const suggestion = await detectOdoCenterOffline(imgEl, { rotation: rot });
    setIsDetectingPos(false);

    if (suggestion && !userTouchedRef.current) {
      setCenter({ cx: suggestion.cx, cy: suggestion.cy });
      setBoxWidth(suggestion.suggestedWidth);
      setPosHintText('Đã gợi ý vị trí ODO • Chạm vào ảnh nếu muốn chỉnh lại');
    } else if (!userTouchedRef.current) {
      setPosHintText('Chạm trực tiếp vào dãy số ODO trên ảnh để đặt khung 5:1');
    }
  }, []);

  const runOfflineOcr = useCallback(async (imgElement, currentCrop, currentRotation, currentInvert, currentHighContrast) => {
    setScanStatus('Đang xử lý ảnh offline...');
    setScanProgress(15);

    const { canvas, dataUrl } = preprocessOdoCanvas(imgElement, currentCrop, {
      rotation: currentRotation,
      invert: currentInvert,
      highContrast: currentHighContrast
    });
    setProcessedPreview(dataUrl);

    const result = await recognizeOdoFromCanvas(canvas, (m) => {
      if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
        setScanStatus('Đang tải bộ nhận diện offline (chỉ tải 1 lần)...');
        setScanProgress(Math.max(20, Math.round((m.progress || 0) * 60)));
      } else if (m.status === 'recognizing text') {
        setScanStatus('Đang đọc chỉ số ODO (Offline)...');
        setScanProgress(60 + Math.round((m.progress || 0) * 40));
      }
    });

    setOcrResult(result.value);
    setCandidates(result.candidates);
    setConfidence(result.confidence);
    setEngineUsed('offline');

    if (!result.value) {
      setErrorMsg('Chưa đọc được số. Chạm đúng hàng ODO hoặc bật LCD nền tối rồi quét lại.');
    }
  }, []);

  const handleScanNow = useCallback(async (modeOverride) => {
    const imgElement = imgRef.current;
    if (!imgElement || !imgElement.naturalWidth) return;

    const activeMode = modeOverride || scanMode;
    setIsScanning(true);
    setErrorMsg('');
    setFallbackNotice('');

    try {
      if (activeMode === 'ai' && aiSupported && navigator.onLine) {
        setScanStatus('Đang cắt khung 5:1 & gửi Gemini AI...');
        setScanProgress(40);

        const { dataUrl, base64, mimeType } = prepareOdoImageForAI(imgElement, cropBox, {
          rotation
        });
        setProcessedPreview(dataUrl);

        try {
          setScanProgress(75);
          const aiResult = await recognizeOdoWithAI(base64, mimeType);
          setOcrResult(aiResult.value);
          setCandidates(aiResult.candidates);
          setConfidence(aiResult.confidence);
          setEngineUsed('gemini');

          if (!aiResult.value) {
            setErrorMsg('AI chưa thấy số ODO rõ trong khung. Chạm lại vào hàng số rồi gửi lại.');
          }
          return;
        } catch (aiErr) {
          console.warn('Gemini AI OCR unavailable, falling back to offline OCR:', aiErr);
          const reason =
            aiErr.code === 'quota_exceeded'
              ? 'Gemini AI tạm hết hạn mức miễn phí'
              : aiErr.code === 'ai_not_configured'
                ? 'Worker chưa cấu hình GEMINI_API_KEY'
                : 'Không kết nối được Gemini AI';
          setFallbackNotice(`${reason} — đã tự động chuyển sang OCR Offline trên máy.`);
          await runOfflineOcr(imgElement, cropBox, rotation, invertLcd, highContrast);
          return;
        }
      }

      if (activeMode === 'ai' && !navigator.onLine) {
        setFallbackNotice('Đang ngoại tuyến — tự động dùng OCR Offline trên máy.');
      }

      await runOfflineOcr(imgElement, cropBox, rotation, invertLcd, highContrast);
    } catch (err) {
      console.error('ODO OCR Error:', err);
      setErrorMsg('Lỗi nhận diện: ' + (err.message || 'Không thể chạy OCR'));
    } finally {
      setIsScanning(false);
      setScanStatus('');
      setScanProgress(0);
    }
  }, [scanMode, aiSupported, cropBox, rotation, invertLcd, highContrast, runOfflineOcr]);

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      userTouchedRef.current = false;
      setImageSrc(ev.target.result);
      setCenter(DEFAULT_CENTER);
      setBoxWidth(DEFAULT_BOX_WIDTH);
      setRotation(0);
      setProcessedPreview(null);
      setOcrResult('');
      setCandidates([]);
      setConfidence(null);
      setEngineUsed(null);
      setFallbackNotice('');
      setErrorMsg('');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleImageLoaded = () => {
    if (!imgRef.current) return;
    const nw = imgRef.current.naturalWidth || 4;
    const nh = imgRef.current.naturalHeight || 3;
    setImgDims({ w: nw, h: nh });
    runAutoLocate(imgRef.current, 0);
  };

  // Cập nhật tâm khung 5:1 theo vị trí chạm/kéo trực tiếp trên ảnh
  const updateCenterFromPointer = (e) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const cy = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    userTouchedRef.current = true;
    setCenter({ cx, cy });
    setPosHintText('Đã đặt khung 5:1 • Bấm nút bên dưới để đọc số');
  };

  const handlePointerDown = (e) => {
    if (isScanning) return;
    isDraggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateCenterFromPointer(e);
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current || isScanning) return;
    updateCenterFromPointer(e);
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
  };

  const handleRotate = () => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    userTouchedRef.current = false;
    setCenter(DEFAULT_CENTER);
    if (imgRef.current) {
      runAutoLocate(imgRef.current, nextRot);
    }
  };

  const handleConfirm = () => {
    const cleaned = ocrResult.toString().replace(/[^0-9]/g, '');
    if (!cleaned) {
      setErrorMsg('Hãy quét hoặc nhập chỉ số ODO hợp lệ.');
      return;
    }
    onConfirm(cleaned);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto pt-4 sm:pt-4">
      <div className="glass-card rounded-3xl w-full max-w-md p-5 space-y-3.5 animate-fade-in border-slate-700/80 shadow-2xl my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <ScanLine className={`w-5 h-5 ${isRose ? 'text-rose-400' : 'text-brand-400'}`} />
            <div>
              <h3 className="text-base font-bold text-slate-100">Quét chỉ số ODO</h3>
              <p className="text-[10px] text-slate-400">
                {scanMode === 'ai' && aiSupported
                  ? 'Chạm vào dãy số ODO trên ảnh rồi bấm Gửi AI đọc'
                  : 'Nhận diện 100% offline trên máy'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Chuyển đổi chế độ AI Gemini / Offline */}
        {aiSupported && (
          <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => setScanMode('ai')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                scanMode === 'ai'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Gemini (Chuẩn)
            </button>
            <button
              type="button"
              disabled={isScanning}
              onClick={() => setScanMode('offline')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                scanMode === 'offline'
                  ? 'bg-slate-800 text-slate-100 border border-slate-700 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <WifiOff className="w-3.5 h-3.5" />
              Offline trên máy
            </button>
          </div>
        )}

        {/* Chưa có ảnh -> Chọn nguồn ảnh */}
        {!imageSrc ? (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  id="odo-capture-input"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <label
                  htmlFor="odo-capture-input"
                  className={`w-full h-28 rounded-2xl border border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition active:scale-95 ${
                    isRose
                      ? 'bg-rose-500/10 border-rose-500/30 hover:border-rose-400 text-rose-300'
                      : 'bg-brand-500/10 border-brand-500/30 hover:border-brand-400 text-brand-300'
                  }`}
                >
                  <Camera className="w-7 h-7" />
                  <span className="text-xs font-bold">Chụp đồng hồ ODO</span>
                </label>
              </div>

              <div className="relative">
                <input
                  type="file"
                  accept="image/*"
                  id="odo-gallery-input"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <label
                  htmlFor="odo-gallery-input"
                  className="w-full h-28 bg-slate-900/70 border border-dashed border-slate-700 hover:border-slate-500 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer text-slate-300 hover:text-white transition active:scale-95"
                >
                  <ImageIcon className="w-7 h-7 text-slate-400" />
                  <span className="text-xs font-bold">Chọn từ thư viện</span>
                </label>
              </div>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-3 text-[11px] text-slate-400 space-y-1 leading-relaxed">
              <p className="font-semibold text-slate-300">Thao tác cực nhanh trong 2 bước:</p>
              <p>1. Chụp hoặc chọn ảnh — app tự gợi ý vị trí hoặc bạn <strong>chạm thẳng vào dãy số ODO</strong> để đặt khung 5:1.</p>
              <p>2. Chỉnh to/nhỏ nếu cần rồi bấm nút <strong>Gửi AI đọc số ODO</strong>.</p>
            </div>
          </div>
        ) : (
          /* Đã có ảnh -> Chạm đặt khung 5:1 + 1 thanh slider kích thước + Nút Gửi to */
          <div className="space-y-3">
            {/* Trạng thái gợi ý vị trí */}
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-300 truncate">
                {isDetectingPos ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 flex-shrink-0" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 text-brand-400 flex-shrink-0" />
                )}
                <span className="truncate">{posHintText || 'Chạm vào dãy số ODO trên ảnh để chọn vùng'}</span>
              </span>
              <button
                type="button"
                onClick={handleRotate}
                disabled={isScanning}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 text-[10px] font-semibold transition flex-shrink-0"
                title="Xoay ảnh 90 độ"
              >
                <RotateCw className="w-3 h-3" />
                Xoay
              </button>
            </div>

            {/* Khung ảnh tương tác: Tap / Drag đặt trực tiếp ô chữ nhật tỉ lệ 5:1 */}
            <div className="w-full bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center p-1">
              <div
                ref={stageRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="relative inline-block max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl"
              >
                <img
                  ref={imgRef}
                  src={imageSrc}
                  alt="Đồng hồ ODO"
                  onLoad={handleImageLoaded}
                  draggable={false}
                  style={{ transform: `rotate(${rotation}deg)` }}
                  className="block max-h-60 max-w-full object-contain pointer-events-none select-none"
                />

                {/* Ô chữ nhật tỉ lệ 5:1 */}
                <div
                  className={`absolute pointer-events-none border-2 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.58)] transition-[width,height] duration-75 ${
                    isRose ? 'border-rose-400' : 'border-lime-400'
                  }`}
                  style={{
                    left: `${cropBox.x * 100}%`,
                    top: `${cropBox.y * 100}%`,
                    width: `${cropBox.width * 100}%`,
                    height: `${cropBox.height * 100}%`
                  }}
                >
                  {/* Nhãn tỉ lệ nhỏ góc trên */}
                  <span className="absolute -top-5 left-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/75 text-lime-300 border border-lime-400/30">
                    5:1
                  </span>
                  {/* Chấm tâm ngắm */}
                  <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-lime-400/80" />
                </div>
              </div>
            </div>

            {/* 1 thanh slider duy nhất chỉnh kích thước ô chữ nhật 5:1 */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold">Cỡ khung chọn (5:1)</span>
                <span className="font-mono text-[11px] text-lime-400 font-bold">{Math.round(boxWidth * 100)}%</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-slate-500 font-semibold">Nhỏ</span>
                <input
                  type="range"
                  min="0.24"
                  max="0.96"
                  step="0.02"
                  value={boxWidth}
                  onChange={(e) => setBoxWidth(parseFloat(e.target.value))}
                  className="flex-1 accent-lime-400 h-2 cursor-pointer"
                />
                <span className="text-[10px] text-slate-500 font-semibold">Lớn</span>
              </div>

              {scanMode === 'offline' && (
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/80">
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={highContrast}
                      onChange={(e) => setHighContrast(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 accent-brand-500"
                    />
                    Tương phản Otsu
                  </label>
                  <button
                    type="button"
                    onClick={() => setInvertLcd((v) => !v)}
                    className={`px-2 py-1 rounded-lg border flex items-center gap-1 text-[10px] font-semibold transition ${
                      invertLcd
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Contrast className="w-3 h-3" />
                    LCD nền tối
                  </button>
                </div>
              )}
            </div>

            {/* Nút Gửi / Quét TO và dễ bấm */}
            <button
              type="button"
              onClick={() => handleScanNow()}
              disabled={isScanning}
              className="w-full btn-primary py-3.5 text-sm font-extrabold"
            >
              {isScanning ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>{scanStatus || 'Đang nhận diện...'} ({scanProgress}%)</span>
                </>
              ) : scanMode === 'ai' && aiSupported ? (
                <>
                  <Send className="w-4 h-4" />
                  <span>Gửi AI đọc số ODO</span>
                </>
              ) : (
                <>
                  <ScanLine className="w-5 h-5" />
                  <span>Quét số ODO (Offline)</span>
                </>
              )}
            </button>

            {/* Preview nhỏ vùng vừa gửi */}
            {processedPreview && (
              <div className="flex items-center gap-3 bg-slate-950/60 border border-slate-800/80 rounded-xl p-2">
                <span className="text-[10px] text-slate-500 flex-shrink-0">Vùng vừa gửi:</span>
                <img
                  src={processedPreview}
                  alt="Vùng ODO vừa gửi"
                  className="h-8 max-w-[210px] object-contain rounded border border-slate-800 bg-slate-900"
                />
              </div>
            )}

            {fallbackNotice && (
              <p className="text-[11px] text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded-xl p-2.5 leading-relaxed">
                ℹ️ {fallbackNotice}
              </p>
            )}

            {errorMsg && (
              <p className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5 leading-relaxed">
                {errorMsg}
              </p>
            )}

            {/* Kết quả nhận diện (cho phép sửa tay nhanh trước khi áp dụng) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Kết quả ODO</span>
                  {engineUsed === 'gemini' && (
                    <span className="text-[9px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 px-1.5 py-0.5 rounded-md">
                      Gemini AI
                    </span>
                  )}
                  {engineUsed === 'offline' && (
                    <span className="text-[9px] font-bold bg-slate-800 text-slate-400 border border-slate-700 px-1.5 py-0.5 rounded-md">
                      Offline
                    </span>
                  )}
                </label>
                {confidence !== null && !isScanning && (
                  <span className="text-[10px] text-slate-400">
                    Độ tin cậy: <strong className={confidence >= 70 ? 'text-emerald-400' : 'text-amber-400'}>{confidence}%</strong>
                  </span>
                )}
              </div>

              <input
                type="number"
                inputMode="numeric"
                value={ocrResult}
                onChange={(e) => setOcrResult(e.target.value)}
                placeholder="Bấm Gửi để đọc số hoặc nhập nhanh..."
                className="glass-input w-full text-center text-lg font-bold tracking-widest num-tabular"
              />

              {candidates.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-500">Gợi ý khác:</span>
                  {candidates.map((cand) => (
                    <button
                      key={cand}
                      type="button"
                      onClick={() => setOcrResult(cand)}
                      className={`text-[11px] font-mono px-2 py-0.5 rounded-lg border transition ${
                        ocrResult === cand
                          ? 'bg-brand-500/20 border-brand-500/50 text-brand-300 font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cand}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Footer buttons */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetState}
                className="btn-secondary w-full text-xs"
              >
                Chụp / Chọn lại
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isScanning || !ocrResult}
                className={`w-full text-xs ${isRose ? 'btn-expense' : 'btn-primary'}`}
              >
                <Check className="w-4 h-4" />
                Áp dụng ODO
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
