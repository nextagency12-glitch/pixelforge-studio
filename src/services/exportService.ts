import JSZip from "jszip";
import { AssetItem, PreExportQualityCheck } from "../types";

// RFC 4180 Compliant CSV String Escaping
export function escapeCsvField(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return '""';
  const str = String(val);
  // If the string contains comma, quote, or newline, wrap in quotes and double internal quotes
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

// Resolve the actual binary blob and its accurate microstock-compatible filename
export function resolveAssetBlobAndFilename(asset: AssetItem): {
  blob: Blob;
  filename: string;
  mimeType: string;
  isUpscaled: boolean;
} | null {
  const blob = asset.processedBlob || asset.originalBlob;
  if (!blob) return null;

  const isUpscaled = Boolean(asset.processedBlob);
  const baseName = asset.filename.replace(/\.[^/.]+$/, "");

  // Detect mime type strictly from the actual binary blob
  let mimeType = blob.type || (isUpscaled ? "image/jpeg" : asset.fileType || "image/jpeg");
  let ext = "jpg";

  if (mimeType.includes("png")) {
    ext = "png";
    mimeType = "image/png";
  } else if (mimeType.includes("webp")) {
    ext = "webp";
    mimeType = "image/webp";
  } else {
    ext = "jpg";
    mimeType = "image/jpeg";
  }

  const filename = isUpscaled ? `${baseName}_upscaled.${ext}` : `${baseName}.${ext}`;

  return { blob, filename, mimeType, isUpscaled };
}

// Universal client-side download helper used across all views
export function downloadAssetItem(asset: AssetItem): boolean {
  const resolved = resolveAssetBlobAndFilename(asset);
  if (!resolved) return false;
  triggerBlobDownload(resolved.blob, resolved.filename);
  return true;
}

// Generate CSV for microstock spreadsheet export
export function generateMicrostockCsv(assets: AssetItem[]): string {
  const headers = [
    "asset_id",
    "filename",
    "title",
    "description",
    "keywords",
    "category",
    "subcategory",
    "content_type",
    "orientation",
    "target_keyword",
    "keyword_count",
    "width_original",
    "height_original",
    "width_output",
    "height_output",
    "scale_mode",
    "processing_status",
    "quality_notes",
  ];

  const rows = assets.map((asset) => {
    const meta = asset.metadata;
    const kwList = meta?.keywords ? meta.keywords.join(", ") : "";
    const resolved = resolveAssetBlobAndFilename(asset);
    const exportFilename = resolved ? resolved.filename : asset.filename;

    return [
      escapeCsvField(asset.id),
      escapeCsvField(exportFilename),
      escapeCsvField(meta?.title || ""),
      escapeCsvField(meta?.description || ""),
      escapeCsvField(kwList),
      escapeCsvField(meta?.category || ""),
      escapeCsvField(meta?.subcategory || ""),
      escapeCsvField(meta?.contentType || "Photo"),
      escapeCsvField(meta?.orientation || ""),
      escapeCsvField(meta?.targetKeyword || ""),
      escapeCsvField(meta?.keywords?.length || 0),
      escapeCsvField(asset.widthOriginal),
      escapeCsvField(asset.heightOriginal),
      escapeCsvField(asset.widthOutput || ""),
      escapeCsvField(asset.heightOutput || ""),
      escapeCsvField(asset.scaleMode || ""),
      escapeCsvField(asset.status),
      escapeCsvField(meta?.qualityNotes || ""),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

// Official Adobe Stock Category Mapping (Categories 1 - 21)
export function mapToAdobeStockCategoryId(
  category?: string,
  subcategory?: string,
  contentType?: string
): number {
  const cat = (category || "").toLowerCase();
  const sub = (subcategory || "").toLowerCase();
  const type = (contentType || "").toLowerCase();

  // If vector / illustration / icon, Adobe Stock standard is Category 8: Graphic Resources
  if (
    type === "illustration" ||
    type === "vector" ||
    cat.includes("graphic") ||
    cat.includes("vector") ||
    cat.includes("icon") ||
    cat.includes("illustration") ||
    sub.includes("vector") ||
    sub.includes("icon")
  ) {
    return 8; // Graphic Resources (Vectors, Icons, Illustrations)
  }

  if (cat.includes("animal") || cat.includes("pet") || cat.includes("wildlife")) return 1;
  if (cat.includes("building") || cat.includes("architecture") || cat.includes("house") || cat.includes("city")) return 2;
  if (cat.includes("business") || cat.includes("finance") || cat.includes("office") || cat.includes("corporate") || cat.includes("money")) return 3;
  if (cat.includes("drink") || cat.includes("beverage") || cat.includes("coffee")) return 4;
  if (cat.includes("environment") || cat.includes("ecology") || cat.includes("green") || cat.includes("nature") || cat.includes("eco")) return 5;
  if (cat.includes("emotion") || cat.includes("feeling") || cat.includes("state of mind")) return 6;
  if (cat.includes("food") || cat.includes("cooking") || cat.includes("meal") || cat.includes("fruit")) return 7;
  if (cat.includes("hobby") || cat.includes("leisure") || cat.includes("craft") || cat.includes("game")) return 9;
  if (cat.includes("industry") || cat.includes("factory") || cat.includes("manufacturing") || cat.includes("energy")) return 10;
  if (cat.includes("landscape") || cat.includes("mountain") || cat.includes("beach") || cat.includes("sea")) return 11;
  if (cat.includes("lifestyle") || cat.includes("home") || cat.includes("wellness")) return 12;
  if (cat.includes("people") || cat.includes("person") || cat.includes("portrait") || cat.includes("human")) return 13;
  if (cat.includes("plant") || cat.includes("flower") || cat.includes("tree") || cat.includes("leaf")) return 14;
  if (cat.includes("culture") || cat.includes("religion") || cat.includes("heritage")) return 15;
  if (cat.includes("science") || cat.includes("medical") || cat.includes("health") || cat.includes("chemistry")) return 16;
  if (cat.includes("social") || cat.includes("community")) return 17;
  if (cat.includes("sport") || cat.includes("fitness") || cat.includes("exercise")) return 18;
  if (cat.includes("tech") || cat.includes("computer") || cat.includes("software") || cat.includes("digital") || cat.includes("ai")) return 19;
  if (cat.includes("transport") || cat.includes("car") || cat.includes("automotive") || cat.includes("vehicle") || cat.includes("flight")) return 20;
  if (cat.includes("travel") || cat.includes("tourism") || cat.includes("vacation") || cat.includes("holiday")) return 21;

  return 8; // Default to Graphic Resources which is safest for design and vector assets
}

// Clean and format Adobe Stock Title to strictly adhere to max 70 characters
export function formatAdobeStockTitle(rawTitle: string, maxLen = 70): string {
  let title = (rawTitle || "").trim().replace(/\s+/g, " ");
  if (!title) return "Graphic Illustration Vector Design";

  if (title.length <= maxLen) {
    // Strip trailing punctuation
    return title.replace(/[,;:\-.\s]+$/, "").trim();
  }

  // Slice to maxLen
  let slice = title.substring(0, maxLen);
  const lastSpace = slice.lastIndexOf(" ");
  // Cut at last word boundary if reasonable
  if (lastSpace > 35) {
    slice = slice.substring(0, lastSpace);
  }

  // Strip trailing punctuation
  slice = slice.replace(/[,;:\-.\s]+$/, "").trim();
  if (slice.length > maxLen) {
    slice = slice.substring(0, maxLen).trim();
  }

  return slice;
}

// Format Filename strictly conforming to Adobe Stock 30 character maximum
export function formatAdobeStockFilename(
  rawFilename: string,
  extension: "svg" | "jpg" | "png" = "svg",
  maxLen = 30,
  existingNames?: Set<string>,
  index?: number
): string {
  const ext = extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  const maxBaseLen = Math.max(1, maxLen - ext.length); // 30 - 4 = 26 for .svg

  // Strip file extensions and upscaled/processed suffixes
  let base = rawFilename
    .replace(/\.[^/.]+$/, "")
    .replace(/_upscaled$/i, "")
    .replace(/_vectorized$/i, "")
    .replace(/_processed$/i, "")
    .trim();

  // If base is longer than maxBaseLen, truncate cleanly
  let candidateBase = base.length <= maxBaseLen ? base : base.substring(0, maxBaseLen);
  candidateBase = candidateBase.replace(/[_\-\s]+$/, "");
  if (!candidateBase) {
    candidateBase = `asset_${(index ?? 0) + 1}`;
  }

  let finalName = `${candidateBase}${ext}`;

  // If name collision exists in batch, append counter while respecting maxLen
  if (existingNames && existingNames.has(finalName.toLowerCase())) {
    let counter = 1;
    while (existingNames.has(finalName.toLowerCase())) {
      const suffix = `_${counter}`;
      const availableBaseLen = maxBaseLen - suffix.length;
      const trimmedBase = candidateBase.substring(0, Math.max(1, availableBaseLen)).replace(/[_\-\s]+$/, "");
      finalName = `${trimmedBase}${suffix}${ext}`;
      counter++;
    }
  }

  if (existingNames) {
    existingNames.add(finalName.toLowerCase());
  }

  return finalName;
}

export interface AdobeStockCsvOptions {
  extension?: "svg" | "jpg" | "png";
  maxFilenameLength?: number;
  maxTitleLength?: number;
}

// Generate CSV strictly complying with Adobe Stock Contributor Portal specification:
// Required headers: Filename,Title,Keywords,Category
// Default target: SVG (.svg), max 30 char filename, max 70 char title
export function generateAdobeStockCsv(
  assets: AssetItem[],
  options: AdobeStockCsvOptions = {}
): string {
  const {
    extension = "svg",
    maxFilenameLength = 30,
    maxTitleLength = 70,
  } = options;

  const headers = ["Filename", "Title", "Keywords", "Category"];
  const seenFilenames = new Set<string>();

  const rows = assets.map((asset, index) => {
    const meta = asset.metadata;

    // 1. Format Filename: Force target extension (.svg) & strict <= 30 chars
    const exportFilename = formatAdobeStockFilename(
      asset.filename,
      extension,
      maxFilenameLength,
      seenFilenames,
      index
    );

    // 2. Format Title: Strict <= 70 chars, word-boundary clean
    const rawTitle = (meta?.title || asset.filename.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ")).trim();
    const cleanTitle = formatAdobeStockTitle(rawTitle, maxTitleLength);

    // 3. Keywords: Comma-separated list, 5 to 49 unique items
    let kwArray = meta?.keywords && meta.keywords.length > 0
      ? meta.keywords.map((k) => k.trim()).filter(Boolean)
      : [];

    // Deduplicate
    const seenKw = new Set<string>();
    kwArray = kwArray.filter((k) => {
      const lower = k.toLowerCase();
      if (seenKw.has(lower)) return false;
      seenKw.add(lower);
      return true;
    });

    // Ensure at least 5 keywords (Adobe Stock minimum requirement)
    if (kwArray.length < 5) {
      const fallbacks = ["graphic", "vector", "illustration", "design", "isolated"];
      for (const f of fallbacks) {
        if (!seenKw.has(f)) {
          kwArray.push(f);
          seenKw.add(f);
          if (kwArray.length >= 5) break;
        }
      }
    }

    // Adobe Stock allows max 49 keywords in CSV
    if (kwArray.length > 49) {
      kwArray = kwArray.slice(0, 49);
    }

    const kwString = kwArray.join(", ");
    const categoryId = mapToAdobeStockCategoryId(meta?.category, meta?.subcategory, meta?.contentType);

    return [
      escapeCsvField(exportFilename),
      escapeCsvField(cleanTitle),
      escapeCsvField(kwString),
      categoryId.toString(),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

// Generate JSON export
export function generateJsonExport(assets: AssetItem[]): string {
  const cleanData = assets.map((a) => ({
    assetId: a.id,
    filename: a.filename,
    originalDimensions: {
      width: a.widthOriginal,
      height: a.heightOriginal,
      megapixels: a.megapixels,
      fileSize: a.fileSize,
      mimeType: a.fileType,
    },
    outputDimensions: a.widthOutput
      ? {
          width: a.widthOutput,
          height: a.heightOutput,
          fileSize: a.outputFileSize,
          scaleMode: a.scaleMode,
          engineUsed: a.engineUsed,
        }
      : null,
    status: a.status,
    metadata: a.metadata || null,
    qualityAssessment: a.metadata?.qualityAssessment || null,
    createdAt: a.createdAt,
    completedAt: a.completedAt,
    processingTimeMs: a.processingTimeMs,
  }));

  return JSON.stringify(cleanData, null, 2);
}

// Download blob to client disk
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Download single text file (CSV/JSON)
export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
  triggerBlobDownload(blob, filename);
}

// Pre-export Quality Check Audit
export function runPreExportQualityCheck(assets: AssetItem[]): PreExportQualityCheck {
  const issues: PreExportQualityCheck["issues"] = [];
  let passedCount = 0;
  let warningCount = 0;
  let failedCount = 0;

  for (const asset of assets) {
    const meta = asset.metadata;
    let assetSeverity: "PASS" | "WARNING" | "FAIL" = "PASS";
    const messages: string[] = [];

    // Check metadata
    if (!meta) {
      assetSeverity = "FAIL";
      messages.push("Missing metadata entirely");
    } else {
      if (!meta.title || meta.title.trim().length < 5) {
        assetSeverity = "FAIL";
        messages.push("Title is missing or too short (< 5 chars)");
      }
      if (!meta.description || meta.description.trim().length < 15) {
        if (assetSeverity !== "FAIL") assetSeverity = "WARNING";
        messages.push("Description is very short (< 15 chars)");
      }
      if (!meta.keywords || meta.keywords.length < 10) {
        if (assetSeverity !== "FAIL") assetSeverity = "WARNING";
        messages.push(`Low keyword count (${meta.keywords?.length || 0} / recommended min 10)`);
      }
      // Check duplicate keywords
      if (meta.keywords) {
        const set = new Set(meta.keywords.map((k) => k.toLowerCase()));
        if (set.size < meta.keywords.length) {
          if (assetSeverity !== "FAIL") assetSeverity = "WARNING";
          messages.push("Contains duplicate keywords");
        }
      }
    }

    // Check upscale / output
    if (!asset.processedBlob && asset.status === "COMPLETED") {
      if (assetSeverity !== "FAIL") assetSeverity = "WARNING";
      messages.push("Completed without processed image file");
    }

    if (asset.upscaleAudit) {
      if (asset.upscaleAudit.status === "HIGH_RISK") {
        if (assetSeverity !== "FAIL") assetSeverity = "WARNING";
        messages.push(`Upscale quality risk (score ${asset.upscaleAudit.score}/100, scale ${asset.upscaleAudit.scaleFactor}x)`);
      } else if (asset.upscaleAudit.outputMegapixels < 4.0) {
        if (assetSeverity !== "FAIL") assetSeverity = "WARNING";
        messages.push(`Output below 4.0 MP (${asset.upscaleAudit.outputMegapixels} MP)`);
      }
    }

    if (asset.status === "FAILED") {
      assetSeverity = "FAIL";
      messages.push(`Processing failed: ${asset.error || "Unknown error"}`);
    }

    if (assetSeverity === "PASS") {
      passedCount++;
    } else if (assetSeverity === "WARNING") {
      warningCount++;
    } else {
      failedCount++;
    }

    issues.push({
      assetId: asset.id,
      filename: asset.filename,
      severity: assetSeverity,
      message: messages.join("; ") || "Ready for export",
    });
  }

  return {
    totalAssets: assets.length,
    passedCount,
    warningCount,
    failedCount,
    issues,
  };
}

// Download batch of assets as a single ZIP archive
export async function downloadAssetsAsZip(
  assets: AssetItem[],
  zipFilename = "pixelforge_export.zip",
  onProgress?: (percent: number, currentFile: string) => void
): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder("images");

  // Also include standard CSV and Adobe Stock specific CSV inside zip
  const csvContent = generateMicrostockCsv(assets);
  zip.file("metadata_export.csv", csvContent);
  const adobeCsvContent = generateAdobeStockCsv(assets);
  zip.file("adobestock_metadata.csv", adobeCsvContent);

  const total = assets.length;
  let processed = 0;

  for (const asset of assets) {
    const resolved = resolveAssetBlobAndFilename(asset);
    if (resolved) {
      // Store in root of zip and images subfolder for 100% microstock submission compatibility
      zip.file(resolved.filename, resolved.blob);
      if (folder) {
        folder.file(resolved.filename, resolved.blob);
      }
    }
    processed++;
    if (onProgress) {
      onProgress(Math.round((processed / total) * 90), resolved?.filename || asset.filename);
    }
  }

  if (onProgress) onProgress(95, "Compiling ZIP package...");

  const content = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  if (onProgress) onProgress(100, "Done!");
  triggerBlobDownload(content, zipFilename);
}
