export type ProcessingStatus =
  | "WAITING"
  | "ANALYZING"
  | "GENERATING_METADATA"
  | "UPSCALING"
  | "ENHANCING"
  | "EXPORTING"
  | "COMPLETED"
  | "FAILED"
  | "PAUSED";

export type UpscaleMode = "AUTO" | "2X" | "4X" | "4K" | "8K" | "CUSTOM";
export type UpscaleEngine = "fast" | "ai_enhance";
export type QualityPreset =
  | "Stock Ready"
  | "8K Ultra Master"
  | "AI Artifact Clean"
  | "Natural"
  | "Photo"
  | "Illustration"
  | "Digital Art"
  | "Product"
  | "Architecture";

export type TargetPlatform =
  | "Universal"
  | "Adobe Stock"
  | "Shutterstock"
  | "Freepik"
  | "Vecteezy"
  | "Custom";

export type MetadataLanguage = "English" | "Indonesian" | "Automatic";

export interface QualityRiskAssessment {
  focusBlurRisk: "LOW" | "MEDIUM" | "HIGH";
  noiseRisk: "LOW" | "MEDIUM" | "HIGH";
  compressionArtifactRisk: "LOW" | "MEDIUM" | "HIGH";
  upscalingArtifactRisk: "LOW" | "MEDIUM" | "HIGH";
  oversharpeningRisk: "LOW" | "MEDIUM" | "HIGH";
  textArtifactRisk: "LOW" | "MEDIUM" | "HIGH";
  aiArtifactRisk: "LOW" | "MEDIUM" | "HIGH";
  duplicateRisk: "LOW" | "MEDIUM" | "HIGH";
  overallScore?: number;
  recommendations?: string[];
}

export interface AssetMetadata {
  assetId: string;
  filename: string;
  title: string;
  description: string;
  keywords: string[];
  primaryKeywords: string[];
  secondaryKeywords: string[];
  category: string;
  subcategory?: string;
  contentType: string;
  orientation: string;
  dominantSubject?: string;
  commercialEditorial: string;
  aiGenerated?: boolean;
  qualityNotes?: string;
  targetKeyword?: string;
  qualityAssessment?: QualityRiskAssessment;
}

export interface UpscaleQualityCheckItem {
  name: string;
  status: "PASS" | "WARNING" | "FAIL";
  detail: string;
}

export interface UpscaleQualityAudit {
  score: number; // 0 to 100
  status: "STOCK_READY" | "WARNING" | "HIGH_RISK";
  scaleFactor: number;
  outputMegapixels: number;
  edgeAcutance: number; // 0 to 100
  flatNoiseLevel: number; // lower is cleaner
  haloRiskPercent: number; // lower is cleaner
  dpiEmbedded: boolean;
  checks: UpscaleQualityCheckItem[];
  recommendations: string[];
}

export interface AssetItem {
  id: string; // Unique internal asset ID
  filename: string;
  fileSize: number;
  fileType: string;
  widthOriginal: number;
  heightOriginal: number;
  megapixels: number;
  thumbnailUrl: string; // low-res preview data URL
  originalUrl: string; // object URL or data URL
  originalBlob?: Blob;
  
  // Output details
  processedUrl?: string;
  processedBlob?: Blob;
  widthOutput?: number;
  heightOutput?: number;
  megapixelsOutput?: number;
  outputFileSize?: number;
  scaleMode?: UpscaleMode;
  engineUsed?: UpscaleEngine;
  scaleFactor?: number;
  upscaleAudit?: UpscaleQualityAudit;
  
  // Workflow & state
  status: ProcessingStatus;
  progress?: number; // 0 to 100
  error?: string;
  metadata?: AssetMetadata;
  selected?: boolean;
  
  createdAt: number;
  completedAt?: number;
  processingTimeMs?: number;
}

export interface AppSettings {
  aiProvider: "gemini";
  customApiKey: string;
  metadataModel: string;
  imageModel: string;
  concurrency: number; // 1 to 6
  retryCount: number; // 0 to 5
  timeoutSeconds: number;
  defaultUpscaleMode: UpscaleMode;
  defaultEngine: UpscaleEngine;
  defaultQualityPreset: QualityPreset;
  defaultOutputFormat: "image/jpeg" | "image/png" | "image/webp" | "same";
  jpgQuality: number; // 80 to 100
  defaultKeywordCount: number; // 10 to 50
  targetPlatform: TargetPlatform;
  metadataLanguage: MetadataLanguage;
  autoDownload: "none" | "each" | "batch_end";
  outputNaming: "suffix" | "original" | "custom";
  customNamingPattern: string; // e.g., "{filename}_upscaled"
  
  // Tuning sliders
  aiStrength: number; // 0 to 100
  sharpness: number; // 0 to 100
  denoise: number; // 0 to 100
  detailRecovery: number; // 0 to 100
  compressionCleanup: number; // 0 to 100
  preservationStrength: number; // 0 to 100
}

export interface JobHistoryItem {
  id: string;
  timestamp: number;
  name: string;
  totalImages: number;
  completedCount: number;
  failedCount: number;
  durationMs: number;
  exported: boolean;
}

export interface PreExportQualityCheck {
  totalAssets: number;
  passedCount: number;
  warningCount: number;
  failedCount: number;
  issues: {
    assetId: string;
    filename: string;
    severity: "PASS" | "WARNING" | "FAIL";
    message: string;
  }[];
}
