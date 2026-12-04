import React, { useState, useMemo } from "react";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Sparkles,
  Maximize2,
  Download,
  Upload,
  Play,
  Grid,
  List,
  Search,
  Filter,
  Trash2,
  Layers,
  Hash,
  Shapes,
} from "lucide-react";
import { AssetItem, AppSettings } from "../types";
import { BulkWorkflow } from "../services/queueEngine";
import { ImageUploadZone } from "./ImageUploadZone";
import { AssetGrid } from "./AssetGrid";
import { AssetList } from "./AssetList";
import { NavTab } from "./Sidebar";
import { generateMicrostockCsv, downloadTextFile, downloadAssetsAsZip } from "../services/exportService";
import { SequentialRenameModal } from "./SequentialRenameModal";

interface DashboardViewProps {
  assets: AssetItem[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onDeleteAsset: (id: string) => void;
  onDeleteSelected: () => void;
  onImagesAdded: (newAssets: AssetItem[]) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenMetadataEditor: (asset: AssetItem) => void;
  onOpenUpscaleStudio: (asset: AssetItem) => void;
  onOpenVectorStudio?: (asset: AssetItem) => void;
  onInspectAsset: (asset: AssetItem) => void;
  onStartBulkQueue: (assetIds?: string[], workflow?: BulkWorkflow) => void;
  onBatchAssetsUpdated?: (assets: AssetItem[]) => Promise<void>;
  onNotify: (title: string, message?: string, type?: "success" | "error" | "info" | "warning") => void;
}

type FilterStatus = "all" | "ready" | "metadata" | "upscaled" | "completed" | "failed" | "selected";

export const DashboardView: React.FC<DashboardViewProps> = ({
  assets,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onDeleteAsset,
  onDeleteSelected,
  onImagesAdded,
  onNavigate,
  onOpenMetadataEditor,
  onOpenUpscaleStudio,
  onOpenVectorStudio,
  onInspectAsset,
  onStartBulkQueue,
  onBatchAssetsUpdated,
  onNotify,
}) => {
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");

  // Summary Metrics calculations
  const total = assets.length;
  const readyCount = assets.filter((a) => a.status === "WAITING").length;
  const processingCount = assets.filter(
    (a) =>
      a.status === "GENERATING_METADATA" ||
      a.status === "UPSCALING" ||
      a.status === "ENHANCING"
  ).length;
  const completedCount = assets.filter((a) => a.status === "COMPLETED").length;
  const failedCount = assets.filter((a) => a.status === "FAILED").length;
  const metadataCount = assets.filter((a) => a.metadata && a.metadata.title).length;
  const upscaledCount = assets.filter((a) => a.processedBlob || a.widthOutput).length;

  const totalTimeMs = assets.reduce((acc, a) => acc + (a.processingTimeMs || 0), 0);
  const totalTimeSec = (totalTimeMs / 1000).toFixed(1);

  // Filtered Assets
  const filteredAssets = useMemo(() => {
    return assets.filter((asset) => {
      // Search match
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchName = asset.filename.toLowerCase().includes(query);
        const matchTitle = asset.metadata?.title?.toLowerCase().includes(query);
        const matchKeyword = asset.metadata?.keywords?.some((k) => k.toLowerCase().includes(query));
        if (!matchName && !matchTitle && !matchKeyword) return false;
      }

      // Status filter
      if (filterStatus === "ready") return asset.status === "WAITING";
      if (filterStatus === "metadata") return Boolean(asset.metadata && asset.metadata.title);
      if (filterStatus === "upscaled") return Boolean(asset.processedBlob || asset.widthOutput);
      if (filterStatus === "completed") return asset.status === "COMPLETED";
      if (filterStatus === "failed") return asset.status === "FAILED";
      if (filterStatus === "selected") return selectedIds.has(asset.id);

      return true;
    });
  }, [assets, searchQuery, filterStatus, selectedIds]);

  // Quick Action Handlers
  const handleQuickExportCsv = () => {
    const list = selectedIds.size > 0 ? assets.filter((a) => selectedIds.has(a.id)) : assets;
    if (list.length === 0) {
      onNotify("No Assets", "Please upload or select assets first", "warning");
      return;
    }
    const csv = generateMicrostockCsv(list);
    downloadTextFile(csv, `pixelforge_export_${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
    onNotify("CSV Exported", `Generated spreadsheet for ${list.length} assets`, "success");
  };

  const handleBulkMetadata = (ids?: string[]) => {
    const targetIds = ids || (selectedIds.size > 0 ? Array.from(selectedIds) : undefined);
    if (assets.length === 0) {
      onNotify("No Assets", "Please upload images first", "warning");
      return;
    }
    onStartBulkQueue(targetIds, "metadata_only");
    onNotify(
      "Bulk Metadata Initiated",
      `Queued ${targetIds ? targetIds.length : assets.length} asset(s) for AI metadata analysis`,
      "info"
    );
    onNavigate("bulk");
  };

  const handleBulkUpscale = (ids?: string[]) => {
    const targetIds = ids || (selectedIds.size > 0 ? Array.from(selectedIds) : undefined);
    if (assets.length === 0) {
      onNotify("No Assets", "Please upload images first", "warning");
      return;
    }
    onStartBulkQueue(targetIds, "upscale_only");
    onNotify(
      "Bulk Upscale Initiated",
      `Queued ${targetIds ? targetIds.length : assets.length} asset(s) for high-resolution upscaling`,
      "info"
    );
    onNavigate("bulk");
  };

  const handleQuickProcessAll = (ids?: string[]) => {
    const targetIds = ids || (selectedIds.size > 0 ? Array.from(selectedIds) : undefined);
    if (assets.length === 0) {
      onNotify("No Assets", "Please upload images first", "warning");
      return;
    }
    onStartBulkQueue(targetIds, "metadata_upscale");
    onNotify(
      "Full Pipeline Initiated",
      `Queued ${targetIds ? targetIds.length : assets.length} asset(s) for Metadata + Upscale`,
      "info"
    );
    onNavigate("bulk");
  };

  const handleQuickProcessSelected = () => {
    if (selectedIds.size === 0) {
      onNotify("No Selection", "Select one or more images using the checkboxes", "warning");
      return;
    }
    handleQuickProcessAll(Array.from(selectedIds));
  };

  return (
    <div className="space-y-6">
      {/* 8 Summary Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 sm:gap-3">
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Loaded</span>
            <Clock className="w-3.5 h-3.5 text-[#B8B8BE]" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-white mt-1 sm:mt-2">{total}</div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Ready</span>
            <span className="w-2 h-2 rounded-full bg-[#74747D]" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-white mt-1 sm:mt-2">{readyCount}</div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Active</span>
            <span className="w-2 h-2 rounded-full bg-[#FF8A00] animate-pulse" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-[#FF8A00] mt-1 sm:mt-2">{processingCount}</div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Done</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-emerald-400 mt-1 sm:mt-2">{completedCount}</div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Failed</span>
            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className={`text-lg sm:text-xl font-bold mt-1 sm:mt-2 ${failedCount > 0 ? "text-rose-400" : "text-[#74747D]"}`}>
            {failedCount}
          </div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Metadata</span>
            <FileText className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-white mt-1 sm:mt-2">{metadataCount}</div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Upscaled</span>
            <Sparkles className="w-3.5 h-3.5 text-[#FF8A00]" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-[#FF8A00] mt-1 sm:mt-2">{upscaledCount}</div>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#74747D]">
            <span className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">Time</span>
            <Clock className="w-3.5 h-3.5 text-[#B8B8BE]" />
          </div>
          <div className="text-base sm:text-lg font-bold text-white mt-1 sm:mt-2">{totalTimeSec}s</div>
        </div>
      </div>

      {/* Quick Action Toolbar */}
      <div className="p-3 sm:p-4 rounded-2xl bg-[#151518] border border-white/7 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* Add Images Button */}
          <label
            htmlFor="app-quick-upload-input"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_12px_rgba(255,106,0,0.25)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>+ Tambah Gambar</span>
          </label>

          <button
            onClick={() => handleBulkMetadata()}
            disabled={assets.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 hover:text-white text-xs font-semibold border border-sky-500/30 transition-all disabled:opacity-40"
            title="Generate AI titles, descriptions, and keywords for all images in bulk"
          >
            <FileText className="w-3.5 h-3.5 text-sky-400" />
            <span>Bulk Metadata</span>
          </button>

          <button
            onClick={() => handleBulkUpscale()}
            disabled={assets.length === 0}
            title="Upscale all images to target stock resolution (up to 8K UHD) in bulk"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF8A00]/15 hover:bg-[#FF8A00]/25 text-[#FFA033] hover:text-white text-xs font-semibold border border-[#FF8A00]/30 transition-all disabled:opacity-40"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#FF8A00]" />
            <span>Bulk Upscale (8K)</span>
          </button>

          <button
            onClick={() => handleQuickProcessAll()}
            disabled={assets.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-40"
            title="Run both AI Metadata and Resolution Upscale sequentially on all images"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Full Pipeline</span>
          </button>

          <div className="w-px h-5 bg-white/10 mx-1 hidden sm:block" />

          <button
            onClick={() => onNavigate("metadata")}
            disabled={assets.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 text-white text-xs font-medium border border-white/10 transition-colors disabled:opacity-40"
          >
            <FileText className="w-3.5 h-3.5 text-[#74747D]" />
            <span>Metadata Studio</span>
          </button>

          <button
            onClick={() => onNavigate("upscale")}
            disabled={assets.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 text-white text-xs font-medium border border-white/10 transition-colors disabled:opacity-40"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#74747D]" />
            <span>Upscale Studio</span>
          </button>

          <button
            onClick={handleQuickExportCsv}
            disabled={assets.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 text-white text-xs font-medium border border-white/10 transition-colors disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>

          {/* Sequential Rename Button */}
          <button
            onClick={() => setIsRenameModalOpen(true)}
            disabled={assets.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 text-[#B8B8BE] hover:text-white text-xs font-medium border border-white/10 transition-colors disabled:opacity-40"
            title="Atur penamaan file berurutan (misal: battery_passport_01.svg, battery_passport_02.svg, dst)"
          >
            <Hash className="w-3.5 h-3.5 text-cyan-400" />
            <span>Rename Berurutan</span>
          </button>

          {/* Vector Studio Button */}
          <button
            onClick={() => onNavigate("vector")}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-xs font-medium border border-cyan-500/30 transition-colors"
            title="Buka Vector Studio untuk konversi JPG/PNG ke SVG Vector"
          >
            <Shapes className="w-3.5 h-3.5 text-cyan-400" />
            <span>Vector Studio (SVG)</span>
          </button>
        </div>

        {/* Compact Upload button */}
        <ImageUploadZone onImagesAdded={onImagesAdded} isCompact={true} />
      </div>

      {/* Upload Zone (shown prominently when empty) */}
      {assets.length === 0 && (
        <ImageUploadZone onImagesAdded={onImagesAdded} isCompact={false} />
      )}

      {/* Asset Explorer Section */}
      {assets.length > 0 && (
        <div className="space-y-4">
          {/* Controls Bar: Search, Filters, Selection, View Toggle */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-2xl bg-[#151518] border border-white/7">
            {/* Left: Search input & Status Filter pills */}
            <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#74747D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search filenames, titles..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs placeholder-[#74747D] focus:border-[#FF6A00] outline-none"
                />
              </div>

              {/* Status Filter Chips */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full text-[11px] py-1 touch-pan-x">
                {(
                  [
                    { id: "all", label: `All (${total})` },
                    { id: "ready", label: `Ready (${readyCount})` },
                    { id: "metadata", label: `Meta (${metadataCount})` },
                    { id: "upscaled", label: `Upscaled (${upscaledCount})` },
                    { id: "completed", label: `Done (${completedCount})` },
                    { id: "failed", label: `Failed (${failedCount})` },
                    { id: "selected", label: `Selected (${selectedIds.size})` },
                  ] as { id: FilterStatus; label: string }[]
                ).map((chip) => (
                  <button
                    key={chip.id}
                    onClick={() => setFilterStatus(chip.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-all whitespace-nowrap ${
                      filterStatus === chip.id
                        ? "bg-[#FF6A00]/20 text-[#FF8A00] border border-[#FF6A00]/40"
                        : "bg-[#19191D] text-[#74747D] hover:text-white border border-white/5"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: Selection & View Mode */}
            <div className="flex items-center gap-2 self-end md:self-auto shrink-0 flex-wrap">
              {selectedIds.size > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-[#FF8A00] font-semibold mr-1">
                    {selectedIds.size} selected:
                  </span>
                  <button
                    onClick={() => handleBulkMetadata(Array.from(selectedIds))}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/30 text-xs font-semibold"
                    title="Generate AI metadata for selected images"
                  >
                    <FileText className="w-3 h-3 text-sky-400" />
                    <span>Meta ({selectedIds.size})</span>
                  </button>
                  <button
                    onClick={() => handleBulkUpscale(Array.from(selectedIds))}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF8A00]/20 text-[#FFA033] hover:bg-[#FF8A00]/30 border border-[#FF8A00]/30 text-xs font-semibold"
                    title="Upscale selected images"
                  >
                    <Maximize2 className="w-3 h-3 text-[#FF8A00]" />
                    <span>Upscale ({selectedIds.size})</span>
                  </button>
                  <button
                    onClick={handleQuickProcessSelected}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-sm hover:brightness-110"
                    title="Run both metadata and upscaling on selected images"
                  >
                    <Play className="w-3 h-3" />
                    <span>Full ({selectedIds.size})</span>
                  </button>
                  <button
                    onClick={() => setIsRenameModalOpen(true)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/30 text-xs font-semibold"
                    title="Rename selected files sequentially"
                  >
                    <Hash className="w-3 h-3 text-cyan-400" />
                    <span>Rename ({selectedIds.size})</span>
                  </button>
                  <button
                    onClick={onDeleteSelected}
                    className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20"
                    title="Delete Selected"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onDeselectAll}
                    className="text-xs text-[#74747D] hover:text-white px-1"
                  >
                    Deselect
                  </button>
                </div>
              ) : (
                <button
                  onClick={onSelectAll}
                  className="px-2.5 py-1 rounded-lg bg-[#19191D] hover:bg-white/10 text-[#B8B8BE] hover:text-white border border-white/10 text-xs font-medium"
                >
                  Select All
                </button>
              )}

              <div className="w-px h-4 bg-white/10" />

              {/* View Toggle */}
              <div className="flex items-center p-0.5 rounded-xl bg-[#19191D] border border-white/10">
                <button
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-lg ${
                    viewMode === "grid" ? "bg-white/10 text-white" : "text-[#74747D] hover:text-white"
                  }`}
                  title="Grid View"
                >
                  <Grid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded-lg ${
                    viewMode === "list" ? "bg-white/10 text-white" : "text-[#74747D] hover:text-white"
                  }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Grid or List Display */}
          {filteredAssets.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-[#151518] border border-white/7 text-xs text-[#74747D]">
              No assets match your search and filter criteria.
            </div>
          ) : viewMode === "grid" ? (
            <AssetGrid
              assets={filteredAssets}
              selectedIds={selectedIds}
              onToggleSelect={onToggleSelect}
              onDeleteAsset={onDeleteAsset}
              onOpenMetadataEditor={onOpenMetadataEditor}
              onOpenUpscaleStudio={onOpenUpscaleStudio}
              onInspectAsset={onInspectAsset}
              onOpenVectorStudio={onOpenVectorStudio ? onOpenVectorStudio : () => onNavigate("vector")}
            />
          ) : (
            <AssetList
              assets={filteredAssets}
              selectedIds={selectedIds}
              onToggleSelect={onToggleSelect}
              onDeleteAsset={onDeleteAsset}
              onOpenMetadataEditor={onOpenMetadataEditor}
              onOpenUpscaleStudio={onOpenUpscaleStudio}
              onInspectAsset={onInspectAsset}
              onOpenVectorStudio={onOpenVectorStudio ? onOpenVectorStudio : () => onNavigate("vector")}
            />
          )}
        </div>
      )}

      {/* Sequential Rename Modal */}
      <SequentialRenameModal
        isOpen={isRenameModalOpen}
        onClose={() => setIsRenameModalOpen(false)}
        assets={assets}
        selectedIds={selectedIds}
        onApplyRename={async (updated) => {
          if (onBatchAssetsUpdated) {
            await onBatchAssetsUpdated(updated);
          }
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
