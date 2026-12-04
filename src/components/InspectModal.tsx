import React, { useState } from "react";
import {
  X,
  Download,
  FileText,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Shapes,
} from "lucide-react";
import { AssetItem } from "../types";
import { downloadAssetItem } from "../services/exportService";

interface InspectModalProps {
  asset: AssetItem | null;
  onClose: () => void;
  onOpenUpscaleStudio: (asset: AssetItem) => void;
  onOpenMetadataStudio: (asset: AssetItem) => void;
  onOpenVectorStudio?: (asset: AssetItem) => void;
}

export const InspectModal: React.FC<InspectModalProps> = ({
  asset,
  onClose,
  onOpenUpscaleStudio,
  onOpenMetadataStudio,
  onOpenVectorStudio,
}) => {
  if (!asset) return null;

  const [activeTab, setActiveTab] = useState<"preview" | "metadata">("preview");
  const [zoom, setZoom] = useState(1);

  const handleDownload = () => {
    downloadAssetItem(asset);
  };

  const hasOutput = Boolean(asset.processedUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div
        id="inspect-asset-modal"
        className="w-full max-w-5xl bg-[#111114] border border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[94vh] sm:h-[90vh]"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:px-6 sm:py-4 border-b border-white/7 bg-[#151518]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/25 flex items-center justify-center text-[#FF8A00] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-white tracking-tight truncate">{asset.filename}</h2>
              <div className="text-[10px] sm:text-[11px] text-[#74747D] flex items-center gap-2 font-mono flex-wrap">
                <span>
                  Orig: {asset.widthOriginal}×{asset.heightOriginal} ({asset.megapixels} MP)
                </span>
                {asset.widthOutput && (
                  <span className="text-[#FF8A00]">
                    • Output: {asset.widthOutput}×{asset.heightOutput} ({asset.scaleMode === "8K" ? "8K UHD" : asset.scaleMode})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            <div className="flex items-center p-1 bg-[#19191D] rounded-xl border border-white/7 text-xs flex-1 sm:flex-initial justify-center">
              <button
                onClick={() => setActiveTab("preview")}
                className={`px-2.5 sm:px-3 py-1 rounded-lg font-medium transition-all text-xs ${
                  activeTab === "preview" ? "bg-white/10 text-white" : "text-[#74747D] hover:text-white"
                }`}
              >
                Inspect
              </button>
              <button
                onClick={() => setActiveTab("metadata")}
                className={`px-2.5 sm:px-3 py-1 rounded-lg font-medium transition-all text-xs ${
                  activeTab === "metadata" ? "bg-white/10 text-white" : "text-[#74747D] hover:text-white"
                }`}
              >
                Metadata
              </button>
            </div>

            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF6A00]/20 hover:bg-[#FF6A00]/30 text-[#FF8A00] border border-[#FF6A00]/30 text-xs font-medium transition-colors shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Download</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-[#74747D] hover:text-white hover:bg-white/5 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-hidden relative flex">
          {activeTab === "preview" ? (
            <div className="flex-1 flex flex-col h-full min-w-0">
              {/* Zoom Controls Toolbar */}
              <div className="p-2 border-b border-white/5 bg-[#151518]/70 flex flex-wrap items-center justify-between gap-2 text-xs px-3 sm:px-4">
                <div className="flex items-center gap-2 text-[#74747D]">
                  <span>Showing:</span>
                  <span className="text-white font-medium">
                    {hasOutput ? "Upscaled Output" : "Original Source"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE]"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[11px] text-[#B8B8BE] w-12 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    onClick={() => setZoom(Math.min(3, zoom + 0.25))}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE]"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setZoom(1)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8B8BE]"
                    title="Reset zoom"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Image Stage */}
              <div className="flex-1 bg-[#090909] overflow-auto flex items-center justify-center p-6">
                <img
                  src={hasOutput ? asset.processedUrl : asset.originalUrl}
                  alt={asset.filename}
                  style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }}
                  className="max-w-full max-h-full object-contain transition-transform duration-150 rounded-lg shadow-2xl"
                />
              </div>
            </div>
          ) : (
            /* Metadata Details Tab */
            <div className="flex-1 p-6 overflow-y-auto space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
                <div className="text-[11px] font-semibold text-[#74747D] uppercase">Title</div>
                <div className="text-sm font-semibold text-white">
                  {asset.metadata?.title || "No title available"}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
                <div className="text-[11px] font-semibold text-[#74747D] uppercase">Description</div>
                <div className="text-xs text-[#B8B8BE] leading-relaxed">
                  {asset.metadata?.description || "No description available"}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#151518] border border-white/7">
                  <div className="text-[10px] text-[#74747D] uppercase font-medium">Category</div>
                  <div className="font-semibold text-white mt-0.5">
                    {asset.metadata?.category || "Standard"}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#151518] border border-white/7">
                  <div className="text-[10px] text-[#74747D] uppercase font-medium">Content Type</div>
                  <div className="font-semibold text-white mt-0.5">
                    {asset.metadata?.contentType || "Photo"}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#151518] border border-white/7">
                  <div className="text-[10px] text-[#74747D] uppercase font-medium">Orientation</div>
                  <div className="font-semibold text-white mt-0.5">
                    {asset.metadata?.orientation || "Horizontal"}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#151518] border border-white/7">
                  <div className="text-[10px] text-[#74747D] uppercase font-medium">Licensing</div>
                  <div className="font-semibold text-white mt-0.5">
                    {asset.metadata?.commercialEditorial || "Commercial"}
                  </div>
                </div>
              </div>

              {/* Keywords */}
              <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold text-[#74747D] uppercase">
                    Keywords ({asset.metadata?.keywords?.length || 0})
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                  {asset.metadata?.keywords?.map((kw, i) => (
                    <span
                      key={i}
                      className={`px-2 py-1 rounded-md text-[11px] ${
                        i < 10
                          ? "bg-[#FF6A00]/15 border border-[#FF6A00]/40 text-white"
                          : "bg-[#19191D] border border-white/10 text-[#B8B8BE]"
                      }`}
                    >
                      {kw}
                    </span>
                  ))}
                  {(!asset.metadata?.keywords || asset.metadata.keywords.length === 0) && (
                    <span className="text-[#74747D]">No keywords generated yet.</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Jump Shortcuts */}
        <div className="p-3 sm:p-4 sm:px-6 border-t border-white/7 bg-[#151518] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[10px] sm:text-[11px] text-[#74747D] truncate">Asset ID: {asset.id}</div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onOpenVectorStudio && (
              <button
                onClick={() => {
                  onClose();
                  onOpenVectorStudio(asset);
                }}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition-colors"
                title="Konversi ke Vektor SVG"
              >
                <Shapes className="w-3.5 h-3.5 text-cyan-400" />
                <span className="truncate">Convert to SVG</span>
              </button>
            )}

            <button
              onClick={() => {
                onClose();
                onOpenMetadataStudio(asset);
              }}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-medium transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[#FF8A00]" />
              <span className="truncate">Metadata Studio</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onOpenUpscaleStudio(asset);
              }}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="truncate">Upscale Studio</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
