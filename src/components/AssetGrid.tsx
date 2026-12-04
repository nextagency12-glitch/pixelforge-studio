import React from "react";
import {
  Download,
  Trash2,
  FileText,
  Maximize2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  ExternalLink,
  Shapes,
} from "lucide-react";
import { AssetItem } from "../types";
import { downloadAssetItem } from "../services/exportService";

interface AssetGridProps {
  assets: AssetItem[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onDeleteAsset: (id: string) => void;
  onOpenMetadataEditor: (asset: AssetItem) => void;
  onOpenUpscaleStudio: (asset: AssetItem) => void;
  onInspectAsset: (asset: AssetItem) => void;
  onOpenVectorStudio?: (asset: AssetItem) => void;
}

export const AssetGrid: React.FC<AssetGridProps> = ({
  assets,
  selectedIds,
  onToggleSelect,
  onDeleteAsset,
  onOpenMetadataEditor,
  onOpenUpscaleStudio,
  onInspectAsset,
  onOpenVectorStudio,
}) => {
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleDownloadSingle = (asset: AssetItem, e: React.MouseEvent) => {
    e.stopPropagation();
    downloadAssetItem(asset);
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
      {assets.map((asset) => {
        const isSelected = selectedIds.has(asset.id);
        const hasMetadata = Boolean(asset.metadata && asset.metadata.title);
        const isUpscaled = Boolean(asset.processedBlob || asset.widthOutput);

        return (
          <div
            key={asset.id}
            id={`asset-card-${asset.id}`}
            onClick={() => onInspectAsset(asset)}
            className={`group relative rounded-2xl bg-[#151518] border transition-all cursor-pointer overflow-hidden flex flex-col ${
              isSelected
                ? "border-[#FF6A00] ring-1 ring-[#FF6A00]/50 bg-[#19191D]"
                : "border-white/7 hover:border-white/20 hover:bg-[#19191D]"
            }`}
          >
            {/* Thumbnail Header */}
            <div className="relative aspect-square w-full bg-[#090909] overflow-hidden flex items-center justify-center">
              <img
                src={asset.thumbnailUrl || asset.originalUrl}
                alt={asset.filename}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                loading="lazy"
              />

              {/* Checkbox overlay */}
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSelect(asset.id);
                }}
                className="absolute top-2.5 left-2.5 z-10 w-6 h-6 rounded-lg bg-[#0D0D0F]/80 backdrop-blur-md border border-white/20 flex items-center justify-center hover:border-[#FF8A00] transition-colors"
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => {}} // handled by parent div
                  className="w-3.5 h-3.5 accent-[#FF6A00] cursor-pointer"
                />
              </div>

              {/* Status Badge */}
              <div className="absolute top-2.5 right-2.5 z-10">
                {asset.status === "COMPLETED" && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/80 backdrop-blur-md border border-emerald-500/30 text-emerald-400 text-[10px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Done</span>
                  </span>
                )}
                {asset.status === "FAILED" && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/80 backdrop-blur-md border border-rose-500/30 text-rose-400 text-[10px] font-semibold">
                    <AlertCircle className="w-3 h-3" />
                    <span>Failed</span>
                  </span>
                )}
                {(asset.status === "GENERATING_METADATA" ||
                  asset.status === "UPSCALING" ||
                  asset.status === "ENHANCING") && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF6A00]/20 backdrop-blur-md border border-[#FF6A00]/40 text-[#FF8A00] text-[10px] font-semibold animate-pulse">
                    <Clock className="w-3 h-3" />
                    <span>Active</span>
                  </span>
                )}
                {asset.status === "WAITING" && (
                  <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[#74747D] text-[10px] font-medium">
                    Ready
                  </span>
                )}
              </div>

              {/* Dimensions overlay */}
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono text-white/90 bg-black/60 backdrop-blur-sm px-2 py-1 rounded-lg">
                <span>
                  {asset.widthOriginal} × {asset.heightOriginal}
                </span>
                <span className="text-[#B8B8BE]">{asset.megapixels} MP</span>
              </div>
            </div>

            {/* Content Body */}
            <div className="p-3 flex-1 flex flex-col justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white truncate" title={asset.filename}>
                  {asset.filename}
                </div>
                <div className="text-[11px] text-[#74747D] flex items-center justify-between mt-0.5">
                  <span>{formatFileSize(asset.fileSize)}</span>
                  <span className="font-mono text-[10px] text-[#74747D]">
                    {asset.fileType.replace("image/", "").toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Badges row: Metadata & Upscale */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {hasMetadata ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] font-medium text-emerald-400">
                    <FileText className="w-3 h-3" />
                    <span>{asset.metadata?.keywords?.length || 0} kw</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/5 text-[10px] text-[#74747D]">
                    No meta
                  </span>
                )}

                {isUpscaled ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      asset.scaleMode === "8K"
                        ? "bg-gradient-to-r from-[#FF4D00]/20 to-[#FF8A00]/20 border border-[#FF6A00]/40 text-[#FF8A00] shadow-[0_0_8px_rgba(255,106,0,0.2)]"
                        : "bg-[#FF6A00]/10 border border-[#FF6A00]/25 text-[#FF8A00]"
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-[#FF8A00]" />
                    <span>
                      {asset.scaleMode === "8K" ? "8K UHD" : asset.scaleMode || "4X"} ({asset.widthOutput}px)
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/5 text-[10px] text-[#74747D]">
                    1X orig
                  </span>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1 pt-1 border-t border-white/5 mt-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenMetadataEditor(asset);
                  }}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white text-[11px] font-medium transition-colors"
                  title="Edit Metadata"
                >
                  <FileText className="w-3 h-3 text-[#FF8A00]" />
                  <span>Meta</span>
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenUpscaleStudio(asset);
                  }}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white text-[11px] font-medium transition-colors"
                  title="Upscale Studio"
                >
                  <Maximize2 className="w-3 h-3 text-[#FF8A00]" />
                  <span>Upscale</span>
                </button>

                {onOpenVectorStudio && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenVectorStudio(asset);
                    }}
                    className="p-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/25 transition-colors"
                    title="Convert ke SVG Vector"
                  >
                    <Shapes className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  onClick={(e) => handleDownloadSingle(asset, e)}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE] hover:text-white transition-colors"
                  title="Download File"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAsset(asset.id);
                  }}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[#74747D] hover:text-rose-400 transition-colors"
                  title="Delete Asset"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
