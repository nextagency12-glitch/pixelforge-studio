import ImageTracer, { ImageTracerOptions } from "imagetracerjs";
import JSZip from "jszip";
import { AssetItem } from "../types";
import {
  processProfessionalLineArt,
  OptimizedVectorResult,
  LineArtOptimizationConfig,
  DEFAULT_PRO_LINE_ART_CONFIG,
} from "./lineArtVectorEngine";

export type VectorPreset =
  | "pro_bw_icon"
  | "detailed"
  | "clean_logo"
  | "posterized"
  | "sharp"
  | "curvy"
  | "grayscale"
  | "monochrome";

export interface VectorOptions {
  preset: VectorPreset;
  numberOfColors: number; // 2 to 64
  pathOmit: number; // min path area (filter JPEG noise), e.g. 1 to 32
  blurRadius: number; // 0 to 5
  maxDimension: number; // e.g. 512, 800, 1024, 1600
  roundCoords: number; // decimal precision (1 or 2)
  lineFilter: boolean;
  enhanceRightAngles: boolean;
  monochromeThreshold?: number; // 0 to 255 for black & white mode
  proLineArtConfig?: Partial<LineArtOptimizationConfig>;
}

export interface VectorResult {
  svgString: string;
  svgBlob: Blob;
  svgUrl: string;
  epsString?: string;
  epsBlob?: Blob;
  epsUrl?: string;
  baselineSvgString?: string; // Standard trace for before/after comparison
  baselineNodeCount?: number;
  width: number;
  height: number;
  pathCount: number;
  colorCount: number;
  fileSizeBytes: number;
  durationMs: number;
  preset: VectorPreset;
  colorsUsed: string[];
  proResult?: OptimizedVectorResult;
}

export const DEFAULT_VECTOR_OPTIONS: VectorOptions = {
  preset: "pro_bw_icon",
  numberOfColors: 24,
  pathOmit: 4,
  blurRadius: 1,
  maxDimension: 800,
  roundCoords: 2,
  lineFilter: true,
  enhanceRightAngles: false,
  proLineArtConfig: { ...DEFAULT_PRO_LINE_ART_CONFIG },
};

export const PRESET_CONFIGS: Record<
  VectorPreset,
  { label: string; description: string; colors: number; pathOmit: number; blurRadius: number; isPro?: boolean }
> = {
  pro_bw_icon: {
    label: "BLACK & WHITE ICON — PRO QUALITY",
    description: "Line Art Optimization Engine: Bézier smoothing, node reduction, straight/right angle snapping, negative space preservation & EPS export",
    colors: 2,
    pathOmit: 4,
    blurRadius: 0,
    isPro: true,
  },
  detailed: {
    label: "High Fidelity (Full Color)",
    description: "Multi-layer color vectorization for detailed photography and illustrations",
    colors: 24,
    pathOmit: 4,
    blurRadius: 1,
  },
  clean_logo: {
    label: "Clean Logo / Graphic Art",
    description: "Crisp shapes with noise-reduction filter for icons, vector badges, and logos",
    colors: 12,
    pathOmit: 8,
    blurRadius: 0,
  },
  posterized: {
    label: "Posterized / Pop Art",
    description: "Bold stylistic vector blocks with restricted color palette",
    colors: 6,
    pathOmit: 12,
    blurRadius: 2,
  },
  sharp: {
    label: "Sharp & Technical",
    description: "Geometric precision with enhanced straight lines and sharp angles",
    colors: 16,
    pathOmit: 4,
    blurRadius: 0,
  },
  curvy: {
    label: "Curvy & Organic",
    description: "Smooth flowing bezier spline curves for natural and fluid designs",
    colors: 20,
    pathOmit: 6,
    blurRadius: 2,
  },
  grayscale: {
    label: "Grayscale Vector",
    description: "Tonal monochrome vector suitable for engravings, stamps, and print",
    colors: 10,
    pathOmit: 5,
    blurRadius: 1,
  },
  monochrome: {
    label: "Silhouette (Black & White Standard)",
    description: "Binary silhouette tracing using standard raster contouring",
    colors: 2,
    pathOmit: 8,
    blurRadius: 1,
  },
};

/**
 * Loads an image from a URL, Blob, or base64 data string into an HTMLImageElement
 */
export async function loadImageElement(source: string | Blob | File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    let urlToRevoke: string | null = null;
    if (typeof source === "string") {
      img.src = source;
    } else {
      urlToRevoke = URL.createObjectURL(source);
      img.src = urlToRevoke;
    }

    img.onload = () => {
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
      resolve(img);
    };

    img.onerror = () => {
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
      reject(new Error("Gagal memuat file gambar untuk konversi SVG."));
    };
  });
}

/**
 * Extract ImageData with optional max dimension scaling and preprocessing
 */
export function extractImageData(
  img: HTMLImageElement,
  maxDimension: number = 800,
  monochrome: boolean = false
): { imageData: ImageData; width: number; height: number } {
  let { naturalWidth: width, naturalHeight: height } = img;
  if (!width || !height) {
    width = img.width || 400;
    height = img.height || 400;
  }

  // Calculate scaled dimensions to keep tracing fast and crisp
  if (maxDimension > 0 && (width > maxDimension || height > maxDimension)) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.max(16, Math.round(width * ratio));
    height = Math.max(16, Math.round(height * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia di browser.");

  // Draw image
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getContextAttributes() ? ctx.getImageData(0, 0, width, height) : ctx.getImageData(0, 0, width, height);

  // Pre-process monochrome if requested
  if (monochrome) {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Luminance formula
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const val = gray < 128 ? 0 : 255;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
  }

  return { imageData, width, height };
}

/**
 * Convert a raster image (JPG, PNG, WebP) to scalable vector SVG and EPS
 */
export async function convertRasterToSvg(
  source: string | Blob | File,
  customOptions: Partial<VectorOptions> = {}
): Promise<VectorResult> {
  const startTime = performance.now();
  const options: VectorOptions = { ...DEFAULT_VECTOR_OPTIONS, ...customOptions };

  // Load image
  const img = await loadImageElement(source);

  // If PRO Black & White icon engine is chosen
  if (options.preset === "pro_bw_icon") {
    const { imageData, width, height } = extractImageData(
      img,
      options.maxDimension || 800,
      false
    );

    // Run Pro Line Art Engine (which yields to event loop and runs in <150ms)
    const proResult = await processProfessionalLineArt(imageData, options.proLineArtConfig);
    const durationMs = Math.round(performance.now() - startTime);

    return {
      svgString: proResult.svgString,
      svgBlob: proResult.svgBlob,
      svgUrl: proResult.svgUrl,
      epsString: proResult.epsString,
      epsBlob: proResult.epsBlob,
      epsUrl: proResult.epsUrl,
      baselineSvgString: proResult.svgString,
      baselineNodeCount: proResult.rawNodeCount,
      width,
      height,
      pathCount: proResult.pathCount,
      colorCount: 2,
      fileSizeBytes: proResult.svgBlob.size,
      durationMs,
      preset: "pro_bw_icon",
      colorsUsed: ["#000000"],
      proResult,
    };
  }

  // Standard multi-color engine fallback for other presets
  const isMonochrome = options.preset === "monochrome";
  const { imageData, width, height } = extractImageData(
    img,
    options.maxDimension,
    isMonochrome
  );

  // Build ImageTracer options
  const tracerOptions: ImageTracerOptions = {
    viewbox: true,
    scale: 1,
    roundcoords: options.roundCoords ?? 2,
    linefilter: options.lineFilter,
    pathomit: options.pathOmit,
    blurradius: options.blurRadius,
    rightangleenhance: options.enhanceRightAngles,
  };

  if (options.preset === "monochrome") {
    tracerOptions.numberofcolors = 2;
    tracerOptions.pal = [
      { r: 0, g: 0, b: 0, a: 255 },
      { r: 255, g: 255, b: 255, a: 255 },
    ];
  } else if (options.preset === "grayscale") {
    tracerOptions.numberofcolors = options.numberOfColors || 12;
    const n = tracerOptions.numberofcolors;
    tracerOptions.pal = [];
    for (let c = 0; c < n; c++) {
      const v = Math.round((c / (n - 1)) * 255);
      tracerOptions.pal.push({ r: v, g: v, b: v, a: 255 });
    }
  } else {
    tracerOptions.numberofcolors = options.numberOfColors;
  }

  // Trace raster imageData to SVG string
  let rawSvgString = ImageTracer.imagedataToSVG(imageData, tracerOptions);

  if (!rawSvgString.includes('viewBox="')) {
    rawSvgString = rawSvgString.replace(
      "<svg",
      `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet"`
    );
  }

  // Count paths and extract unique colors
  const pathMatches = rawSvgString.match(/<path\b/g);
  const pathCount = pathMatches ? pathMatches.length : 0;

  const colorMatches = rawSvgString.match(/fill="([^"]+)"/g) || [];
  const colorSet = new Set<string>();
  colorMatches.forEach((m) => {
    const col = m.replace('fill="', "").replace('"', "");
    if (col && col !== "none") colorSet.add(col);
  });
  const colorsUsed = Array.from(colorSet);

  const durationMs = Math.round(performance.now() - startTime);
  const svgBlob = new Blob([rawSvgString], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  return {
    svgString: rawSvgString,
    svgBlob,
    svgUrl,
    width,
    height,
    pathCount,
    colorCount: colorsUsed.length || options.numberOfColors,
    fileSizeBytes: svgBlob.size,
    durationMs,
    preset: options.preset,
    colorsUsed,
  };
}

/**
 * Downloads an SVG string directly as a .svg file
 */
export function downloadSvgString(svgContent: string, filename: string) {
  const cleanName = filename.replace(/\.[^/.]+$/, "") + ".svg";
  const blob = new Blob([svgContent], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = cleanName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Downloads an EPS string directly as a .eps file
 */
export function downloadEpsString(epsContent: string, filename: string) {
  const cleanName = filename.replace(/\.[^/.]+$/, "") + ".eps";
  const blob = new Blob([epsContent], { type: "application/postscript;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = cleanName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Batch convert an array of asset items to SVGs and EPS with progress and safe error boundaries
 */
export async function batchConvertAndZip(
  assets: AssetItem[],
  options: Partial<VectorOptions>,
  onProgress?: (index: number, total: number, currentName: string) => void
): Promise<Blob> {
  const zip = new JSZip();
  const svgFolder = zip.folder("svg") || zip;
  const epsFolder = zip.folder("eps") || zip;

  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i];
    if (onProgress) onProgress(i + 1, assets.length, asset.filename);

    const source = asset.originalBlob || asset.originalUrl;
    try {
      const result = await convertRasterToSvg(source, options);
      const baseName = asset.filename.replace(/\.[^/.]+$/, "");

      svgFolder.file(`${baseName}.svg`, result.svgString);
      if (result.epsString) {
        epsFolder.file(`${baseName}.eps`, result.epsString);
      }
    } catch (err) {
      console.error(`Gagal convert asset ${asset.filename} ke SVG/EPS:`, err);
      // Non-fatal: write error log file inside zip so user knows exactly which file had issues
      zip.file(`ERROR_${asset.filename}.txt`, `Failed to convert: ${err}`);
    }

    // Yield control to UI thread every 2 items to prevent UI freeze
    if (i % 2 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  return await zip.generateAsync({ type: "blob" });
}
