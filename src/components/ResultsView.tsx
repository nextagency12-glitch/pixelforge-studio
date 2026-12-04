import React, { useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Download,
  FileText,
  Sparkles,
  ExternalLink,
  Clock,
  HardDrive,
  ZoomIn,
} from "lucide-react";
import { AssetItem } from "../types";
import { downloadAssetItem, downloadAssetsAsZip } from "../services/exportService";

interface ResultsViewProps {
  assets: AssetItem[];
  onInspectAsset: (asset: AssetItem) => void;
  onNotify: (title: string, message?: string, type?: "success" | "error" | "info" | "warning") => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  assets,
  onInspectAsset,
  onNotify,
}) => {
  const [isZipping, setIsZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);

  const completedAssets = assets.filter((a) => a.status === "COMPLETED");
  const failedAssets = assets.filter((a) => a.status === "FAILED");
  const metaReadyAssets = assets.filter((a) => a.metadata && a.metadata.title);
  const upscaledAssets = assets.filter((a) => a.processedBlob || a.widthOutput);

  // Total size calculations
  const totalOrigBytes = completedAssets.reduce((acc, a) => acc + a.fileSize, 0);
  const totalOutputBytes = completedAssets.reduce(
    (acc, a) => acc + (a.outputFileSize || a.fileSize),
    0
  );

  const formatMB = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);

  // Average time
  const processedWithTime = completedAssets.filter((a) => a.processingTimeMs);
  const avgTimeSec =
    processedWithTime.length > 0
      ? (
          processedWithTime.reduce((acc, a) => acc + (a.processingTimeMs || 0), 0) /
          (processedWithTime.length * 1000)
        ).toFixed(1)
      : "0";

  const handleDownloadAllZip = async () => {
    if (completedAssets.length === 0) {
      onNotify("No Completed Assets", "Wait for processing to finish before downloading", "warning");
      return;
    }

    setIsZipping(true);
    setZipProgress(0);
    try {
      await downloadAssetsAsZip(
        completedAssets,
        `PixelForge_Production_${new Date().toISOString().slice(0, 10)}.zip`,
        (pct, file) => {
          setZipProgress(pct);
        }
      );
      onNotify("Download Started", "ZIP package exported successfully", "success");
    } catch (err: any) {
      console.error("ZIP creation failed:", err);
      onNotify("ZIP Export Failed", err?.message || "Error bundling files", "error");
    } finally {
      setIsZipping(false);
    }
  };

  const handleDownloadSingle = (asset: AssetItem) => {
    downloadAssetItem(asset);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>Results & Production Outputs</span>
          </h2>
          <p className="text-xs text-[#74747D]">
            Review all upscaled image assets, verify metadata keywords, and package for agency submission.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadAllZip}
            disabled={isZipping || completedAssets.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>
              {isZipping
                ? `Packaging ZIP (${zipProgress}%)...`
                : `Download All Results ZIP (${completedAssets.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* 8 Stats Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Completed Assets</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">{completedAssets.length}</div>
          <div className="text-[10px] text-[#74747D] mt-0.5">Ready for upload</div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Metadata Ready</div>
          <div className="text-xl font-bold text-white mt-1">{metaReadyAssets.length}</div>
          <div className="text-[10px] text-[#74747D] mt-0.5">With Title & Keywords</div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">High-Res Upscaled</div>
          <div className="text-xl font-bold text-[#FF8A00] mt-1">{upscaledAssets.length}</div>
          <div className="text-[10px] text-[#74747D] mt-0.5">2X / 4X / 4K / 8K</div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Avg Processing Time</div>
          <div className="text-xl font-bold text-white mt-1">{avgTimeSec}s</div>
          <div className="text-[10px] text-[#74747D] mt-0.5">Per asset pipeline</div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Original Storage</div>
          <div className="text-base font-semibold text-white mt-1">{formatMB(totalOrigBytes)} MB</div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Upscaled Storage</div>
          <div className="text-base font-semibold text-[#FF8A00] mt-1">
            {formatMB(totalOutputBytes)} MB
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Failed Items</div>
          <div className={`text-base font-semibold mt-1 ${failedAssets.length > 0 ? "text-rose-400" : "text-[#74747D]"}`}>
            {failedAssets.length}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#151518] border border-white/7">
          <div className="text-[11px] text-[#74747D] uppercase font-medium">Total In Workspace</div>
          <div className="text-base font-semibold text-white mt-1">{assets.length} items</div>
        </div>
      </div>

      {/* Completed Assets Grid */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-white tracking-tight">
          Completed Assets ({completedAssets.length})
        </h3>

        {completedAssets.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-[#151518] border border-white/7 text-xs text-[#74747D]">
            No completed assets yet. Start the Bulk Processor or upscale an image in the Upscale Studio.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {completedAssets.map((asset) => (
              <div
                key={asset.id}
                onClick={() => onInspectAsset(asset)}
                className="group p-3 rounded-2xl bg-[#151518] border border-white/7 hover:border-[#FF6A00]/50 hover:bg-[#19191D] transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-video rounded-xl bg-[#090909] overflow-hidden mb-2.5">
                    <img
                      src={asset.processedUrl || asset.thumbnailUrl || asset.originalUrl}
                      alt={asset.filename}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[10px] font-mono text-emerald-400">
                      {asset.widthOutput || asset.widthOriginal}×
                      {asset.heightOutput || asset.heightOriginal}
                    </div>
                  </div>

                  <div className="font-semibold text-white text-xs truncate" title={asset.filename}>
                    {asset.filename}
                  </div>

                  <div className="text-[11px] text-[#74747D] truncate mt-0.5">
                    {asset.metadata?.title || "No title assigned"}
                  </div>

                  <div className="flex items-center gap-1.5 mt-2 flex-wrap text-[10px]">
                    {asset.metadata?.keywords && (
                      <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-emerald-400">
                        {asset.metadata.keywords.length} keywords
                      </span>
                    )}
                    {asset.scaleMode && (
                      <span className={`px-1.5 py-0.5 rounded font-semibold ${
                        asset.scaleMode === "8K"
                          ? "bg-[#FF6A00]/20 border border-[#FF6A00]/40 text-[#FF8A00]"
                          : "bg-[#FF6A00]/10 border border-[#FF6A00]/25 text-[#FF8A00]"
                      }`}>
                        {asset.scaleMode === "8K" ? "8K UHD" : asset.scaleMode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-white/5 mt-3">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onInspectAsset(asset);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white text-xs font-medium flex items-center justify-center gap-1 transition-colors"
                  >
                    <ZoomIn className="w-3.5 h-3.5 text-[#FF8A00]" />
                    <span>Inspect</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadSingle(asset);
                    }}
                    className="p-1.5 rounded-lg bg-[#FF6A00]/20 hover:bg-[#FF6A00]/30 text-[#FF8A00] border border-[#FF6A00]/30 transition-colors"
                    title="Download Asset"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
