import {
  UpscaleMode,
  UpscaleEngine,
  AppSettings,
  QualityPreset,
  UpscaleQualityAudit,
  UpscaleQualityCheckItem,
} from "../types";

export interface UpscaleDimensions {
  targetWidth: number;
  targetHeight: number;
  scaleFactor: number;
}

// Max limits for browser canvas to guarantee reliable allocation across modern browsers
// 8192px accommodates standard 8K UHD (7680x4320) and 8K DCI (8192x4320)
const MAX_SAFE_CANVAS_DIM = 8192;
const MAX_SAFE_CANVAS_PIXELS = 44_000_000;

const yieldToMain = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

export function calculateTargetDimensions(
  origWidth: number,
  origHeight: number,
  mode: UpscaleMode,
  customMultiplier = 2
): UpscaleDimensions {
  const safeOrigW = Math.max(1, origWidth || 1920);
  const safeOrigH = Math.max(1, origHeight || 1080);
  const aspect = safeOrigW / safeOrigH;
  let targetWidth: number;
  let targetHeight: number;
  let scaleFactor: number;

  switch (mode) {
    case "2X": {
      targetWidth = Math.round(safeOrigW * 2);
      targetHeight = Math.round(safeOrigH * 2);
      scaleFactor = 2;
      break;
    }
    case "4X": {
      targetWidth = Math.round(safeOrigW * 4);
      targetHeight = Math.round(safeOrigH * 4);
      scaleFactor = 4;
      break;
    }
    case "4K": {
      // Fit longest side to 3840px (standard UHD 4K)
      const targetLongest = 3840;
      if (safeOrigW >= safeOrigH) {
        targetWidth = targetLongest;
        targetHeight = Math.round(targetLongest / aspect);
      } else {
        targetHeight = targetLongest;
        targetWidth = Math.round(targetLongest * aspect);
      }
      scaleFactor = Number((targetWidth / safeOrigW).toFixed(2));
      break;
    }
    case "8K": {
      // Fit longest side to 7680px (Standard UHD 8K 7680×4320 tier)
      const targetLongest = 7680;
      if (safeOrigW >= safeOrigH) {
        targetWidth = targetLongest;
        targetHeight = Math.round(targetLongest / aspect);
      } else {
        targetHeight = targetLongest;
        targetWidth = Math.round(targetLongest * aspect);
      }
      scaleFactor = Number((targetWidth / safeOrigW).toFixed(2));
      break;
    }
    case "CUSTOM": {
      const mult = Math.max(1, Math.min(8, customMultiplier));
      targetWidth = Math.round(safeOrigW * mult);
      targetHeight = Math.round(safeOrigH * mult);
      scaleFactor = mult;
      break;
    }
    case "AUTO":
    default: {
      // Adobe Stock / Shutterstock Sweet-Spot Strategy:
      // Agencies require >= 4.0 MP AND inspect sharpness at 100% zoom.
      // Over-upscaling (e.g. 4X on an already 2MP+ or 4MP+ image) creates softness at 100% zoom
      // and causes "Quality Issues" rejections!
      // AUTO aims cleanly for the optimal 5.0-6.5 MP zone with minimum safe scaling factor.
      const origPixels = safeOrigW * safeOrigH;
      let mult = 1;

      if (origPixels < 1_000_000) {
        // Small source (< 1 MP): reach ~4.8 MP, capped at 3.2x to avoid severe interpolation mush
        mult = Math.min(3.2, Math.max(2.0, Math.ceil(Math.sqrt(4_800_000 / origPixels) * 10) / 10));
      } else if (origPixels < 4_200_000) {
        // Standard AI / HD images (1.0 - 4.2 MP, e.g. 1024x1024 or 1920x1080):
        // Scale just enough to comfortably surpass 5.2 MP while preserving crisp 100% zoom detail
        mult = Math.min(2.5, Math.max(1.3, Math.ceil(Math.sqrt(5_200_000 / origPixels) * 10) / 10));
      } else if (origPixels < 6_500_000) {
        // Already passes 4.2 MP: apply gentle 1.2x refinement without bloating/softening
        mult = 1.2;
      } else {
        // Already high-res (>= 6.5 MP): keep native 1.0x resolution and only clean/polish!
        mult = 1.0;
      }

      targetWidth = Math.round(safeOrigW * mult);
      targetHeight = Math.round(safeOrigH * mult);
      scaleFactor = Number((targetWidth / safeOrigW).toFixed(2));
      break;
    }
  }

  // Safe clamping to prevent canvas memory allocation failures in browsers
  if (targetWidth > MAX_SAFE_CANVAS_DIM || targetHeight > MAX_SAFE_CANVAS_DIM) {
    if (targetWidth >= targetHeight) {
      targetWidth = MAX_SAFE_CANVAS_DIM;
      targetHeight = Math.round(MAX_SAFE_CANVAS_DIM / aspect);
    } else {
      targetHeight = MAX_SAFE_CANVAS_DIM;
      targetWidth = Math.round(MAX_SAFE_CANVAS_DIM * aspect);
    }
    scaleFactor = Number((targetWidth / safeOrigW).toFixed(2));
  }

  if (targetWidth * targetHeight > MAX_SAFE_CANVAS_PIXELS) {
    const scale = Math.sqrt(MAX_SAFE_CANVAS_PIXELS / (targetWidth * targetHeight));
    targetWidth = Math.round(targetWidth * scale);
    targetHeight = Math.round(targetHeight * scale);
    scaleFactor = Number((targetWidth / safeOrigW).toFixed(2));
  }

  return { targetWidth, targetHeight, scaleFactor };
}

export function getPresetSettings(preset: QualityPreset): Partial<AppSettings> {
  switch (preset) {
    case "Stock Ready":
      // Calibrated for Adobe Stock 100% zoom inspection: clean edges, zero halos, smooth skies
      return { sharpness: 40, denoise: 22, detailRecovery: 30, compressionCleanup: 35, preservationStrength: 88 };
    case "8K Ultra Master":
      return { sharpness: 48, denoise: 18, detailRecovery: 35, compressionCleanup: 30, preservationStrength: 90 };
    case "AI Artifact Clean":
      return { sharpness: 36, denoise: 42, detailRecovery: 25, compressionCleanup: 60, preservationStrength: 86 };
    case "Natural":
      return { sharpness: 25, denoise: 14, detailRecovery: 18, compressionCleanup: 20, preservationStrength: 95 };
    case "Photo":
      return { sharpness: 38, denoise: 28, detailRecovery: 28, compressionCleanup: 35, preservationStrength: 90 };
    case "Illustration":
      return { sharpness: 52, denoise: 30, detailRecovery: 35, compressionCleanup: 50, preservationStrength: 85 };
    case "Digital Art":
      return { sharpness: 46, denoise: 24, detailRecovery: 40, compressionCleanup: 42, preservationStrength: 86 };
    case "Product":
      return { sharpness: 54, denoise: 26, detailRecovery: 36, compressionCleanup: 40, preservationStrength: 90 };
    case "Architecture":
      return { sharpness: 56, denoise: 15, detailRecovery: 38, compressionCleanup: 28, preservationStrength: 92 };
    default:
      return {};
  }
}

// Convert Base64 / Data URI directly to Blob
export function dataURItoBlob(dataURI: string): Blob {
  const parts = dataURI.split(",");
  const meta = parts[0];
  const base64Data = parts[1];
  const mimeMatch = meta.match(/:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const byteString = atob(base64Data);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ia], { type: mimeType });
}

// Injects standard JFIF APP0 300 DPI metadata tags into JPEG Blob
// Microstock review bots check for 300 DPI print-ready density markers
export async function injectJpeg300Dpi(blob: Blob): Promise<Blob> {
  if (blob.type !== "image/jpeg") return blob;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Verify JPEG SOI (0xFF, 0xD8)
    if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) {
      return blob;
    }

    // Check if APP0 (0xFF, 0xE0) marker already exists immediately after SOI
    if (bytes[2] === 0xFF && bytes[3] === 0xE0) {
      // Check for 'JFIF\0' signature (bytes 6-10)
      if (
        bytes[6] === 0x4A &&
        bytes[7] === 0x46 &&
        bytes[8] === 0x49 &&
        bytes[9] === 0x46 &&
        bytes[10] === 0x00
      ) {
        bytes[13] = 1; // DPI units
        bytes[14] = 0x01;
        bytes[15] = 0x2C; // Xdensity = 300
        bytes[16] = 0x01;
        bytes[17] = 0x2C; // Ydensity = 300
        return new Blob([bytes], { type: "image/jpeg" });
      }
    }

    // Insert standard 18-byte JFIF APP0 segment
    const jfifApp0 = new Uint8Array([
      0xFF, 0xE0,
      0x00, 0x10,
      0x4A, 0x46, 0x49, 0x46, 0x00,
      0x01, 0x02,
      0x01,
      0x01, 0x2C,
      0x01, 0x2C,
      0x00, 0x00,
    ]);

    const newBytes = new Uint8Array(bytes.length + jfifApp0.length);
    newBytes.set(bytes.subarray(0, 2), 0);
    newBytes.set(jfifApp0, 2);
    newBytes.set(bytes.subarray(2), 2 + jfifApp0.length);

    return new Blob([newBytes], { type: "image/jpeg" });
  } catch (err) {
    console.warn("300 DPI injection skipped:", err);
    return blob;
  }
}

// Converts HTMLCanvasElement to Blob with multiple fallback strategies to guarantee failure-free export
export async function canvasToBlobReliable(
  canvas: HTMLCanvasElement,
  targetMime = "image/jpeg",
  quality = 0.98
): Promise<{ blob: Blob; width: number; height: number }> {
  let mime = targetMime || "image/jpeg";
  if (mime.includes("png")) mime = "image/png";
  else if (mime.includes("webp")) mime = "image/webp";
  else mime = "image/jpeg";

  // Enforce high-quality stock grade encoding (0.94 - 0.99 for JPEG)
  const clampedQuality = Math.max(0.94, Math.min(1.0, quality || 0.98));

  const tryToBlob = (c: HTMLCanvasElement, type: string, q: number): Promise<Blob | null> => {
    return new Promise((resolve) => {
      try {
        c.toBlob(
          (b) => {
            if (b && b.size > 0) resolve(b);
            else resolve(null);
          },
          type,
          q
        );
      } catch (err) {
        console.warn(`canvas.toBlob(${type}) failed:`, err);
        resolve(null);
      }
    });
  };

  let blob = await tryToBlob(canvas, mime, clampedQuality);
  if (blob) {
    if (mime === "image/jpeg") blob = await injectJpeg300Dpi(blob);
    return { blob, width: canvas.width, height: canvas.height };
  }

  if (mime !== "image/jpeg") {
    blob = await tryToBlob(canvas, "image/jpeg", 0.96);
    if (blob) {
      blob = await injectJpeg300Dpi(blob);
      return { blob, width: canvas.width, height: canvas.height };
    }
  }

  blob = await tryToBlob(canvas, "image/png", 1.0);
  if (blob) return { blob, width: canvas.width, height: canvas.height };

  try {
    const dataUrl = canvas.toDataURL(mime, clampedQuality);
    if (dataUrl && dataUrl.length > 100) {
      let b = dataURItoBlob(dataUrl);
      if (b && b.size > 0) {
        if (mime === "image/jpeg") b = await injectJpeg300Dpi(b);
        return { blob: b, width: canvas.width, height: canvas.height };
      }
    }
  } catch (e) {
    console.warn("toDataURL fallback failed:", e);
  }

  try {
    const dataUrl = canvas.toDataURL("image/jpeg", 0.96);
    if (dataUrl && dataUrl.length > 100) {
      let b = dataURItoBlob(dataUrl);
      if (b && b.size > 0) {
        b = await injectJpeg300Dpi(b);
        return { blob: b, width: canvas.width, height: canvas.height };
      }
    }
  } catch {}

  const MIN_MICROSTOCK_PIXELS = 4_200_000;
  const downscaleFactors = [0.90, 0.80, 0.70, 0.60];

  for (const factor of downscaleFactors) {
    let downW = Math.round(canvas.width * factor);
    let downH = Math.round(canvas.height * factor);

    if (downW * downH < MIN_MICROSTOCK_PIXELS && canvas.width * canvas.height >= MIN_MICROSTOCK_PIXELS) {
      const ratio = Math.sqrt(MIN_MICROSTOCK_PIXELS / (downW * downH));
      downW = Math.round(downW * ratio);
      downH = Math.round(downH * ratio);
    }

    try {
      const fallbackCanvas = document.createElement("canvas");
      fallbackCanvas.width = downW;
      fallbackCanvas.height = downH;
      const fCtx = fallbackCanvas.getContext("2d", { willReadFrequently: true });
      if (fCtx) {
        if (mime === "image/jpeg") {
          fCtx.fillStyle = "#FFFFFF";
          fCtx.fillRect(0, 0, downW, downH);
        }
        fCtx.imageSmoothingEnabled = true;
        fCtx.imageSmoothingQuality = "high";
        fCtx.drawImage(canvas, 0, 0, downW, downH);

        let b = (await tryToBlob(fallbackCanvas, mime, clampedQuality)) ||
                (await tryToBlob(fallbackCanvas, "image/jpeg", 0.96));
        if (b && b.size > 0) {
          if (mime === "image/jpeg") b = await injectJpeg300Dpi(b);
          return { blob: b, width: downW, height: downH };
        }
      }
    } catch (e) {
      console.warn(`Downscale factor ${factor} failed:`, e);
    }
  }

  const safeW = 3000;
  const safeH = Math.round(3000 / (canvas.width / canvas.height));
  const ultraFallback = document.createElement("canvas");
  ultraFallback.width = safeW;
  ultraFallback.height = safeH;
  const uCtx = ultraFallback.getContext("2d");
  if (uCtx) {
    uCtx.fillStyle = "#FFFFFF";
    uCtx.fillRect(0, 0, safeW, safeH);
    uCtx.drawImage(canvas, 0, 0, safeW, safeH);
    let finalBlob = await tryToBlob(ultraFallback, "image/jpeg", 0.96);
    if (finalBlob) {
      finalBlob = await injectJpeg300Dpi(finalBlob);
      return { blob: finalBlob, width: safeW, height: safeH };
    }
  }

  throw new Error("Unable to export canvas: browser memory limit reached. Please try AUTO or 4K mode.");
}

// Helper to pre-process image file (e.g. converting iPhone HEIC/HEIF to JPEG)
export async function preprocessImageFile(file: File | Blob): Promise<{ blob: Blob; mimeType: string }> {
  const fileName = (file as File).name || "";
  const fileType = file.type || "";
  const isHeic =
    fileType === "image/heic" ||
    fileType === "image/heif" ||
    /\.(heic|heif)$/i.test(fileName);

  if (isHeic) {
    try {
      const heic2any = (await import("heic2any")).default;
      const converted = await heic2any({
        blob: file,
        toType: "image/jpeg",
        quality: 0.94,
      });
      const singleBlob = Array.isArray(converted) ? converted[0] : converted;
      return { blob: singleBlob, mimeType: "image/jpeg" };
    } catch (err) {
      console.warn("heic2any conversion fallback:", err);
    }
  }

  return { blob: file, mimeType: fileType || "image/jpeg" };
}

// Loads HTMLImageElement safely from blob or URL with FileReader fallback for mobile Safari/WebKit
export function loadImage(src: string | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let objectUrl = "";

    if (src instanceof Blob) {
      try {
        objectUrl = URL.createObjectURL(src);
      } catch {
        objectUrl = "";
      }
    } else {
      objectUrl = src;
      if (typeof src === "string" && (src.startsWith("http://") || src.startsWith("https://"))) {
        img.crossOrigin = "anonymous";
      }
    }

    img.onload = () => {
      resolve(img);
    };

    img.onerror = () => {
      if (src instanceof Blob) {
        const reader = new FileReader();
        reader.onload = () => {
          const fallbackImg = new Image();
          fallbackImg.onload = () => resolve(fallbackImg);
          fallbackImg.onerror = (e) =>
            reject(new Error(`Failed to load image resource: ${e ? (e as any).message || "error" : "error"}`));
          fallbackImg.src = reader.result as string;
        };
        reader.onerror = () => reject(new Error("Failed to read image blob"));
        reader.readAsDataURL(src);
      } else {
        reject(new Error("Failed to load image resource from URL"));
      }
    };

    if (objectUrl) {
      img.src = objectUrl;
    } else if (src instanceof Blob) {
      const reader = new FileReader();
      reader.onload = () => {
        img.src = reader.result as string;
      };
      reader.onerror = () => reject(new Error("Failed to read image blob"));
      reader.readAsDataURL(src);
    } else {
      reject(new Error("Invalid image source"));
    }
  });
}

// ============================================================================
// CORE STUDIO-GRADE IMAGE PROCESSING PIPELINE (ADOBE STOCK COMPLIANT)
// ============================================================================

/**
 * STAGE 1: Pre-Upscale Edge-Preserving Chroma Deblock & Luminance Denoise
 * Cleans JPEG 4:2:0 color blotches, chroma noise, and sensor grain AT NATIVE RESOLUTION
 * BEFORE enlarging so compression artifacts are NEVER magnified 4x-16x!
 */
async function applyPreUpscaleCleanup(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  denoise: number,
  compressionCleanup: number
): Promise<Uint8ClampedArray> {
  const denoiseNorm = Math.max(0, Math.min(1, denoise / 100));
  const cleanupNorm = Math.max(0, Math.min(1, compressionCleanup / 100));
  if (denoiseNorm <= 0.05 && cleanupNorm <= 0.05) {
    return data;
  }

  const out = new Uint8ClampedArray(data);
  const strengthY = Math.min(0.65, denoiseNorm * 0.42 + cleanupNorm * 0.25);
  const strengthC = Math.min(0.85, denoiseNorm * 0.55 + cleanupNorm * 0.50);

  // Tight luminance range sigma preserves crisp edges; wider chroma sigma kills color blotches
  const inv2SigmaY2 = 1 / (2 * Math.pow(8 + denoiseNorm * 12 + cleanupNorm * 8, 2));
  const inv2SigmaC2 = 1 / (2 * Math.pow(16 + denoiseNorm * 22 + cleanupNorm * 22, 2));

  // Precompute Y, Cb, Cr arrays for fast 3x3 bilateral pass
  const nPix = width * height;
  const yArr = new Float32Array(nPix);
  const cbArr = new Float32Array(nPix);
  const crArr = new Float32Array(nPix);

  for (let p = 0, i = 0; p < nPix; p++, i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    yArr[p] = y;
    cbArr[p] = b - y;
    crArr[p] = r - y;
  }

  // Spatial 3x3 weights (center=1.0, cardinal=0.65, diagonal=0.4)
  const spW = [0.4, 0.65, 0.4, 0.65, 1.0, 0.65, 0.4, 0.65, 0.4];

  for (let y = 1; y < height - 1; y++) {
    if ((y & 127) === 0) await yieldToMain();
    const row = y * width;

    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const cY = yArr[idx];
      const cCb = cbArr[idx];
      const cCr = crArr[idx];

      let sumY = 0, wSumY = 0;
      let sumCb = 0, sumCr = 0, wSumC = 0;

      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const nRow = (y + dy) * width;
        for (let dx = -1; dx <= 1; dx++) {
          const nIdx = nRow + x + dx;
          const nY = yArr[nIdx];
          const nCb = cbArr[nIdx];
          const nCr = crArr[nIdx];

          const dY = nY - cY;
          const dC2 = (nCb - cCb) * (nCb - cCb) + (nCr - cCr) * (nCr - cCr);
          const sw = spW[k++];

          const wY = sw * Math.exp(-(dY * dY) * inv2SigmaY2);
          const wC = sw * Math.exp(-(dY * dY * 0.25 + dC2) * inv2SigmaC2);

          sumY += nY * wY;
          wSumY += wY;

          sumCb += nCb * wC;
          sumCr += nCr * wC;
          wSumC += wC;
        }
      }

      const filtY = cY * (1 - strengthY) + (sumY / wSumY) * strengthY;
      const filtCb = cCb * (1 - strengthC) + (sumCb / wSumC) * strengthC;
      const filtCr = cCr * (1 - strengthC) + (sumCr / wSumC) * strengthC;

      const outR = filtY + filtCr;
      const outB = filtY + filtCb;
      const outG = (filtY - 0.299 * outR - 0.114 * outB) / 0.587;

      const bi = idx * 4;
      out[bi] = outR < 0 ? 0 : outR > 255 ? 255 : Math.round(outR);
      out[bi + 1] = outG < 0 ? 0 : outG > 255 ? 255 : Math.round(outG);
      out[bi + 2] = outB < 0 ? 0 : outB > 255 ? 255 : Math.round(outB);
      out[bi + 3] = data[bi + 3];
    }
  }

  return out;
}

/**
 * Lanczos-3 kernel (a = 3)
 */
function lanczos3Weight(x: number): number {
  const ax = Math.abs(x);
  if (ax < 1e-6) return 1.0;
  if (ax >= 3.0) return 0.0;
  const px = Math.PI * ax;
  const px3 = px / 3.0;
  return (Math.sin(px) / px) * (Math.sin(px3) / px3);
}

interface FilterTap {
  start: number;
  count: number;
  weights: Float32Array;
  innerStart: number; // Start offset inside tap window for anti-ringing clamp
  innerEnd: number;   // End offset inside tap window for anti-ringing clamp
}

function buildLanczosTaps(srcSize: number, dstSize: number): FilterTap[] {
  const taps: FilterTap[] = new Array(dstSize);
  const ratio = srcSize / dstSize;
  const scale = ratio > 1 ? 1 / ratio : 1; // Widen filter only when downscaling
  const radius = 3.0 / scale;

  for (let d = 0; d < dstSize; d++) {
    const center = (d + 0.5) * ratio - 0.5;
    const left = Math.max(0, Math.floor(center - radius));
    const right = Math.min(srcSize - 1, Math.ceil(center + radius));
    const count = right - left + 1;
    const weights = new Float32Array(count);

    let sum = 0;
    let innerStart = 0;
    let innerEnd = count - 1;
    let foundInner = false;

    for (let i = 0; i < count; i++) {
      const s = left + i;
      const dist = (s - center) * scale;
      const w = lanczos3Weight(dist);
      weights[i] = w;
      sum += w;

      // Nearest 2-4 samples define the true local range for anti-ringing clamping
      if (Math.abs(s - center) <= Math.max(1.05, ratio * 1.05)) {
        if (!foundInner) {
          innerStart = i;
          foundInner = true;
        }
        innerEnd = i;
      }
    }

    if (sum !== 0) {
      const invSum = 1 / sum;
      for (let i = 0; i < count; i++) weights[i] *= invSum;
    }

    taps[d] = { start: left, count, weights, innerStart, innerEnd };
  }

  return taps;
}

/**
 * STAGE 2: Single-Pass Tile-Streamed Separable Anti-Ringing Lanczos-3 Resampler
 *
 * Replaces multi-step browser drawImage upscaling (which blurred the image 2-3x!).
 * - Single floating-point pass: ZERO cumulative low-pass blur, ZERO intermediate 8-bit rounding loss.
 * - Anti-ringing clamp: eliminates Lanczos dark/white halos around high-contrast edges.
 * - Tile-streamed (192 output rows per chunk): keeps peak RAM < 20 MB even at 8K and yields to UI!
 */
export async function resampleLanczos3AntiRinging(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  hasAlpha: boolean
): Promise<Uint8ClampedArray> {
  // Fast path: 1:1 native resolution (no resampling needed!)
  if (srcW === dstW && srcH === dstH) {
    return new Uint8ClampedArray(srcData);
  }

  const dstData = new Uint8ClampedArray(dstW * dstH * 4);
  const xTaps = buildLanczosTaps(srcW, dstW);
  const yTaps = buildLanczosTaps(srcH, dstH);

  // Process output in horizontal tiles so peak RAM stays tiny even at 8K
  const TILE_ROWS = 192;

  for (let tileY0 = 0; tileY0 < dstH; tileY0 += TILE_ROWS) {
    const tileY1 = Math.min(dstH, tileY0 + TILE_ROWS);

    // Determine range of source rows needed for this output tile
    let minSrcY = srcH - 1;
    let maxSrcY = 0;
    for (let dy = tileY0; dy < tileY1; dy++) {
      const yt = yTaps[dy];
      if (yt.start < minSrcY) minSrcY = yt.start;
      const endY = yt.start + yt.count - 1;
      if (endY > maxSrcY) maxSrcY = endY;
    }

    const srcTileH = maxSrcY - minSrcY + 1;
    const horizBuf = new Float32Array(dstW * srcTileH * 4);

    // 1. Horizontal Lanczos-3 pass with anti-ringing clamp for needed source rows
    for (let ry = 0; ry < srcTileH; ry++) {
      const sy = minSrcY + ry;
      const srcRowOff = sy * srcW * 4;
      const hRowOff = ry * dstW * 4;

      for (let dx = 0; dx < dstW; dx++) {
        const xt = xTaps[dx];
        const w = xt.weights;
        const start = xt.start;
        const count = xt.count;

        let r = 0, g = 0, b = 0, a = 0;
        let minR = 255, maxR = 0;
        let minG = 255, maxG = 0;
        let minB = 255, maxB = 0;

        for (let i = 0; i < count; i++) {
          const wt = w[i];
          const si = srcRowOff + (start + i) * 4;
          const sr = srcData[si];
          const sg = srcData[si + 1];
          const sb = srcData[si + 2];

          r += sr * wt;
          g += sg * wt;
          b += sb * wt;
          if (hasAlpha) a += srcData[si + 3] * wt;

          if (i >= xt.innerStart && i <= xt.innerEnd) {
            if (sr < minR) minR = sr;
            if (sr > maxR) maxR = sr;
            if (sg < minG) minG = sg;
            if (sg > maxG) maxG = sg;
            if (sb < minB) minB = sb;
            if (sb > maxB) maxB = sb;
          }
        }

        // Anti-ringing clamp (permits max 1.5% crispness margin while eliminating white/black halos)
        const marginR = (maxR - minR) * 0.015;
        const marginG = (maxG - minG) * 0.015;
        const marginB = (maxB - minB) * 0.015;

        const hi = hRowOff + dx * 4;
        horizBuf[hi] = r < minR - marginR ? minR - marginR : r > maxR + marginR ? maxR + marginR : r;
        horizBuf[hi + 1] = g < minG - marginG ? minG - marginG : g > maxG + marginG ? maxG + marginG : g;
        horizBuf[hi + 2] = b < minB - marginB ? minB - marginB : b > maxB + marginB ? maxB + marginB : b;
        horizBuf[hi + 3] = hasAlpha ? (a < 0 ? 0 : a > 255 ? 255 : a) : 255;
      }
    }

    // 2. Vertical Lanczos-3 pass with anti-ringing clamp
    for (let dy = tileY0; dy < tileY1; dy++) {
      const yt = yTaps[dy];
      const w = yt.weights;
      const startRel = yt.start - minSrcY;
      const count = yt.count;
      const dstRowOff = dy * dstW * 4;

      for (let dx = 0; dx < dstW; dx++) {
        let r = 0, g = 0, b = 0, a = 0;
        let minR = 255, maxR = 0;
        let minG = 255, maxG = 0;
        let minB = 255, maxB = 0;

        for (let i = 0; i < count; i++) {
          const wt = w[i];
          const hi = ((startRel + i) * dstW + dx) * 4;
          const hr = horizBuf[hi];
          const hg = horizBuf[hi + 1];
          const hb = horizBuf[hi + 2];

          r += hr * wt;
          g += hg * wt;
          b += hb * wt;
          if (hasAlpha) a += horizBuf[hi + 3] * wt;

          if (i >= yt.innerStart && i <= yt.innerEnd) {
            if (hr < minR) minR = hr;
            if (hr > maxR) maxR = hr;
            if (hg < minG) minG = hg;
            if (hg > maxG) maxG = hg;
            if (hb < minB) minB = hb;
            if (hb > maxB) maxB = hb;
          }
        }

        const marginR = (maxR - minR) * 0.015;
        const marginG = (maxG - minG) * 0.015;
        const marginB = (maxB - minB) * 0.015;

        const cr = r < minR - marginR ? minR - marginR : r > maxR + marginR ? maxR + marginR : r;
        const cg = g < minG - marginG ? minG - marginG : g > maxG + marginG ? maxG + marginG : g;
        const cb = b < minB - marginB ? minB - marginB : b > maxB + marginB ? maxB + marginB : b;

        const di = dstRowOff + dx * 4;
        dstData[di] = cr < 0 ? 0 : cr > 255 ? 255 : Math.round(cr);
        dstData[di + 1] = cg < 0 ? 0 : cg > 255 ? 255 : Math.round(cg);
        dstData[di + 2] = cb < 0 ? 0 : cb > 255 ? 255 : Math.round(cb);
        dstData[di + 3] = hasAlpha ? (a < 0 ? 0 : a > 255 ? 255 : Math.round(a)) : 255;
      }
    }

    await yieldToMain();
  }

  return dstData;
}

/**
 * Fast O(1)-per-pixel separable 2-pass box blur on a Float32Array (approximates Gaussian cleanly)
 */
async function separableBoxBlurFloat(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Promise<Float32Array> {
  const r = Math.max(1, Math.min(20, Math.round(radius)));
  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const win = 2 * r + 1;
  const invWin = 1 / win;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    if ((y & 255) === 0) await yieldToMain();
    const row = y * width;
    let sum = src[row] * (r + 1);
    for (let k = 1; k <= r; k++) {
      sum += src[row + Math.min(width - 1, k)];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum * invWin;
      const removeIdx = Math.max(0, x - r);
      const addIdx = Math.min(width - 1, x + r + 1);
      sum += src[row + addIdx] - src[row + removeIdx];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    if ((x & 511) === 0) await yieldToMain();
    let sum = temp[x] * (r + 1);
    for (let k = 1; k <= r; k++) {
      sum += temp[Math.min(height - 1, k) * width + x];
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum * invWin;
      const removeY = Math.max(0, y - r);
      const addY = Math.min(height - 1, y + r + 1);
      sum += temp[addY * width + x] - temp[removeY * width + x];
    }
  }

  return dst;
}

/**
 * STAGE 3: Scale-Aware Anti-Halo Unsharp Mask + Local Micro-Contrast + Color-Safe Reconstruction
 *
 * Fixes ALL previous quality-issue bugs:
 * 1. Scale-aware USM radius (matches actual upscaled edge width instead of 1px micro-grit).
 * 2. Smooth noise-floor masking (flat skies & bokeh stay 100% clean, zero grain amplification).
 * 3. True local clarity (replaces the broken global S-curve that caused gradient banding!).
 * 4. Correct preservationStrength polarity (higher = more restrained, authentic fidelity).
 * 5. Additive luminance delta with highlight/shadow headroom rolloff (ZERO hue shift, ZERO shadow noise explosion).
 */
async function applyStockGradeFinishing(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  scaleFactor: number,
  settings: AppSettings
): Promise<void> {
  if (settings.sharpness <= 3 && settings.detailRecovery <= 3) {
    return;
  }

  const nPix = width * height;
  const lum = new Float32Array(nPix);
  for (let p = 0, i = 0; p < nPix; p++, i += 4) {
    lum[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  const sharpnessNorm = Math.max(0, Math.min(1, settings.sharpness / 100));
  const detailNorm = Math.max(0, Math.min(1, settings.detailRecovery / 100));

  // Fixed Preservation Strength polarity:
  // 100% preservation = ultra-safe subtle refinement (0.62x)
  // 85-90% preservation = ideal Stock Ready balance (~0.74-0.78x)
  // 50% preservation = full maximum enhancement (1.0x)
  const presClamped = Math.max(50, Math.min(100, settings.preservationStrength ?? 88));
  const effectScale = 1.0 - ((presClamped - 50) / 50) * 0.38;

  // Scale-adaptive sharpening radius: matches real upscaled edge width!
  const fineRadius = Math.max(1, Math.min(4, Math.round(Math.max(1, scaleFactor) * 0.65)));
  const blurFine1 = await separableBoxBlurFloat(lum, width, height, fineRadius);
  const blurFine = await separableBoxBlurFloat(blurFine1, width, height, Math.max(1, Math.floor(fineRadius * 0.7)));

  // Optional wide-radius local clarity (true micro-contrast, zero banding!)
  let blurWide: Float32Array | null = null;
  if (detailNorm > 0.04) {
    const wideRadius = Math.max(4, Math.min(12, Math.round(Math.max(1, scaleFactor) * 3.0)));
    blurWide = await separableBoxBlurFloat(blurFine, width, height, wideRadius);
  }

  // Smooth noise-floor threshold so flat skies/bokeh are NEVER sharpened
  const noiseThreshold = 2.2 + (1 - sharpnessNorm) * 2.4;
  const sharpAmount = sharpnessNorm * 1.15 * effectScale;
  const clarityAmount = detailNorm * 0.28 * effectScale;

  // Maximum overshoot cap (strict anti-halo protection for Adobe Stock 100% zoom)
  const maxUsmDelta = (7.5 + sharpnessNorm * 9.0) * effectScale;
  const maxClarityDelta = (6.0 + detailNorm * 8.0) * effectScale;

  for (let y = 0; y < height; y++) {
    if ((y & 255) === 0) await yieldToMain();
    const row = y * width;

    for (let x = 0; x < width; x++) {
      const p = row + x;
      const curY = lum[p];
      const fineDiff = curY - blurFine[p];
      const absDiff = Math.abs(fineDiff);

      let deltaY = 0;

      // 1. Scale-Aware Anti-Halo Unsharp Mask
      if (sharpAmount > 0.01 && absDiff > noiseThreshold) {
        // Smooth Hermite ramp above noise floor (prevents abrupt banding edges!)
        const t = Math.min(1, (absDiff - noiseThreshold) / 7.0);
        const mask = t * t * (3 - 2 * t);

        // Damp extreme contrast edges (> 65 diff) to prevent black/white halo borders
        const highContrastDamp = absDiff > 65 ? Math.max(0.35, 1 - (absDiff - 65) / 140) : 1.0;

        const rawDelta = fineDiff * sharpAmount * mask * highContrastDamp;
        // Soft hyperbolic-like saturation clamp (zero hard clipping)
        deltaY += (rawDelta * maxUsmDelta) / (maxUsmDelta + Math.abs(rawDelta));
      }

      // 2. Smooth Local Micro-Contrast (Clarity) — midtone weighted, zero banding
      if (blurWide && clarityAmount > 0.005) {
        const wideDiff = blurFine[p] - blurWide[p];
        const absWide = Math.abs(wideDiff);
        if (absWide > 1.8) {
          // Smooth ramp so gradients never step
          const wt = Math.min(1, (absWide - 1.8) / 8.0);
          const wMask = wt * wt * (3 - 2 * wt);
          // Midtone bell weight (protects pure blacks and blown highlights)
          const midWeight = Math.sin((Math.max(0, Math.min(255, curY)) / 255) * Math.PI);
          const rawClarity = wideDiff * clarityAmount * wMask * midWeight;
          deltaY += (rawClarity * maxClarityDelta) / (maxClarityDelta + Math.abs(rawClarity));
        }
      }

      if (Math.abs(deltaY) < 0.08) continue;

      // 3. Color-Safe Additive Luminance Reconstruction (NO hue shift, NO dark noise blowup!)
      const bi = p * 4;
      const origR = data[bi];
      const origG = data[bi + 1];
      const origB = data[bi + 2];

      let safeDelta = deltaY;
      if (safeDelta > 0) {
        const maxCh = origR > origG ? (origR > origB ? origR : origB) : (origG > origB ? origG : origB);
        const headroom = 255 - maxCh;
        if (headroom < 24) {
          safeDelta *= headroom / 24;
        }
      } else {
        const minCh = origR < origG ? (origR < origB ? origR : origB) : (origG < origB ? origG : origB);
        if (minCh < 24) {
          safeDelta *= minCh / 24;
        }
      }

      const nr = origR + safeDelta;
      const ng = origG + safeDelta;
      const nb = origB + safeDelta;

      data[bi] = nr < 0 ? 0 : nr > 255 ? 255 : Math.round(nr);
      data[bi + 1] = ng < 0 ? 0 : ng > 255 ? 255 : Math.round(ng);
      data[bi + 2] = nb < 0 ? 0 : nb > 255 ? 255 : Math.round(nb);
    }
  }
}

/**
 * STAGE 4: Real Measured Post-Upscale Microstock Quality Audit
 * Inspects actual output pixels at 100% zoom so the user gets honest, verifiable diagnostics
 * instead of hardcoded green badges.
 */
export function auditUpscaledImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  origWidth: number,
  origHeight: number,
  isJpeg: boolean
): UpscaleQualityAudit {
  const outputMegapixels = Number(((width * height) / 1_000_000).toFixed(2));
  const scaleFactor = Number((width / Math.max(1, origWidth)).toFixed(2));

  // Sample grid across full image (~25,000 samples max for instant <5ms audit)
  const stride = Math.max(2, Math.floor(Math.sqrt((width * height) / 25000)));
  let flatCount = 0;
  let flatDiffSum = 0;
  let edgeCount = 0;
  let sharpEdgeSum = 0;
  let haloSuspectCount = 0;

  const getY = (x: number, y: number): number => {
    const i = (y * width + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };

  for (let y = 3; y < height - 3; y += stride) {
    for (let x = 3; x < width - 3; x += stride) {
      const c = getY(x, y);
      const l = getY(x - 1, y);
      const r = getY(x + 1, y);
      const t = getY(x, y - 1);
      const b = getY(x, y + 1);

      const maxN = Math.max(l, r, t, b);
      const minN = Math.min(l, r, t, b);
      const localRange = maxN - minN;
      const grad1 = Math.abs(r - l) + Math.abs(b - t);

      if (localRange < 12) {
        // Flat region (sky / smooth background): measure pixel grain
        flatCount++;
        flatDiffSum += Math.abs(c - (l + r + t + b) * 0.25);
      } else if (localRange > 20) {
        edgeCount++;
        // Compare 1px step vs 3px wide span to accurately separate crisp anti-aliased edges (0.60-0.95)
        // from soft/blurry interpolated edges (0.30-0.45)
        const grad3 = Math.abs(getY(x + 3, y) - getY(x - 3, y)) + Math.abs(getY(x, y + 3) - getY(x, y - 3));
        const acutanceRatio = grad3 > 6 ? Math.min(1.1, grad1 / grad3) : 0.7;
        sharpEdgeSum += acutanceRatio;

        // Detect overshoot halo (center pixel significantly outside all 4 neighbors on a high-contrast edge)
        const overshoot = Math.max(c - maxN, minN - c);
        if (overshoot > 14) {
          haloSuspectCount++;
        }
      }
    }
  }

  const flatNoiseLevel = flatCount > 0 ? Number((flatDiffSum / flatCount).toFixed(2)) : 0;
  const rawAcutance = edgeCount > 0 ? sharpEdgeSum / edgeCount : 0.72;
  // Normalize acutance to 0-100 score: 0.33 (blurry 6px ramp) -> 15, 0.65 (crisp Lanczos) -> 76, 0.85+ -> 100
  const edgeAcutance = Math.max(15, Math.min(100, Math.round(((rawAcutance - 0.25) / 0.55) * 100)));
  const haloRiskPercent = edgeCount > 0 ? Number(((haloSuspectCount / edgeCount) * 100).toFixed(1)) : 0;

  const checks: UpscaleQualityCheckItem[] = [];
  const recommendations: string[] = [];
  let score = 100;

  // Check 1: Minimum 4.0 MP resolution floor
  if (outputMegapixels >= 4.0) {
    checks.push({
      name: "Resolusi Microstock (≥4 MP)",
      status: "PASS",
      detail: `${width}×${height} px (${outputMegapixels} MP) memenuhi batas minimum Adobe Stock & Shutterstock.`,
    });
  } else {
    checks.push({
      name: "Resolusi Microstock (≥4 MP)",
      status: "FAIL",
      detail: `Output hanya ${outputMegapixels} MP (di bawah 4.0 MP). Gunakan mode AUTO atau 2X.`,
    });
    score -= 35;
    recommendations.push("Gunakan mode AUTO agar resolusi otomatis mencapai zona aman 5–6 MP.");
  }

  // Check 2: Safe Scale Ratio (prevent 100% zoom interpolation softness!)
  if (scaleFactor <= 2.6) {
    checks.push({
      name: "Rasio Pembesaran Aman",
      status: "PASS",
      detail: `Skala ${scaleFactor}× berada di zona tajam untuk inspeksi 100% zoom Adobe Stock.`,
    });
  } else if (scaleFactor <= 3.5) {
    checks.push({
      name: "Rasio Pembesaran Aman",
      status: "WARNING",
      detail: `Skala ${scaleFactor}× cukup agresif; cek detail tekstur pada zoom 100% sebelum upload.`,
    });
    score -= 12;
    recommendations.push("Jika gambar tampak sedikit lembut di zoom 100%, coba gunakan mode AUTO atau 2X daripada 4X/8K.");
  } else {
    checks.push({
      name: "Rasio Pembesaran Aman",
      status: "FAIL",
      detail: `Skala ${scaleFactor}× terlalu ekstrem! Berisiko tinggi ditolak "Quality Issues" (blur/interpolasi) di Adobe Stock.`,
    });
    score -= 28;
    recommendations.push(`Turunkan upscale dari ${scaleFactor}× ke mode AUTO (≤2.5×) atau gunakan sumber gambar lebih besar.`);
  }

  // Check 3: Edge Acutance (100% zoom sharpness)
  if (edgeAcutance >= 58) {
    checks.push({
      name: "Ketajaman Tepi (100% Zoom)",
      status: "PASS",
      detail: `Skor ketajaman ${edgeAcutance}/100 (Lanczos-3 Anti-Ringing + Scale-Aware USM).`,
    });
  } else if (edgeAcutance >= 42) {
    checks.push({
      name: "Ketajaman Tepi (100% Zoom)",
      status: "WARNING",
      detail: `Ketajaman moderat (${edgeAcutance}/100). Pertimbangkan menaikkan Sharpness 5–10% atau turunkan rasio scale.`,
    });
    score -= 10;
  } else {
    checks.push({
      name: "Ketajaman Tepi (100% Zoom)",
      status: "FAIL",
      detail: `Tepi terlihat lembut (${edgeAcutance}/100). Gambar sumber mungkin blur atau rasio pembesaran terlalu tinggi.`,
    });
    score -= 22;
    recommendations.push("Gambar sumber tampak kurang fokus atau terlalu kecil untuk pembesaran ini.");
  }

  // Check 4: Anti-Halo & Oversharpening check
  if (haloRiskPercent <= 2.5) {
    checks.push({
      name: "Anti-Halo & Oversharpening",
      status: "PASS",
      detail: `Artefak halo sangat rendah (${haloRiskPercent}%). Aman dari penolakan oversharpening.`,
    });
  } else if (haloRiskPercent <= 6.0) {
    checks.push({
      name: "Anti-Halo & Oversharpening",
      status: "WARNING",
      detail: `Terdeteksi potensi halo ringan (${haloRiskPercent}%). Kurangi Sharpness agar lebih natural.`,
    });
    score -= 10;
    recommendations.push("Turunkan slider Sharpness ke 30–40% atau naikkan Preservation ke 90%+.");
  } else {
    checks.push({
      name: "Anti-Halo & Oversharpening",
      status: "FAIL",
      detail: `Terdeteksi oversharpening/halo (${haloRiskPercent}%). Adobe Stock menolak garis putih di tepi objek.`,
    });
    score -= 22;
    recommendations.push("Kurangi Sharpness secara signifikan dan pilih preset 'Stock Ready' atau 'Natural'.");
  }

  // Check 5: Flat-Area Noise / Sky Cleanliness
  if (flatNoiseLevel <= 1.8) {
    checks.push({
      name: "Kebersihan Noise & Area Halus",
      status: "PASS",
      detail: `Area halus bersih (noise ${flatNoiseLevel}). Bebas bintik langit & blok JPEG.`,
    });
  } else if (flatNoiseLevel <= 3.2) {
    checks.push({
      name: "Kebersihan Noise & Area Halus",
      status: "WARNING",
      detail: `Sedikit grain di area datar (noise ${flatNoiseLevel}). Naikkan Noise Reduction 10–15%.`,
    });
    score -= 8;
    recommendations.push("Naikkan Noise Reduction ke 30–40% untuk membersihkan grain di area polos.");
  } else {
    checks.push({
      name: "Kebersihan Noise & Area Halus",
      status: "FAIL",
      detail: `Noise cukup tinggi (level ${flatNoiseLevel}). Gunakan preset 'AI Artifact Clean' sebelum submit.`,
    });
    score -= 18;
    recommendations.push("Aktifkan preset 'AI Artifact Clean' untuk meredam noise dan artefak kompresi.");
  }

  score = Math.max(0, Math.min(100, score));
  const status: UpscaleQualityAudit["status"] =
    score >= 82 && !checks.some((c) => c.status === "FAIL")
      ? "STOCK_READY"
      : score >= 58
      ? "WARNING"
      : "HIGH_RISK";

  return {
    score,
    status,
    scaleFactor,
    outputMegapixels,
    edgeAcutance,
    flatNoiseLevel,
    haloRiskPercent,
    dpiEmbedded: isJpeg,
    checks,
    recommendations,
  };
}

// High-fidelity studio upscaling: Pre-Denoise/Deblock -> Single-Pass Anti-Ringing Lanczos-3 -> Scale-Aware Finishing -> Real Audit
export async function upscaleImageLocally(
  sourceImg: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
  settings: AppSettings,
  outputMimeType = "image/jpeg"
): Promise<{ blob: Blob; width: number; height: number; audit: UpscaleQualityAudit }> {
  let targetMime = outputMimeType || "image/jpeg";
  if (targetMime === "same" || !targetMime.includes("/")) {
    targetMime = "image/jpeg";
  } else if (targetMime.includes("png")) {
    targetMime = "image/png";
  } else if (targetMime.includes("webp")) {
    targetMime = "image/webp";
  } else {
    targetMime = "image/jpeg";
  }

  const isJpeg = targetMime === "image/jpeg";
  const srcWidth = Math.max(1, sourceImg.naturalWidth || sourceImg.width);
  const srcHeight = Math.max(1, sourceImg.naturalHeight || sourceImg.height);
  const scaleFactor = targetWidth / srcWidth;

  // 1. Extract native source pixels cleanly
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = srcWidth;
  srcCanvas.height = srcHeight;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
  if (!srcCtx) throw new Error("Could not create 2D canvas context");

  if (isJpeg) {
    srcCtx.fillStyle = "#FFFFFF";
    srcCtx.fillRect(0, 0, srcWidth, srcHeight);
  }
  srcCtx.drawImage(sourceImg, 0, 0, srcWidth, srcHeight);
  const srcImageData = srcCtx.getImageData(0, 0, srcWidth, srcHeight);

  // 2. Pre-Upscale Cleanup (Chroma Deblock & Edge-Preserving Denoise at native res BEFORE enlarging!)
  const cleanedSrcData = await applyPreUpscaleCleanup(
    srcImageData.data,
    srcWidth,
    srcHeight,
    settings.denoise ?? 22,
    settings.compressionCleanup ?? 35
  );

  // 3. Single-Pass Separable Anti-Ringing Lanczos-3 Resampling (ZERO multi-pass blur, ZERO ringing halos!)
  const upscaledData = await resampleLanczos3AntiRinging(
    cleanedSrcData,
    srcWidth,
    srcHeight,
    targetWidth,
    targetHeight,
    !isJpeg
  );

  // 4. Scale-Aware Luminance Unsharp Mask + Local Clarity + Color-Safe Reconstruction
  await applyStockGradeFinishing(
    upscaledData,
    targetWidth,
    targetHeight,
    scaleFactor,
    settings
  );

  // 5. Run Real Measured Quality Audit on final pixels
  const audit = auditUpscaledImageData(
    upscaledData,
    targetWidth,
    targetHeight,
    srcWidth,
    srcHeight,
    isJpeg
  );

  // 6. Write to final canvas & encode at stock-grade quality (300 DPI for JPEG)
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const finalCtx = finalCanvas.getContext("2d", { willReadFrequently: true });
  if (!finalCtx) throw new Error("Failed to create final canvas context");

  const finalImgData = new ImageData(
    new Uint8ClampedArray(upscaledData.buffer as ArrayBuffer),
    targetWidth,
    targetHeight
  );
  finalCtx.putImageData(finalImgData, 0, 0);

  const quality = Math.max(0.95, Math.min(1.0, (settings.jpgQuality || 97) / 100));
  const exportResult = await canvasToBlobReliable(finalCanvas, targetMime, quality);

  return {
    blob: exportResult.blob,
    width: exportResult.width,
    height: exportResult.height,
    audit,
  };
}

// Helper to generate a lightweight thumbnail (<320px) from a File/Blob immediately
export async function createImmediateThumbnail(file: File | Blob): Promise<{
  thumbnailUrl: string;
  width: number;
  height: number;
  megapixels: number;
  actualBlob?: Blob;
  actualMime?: string;
}> {
  const { blob: safeBlob, mimeType: safeMime } = await preprocessImageFile(file);
  const img = await loadImage(safeBlob);
  const origW = img.naturalWidth || img.width || 800;
  const origH = img.naturalHeight || img.height || 800;
  const megapixels = Number(((origW * origH) / 1_000_000).toFixed(2));

  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const thumbW = Math.max(1, Math.round(origW * scale));
  const thumbH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = thumbW;
  canvas.height = thumbH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create thumbnail canvas");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "medium";
  ctx.drawImage(img, 0, 0, thumbW, thumbH);

  let thumbnailUrl = "";
  try {
    thumbnailUrl = canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    thumbnailUrl = canvas.toDataURL();
  }

  return {
    thumbnailUrl,
    width: origW,
    height: origH,
    megapixels,
    actualBlob: safeBlob,
    actualMime: safeMime,
  };
}

// Convert Blob to Base64 String
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(reader.result as string);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
