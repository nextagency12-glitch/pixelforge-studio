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
  Shapes,
} from "lucide-react";
import { AssetItem } from "../types";
import { downloadAssetItem } from "../services/exportService";

interface AssetListProps {
  assets: AssetItem[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onDeleteAsset: (id: string) => void;
  onOpenMetadataEditor: (asset: AssetItem) => void;
  onOpenUpscaleStudio: (asset: AssetItem) => void;
  onInspectAsset: (asset: AssetItem) => void;
  onOpenVectorStudio?: (asset: AssetItem) => void;
}

export const AssetList: React.FC<AssetListProps> = ({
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
    <div className="w-full">
      {/* Mobile Card List (No horizontal scrolling on phones) */}
      <div className="md:hidden space-y-3">
        {assets.map((asset) => {
          const isSelected = selectedIds.has(asset.id);
          const hasMetadata = Boolean(asset.metadata && asset.metadata.title);
          const isUpscaled = Boolean(asset.processedBlob || asset.widthOutput);

          return (
            <div
              key={asset.id}
              onClick={() => onInspectAsset(asset)}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                isSelected
                  ? "bg-[#19191D] border-[#FF8A00] ring-1 ring-[#FF8A00]/40"
                  : "bg-[#151518] border-white/7 hover:border-white/15"
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => {}}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(asset.id);
                  }}
                  className="w-4 h-4 accent-[#FF6A00] cursor-pointer shrink-0"
                />

                <div className="w-12 h-12 rounded-xl bg-[#090909] overflow-hidden border border-white/10 shrink-0">
                  <img
                    src={asset.thumbnailUrl || asset.originalUrl}
                    alt={asset.filename}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white text-xs truncate">
                    {asset.filename}
                  </div>
                  <div className="text-[11px] text-[#74747D] truncate mt-0.5">
                    {asset.metadata?.title || formatFileSize(asset.fileSize)}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-[#74747D]">
                    <span>{asset.widthOriginal}×{asset.heightOriginal}</span>
                    {isUpscaled && (
                      <span className="text-[#FF8A00]">
                        → {asset.widthOutput}×{asset.heightOutput}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-white/5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {asset.status === "COMPLETED" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400 text-[10px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Done
                    </span>
                  )}
                  {asset.status === "FAILED" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/80 border border-rose-500/30 text-rose-400 text-[10px] font-semibold">
                      <AlertCircle className="w-3 h-3" />
                      Failed
                    </span>
                  )}
                  {hasMetadata && (
                    <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-emerald-400 text-[10px]">
                      {asset.metadata?.keywords?.length} kw
                    </span>
                  )}
                  {isUpscaled && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FF6A00]/15 text-[#FF8A00] text-[10px] font-semibold">
                      {asset.scaleMode || "4X"}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenUpscaleStudio(asset);
                    }}
                    className="p-1.5 rounded-lg bg-white/5 text-[#FF8A00] hover:bg-white/10"
                    title="Upscale"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  {onOpenVectorStudio && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenVectorStudio(asset);
                      }}
                      className="p-1.5 rounded-lg bg-white/5 text-cyan-400 hover:bg-white/10"
                      title="Convert ke SVG Vector"
                    >
                      <Shapes className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenMetadataEditor(asset);
                    }}
                    className="p-1.5 rounded-lg bg-white/5 text-[#FF8A00] hover:bg-white/10"
                    title="Metadata"
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={(e) => handleDownloadSingle(asset, e)}
                    className="p-1.5 rounded-lg bg-white/5 text-white hover:bg-white/10"
                    title="Download"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block w-full overflow-x-auto rounded-2xl border border-white/7 bg-[#151518]">
        <table className="w-full text-left text-xs text-[#B8B8BE] border-collapse min-w-[800px]">
          <thead>
            <tr className="border-b border-white/7 bg-[#111114] text-[#74747D] uppercase tracking-wider text-[10px]">
              <th className="p-3 w-10 text-center">
                <span className="sr-only">Select</span>
              </th>
              <th className="p-3 w-16">Preview</th>
              <th className="p-3">Filename & Title</th>
              <th className="p-3">Dimensions</th>
              <th className="p-3">Status</th>
              <th className="p-3">Metadata</th>
              <th className="p-3">Upscale</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 font-sans">
          {assets.map((asset) => {
            const isSelected = selectedIds.has(asset.id);
            const hasMetadata = Boolean(asset.metadata && asset.metadata.title);
            const isUpscaled = Boolean(asset.processedBlob || asset.widthOutput);

            return (
              <tr
                key={asset.id}
                onClick={() => onInspectAsset(asset)}
                className={`cursor-pointer transition-colors ${
                  isSelected ? "bg-[#19191D]" : "hover:bg-[#19191D]/70"
                }`}
              >
                {/* Checkbox */}
                <td
                  className="p-3 text-center"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(asset.id);
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    className="w-3.5 h-3.5 accent-[#FF6A00] cursor-pointer"
                  />
                </td>

                {/* Thumbnail */}
                <td className="p-3">
                  <div className="w-12 h-12 rounded-lg bg-[#090909] overflow-hidden border border-white/10 shrink-0">
                    <img
                      src={asset.thumbnailUrl || asset.originalUrl}
                      alt={asset.filename}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>
                </td>

                {/* Filename & Title */}
                <td className="p-3 max-w-[220px]">
                  <div className="font-semibold text-white truncate" title={asset.filename}>
                    {asset.filename}
                  </div>
                  <div className="text-[11px] text-[#74747D] truncate mt-0.5">
                    {asset.metadata?.title || formatFileSize(asset.fileSize)}
                  </div>
                </td>

                {/* Dimensions */}
                <td className="p-3 font-mono text-[11px] whitespace-nowrap">
                  <div>
                    {asset.widthOriginal} × {asset.heightOriginal}
                  </div>
                  <div className="text-[#74747D] text-[10px]">{asset.megapixels} MP</div>
                </td>

                {/* Status */}
                <td className="p-3 whitespace-nowrap">
                  {asset.status === "COMPLETED" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400 text-[10px] font-semibold">
                      <CheckCircle2 className="w-3 h-3" />
                      Done
                    </span>
                  )}
                  {asset.status === "FAILED" && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/80 border border-rose-500/30 text-rose-400 text-[10px] font-semibold">
                      <AlertCircle className="w-3 h-3" />
                      Failed
                    </span>
                  )}
                  {(asset.status === "GENERATING_METADATA" ||
                    asset.status === "UPSCALING" ||
                    asset.status === "ENHANCING") && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF6A00]/20 border border-[#FF6A00]/40 text-[#FF8A00] text-[10px] font-semibold animate-pulse">
                      <Clock className="w-3 h-3" />
                      Active
                    </span>
                  )}
                  {asset.status === "WAITING" && (
                    <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#74747D] text-[10px]">
                      Ready
                    </span>
                  )}
                </td>

                {/* Metadata Column */}
                <td className="p-3 whitespace-nowrap">
                  {hasMetadata ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-emerald-400 text-[11px]">
                      <FileText className="w-3 h-3" />
                      {asset.metadata?.keywords?.length} Keywords
                    </span>
                  ) : (
                    <span className="text-[#74747D] text-[11px]">-</span>
                  )}
                </td>

                {/* Upscale Column */}
                <td className="p-3 whitespace-nowrap">
                  {isUpscaled ? (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                      asset.scaleMode === "8K"
                        ? "bg-[#FF6A00]/20 border border-[#FF6A00]/40 text-[#FF8A00]"
                        : "bg-[#FF6A00]/10 border border-[#FF6A00]/25 text-[#FF8A00]"
                    }`}>
                      <Sparkles className="w-3 h-3" />
                      {asset.scaleMode === "8K" ? "8K UHD" : asset.scaleMode || "4X"} ({asset.widthOutput}×{asset.heightOutput})
                    </span>
                  ) : (
                    <span className="text-[#74747D] text-[11px]">-</span>
                  )}
                </td>

                {/* Actions */}
                <td className="p-3 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenMetadataEditor(asset);
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE] hover:text-white transition-colors"
                      title="Metadata Editor"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#FF8A00]" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenUpscaleStudio(asset);
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE] hover:text-white transition-colors"
                      title="Upscale Studio"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#FF8A00]" />
                    </button>

                    {onOpenVectorStudio && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenVectorStudio(asset);
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-400 transition-colors"
                        title="Convert ke SVG Vector"
                      >
                        <Shapes className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      onClick={(e) => handleDownloadSingle(asset, e)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE] hover:text-white transition-colors"
                      title="Download"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAsset(asset.id);
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[#74747D] hover:text-rose-400 transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);
};
