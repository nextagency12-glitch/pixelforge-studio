import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Maximize2,
  Sparkles,
  Download,
  Sliders,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Layers,
  ZoomIn,
  ZoomOut,
  Eye,
  Columns,
  SplitSquareHorizontal,
  Search,
  Loader2,
  Move,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { AssetItem, AppSettings, UpscaleMode, UpscaleEngine, QualityPreset } from "../types";
import {
  calculateTargetDimensions,
  getPresetSettings,
  loadImage,
  upscaleImageLocally,
  blobToBase64,
} from "../services/imageProcessing";
import { downloadAssetItem, resolveAssetBlobAndFilename } from "../services/exportService";
import { saveAssetToDB } from "../services/storage";
import { BulkWorkflow } from "../services/queueEngine";
import { NavTab } from "./Sidebar";

interface UpscaleStudioViewProps {
  assets: AssetItem[];
  selectedAsset: AssetItem | null;
  onSelectAsset: (asset: AssetItem) => void;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  onAssetUpdated: (asset: AssetItem) => void;
  onStartBulkQueue?: (assetIds?: string[], workflow?: BulkWorkflow) => void;
  onNavigate?: (tab: NavTab) => void;
  onNotify: (title: string, message?: string, type?: "success" | "error" | "info" | "warning") => void;
}

type ComparisonViewMode = "slider" | "side_by_side" | "toggle" | "loupe";
type ZoomLevel = "fit" | 1 | 2 | 4;

export const UpscaleStudioView: React.FC<UpscaleStudioViewProps> = ({
  assets,
  selectedAsset,
  onSelectAsset,
  settings,
  onUpdateSettings,
  onAssetUpdated,
  onStartBulkQueue,
  onNavigate,
  onNotify,
}) => {
  const currentAsset = selectedAsset || assets[0] || null;

  // Upscale configuration states
  const [mode, setMode] = useState<UpscaleMode>(settings.defaultUpscaleMode || "AUTO");
  const [engine, setEngine] = useState<UpscaleEngine>(settings.defaultEngine || "fast");
  const [customMult, setCustomMult] = useState(2);
  const [preset, setPreset] = useState<QualityPreset>(settings.defaultQualityPreset || "Stock Ready");
  const [outputFormat, setOutputFormat] = useState<string>(
    settings.defaultOutputFormat && settings.defaultOutputFormat !== "same"
      ? settings.defaultOutputFormat
      : "image/jpeg"
  );

  // Quality filter sliders
  const [sharpness, setSharpness] = useState(settings.sharpness ?? 40);
  const [denoise, setDenoise] = useState(settings.denoise ?? 22);
  const [detailRecovery, setDetailRecovery] = useState(settings.detailRecovery ?? 30);
  const [compressionCleanup, setCompressionCleanup] = useState(settings.compressionCleanup ?? 35);
  const [preservationStrength, setPreservationStrength] = useState(settings.preservationStrength ?? 88);
  const [aiStrength, setAiStrength] = useState(settings.aiStrength ?? 55);

  // Viewer interactive states
  const [viewMode, setViewMode] = useState<ComparisonViewMode>("slider");
  const [zoom, setZoom] = useState<ZoomLevel>("fit");
  const [sliderPos, setSliderPos] = useState(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const [isHoldingOriginal, setIsHoldingOriginal] = useState(false);
  const [isUpscaling, setIsUpscaling] = useState(false);

  // Pan states for zoomed view
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Loupe position state (0-100% relative coordinates)
  const [loupePos, setLoupePos] = useState({ x: 50, y: 50, show: false });

  const containerRef = useRef<HTMLDivElement>(null);
  const comparisonRef = useRef<HTMLDivElement>(null);

  // Sync mode and format when selecting a new asset if it already has values
  useEffect(() => {
    if (currentAsset?.scaleMode) {
      setMode(currentAsset.scaleMode);
    }
  }, [currentAsset?.id]);

  // Handle Preset changes and apply slider overrides
  const handlePresetChange = (newPreset: QualityPreset) => {
    setPreset(newPreset);
    const overrides = getPresetSettings(newPreset);
    if (overrides.sharpness !== undefined) setSharpness(overrides.sharpness);
    if (overrides.denoise !== undefined) setDenoise(overrides.denoise);
    if (overrides.detailRecovery !== undefined) setDetailRecovery(overrides.detailRecovery);
    if (overrides.compressionCleanup !== undefined) setCompressionCleanup(overrides.compressionCleanup);
    if (overrides.preservationStrength !== undefined) setPreservationStrength(overrides.preservationStrength);
  };

  // Calculate live target dimensions based on selected mode & current asset
  const targetDims = useMemo(() => {
    if (!currentAsset) return { targetWidth: 0, targetHeight: 0, scaleFactor: 1 };
    return calculateTargetDimensions(
      currentAsset.widthOriginal || 1920,
      currentAsset.heightOriginal || 1080,
      mode,
      customMult
    );
  }, [currentAsset?.widthOriginal, currentAsset?.heightOriginal, mode, customMult]);

  // Handle Split Slider Dragging (Mouse & Touch)
  const handlePointerMove = (e: MouseEvent | TouchEvent) => {
    if (isDraggingSlider && comparisonRef.current) {
      const rect = comparisonRef.current.getBoundingClientRect();
      const clientX = "touches" in e ? e.touches[0].clientX : (e as MouseEvent).clientX;
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      setSliderPos((x / rect.width) * 100);
    } else if (isPanning) {
      const clientX = "touches" in e ? e.touches[0].clientX : (e as MouseEvent).clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : (e as MouseEvent).clientY;
      setPanOffset({
        x: panOffset.x + (clientX - panStart.x),
        y: panOffset.y + (clientY - panStart.y),
      });
      setPanStart({ x: clientX, y: clientY });
    }
  };

  const handlePointerUp = () => {
    setIsDraggingSlider(false);
    setIsPanning(false);
  };

  useEffect(() => {
    if (isDraggingSlider || isPanning) {
      window.addEventListener("mousemove", handlePointerMove);
      window.addEventListener("mouseup", handlePointerUp);
      window.addEventListener("touchmove", handlePointerMove);
      window.addEventListener("touchend", handlePointerUp);
      return () => {
        window.removeEventListener("mousemove", handlePointerMove);
        window.removeEventListener("mouseup", handlePointerUp);
        window.removeEventListener("touchmove", handlePointerMove);
        window.removeEventListener("touchend", handlePointerUp);
      };
    }
  }, [isDraggingSlider, isPanning, panOffset, panStart]);

  // Loupe mouse tracking
  const handleLoupeMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (viewMode !== "loupe" || !comparisonRef.current) return;
    const rect = comparisonRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setLoupePos({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)), show: true });
  };

  // Keyboard shortcut: Spacebar holds original in toggle mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        setIsHoldingOriginal(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsHoldingOriginal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Execute Upscale for the current image
  const handleProcessCurrent = async () => {
    if (!currentAsset) return;
    setIsUpscaling(true);

    try {
      const activeSettings: AppSettings = {
        ...settings,
        sharpness,
        denoise,
        detailRecovery,
        compressionCleanup,
        preservationStrength,
        aiStrength,
      };

      let sourceImg: HTMLImageElement;

      // Always prefer the highest-fidelity originalBlob
      const fallbackSource =
        currentAsset.originalBlob instanceof Blob && currentAsset.originalBlob.size > 0
          ? currentAsset.originalBlob
          : currentAsset.originalUrl || currentAsset.thumbnailUrl;

      if (engine === "ai_enhance") {
        onNotify("AI Enhancement", "Querying Gemini neural enhancement engine...", "info");
        const base64 = currentAsset.originalBlob
          ? await blobToBase64(currentAsset.originalBlob)
          : currentAsset.thumbnailUrl;

        try {
          const enhanceRes = await fetch("/api/gemini/enhance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageBase64: base64,
              mimeType: currentAsset.fileType,
              strength: aiStrength,
              preservationStrength,
              model: settings.imageModel,
              customApiKey: settings.customApiKey,
            }),
          });

          if (enhanceRes.ok) {
            const data = await enhanceRes.json();
            if (data.enhancedImage) {
              sourceImg = await loadImage(data.enhancedImage);
            } else {
              onNotify(
                "Menggunakan Lanczos-3 Studio Engine",
                data.message || "AI Enhance tidak tersedia, otomatis menggunakan Lanczos-3 Anti-Ringing.",
                "warning"
              );
              sourceImg = await loadImage(fallbackSource);
            }
          } else {
            sourceImg = await loadImage(fallbackSource);
          }
        } catch {
          sourceImg = await loadImage(fallbackSource);
        }
      } else {
        sourceImg = await loadImage(fallbackSource);
      }

      const outputMime = outputFormat || settings.defaultOutputFormat || "image/jpeg";

      const result = await upscaleImageLocally(
        sourceImg,
        targetDims.targetWidth,
        targetDims.targetHeight,
        activeSettings,
        outputMime
      );

      const updatedAsset: AssetItem = {
        ...currentAsset,
        processedBlob: result.blob,
        processedUrl: URL.createObjectURL(result.blob),
        widthOutput: result.width,
        heightOutput: result.height,
        megapixelsOutput: Number(((result.width * result.height) / 1_000_000).toFixed(1)),
        outputFileSize: result.blob.size,
        scaleMode: mode,
        engineUsed: engine,
        scaleFactor: targetDims.scaleFactor,
        upscaleAudit: result.audit,
        status: "COMPLETED",
        completedAt: Date.now(),
      };

      onAssetUpdated(updatedAsset);
      onSelectAsset(updatedAsset);
      await saveAssetToDB(updatedAsset);

      const outMP = ((result.width * result.height) / 1_000_000).toFixed(1);
      const sizeMB = (result.blob.size / (1024 * 1024)).toFixed(2);
      const auditLabel =
        result.audit.status === "STOCK_READY"
          ? `Skor Audit ${result.audit.score}/100 (Stock Ready)`
          : `Skor Audit ${result.audit.score}/100 (Cek Peringatan Kualitas)`;
      onNotify(
        "Upscale Selesai",
        `Output: ${result.width} × ${result.height} px (${outMP} MP • ${sizeMB} MB) • ${auditLabel}`,
        result.audit.status === "STOCK_READY" ? "success" : "warning"
      );
    } catch (err: any) {
      console.error("Upscale failed:", err);
      onNotify("Upscale Failed", err?.message || "Unknown error during upscaling", "error");
    } finally {
      setIsUpscaling(false);
    }
  };

  // Universal high-resolution download handler
  const handleDownload = () => {
    if (!currentAsset) return;
    if (!currentAsset.processedBlob && !currentAsset.originalBlob) {
      onNotify("Download Failed", "No image data available to download", "error");
      return;
    }

    const isUpscaled = Boolean(currentAsset.processedBlob);
    const success = downloadAssetItem(currentAsset);

    if (success) {
      const resW = isUpscaled ? currentAsset.widthOutput : currentAsset.widthOriginal;
      const resH = isUpscaled ? currentAsset.heightOutput : currentAsset.heightOriginal;
      const sizeMB = currentAsset.outputFileSize
        ? (currentAsset.outputFileSize / (1024 * 1024)).toFixed(2)
        : (currentAsset.fileSize / (1024 * 1024)).toFixed(2);

      onNotify(
        isUpscaled ? "High-Res Image Downloaded" : "Original Image Downloaded",
        `${currentAsset.filename} • ${resW} × ${resH} px • ${sizeMB} MB`,
        "success"
      );
    } else {
      onNotify("Download Failed", "Could not trigger download", "error");
    }
  };

  if (!currentAsset) {
    return (
      <div className="flex flex-col items-center justify-center h-96 p-8 rounded-2xl bg-[#151518] border border-white/7 text-center">
        <Maximize2 className="w-12 h-12 text-[#FF8A00] mb-3" />
        <h3 className="text-base font-semibold text-white mb-1">No Image Selected</h3>
        <p className="text-xs text-[#B8B8BE] max-w-sm mb-4">
          Please upload or select an image from the Dashboard to use Advanced Upscale Studio.
        </p>
      </div>
    );
  }

  const hasOutput = Boolean(currentAsset.processedUrl && currentAsset.processedBlob);

  // Calculate resolution and size statistics
  const origW = currentAsset.widthOriginal || 1920;
  const origH = currentAsset.heightOriginal || 1080;
  const origMP = Number(((origW * origH) / 1_000_000).toFixed(1));
  const origSizeMB = (currentAsset.fileSize / (1024 * 1024)).toFixed(2);

  const outW = hasOutput ? currentAsset.widthOutput : targetDims.targetWidth;
  const outH = hasOutput ? currentAsset.heightOutput : targetDims.targetHeight;
  const outMP = Number(((outW * outH) / 1_000_000).toFixed(1));
  const outSizeMB = currentAsset.outputFileSize
    ? (currentAsset.outputFileSize / (1024 * 1024)).toFixed(2)
    : (currentAsset.fileSize * (targetDims.scaleFactor * 1.6) / (1024 * 1024)).toFixed(2);

  const areaMultiplier = Number(((outW * outH) / (origW * origH)).toFixed(1));
  const isMicrostockReady = outW * outH >= 4_000_000;

  // Zoom transform style helper
  const getZoomStyle = () => {
    if (zoom === "fit") {
      return {
        transform: "scale(1)",
        transformOrigin: "center center",
      };
    }
    return {
      transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
      transformOrigin: "center center",
      cursor: isPanning ? "grabbing" : "grab",
    };
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6 w-full max-w-full">
      {/* Studio Header Bar - Full Width with Responsive Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-5 rounded-2xl bg-[#111114] border border-white/7">
        <div className="min-w-0">
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/25 flex items-center justify-center text-[#FF8A00] shrink-0">
              <Maximize2 className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">Advanced Upscale Studio</h2>
            {hasOutput && (
              <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Upscaled ({currentAsset.widthOutput}×{currentAsset.heightOutput})
              </span>
            )}
          </div>
          <p className="text-[11px] sm:text-xs text-[#74747D] truncate max-w-full sm:max-w-2xl mt-1 font-mono">
            {currentAsset.filename} • {origW}×{origH} ({origMP} MP) • Source: {currentAsset.fileType || "JPEG"}
          </p>
        </div>

        {/* Global Action Buttons - Full width stacked on mobile, row on tablet/desktop */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto shrink-0">
          {hasOutput && (
            <button
              onClick={handleDownload}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-semibold transition-all active:scale-95 shadow-sm w-full sm:w-auto"
              title="Download high-resolution upscaled image"
            >
              <Download className="w-3.5 h-3.5 text-[#FF8A00]" />
              <span>Download ({currentAsset.widthOutput}×{currentAsset.heightOutput})</span>
            </button>
          )}

          {assets.length > 1 && onStartBulkQueue && (
            <button
              onClick={() => {
                onStartBulkQueue(undefined, "upscale_only");
                onNavigate?.("bulk");
                onNotify(
                  "Bulk Upscale Queue",
                  `Queued all ${assets.length} images for bulk resolution upscaling`,
                  "info"
                );
              }}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF8A00]/15 hover:bg-[#FF8A00]/25 text-[#FFA033] hover:text-white border border-[#FF8A00]/30 text-xs font-semibold transition-all active:scale-95 w-full sm:w-auto"
              title="Upscale all loaded workspace images in bulk"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#FF8A00]" />
              <span>Bulk Upscale All ({assets.length})</span>
            </button>
          )}

          <button
            onClick={handleProcessCurrent}
            disabled={isUpscaling}
            className="flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 w-full sm:w-auto text-center"
          >
            {isUpscaling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>
              {isUpscaling
                ? "Processing Upscale..."
                : hasOutput
                ? `Re-Upscale (${mode} • ${targetDims.targetWidth}×{targetDims.targetHeight})`
                : `Upscale Image (${mode} • ${targetDims.targetWidth}×{targetDims.targetHeight})`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Grid: Comparison Stage (Left) and Controls (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Comparison Canvas + Toolbar + Specs + Asset Picker */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4 min-w-0">
          {/* Viewer Toolbar: View Modes & Zoom Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-[#151518] border border-white/7">
            {/* View Modes */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 max-w-full">
              <span className="text-[10px] text-[#74747D] uppercase font-bold px-1.5 shrink-0">View:</span>
              <button
                type="button"
                onClick={() => setViewMode("slider")}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  viewMode === "slider"
                    ? "bg-[#FF6A00]/20 text-[#FF8A00] border border-[#FF6A00]/40 font-semibold"
                    : "text-[#B8B8BE] hover:text-white bg-[#19191D] border border-white/5"
                }`}
                title="Interactive Split Comparison Slider"
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                <span>Split Slider</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("side_by_side")}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  viewMode === "side_by_side"
                    ? "bg-[#FF6A00]/20 text-[#FF8A00] border border-[#FF6A00]/40 font-semibold"
                    : "text-[#B8B8BE] hover:text-white bg-[#19191D] border border-white/5"
                }`}
                title="Side by Side dual window"
              >
                <Columns className="w-3.5 h-3.5" />
                <span>Side-by-Side</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("toggle")}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  viewMode === "toggle"
                    ? "bg-[#FF6A00]/20 text-[#FF8A00] border border-[#FF6A00]/40 font-semibold"
                    : "text-[#B8B8BE] hover:text-white bg-[#19191D] border border-white/5"
                }`}
                title="Hold or Toggle to view Original"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Hold to Compare</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("loupe")}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  viewMode === "loupe"
                    ? "bg-[#FF6A00]/20 text-[#FF8A00] border border-[#FF6A00]/40 font-semibold"
                    : "text-[#B8B8BE] hover:text-white bg-[#19191D] border border-white/5"
                }`}
                title="3X Floating Magnifier Loupe"
              >
                <Search className="w-3.5 h-3.5" />
                <span>3X Loupe</span>
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 max-w-full sm:ml-auto">
              <span className="text-[10px] text-[#74747D] uppercase font-bold px-1.5 shrink-0">Zoom:</span>
              <button
                type="button"
                onClick={() => {
                  setZoom("fit");
                  setPanOffset({ x: 0, y: 0 });
                }}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
                  zoom === "fit"
                    ? "bg-white/15 text-white"
                    : "text-[#74747D] hover:text-white"
                }`}
              >
                Fit
              </button>

              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all ${
                  zoom === 1
                    ? "bg-[#FF6A00] text-white shadow-[0_0_10px_rgba(255,106,0,0.4)]"
                    : "text-[#B8B8BE] hover:text-white bg-white/5"
                }`}
                title="100% 1:1 Actual Pixels - See real resolution differences"
              >
                100% (1:1 Pixels)
              </button>

              <button
                type="button"
                onClick={() => {
                  setZoom(2);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-all ${
                  zoom === 2
                    ? "bg-[#FF6A00] text-white"
                    : "text-[#74747D] hover:text-white"
                }`}
              >
                200%
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = zoom === "fit" ? 1 : Math.min(4, (zoom as number) + 0.5);
                  setZoom(next as ZoomLevel);
                }}
                className="p-1.5 rounded text-[#B8B8BE] hover:text-white hover:bg-white/10 transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = zoom === "fit" || zoom <= 1 ? "fit" : Math.max(1, (zoom as number) - 0.5);
                  setZoom(next as ZoomLevel);
                  if (next === "fit") setPanOffset({ x: 0, y: 0 });
                }}
                className="p-1.5 rounded text-[#B8B8BE] hover:text-white hover:bg-white/10 transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              {zoom !== "fit" && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom("fit");
                    setPanOffset({ x: 0, y: 0 });
                  }}
                  className="p-1.5 rounded text-[#74747D] hover:text-white hover:bg-white/10"
                  title="Reset Zoom & Pan"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Comparison Stage Canvas */}
          <div
            ref={containerRef}
            className="relative w-full aspect-[4/3] max-h-[580px] min-h-[360px] bg-[#090909] rounded-2xl border border-white/10 overflow-hidden select-none"
            onMouseDown={(e) => {
              if (zoom !== "fit") {
                setIsPanning(true);
                setPanStart({ x: e.clientX, y: e.clientY });
              }
            }}
          >
            {/* View Mode: SPLIT SLIDER */}
            {viewMode === "slider" && (
              <div
                ref={comparisonRef}
                className="relative w-full h-full cursor-ew-resize touch-none flex items-center justify-center overflow-hidden"
                onMouseDown={() => setIsDraggingSlider(true)}
                onTouchStart={() => setIsDraggingSlider(true)}
              >
                <div className="relative w-full h-full flex items-center justify-center transition-transform duration-75" style={getZoomStyle()}>
                  {/* Base Layer: Upscaled Output Image (or Original if not yet upscaled) */}
                  <img
                    src={hasOutput ? currentAsset.processedUrl : currentAsset.originalUrl}
                    alt="Upscaled Preview"
                    className="w-full h-full object-contain pointer-events-none select-none"
                  />

                  {/* Top Layer: Original Source Image clipped by slider position */}
                  {hasOutput && (
                    <img
                      src={currentAsset.originalUrl}
                      alt="Original Preview"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                      style={{
                        clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                        WebkitClipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
                      }}
                    />
                  )}
                </div>

                {/* Draggable Divider Bar */}
                {hasOutput && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-gradient-to-b from-[#FF4D00] to-[#FF8A00] shadow-[0_0_12px_rgba(255,106,0,0.9)] z-20 pointer-events-none flex items-center justify-center"
                    style={{ left: `${sliderPos}%` }}
                  >
                    <div className="w-8 h-8 rounded-full bg-[#19191D] border-2 border-[#FF8A00] flex items-center justify-center shadow-2xl pointer-events-auto cursor-ew-resize active:scale-95 transition-transform">
                      <span className="text-[11px] text-white font-bold">⇄</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* View Mode: SIDE-BY-SIDE */}
            {viewMode === "side_by_side" && (
              <div className="w-full h-full grid grid-cols-2 divide-x divide-white/10 bg-[#090909] overflow-hidden">
                {/* Left: Original */}
                <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden p-2">
                  <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-black/80 border border-white/10 text-[10px] font-mono text-white">
                    BEFORE: {origW} × {origH}
                  </div>
                  <div className="w-full h-full flex items-center justify-center" style={getZoomStyle()}>
                    <img
                      src={currentAsset.originalUrl}
                      alt="Original Preview"
                      className="max-w-full max-h-full object-contain pointer-events-none"
                    />
                  </div>
                </div>

                {/* Right: Upscaled */}
                <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden p-2">
                  <div className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded bg-[#FF6A00]/20 border border-[#FF6A00]/40 text-[10px] font-mono text-[#FF8A00]">
                    {hasOutput ? `AFTER: ${currentAsset.widthOutput} × ${currentAsset.heightOutput}` : "AFTER: Not processed"}
                  </div>
                  <div className="w-full h-full flex items-center justify-center" style={getZoomStyle()}>
                    <img
                      src={hasOutput ? currentAsset.processedUrl : currentAsset.originalUrl}
                      alt="Upscaled Preview"
                      className="max-w-full max-h-full object-contain pointer-events-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* View Mode: TOGGLE / HOLD TO COMPARE */}
            {viewMode === "toggle" && (
              <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                <div className="w-full h-full flex items-center justify-center" style={getZoomStyle()}>
                  <img
                    src={isHoldingOriginal || !hasOutput ? currentAsset.originalUrl : currentAsset.processedUrl}
                    alt="Toggle Preview"
                    className="w-full h-full object-contain pointer-events-none"
                  />
                </div>

                {hasOutput && (
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
                    <button
                      type="button"
                      onMouseDown={() => setIsHoldingOriginal(true)}
                      onMouseUp={() => setIsHoldingOriginal(false)}
                      onTouchStart={() => setIsHoldingOriginal(true)}
                      onTouchEnd={() => setIsHoldingOriginal(false)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold shadow-lg backdrop-blur-md border transition-all ${
                        isHoldingOriginal
                          ? "bg-amber-500 text-black border-amber-400 scale-95"
                          : "bg-black/80 text-white border-white/20 hover:bg-white/10"
                      }`}
                    >
                      {isHoldingOriginal ? "Showing Original (Release for Upscaled)" : "Press & Hold to Preview Original (or Spacebar)"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* View Mode: 3X LOUPE */}
            {viewMode === "loupe" && (
              <div
                ref={comparisonRef}
                className="relative w-full h-full flex items-center justify-center overflow-hidden cursor-crosshair"
                onMouseMove={handleLoupeMouseMove}
                onMouseLeave={() => setLoupePos((p) => ({ ...p, show: false }))}
              >
                <div className="w-full h-full flex items-center justify-center">
                  <img
                    src={hasOutput ? currentAsset.processedUrl : currentAsset.originalUrl}
                    alt="Base Preview"
                    className="w-full h-full object-contain pointer-events-none"
                  />
                </div>

                {loupePos.show && (
                  <div
                    className="absolute w-36 h-36 rounded-full border-2 border-[#FF8A00] shadow-[0_0_25px_rgba(255,106,0,0.6)] pointer-events-none overflow-hidden z-30"
                    style={{
                      left: `calc(${loupePos.x}% - 72px)`,
                      top: `calc(${loupePos.y}% - 72px)`,
                      backgroundImage: `url(${hasOutput ? currentAsset.processedUrl : currentAsset.originalUrl})`,
                      backgroundPosition: `${loupePos.x}% ${loupePos.y}%`,
                      backgroundSize: "350%",
                      backgroundColor: "#111",
                    }}
                  >
                    <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-mono text-white bg-black/80 px-1.5 py-0.5 rounded">
                      3X Loupe
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Corner Badges */}
            <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md border border-white/10 text-[11px] font-mono text-white pointer-events-none">
              {viewMode === "toggle" && isHoldingOriginal
                ? "Viewing Original"
                : hasOutput
                ? `Original: ${origW} × ${origH} (${origMP} MP)`
                : `Original: ${origW} × ${origH}`}
            </div>

            <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-[#FF6A00]/25 backdrop-blur-md border border-[#FF6A00]/50 text-[11px] font-mono text-[#FFA033] pointer-events-none">
              {hasOutput
                ? `Upscaled: ${outW} × ${outH} (${outMP} MP • ${targetDims.scaleFactor}X)`
                : `Target: ${targetDims.targetWidth} × ${targetDims.targetHeight} (${targetDims.scaleFactor}X)`}
            </div>

            {!hasOutput && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-black/85 backdrop-blur-md border border-[#FF6A00]/30 text-xs text-white text-center max-w-[90%] pointer-events-none shadow-xl flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#FF8A00] animate-pulse" />
                <span>Click "Upscale Image" above to generate high-resolution output and compare details.</span>
              </div>
            )}
          </div>

          {/* Comparative Scale Visualizer Banner */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-[#151518] border border-white/7 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <div className="p-2 rounded-lg bg-white/5 border border-white/10 font-mono text-center flex-1 sm:flex-initial sm:min-w-[120px] min-w-0">
                <div className="text-[10px] text-[#74747D] uppercase">Before (Original)</div>
                <div className="text-white font-bold text-xs mt-0.5">{origW} × {origH}</div>
                <div className="text-[10px] text-[#B8B8BE] truncate">{origMP} MP • {origSizeMB} MB</div>
              </div>

              <div className="text-[#FF8A00] font-bold text-base sm:text-lg shrink-0">→</div>

              <div className="p-2 rounded-lg bg-[#FF6A00]/10 border border-[#FF6A00]/30 font-mono text-center flex-1 sm:flex-initial sm:min-w-[140px] min-w-0">
                <div className="text-[10px] text-[#FF8A00] uppercase font-semibold">
                  {hasOutput ? "After (Upscaled)" : "Target Output"}
                </div>
                <div className="text-[#FF8A00] font-bold text-xs mt-0.5">{outW} × {outH}</div>
                <div className="text-[10px] text-[#FFA033] truncate">
                  {outMP} MP • {outSizeMB} MB • {targetDims.scaleFactor}X
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
              {isMicrostockReady ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold text-xs">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Microstock Ready (≥4MP)</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 font-semibold text-xs">
                  <AlertCircle className="w-4 h-4" />
                  <span>Under 4MP (Select 4X/8K)</span>
                </div>
              )}
            </div>
          </div>

          {/* Specs & Performance Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#151518] border border-white/7 text-xs">
            <div>
              <div className="text-[10px] text-[#74747D] uppercase font-medium">Original Res</div>
              <div className="font-semibold text-white mt-0.5 font-mono">
                {origW} × {origH} ({origMP} MP)
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#74747D] uppercase font-medium">Output Res</div>
              <div className="font-semibold text-[#FF8A00] mt-0.5 font-mono flex items-center gap-1.5 flex-wrap">
                <span>{outW} × {outH}</span>
                <span className="text-[10px] text-[#B8B8BE]">({outMP} MP)</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#74747D] uppercase font-medium">Output Format</div>
              <div className="font-semibold text-white mt-0.5 font-mono uppercase">
                {outputFormat === "image/png" ? "PNG (.png)" : outputFormat === "image/webp" ? "WEBP (.webp)" : "JPEG (.jpg)"}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#74747D] uppercase font-medium">Adobe & Shutterstock</div>
              <div className="mt-0.5">
                {isMicrostockReady ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Passes 4.0 MP Floor</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Requires 4X or AUTO</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Real Measured Post-Upscale Microstock Quality Audit */}
          {currentAsset.upscaleAudit ? (
            <div
              className={`p-4 rounded-xl border text-xs space-y-3 ${
                currentAsset.upscaleAudit.status === "STOCK_READY"
                  ? "bg-gradient-to-r from-emerald-950/30 to-[#151518] border-emerald-500/25"
                  : currentAsset.upscaleAudit.status === "WARNING"
                  ? "bg-gradient-to-r from-amber-950/30 to-[#151518] border-amber-500/30"
                  : "bg-gradient-to-r from-red-950/30 to-[#151518] border-red-500/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      currentAsset.upscaleAudit.status === "STOCK_READY"
                        ? "text-emerald-400"
                        : currentAsset.upscaleAudit.status === "WARNING"
                        ? "text-amber-400"
                        : "text-red-400"
                    }`}
                  />
                  <span className="font-semibold text-white">
                    Audit Kualitas Pixel (Inspeksi 100% Zoom)
                  </span>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded border ${
                    currentAsset.upscaleAudit.status === "STOCK_READY"
                      ? "text-emerald-300 bg-emerald-500/15 border-emerald-500/30"
                      : currentAsset.upscaleAudit.status === "WARNING"
                      ? "text-amber-300 bg-amber-500/15 border-amber-500/30"
                      : "text-red-300 bg-red-500/15 border-red-500/30"
                  }`}
                >
                  Skor {currentAsset.upscaleAudit.score}/100 •{" "}
                  {currentAsset.upscaleAudit.status === "STOCK_READY"
                    ? "STOCK READY"
                    : currentAsset.upscaleAudit.status === "WARNING"
                    ? "PERLU CEK"
                    : "RISIKO REJECT"}
                </span>
              </div>

              {/* Measured Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] text-[#74747D]">Edge Acutance</div>
                  <div className="text-white font-mono font-semibold mt-0.5">
                    {currentAsset.upscaleAudit.edgeAcutance}/100
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] text-[#74747D]">Halo / Oversharp</div>
                  <div
                    className={`font-mono font-semibold mt-0.5 ${
                      currentAsset.upscaleAudit.haloRiskPercent <= 2.5
                        ? "text-emerald-400"
                        : currentAsset.upscaleAudit.haloRiskPercent <= 6
                        ? "text-amber-400"
                        : "text-red-400"
                    }`}
                  >
                    {currentAsset.upscaleAudit.haloRiskPercent}%
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] text-[#74747D]">Flat-Area Noise</div>
                  <div
                    className={`font-mono font-semibold mt-0.5 ${
                      currentAsset.upscaleAudit.flatNoiseLevel <= 1.8
                        ? "text-emerald-400"
                        : currentAsset.upscaleAudit.flatNoiseLevel <= 3.2
                        ? "text-amber-400"
                        : "text-red-400"
                    }`}
                  >
                    {currentAsset.upscaleAudit.flatNoiseLevel}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-white/5 border border-white/5">
                  <div className="text-[10px] text-[#74747D]">Rasio & Density</div>
                  <div className="text-white font-mono font-semibold mt-0.5">
                    {currentAsset.upscaleAudit.scaleFactor}× •{" "}
                    {currentAsset.upscaleAudit.dpiEmbedded ? "300 DPI" : "PNG/WebP"}
                  </div>
                </div>
              </div>

              {/* Detailed Check Items */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {currentAsset.upscaleAudit.checks.map((chk, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg bg-black/25 border border-white/5 flex items-start gap-2"
                  >
                    {chk.status === "PASS" ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : chk.status === "WARNING" ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-white text-[11px]">{chk.name}</div>
                      <div className="text-[10px] text-[#9A9AA4] leading-snug">{chk.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              {currentAsset.upscaleAudit.recommendations.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200/90 space-y-1">
                  <div className="font-semibold text-amber-300">Saran Perbaikan Sebelum Upload:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[10px]">
                    {currentAsset.upscaleAudit.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#151518] border border-white/7 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#FF8A00]" />
                  <span className="font-semibold text-white">Lanczos-3 Anti-Ringing Stock Engine</span>
                </div>
                <span className="text-[10px] text-[#B8B8BE] font-mono bg-white/5 px-2 py-0.5 rounded border border-white/10">
                  Belum Diaudit
                </span>
              </div>
              <p className="text-[11px] text-[#9A9AA4] leading-relaxed">
                Pipeline baru menjalankan <strong className="text-white">Pre-Upscale Chroma Deblock</strong> →{" "}
                <strong className="text-white">Single-Pass Lanczos-3 Anti-Ringing</strong> →{" "}
                <strong className="text-white">Scale-Aware USM & Additive Color-Safe</strong>. Klik{" "}
                <em>Upscale Image</em> untuk mengukur skor ketajaman, halo, dan noise aktual pada zoom 100%.
              </p>
              {targetDims.scaleFactor > 3.0 && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-amber-300">Peringatan Rasio {targetDims.scaleFactor}×:</strong>{" "}
                    Pembesaran raster di atas 3× berisiko tampak lembut pada zoom 100% dan ditolak "Quality Issues" di Adobe Stock. Mode{" "}
                    <button
                      type="button"
                      onClick={() => setMode("AUTO")}
                      className="underline font-semibold text-white hover:text-[#FF8A00]"
                    >
                      AUTO (Smart Fit)
                    </button>{" "}
                    direkomendasikan.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Image Picker Carousel (when multiple images are loaded) */}
          {assets.length > 1 && (
            <div className="p-3.5 rounded-xl bg-[#151518] border border-white/7">
              <div className="text-[11px] font-medium text-[#74747D] uppercase tracking-wider mb-2">
                Select Image ({assets.length} loaded)
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {assets.map((a) => (
                  <div
                    key={a.id}
                    onClick={() => onSelectAsset(a)}
                    className={`relative w-14 h-14 rounded-lg overflow-hidden shrink-0 border cursor-pointer transition-all ${
                      a.id === currentAsset.id
                        ? "border-[#FF6A00] ring-1 ring-[#FF6A00]"
                        : "border-white/10 hover:border-white/25"
                    }`}
                  >
                    <img src={a.thumbnailUrl || a.originalUrl} alt={a.filename} className="w-full h-full object-cover" />
                    {a.processedBlob && (
                      <span className="absolute bottom-0 right-0 w-2 h-2 bg-[#FF6A00] rounded-tl" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Upscale Settings & Tuning Controls */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-4">
          {/* Upscale Mode Card */}
          <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white tracking-tight">Upscale Mode</h3>
              <span className="text-[10px] font-mono text-[#FF8A00] bg-[#FF6A00]/10 px-2 py-0.5 rounded border border-[#FF6A00]/20">
                {targetDims.targetWidth} × {targetDims.targetHeight} ({targetDims.scaleFactor}X)
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(["AUTO", "2X", "4X", "4K", "8K", "CUSTOM"] as UpscaleMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all border flex flex-col items-center justify-center relative ${
                    mode === m
                      ? "bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white border-transparent shadow-[0_0_12px_rgba(255,106,0,0.3)]"
                      : "bg-[#19191D] text-[#B8B8BE] border-white/10 hover:border-white/20 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span>{m}</span>
                    {m === "8K" && (
                      <span className="text-[9px] px-1 py-0.2 bg-white/20 rounded font-bold uppercase">
                        UHD
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] opacity-75 font-normal mt-0.5">
                    {m === "AUTO" ? "Smart Fit" : m === "2X" ? "200%" : m === "4X" ? "400%" : m === "4K" ? "3840px" : m === "8K" ? "7680px" : "Custom"}
                  </span>
                </button>
              ))}
            </div>

            {mode === "8K" && (
              <div className="p-2.5 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/30 text-xs">
                <div className="flex items-center justify-between text-[#FF8A00] font-semibold">
                  <span>8K UHD Ultra Resolution Target</span>
                  <span className="font-mono">7680 × {targetDims.targetHeight} px</span>
                </div>
                <p className="text-[10px] text-[#B8B8BE] mt-1">
                  Master studio grade upscaling tailored for top-tier agency sales on Adobe Stock, Getty/iStock, and Shutterstock.
                </p>
              </div>
            )}

            {mode === "CUSTOM" && (
              <div className="space-y-1.5 pt-2 border-t border-white/5">
                <div className="flex justify-between text-xs text-[#B8B8BE]">
                  <span>Multiplier:</span>
                  <span className="font-mono text-[#FF8A00] font-bold">{customMult}X</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="8"
                  step="0.5"
                  value={customMult}
                  onChange={(e) => setCustomMult(parseFloat(e.target.value))}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Engine Card */}
          <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 space-y-3">
            <h3 className="text-sm font-semibold text-white tracking-tight">Upscale Engine</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEngine("fast")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  engine === "fast"
                    ? "bg-[#19191D] border-[#FF6A00] text-white ring-1 ring-[#FF6A00]/40"
                    : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                }`}
              >
                <div className="font-semibold text-xs text-white">Studio Lanczos-3</div>
                <div className="text-[10px] text-[#74747D] mt-0.5">Single-pass anti-ringing + pre-denoise</div>
              </button>

              <button
                type="button"
                onClick={() => setEngine("ai_enhance")}
                className={`p-3 rounded-xl border text-left transition-all ${
                  engine === "ai_enhance"
                    ? "bg-[#19191D] border-[#FF6A00] text-white ring-1 ring-[#FF6A00]/40"
                    : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                }`}
              >
                <div className="font-semibold text-xs text-white flex items-center gap-1">
                  <span>AI Enhance</span>
                  <Sparkles className="w-3 h-3 text-[#FF8A00]" />
                </div>
                <div className="text-[10px] text-[#74747D] mt-0.5">Gemini texture fidelity enhancement</div>
              </button>
            </div>
          </div>

          {/* Output Format Card */}
          <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white tracking-tight">Output Format</h3>
              <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-medium">
                Microstock Standard
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "image/jpeg", label: "JPEG (.jpg)", desc: "Microstock standard" },
                { id: "image/png", label: "PNG (.png)", desc: "Lossless transparent" },
                { id: "image/webp", label: "WEBP (.webp)", desc: "Compact web" },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setOutputFormat(fmt.id)}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    outputFormat === fmt.id
                      ? "bg-[#19191D] border-[#FF6A00] text-white ring-1 ring-[#FF6A00]/40 shadow-[0_0_12px_rgba(255,106,0,0.2)]"
                      : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                  }`}
                >
                  <div className="font-semibold text-xs text-white">{fmt.label}</div>
                  <div className="text-[9px] text-[#74747D] mt-0.5">{fmt.desc}</div>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-[#74747D]">
              Adobe Stock, Shutterstock & Freepik accept standard JPEG images (sRGB) with at least 4.0 MP resolution.
            </p>
          </div>

          {/* Quality Controls & Presets */}
          <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white tracking-tight">Quality Presets</h3>
              <Sliders className="w-3.5 h-3.5 text-[#74747D]" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  "Stock Ready",
                  "8K Ultra Master",
                  "AI Artifact Clean",
                  "Natural",
                  "Photo",
                  "Illustration",
                  "Digital Art",
                  "Product",
                  "Architecture",
                ] as QualityPreset[]
              ).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePresetChange(p)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                    preset === p
                      ? "bg-[#FF6A00]/20 border-[#FF6A00] text-[#FF8A00]"
                      : "bg-[#19191D] border-white/10 text-[#B8B8BE] hover:text-white"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Sliders */}
            <div className="space-y-3 pt-2 border-t border-white/5 text-xs">
              {engine === "ai_enhance" && (
                <div>
                  <div className="flex justify-between text-[#B8B8BE] mb-1">
                    <span>AI Enhancement Strength</span>
                    <span className="font-mono text-[#FF8A00]">{aiStrength}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={aiStrength}
                    onChange={(e) => setAiStrength(parseInt(e.target.value))}
                    className="w-full accent-[#FF6A00] cursor-pointer"
                  />
                </div>
              )}

              <div>
                <div className="flex justify-between text-[#B8B8BE] mb-1">
                  <span>Preservation Strength (Identity & Colors)</span>
                  <span className="font-mono text-[#FF8A00]">{preservationStrength}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="100"
                  value={preservationStrength}
                  onChange={(e) => setPreservationStrength(parseInt(e.target.value))}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#B8B8BE] mb-1">
                  <span>Sharpness & Edge Clarity</span>
                  <span className="font-mono text-white">{sharpness}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sharpness}
                  onChange={(e) => setSharpness(parseInt(e.target.value))}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#B8B8BE] mb-1">
                  <span>Noise Reduction</span>
                  <span className="font-mono text-white">{denoise}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={denoise}
                  onChange={(e) => setDenoise(parseInt(e.target.value))}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#B8B8BE] mb-1">
                  <span>Detail Recovery & Micro Contrast</span>
                  <span className="font-mono text-white">{detailRecovery}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={detailRecovery}
                  onChange={(e) => setDetailRecovery(parseInt(e.target.value))}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-[#B8B8BE] mb-1">
                  <span>Compression Cleanup</span>
                  <span className="font-mono text-white">{compressionCleanup}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={compressionCleanup}
                  onChange={(e) => setCompressionCleanup(parseInt(e.target.value))}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
