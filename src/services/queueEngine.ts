import { AssetItem, AppSettings, ProcessingStatus } from "../types";
import {
  calculateTargetDimensions,
  loadImage,
  upscaleImageLocally,
  blobToBase64,
} from "./imageProcessing";
import { saveAssetToDB } from "./storage";
import { generateStockMetadata } from "./geminiClient";

export type BulkWorkflow =
  | "metadata_upscale"
  | "upscale_metadata"
  | "metadata_only"
  | "upscale_only";

export interface BulkOverrides {
  targetKeyword?: string;
  keywordCount?: number;
  targetPlatform?: AppSettings["targetPlatform"];
  language?: AppSettings["metadataLanguage"];
  overwriteExisting?: boolean;
}

export interface QueueCallbacks {
  onAssetUpdated: (asset: AssetItem) => void;
  onQueueStateChanged: (isRunning: boolean, isPaused: boolean) => void;
  onAssetCompleted: (asset: AssetItem) => void;
  onAssetFailed: (asset: AssetItem, error: string) => void;
  onBatchFinished: (completedCount: number, failedCount: number) => void;
}

export class QueueEngine {
  private queue: string[] = []; // Asset IDs
  private activeWorkers = 0;
  private isRunning = false;
  private isPaused = false;
  private abortController: AbortController | null = null;
  private settings: AppSettings;
  private workflow: BulkWorkflow = "metadata_upscale";
  private overrides: BulkOverrides | null = null;
  private callbacks: QueueCallbacks;
  private assetLookup: Map<string, AssetItem> = new Map();

  constructor(settings: AppSettings, callbacks: QueueCallbacks) {
    this.settings = settings;
    this.callbacks = callbacks;
  }

  public updateSettings(settings: AppSettings) {
    this.settings = settings;
  }

  public setWorkflow(wf: BulkWorkflow) {
    this.workflow = wf;
  }

  public setOverrides(overrides: BulkOverrides | null) {
    this.overrides = overrides;
  }

  public registerAssets(assets: AssetItem[]) {
    for (const a of assets) {
      this.assetLookup.set(a.id, a);
    }
  }

  public updateAssetInLookup(asset: AssetItem) {
    this.assetLookup.set(asset.id, asset);
  }

  public getStatus() {
    return {
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      queuedCount: this.queue.length,
      activeWorkers: this.activeWorkers,
    };
  }

  // Enqueue assets for processing
  public start(assetIds?: string[], overrides?: BulkOverrides) {
    if (this.isRunning && !this.isPaused) return;

    if (overrides !== undefined) {
      this.overrides = overrides;
    }

    if (this.isPaused) {
      this.isPaused = false;
      this.callbacks.onQueueStateChanged(true, false);
      this.processNext();
      return;
    }

    this.abortController = new AbortController();
    this.isRunning = true;
    this.isPaused = false;

    if (assetIds && assetIds.length > 0) {
      this.queue = [...assetIds];
    } else {
      // Collect all registered assets
      this.queue = Array.from(this.assetLookup.keys());
    }

    // Reset status to WAITING for all queued assets so workers process them
    for (const id of this.queue) {
      const asset = this.assetLookup.get(id);
      if (asset) {
        asset.status = "WAITING";
        asset.error = undefined;
        this.callbacks.onAssetUpdated({ ...asset });
      }
    }

    this.callbacks.onQueueStateChanged(true, false);

    // Launch worker pool according to concurrency
    const limit = Math.max(1, Math.min(6, this.settings.concurrency));
    for (let i = 0; i < limit; i++) {
      this.processNext();
    }
  }

  public pause() {
    this.isPaused = true;
    this.callbacks.onQueueStateChanged(this.isRunning, true);
  }

  public resume() {
    if (!this.isRunning) {
      this.start();
      return;
    }
    this.isPaused = false;
    this.callbacks.onQueueStateChanged(true, false);
    const limit = Math.max(1, Math.min(6, this.settings.concurrency));
    for (let i = 0; i < limit; i++) {
      this.processNext();
    }
  }

  public cancel() {
    if (this.abortController) {
      this.abortController.abort();
    }
    this.isRunning = false;
    this.isPaused = false;
    this.queue = [];
    this.activeWorkers = 0;
    this.callbacks.onQueueStateChanged(false, false);
  }

  public retryFailed() {
    const failedIds = Array.from(this.assetLookup.values())
      .filter((a) => a.status === "FAILED")
      .map((a) => a.id);

    if (failedIds.length > 0) {
      for (const id of failedIds) {
        const item = this.assetLookup.get(id);
        if (item) {
          item.status = "WAITING";
          item.error = undefined;
          this.callbacks.onAssetUpdated({ ...item });
        }
      }
      this.start(failedIds);
    }
  }

  private async processNext() {
    if (!this.isRunning || this.isPaused) return;

    if (this.activeWorkers >= this.settings.concurrency) return;

    const nextId = this.queue.shift();
    if (!nextId) {
      // No more items in queue
      if (this.activeWorkers === 0) {
        this.isRunning = false;
        this.isPaused = false;
        this.callbacks.onQueueStateChanged(false, false);

        // Compute summary counts
        let completed = 0;
        let failed = 0;
        for (const a of this.assetLookup.values()) {
          if (a.status === "COMPLETED") completed++;
          if (a.status === "FAILED") failed++;
        }
        this.callbacks.onBatchFinished(completed, failed);
      }
      return;
    }

    const asset = this.assetLookup.get(nextId);
    if (!asset) {
      this.processNext();
      return;
    }

    this.activeWorkers++;

    try {
      await this.processSingleAsset(asset);
    } catch (err: any) {
      console.error(`Asset processing error [${asset.id}]:`, err);
      asset.status = "FAILED";
      asset.error = err?.message || String(err);
      this.callbacks.onAssetFailed(asset, asset.error || "Unknown error");
      this.callbacks.onAssetUpdated({ ...asset });
      saveAssetToDB(asset);
    } finally {
      this.activeWorkers--;
      // Continue queue
      this.processNext();
    }
  }

  private async processSingleAsset(asset: AssetItem): Promise<void> {
    const startTime = Date.now();

    // Determine tasks according to selected workflow
    const shouldDoMetadata =
      this.workflow === "metadata_upscale" ||
      this.workflow === "upscale_metadata" ||
      this.workflow === "metadata_only";

    const shouldDoUpscale =
      this.workflow === "metadata_upscale" ||
      this.workflow === "upscale_metadata" ||
      this.workflow === "upscale_only";

    // 1. First Phase
    const shouldRunMetadata =
      shouldDoMetadata &&
      (!asset.metadata ||
        this.workflow === "metadata_only" ||
        this.overrides?.overwriteExisting);

    if (this.workflow === "metadata_upscale" || this.workflow === "metadata_only") {
      if (shouldRunMetadata) {
        await this.generateMetadataForAsset(asset);
      }
      if (shouldDoUpscale) {
        await this.upscaleAsset(asset);
      }
    } else if (this.workflow === "upscale_metadata" || this.workflow === "upscale_only") {
      if (shouldDoUpscale) {
        await this.upscaleAsset(asset);
      }
      if (shouldRunMetadata) {
        await this.generateMetadataForAsset(asset);
      }
    }

    asset.status = "COMPLETED";
    asset.completedAt = Date.now();
    asset.processingTimeMs = Date.now() - startTime;
    this.callbacks.onAssetCompleted(asset);
    this.callbacks.onAssetUpdated({ ...asset });
    await saveAssetToDB(asset);
  }

  private async generateMetadataForAsset(asset: AssetItem): Promise<void> {
    asset.status = "GENERATING_METADATA";
    this.callbacks.onAssetUpdated({ ...asset });

    // Ensure we have a base64 string
    let base64Data: string;
    if (asset.originalBlob) {
      base64Data = await blobToBase64(asset.originalBlob);
    } else if (asset.thumbnailUrl && asset.thumbnailUrl.startsWith("data:")) {
      base64Data = asset.thumbnailUrl;
    } else {
      throw new Error("No image data available for metadata generation");
    }

    let attempts = 0;
    const maxRetries = Math.max(1, this.settings.retryCount + 1);

    const effectiveTargetKeyword =
      this.overrides?.targetKeyword !== undefined && this.overrides.targetKeyword !== ""
        ? this.overrides.targetKeyword
        : (asset.metadata?.targetKeyword || "");
    const effectiveKeywordCount =
      this.overrides?.keywordCount || this.settings.defaultKeywordCount;
    const effectivePlatform =
      this.overrides?.targetPlatform || this.settings.targetPlatform;
    const effectiveLanguage =
      this.overrides?.language || this.settings.metadataLanguage;

    while (attempts < maxRetries) {
      attempts++;
      try {
        const res = await generateStockMetadata({
          imageBase64: base64Data,
          mimeType: asset.fileType || "image/jpeg",
          assetId: asset.id,
          filename: asset.filename,
          targetPlatform: effectivePlatform,
          targetKeyword: effectiveTargetKeyword,
          keywordCount: effectiveKeywordCount,
          language: effectiveLanguage,
          model: this.settings.metadataModel,
          customApiKey: this.settings.customApiKey,
          signal: this.abortController?.signal,
        });

        if (!res.success || !res.metadata) {
          throw new Error("Invalid metadata response from Gemini engine");
        }

        asset.metadata = {
          ...res.metadata,
          assetId: asset.id,
          filename: asset.filename,
          targetKeyword: effectiveTargetKeyword,
        };
        this.callbacks.onAssetUpdated({ ...asset });
        return;
      } catch (err: any) {
        if (attempts >= maxRetries) {
          throw err;
        }
        // Intelligent backoff for rate limits and busy models
        const errMsg = String(err?.message || err);
        const retryMatch = errMsg.match(/retry in ([\d.]+)s/i);
        const waitMs = retryMatch
          ? Math.min(Math.ceil(parseFloat(retryMatch[1])) * 1000, 35000)
          : Math.min(2500 * attempts, 15000);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }

  private async upscaleAsset(asset: AssetItem): Promise<void> {
    asset.status = "UPSCALING";
    this.callbacks.onAssetUpdated({ ...asset });

    const mode = asset.scaleMode || this.settings.defaultUpscaleMode;
    const engine = asset.engineUsed || this.settings.defaultEngine;

    // Calculate target dimensions
    const { targetWidth, targetHeight, scaleFactor } = calculateTargetDimensions(
      asset.widthOriginal,
      asset.heightOriginal,
      mode
    );

    let sourceImgElement: HTMLImageElement;

    const fallbackSource =
      asset.originalBlob instanceof Blob && asset.originalBlob.size > 0
        ? asset.originalBlob
        : asset.originalUrl || asset.thumbnailUrl;

    if (engine === "ai_enhance") {
      asset.status = "ENHANCING";
      this.callbacks.onAssetUpdated({ ...asset });

      // AI image enhancement pass via Gemini
      try {
        let base64 = asset.originalBlob
          ? await blobToBase64(asset.originalBlob)
          : asset.thumbnailUrl;

        const enhanceRes = await fetch("/api/gemini/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: this.abortController?.signal,
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: asset.fileType || "image/jpeg",
            strength: this.settings.aiStrength,
            preservationStrength: this.settings.preservationStrength,
            model: this.settings.imageModel,
            customApiKey: this.settings.customApiKey,
          }),
        });

        if (enhanceRes.ok) {
          const enhanceData = await enhanceRes.json();
          if (enhanceData.enhancedImage) {
            sourceImgElement = await loadImage(enhanceData.enhancedImage);
          } else {
            sourceImgElement = await loadImage(fallbackSource);
          }
        } else {
          // Fall back to high-quality local upscale on AI failure
          sourceImgElement = await loadImage(fallbackSource);
        }
      } catch (e) {
        sourceImgElement = await loadImage(fallbackSource);
      }
    } else {
      sourceImgElement = await loadImage(fallbackSource);
    }

    asset.status = "UPSCALING";
    this.callbacks.onAssetUpdated({ ...asset });

    // Determine target format
    let targetMime = "image/jpeg";
    if (this.settings.defaultOutputFormat === "same") {
      targetMime = asset.fileType || "image/jpeg";
    } else if (this.settings.defaultOutputFormat) {
      targetMime = this.settings.defaultOutputFormat;
    }

    // High precision studio Lanczos-3 + scale-aware finishing
    const result = await upscaleImageLocally(
      sourceImgElement,
      targetWidth,
      targetHeight,
      this.settings,
      targetMime
    );

    asset.processedBlob = result.blob;
    asset.processedUrl = URL.createObjectURL(result.blob);
    asset.widthOutput = result.width;
    asset.heightOutput = result.height;
    asset.megapixelsOutput = Number(((result.width * result.height) / 1_000_000).toFixed(1));
    asset.outputFileSize = result.blob.size;
    asset.scaleMode = mode;
    asset.engineUsed = engine;
    asset.scaleFactor = scaleFactor;
    asset.upscaleAudit = result.audit;

    this.callbacks.onAssetUpdated({ ...asset });
  }
}
