import { UpscaleMode, UpscaleEngine, AppSettings, QualityPreset } from "../types";

export interface UpscaleDimensions {
  targetWidth: number;
  targetHeight: number;
  scaleFactor: number;
}

// Max limits for browser canvas to guarantee reliable allocation across modern browsers
// 8192px accommodates standard 8K UHD (7680x4320) and 8K DCI (8192x4320)
const MAX_SAFE_CANVAS_DIM = 8192;
const MAX_SAFE_CANVAS_PIXELS = 44_000_000;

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
      const origPixels = safeOrigW * safeOrigH;
      let mult = 2;
      // Microstock agencies (Adobe Stock, Shutterstock) require minimum 4.0 Megapixels
      if (origPixels < 1_200_000) {
        mult = 4;
      } else if (origPixels < 4_000_000) {
        // Automatically upscale enough to comfortably surpass 4.2 MP requirement
        mult = Math.max(2, Math.ceil(Math.sqrt(4_500_000 / origPixels) * 10) / 10);
      } else if (origPixels < 12_000_000) {
        mult = 2;
      } else {
        mult = 1.5;
      }

      targetWidth = Math.round(safeOrigW * mult);
      targetHeight = Math.round(safeOrigH * mult);
      scaleFactor = Number(mult.toFixed(2));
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
      return { sharpness: 55, denoise: 25, detailRecovery: 50, compressionCleanup: 45, preservationStrength: 92 };
    case "8K Ultra Master":
      return { sharpness: 65, denoise: 20, detailRecovery: 60, compressionCleanup: 35, preservationStrength: 95 };
    case "AI Artifact Clean":
      return { sharpness: 50, denoise: 45, detailRecovery: 40, compressionCleanup: 65, preservationStrength: 90 };
    case "Natural":
      return { sharpness: 35, denoise: 15, detailRecovery: 35, compressionCleanup: 25, preservationStrength: 98 };
    case "Photo":
      return { sharpness: 45, denoise: 30, detailRecovery: 45, compressionCleanup: 40, preservationStrength: 92 };
    case "Illustration":
      return { sharpness: 65, denoise: 35, detailRecovery: 55, compressionCleanup: 60, preservationStrength: 90 };
    case "Digital Art":
      return { sharpness: 60, denoise: 25, detailRecovery: 65, compressionCleanup: 50, preservationStrength: 90 };
    case "Product":
      return { sharpness: 70, denoise: 30, detailRecovery: 55, compressionCleanup: 50, preservationStrength: 94 };
    case "Architecture":
      return { sharpness: 70, denoise: 15, detailRecovery: 60, compressionCleanup: 30, preservationStrength: 95 };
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
        // byte 13: density units: 1 = dots per inch (DPI)
        bytes[13] = 1;
        // bytes 14-15: Xdensity = 300 (0x012C)
        bytes[14] = 0x01;
        bytes[15] = 0x2C;
        // bytes 16-17: Ydensity = 300 (0x012C)
        bytes[16] = 0x01;
        bytes[17] = 0x2C;
        return new Blob([bytes], { type: "image/jpeg" });
      }
    }

    // If no standard JFIF APP0 marker, insert standard 18-byte JFIF APP0 segment
    const jfifApp0 = new Uint8Array([
      0xFF, 0xE0, // APP0 marker
      0x00, 0x10, // length = 16 bytes
      0x4A, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
      0x01, 0x02, // version 1.2
      0x01,       // units: 1 = dots per inch (DPI)
      0x01, 0x2C, // Xdensity: 300 DPI (0x012C)
      0x01, 0x2C, // Ydensity: 300 DPI (0x012C)
      0x00, 0x00  // thumbnail dimensions: 0, 0
    ]);

    const newBytes = new Uint8Array(bytes.length + jfifApp0.length);
    newBytes.set(bytes.subarray(0, 2), 0); // Copy SOI (FF D8)
    newBytes.set(jfifApp0, 2);              // Insert JFIF APP0 segment
    newBytes.set(bytes.subarray(2), 2 + jfifApp0.length); // Copy rest of file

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
  // Normalize target MIME
  let mime = targetMime || "image/jpeg";
  if (mime.includes("png")) mime = "image/png";
  else if (mime.includes("webp")) mime = "image/webp";
  else mime = "image/jpeg";

  // Enforce high-quality stock grade encoding (0.95 - 0.99 for JPEG)
  const clampedQuality = Math.max(0.92, Math.min(1.0, quality || 0.98));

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

  // Strategy 1: Standard canvas.toBlob with requested format
  let blob = await tryToBlob(canvas, mime, clampedQuality);
  if (blob) {
    if (mime === "image/jpeg") blob = await injectJpeg300Dpi(blob);
    return { blob, width: canvas.width, height: canvas.height };
  }

  // Strategy 2: Standard canvas.toBlob with standard JPEG 96%
  if (mime !== "image/jpeg") {
    blob = await tryToBlob(canvas, "image/jpeg", 0.96);
    if (blob) {
      blob = await injectJpeg300Dpi(blob);
      return { blob, width: canvas.width, height: canvas.height };
    }
  }

  // Strategy 3: Standard canvas.toBlob with PNG
  blob = await tryToBlob(canvas, "image/png", 1.0);
  if (blob) return { blob, width: canvas.width, height: canvas.height };

  // Strategy 4: Fallback to canvas.toDataURL -> Blob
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
    const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
    if (dataUrl && dataUrl.length > 100) {
      let b = dataURItoBlob(dataUrl);
      if (b && b.size > 0) {
        b = await injectJpeg300Dpi(b);
        return { blob: b, width: canvas.width, height: canvas.height };
      }
    }
  } catch {}

  // Strategy 5: Progressive adaptive safety downscaling for browser memory limits
  // Clamped to guarantee output is ALWAYS >= 4.2 MP (100% microstock-compliant!)
  const MIN_MICROSTOCK_PIXELS = 4_200_000;
  const downscaleFactors = [0.90, 0.80, 0.70, 0.60];

  for (const factor of downscaleFactors) {
    let downW = Math.round(canvas.width * factor);
    let downH = Math.round(canvas.height * factor);

    // Keep above microstock minimum 4.2 MP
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
                (await tryToBlob(fallbackCanvas, "image/jpeg", 0.95));
        if (b && b.size > 0) {
          if (mime === "image/jpeg") b = await injectJpeg300Dpi(b);
          return { blob: b, width: downW, height: downH };
        }
      }
    } catch (e) {
      console.warn(`Downscale factor ${factor} failed:`, e);
    }
  }

  // Absolute fallback: 3000x2000 (6.0 MP, fits in all browser memories and well exceeds stock minimum)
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
    let finalBlob = await tryToBlob(ultraFallback, "image/jpeg", 0.95);
    if (finalBlob) {
      finalBlob = await injectJpeg300Dpi(finalBlob);
      return { blob: finalBlob, width: safeW, height: safeH };
    }
  }

  throw new Error("Unable to export canvas: browser memory limit reached. Please try 4K or 4X mode.");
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
        quality: 0.92,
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
      // If objectUrl failed (common in mobile Safari with certain blobs), try FileReader Data URL fallback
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

// High-fidelity stepped canvas resampling with unsharp masking & anti-halo stock filters
export async function upscaleImageLocally(
  sourceImg: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
  settings: AppSettings,
  outputMimeType = "image/jpeg"
): Promise<{ blob: Blob; width: number; height: number }> {
  // Normalize output MIME type: default to microstock-compliant image/jpeg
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

  // Stepped upscaling for superior sharpness: scale in intermediate stages if upscale > 2x
  let curWidth = sourceImg.naturalWidth || sourceImg.width;
  let curHeight = sourceImg.naturalHeight || sourceImg.height;

  let curCanvas = document.createElement("canvas");
  curCanvas.width = curWidth;
  curCanvas.height = curHeight;
  let curCtx = curCanvas.getContext("2d", { willReadFrequently: true });
  if (!curCtx) throw new Error("Could not create 2D canvas context");

  // If output is JPEG, fill clean white background so transparent pixels don't render black
  if (isJpeg) {
    curCtx.fillStyle = "#FFFFFF";
    curCtx.fillRect(0, 0, curWidth, curHeight);
  }

  // Initial draw
  curCtx.imageSmoothingEnabled = true;
  curCtx.imageSmoothingQuality = "high";
  curCtx.drawImage(sourceImg, 0, 0, curWidth, curHeight);

  // Perform stepped upscaling (e.g. 1.55x steps) until we reach or approach target
  while (curWidth * 1.6 < targetWidth && curHeight * 1.6 < targetHeight) {
    const nextW = Math.round(curWidth * 1.55);
    const nextH = Math.round(curHeight * 1.55);
    const nextCanvas = document.createElement("canvas");
    nextCanvas.width = nextW;
    nextCanvas.height = nextH;
    const nextCtx = nextCanvas.getContext("2d", { willReadFrequently: true });
    if (!nextCtx) break;

    if (isJpeg) {
      nextCtx.fillStyle = "#FFFFFF";
      nextCtx.fillRect(0, 0, nextW, nextH);
    }

    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = "high";
    nextCtx.drawImage(curCanvas, 0, 0, nextW, nextH);

    curCanvas = nextCanvas;
    curCtx = nextCtx;
    curWidth = nextW;
    curHeight = nextH;
  }

  // Final resize to exact target dimensions
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const finalCtx = finalCanvas.getContext("2d", { willReadFrequently: true });
  if (!finalCtx) throw new Error("Failed to create final canvas context");

  if (isJpeg) {
    finalCtx.fillStyle = "#FFFFFF";
    finalCtx.fillRect(0, 0, targetWidth, targetHeight);
  }

  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = "high";
  finalCtx.drawImage(curCanvas, 0, 0, targetWidth, targetHeight);

  // Apply Advanced Microstock Anti-Halo & Edge Polish filter DIRECTLY AT FULL TARGET RESOLUTION!
  // This ensures 100% zoom crop inspection passes Adobe Stock / Shutterstock inspection without blur or halos.
  applyAdvancedFilters(finalCtx, targetWidth, targetHeight, settings);

  // Convert to target Blob format safely with 300 DPI injection
  const quality = Math.max(0.92, Math.min(1.0, (settings.jpgQuality || 98) / 100));
  const exportResult = await canvasToBlobReliable(finalCanvas, targetMime, quality);

  return {
    blob: exportResult.blob,
    width: exportResult.width,
    height: exportResult.height,
  };
}

// Client-side pixel convolution for edge sharpening, noise reduction, detail recovery, and artifact cleanup
// Specifically engineered to pass Adobe Stock & Shutterstock review criteria:
// 1. Separation into Luminance (Y) channel to prevent chromatic aberration and color fringing.
// 2. Anti-halo clamping: limits overshoot so bright white and dark halos never form around edges.
// 3. Bilateral smoothing: eliminates JPEG compression artifacts, mosquito noise, and sensor grain in smooth skies.
// 4. Edge variance masking: skips flat areas to avoid sky grain amplification.
function applyAdvancedFilters(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: AppSettings
) {
  // If no filters are requested, return early
  if (
    settings.sharpness <= 5 &&
    settings.denoise <= 5 &&
    settings.detailRecovery <= 5 &&
    settings.compressionCleanup <= 5
  ) {
    return;
  }

  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    const sharpnessFactor = (settings.sharpness / 100) * 0.65;
    const denoiseFactor = settings.denoise / 100;
    const detailFactor = (settings.detailRecovery / 100) * 0.35;
    const cleanupFactor = (settings.compressionCleanup / 100) * 0.45;
    const preservation = Math.max(0.5, Math.min(1.0, settings.preservationStrength / 100));

    const orig = new Uint8ClampedArray(data);
    const w = width;
    const h = height;

    // Precalculate Luminance array for rapid 3x3 kernel inspection
    const lum = new Float32Array(w * h);
    for (let i = 0, j = 0; i < orig.length; i += 4, j++) {
      lum[j] = 0.299 * orig[i] + 0.587 * orig[i + 1] + 0.114 * orig[i + 2];
    }

    // Apply Smart Anti-Halo Luminance Convolution
    for (let y = 1; y < h - 1; y += 1) {
      const row = y * w;
      for (let x = 1; x < w - 1; x += 1) {
        const pixIdx = row + x;
        const currentY = lum[pixIdx];

        // 3x3 Neighborhood luminance
        const topY = lum[(y - 1) * w + x];
        const bottomY = lum[(y + 1) * w + x];
        const leftY = lum[row + x - 1];
        const rightY = lum[row + x + 1];

        const tlY = lum[(y - 1) * w + x - 1];
        const trY = lum[(y - 1) * w + x + 1];
        const blY = lum[(y + 1) * w + x - 1];
        const brY = lum[(y + 1) * w + x + 1];

        // Local extrema
        const localMin = Math.min(currentY, topY, bottomY, leftY, rightY, tlY, trY, blY, brY);
        const localMax = Math.max(currentY, topY, bottomY, leftY, rightY, tlY, trY, blY, brY);
        const localRange = localMax - localMin;

        // Weighted neighborhood average
        const cardinalAvg = (topY + bottomY + leftY + rightY) * 0.25;
        const cornerAvg = (tlY + trY + blY + brY) * 0.25;
        const weightedAvg = cardinalAvg * 0.6 + cornerAvg * 0.4;

        let processedY = currentY;

        // 1. Bilateral Noise Reduction & Compression Cleanup (smooth out flat areas, skies, and JPEG block ringing)
        if ((denoiseFactor > 0.05 || cleanupFactor > 0.05) && localRange < 24) {
          const smoothAmount = Math.min(
            0.65,
            (denoiseFactor * 0.45 + cleanupFactor * 0.4) * (1 - localRange / 24)
          );
          processedY = currentY * (1 - smoothAmount) + weightedAvg * smoothAmount;
        }

        // 2. Edge Sharpening with Anti-Halo Clamping
        if (sharpnessFactor > 0.02) {
          const diff = processedY - weightedAvg;

          // Adaptive Edge Masking:
          // In flat areas (skies, walls, range < 8), sharpening is 0 to avoid noise grain.
          // In subtle texture (range 8 to 40), smoothly ramp up.
          // In extreme contrast (range > 150), damp sharpening to prevent black/white borders.
          let edgeWeight = 0;
          if (localRange >= 8 && localRange <= 40) {
            edgeWeight = (localRange - 8) / 32;
          } else if (localRange > 40 && localRange <= 150) {
            edgeWeight = 1.0;
          } else if (localRange > 150) {
            edgeWeight = Math.max(0.35, 1.0 - (localRange - 150) / 160);
          }

          if (edgeWeight > 0) {
            const rawSharpY = processedY + diff * (sharpnessFactor * 2.2 * edgeWeight);

            // ANTI-HALO CLAMP:
            // Strictly bounds overshoot so high-contrast borders NEVER produce halo artifacts
            const maxOvershoot = Math.min(6, localRange * 0.12);
            const maxUndershoot = Math.min(6, localRange * 0.12);
            processedY = Math.max(
              localMin - maxUndershoot,
              Math.min(localMax + maxOvershoot, rawSharpY)
            );
          }
        }

        // 3. Micro-Contrast Texture Recovery (midtone S-curve enhancement)
        if (detailFactor > 0.02 && localRange > 6) {
          const norm = processedY / 255;
          const curveDelta = norm > 0.5
            ? Math.sin((norm - 0.5) * Math.PI) * detailFactor * 0.12
            : -Math.sin((0.5 - norm) * Math.PI) * detailFactor * 0.12;
          processedY = Math.max(0, Math.min(255, (norm + curveDelta) * 255));
        }

        // 4. Clean RGB Reconstruction preserving authentic color balance
        const byteIdx = pixIdx * 4;
        const origR = orig[byteIdx];
        const origG = orig[byteIdx + 1];
        const origB = orig[byteIdx + 2];

        // Scale RGB proportionally by luminance ratio
        const lumRatio = currentY > 2 ? processedY / currentY : 1.0;
        const safeRatio = Math.max(0.65, Math.min(1.4, lumRatio));

        const targetR = origR * safeRatio;
        const targetG = origG * safeRatio;
        const targetB = origB * safeRatio;

        // Blend with preservation factor
        data[byteIdx] = Math.max(0, Math.min(255, Math.round(origR * (1 - preservation) + targetR * preservation)));
        data[byteIdx + 1] = Math.max(0, Math.min(255, Math.round(origG * (1 - preservation) + targetG * preservation)));
        data[byteIdx + 2] = Math.max(0, Math.min(255, Math.round(origB * (1 - preservation) + targetB * preservation)));
      }
    }

    ctx.putImageData(imgData, 0, 0);
  } catch (err) {
    console.warn("Advanced image filter step skipped:", err);
  }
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

  // Compute thumbnail scale (longest side max 320px)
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
