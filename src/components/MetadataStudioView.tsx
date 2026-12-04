import React, { useState, useRef } from "react";
import {
  FileText,
  Sparkles,
  Save,
  RotateCw,
  Plus,
  X,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Globe,
  Tag,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  CheckSquare,
  Square,
  StopCircle,
  Loader2,
  Settings2,
  Sliders,
  Filter,
  FileSpreadsheet,
  Hash,
} from "lucide-react";
import {
  AssetItem,
  AssetMetadata,
  AppSettings,
  TargetPlatform,
  MetadataLanguage,
} from "../types";
import { BulkWorkflow, BulkOverrides } from "../services/queueEngine";
import { NavTab } from "./Sidebar";
import { blobToBase64 } from "../services/imageProcessing";
import { generateStockMetadata } from "../services/geminiClient";
import { saveAssetToDB, saveAllAssetsToDB } from "../services/storage";
import { SequentialRenameModal } from "./SequentialRenameModal";
import {
  generateAdobeStockCsv,
  downloadTextFile,
  formatAdobeStockTitle,
  formatAdobeStockFilename,
} from "../services/exportService";

interface MetadataStudioViewProps {
  assets: AssetItem[];
  selectedAsset: AssetItem | null;
  onSelectAsset: (asset: AssetItem) => void;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  onAssetUpdated: (asset: AssetItem) => void;
  onStartBulkQueue?: (
    assetIds?: string[],
    workflow?: BulkWorkflow,
    overrides?: BulkOverrides
  ) => void;
  onNavigate?: (tab: NavTab) => void;
  onNotify: (
    title: string,
    message?: string,
    type?: "success" | "error" | "info" | "warning"
  ) => void;
}

export const MetadataStudioView: React.FC<MetadataStudioViewProps> = ({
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

  // Metadata form local state for active asset
  const [platform, setPlatform] = useState<TargetPlatform>(settings.targetPlatform);
  const [targetKeyword, setTargetKeyword] = useState<string>(
    currentAsset?.metadata?.targetKeyword || ""
  );
  const [keywordCount, setKeywordCount] = useState<number>(settings.defaultKeywordCount);
  const [language, setLanguage] = useState<MetadataLanguage>(settings.metadataLanguage);

  const [filename, setFilename] = useState(currentAsset?.filename || "");
  const [title, setTitle] = useState(currentAsset?.metadata?.title || "");
  const [description, setDescription] = useState(currentAsset?.metadata?.description || "");
  const [category, setCategory] = useState(currentAsset?.metadata?.category || "Business");
  const [contentType, setContentType] = useState(currentAsset?.metadata?.contentType || "Photo");
  const [orientation, setOrientation] = useState(currentAsset?.metadata?.orientation || "Horizontal");
  const [commercialEditorial, setCommercialEditorial] = useState(
    currentAsset?.metadata?.commercialEditorial || "Commercial"
  );
  const [qualityNotes, setQualityNotes] = useState(currentAsset?.metadata?.qualityNotes || "");

  const [keywords, setKeywords] = useState<string[]>(currentAsset?.metadata?.keywords || []);
  const [newKeywordInput, setNewKeywordInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  // Multi-asset selection state
  const [selectedAssetIds, setSelectedAssetIds] = useState<Set<string>>(new Set());

  // Sequential Batch Rename Modal state
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);

  // Bulk Modal state & parameters
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkScope, setBulkScope] = useState<"all" | "missing" | "selected">("all");
  const [bulkTargetKeyword, setBulkTargetKeyword] = useState<string>(targetKeyword || "");
  const [bulkKeywordCount, setBulkKeywordCount] = useState<number>(keywordCount);
  const [bulkPlatform, setBulkPlatform] = useState<TargetPlatform>(platform);
  const [bulkLanguage, setBulkLanguage] = useState<MetadataLanguage>(language);
  const [bulkOverwrite, setBulkOverwrite] = useState<boolean>(true);
  const [bulkExecutionMode, setBulkExecutionMode] = useState<"studio" | "queue">("studio");

  // In-Studio Bulk Live Progress state
  const [isBulkRunning, setIsBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({
    current: 0,
    total: 0,
    currentAssetId: "",
    currentFilename: "",
  });
  const bulkAbortRef = useRef<AbortController | null>(null);

  // Sync state whenever selected asset changes
  React.useEffect(() => {
    setFilename(currentAsset?.filename || "");
    if (currentAsset?.metadata) {
      setTitle(currentAsset.metadata.title || "");
      setDescription(currentAsset.metadata.description || "");
      setKeywords(currentAsset.metadata.keywords || []);
      setCategory(currentAsset.metadata.category || "Business");
      setContentType(currentAsset.metadata.contentType || "Photo");
      setOrientation(currentAsset.metadata.orientation || "Horizontal");
      setCommercialEditorial(currentAsset.metadata.commercialEditorial || "Commercial");
      setQualityNotes(currentAsset.metadata.qualityNotes || "");
      setTargetKeyword(currentAsset.metadata.targetKeyword || "");
    } else {
      setTitle("");
      setDescription("");
      setKeywords([]);
      setQualityNotes("");
      // Keep existing targetKeyword or clear
    }
  }, [currentAsset?.id]);

  // Sync targetKeyword into bulk modal default when changed
  const handleTargetKeywordChange = (val: string) => {
    setTargetKeyword(val);
    setBulkTargetKeyword(val);
  };

  const handleKeywordCountChange = (val: number) => {
    setKeywordCount(val);
    setBulkKeywordCount(val);
  };

  // Keyword manipulation
  const handleAddKeyword = () => {
    const trimmed = newKeywordInput.trim().toLowerCase();
    if (!trimmed) return;
    if (keywords.includes(trimmed)) {
      onNotify("Keyword exists", `"${trimmed}" is already in the list`, "warning");
      return;
    }
    setKeywords([...keywords, trimmed]);
    setNewKeywordInput("");
  };

  const handleRemoveKeyword = (index: number) => {
    setKeywords(keywords.filter((_, i) => i !== index));
  };

  const handleMoveKeyword = (fromIndex: number, direction: -1 | 1) => {
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= keywords.length) return;
    const updated = [...keywords];
    const item = updated.splice(fromIndex, 1)[0];
    updated.splice(toIndex, 0, item);
    setKeywords(updated);
  };

  // Single Asset Generation Handler
  const handleGenerateMetadata = async (scope: "all" | "title" | "description" | "keywords") => {
    if (!currentAsset) return;

    setIsGenerating(true);
    try {
      let base64Data: string;
      if (currentAsset.originalBlob) {
        base64Data = await blobToBase64(currentAsset.originalBlob);
      } else if (currentAsset.thumbnailUrl && currentAsset.thumbnailUrl.startsWith("data:")) {
        base64Data = currentAsset.thumbnailUrl;
      } else {
        throw new Error("No valid image data found for metadata generation");
      }

      onNotify("AI Analysis", `Analyzing image using Gemini AI with ${keywordCount} keywords...`, "info");

      const response = await generateStockMetadata({
        imageBase64: base64Data,
        mimeType: currentAsset.fileType || "image/jpeg",
        assetId: currentAsset.id,
        filename: currentAsset.filename,
        targetPlatform: platform,
        targetKeyword: targetKeyword,
        keywordCount: keywordCount,
        language: language,
        model: settings.metadataModel,
        customApiKey: settings.customApiKey,
      });

      if (!response.success || !response.metadata) {
        throw new Error(response.error || "Failed to generate metadata");
      }

      const meta = response.metadata;

      if (scope === "all" || scope === "title") setTitle(meta.title);
      if (scope === "all" || scope === "description") setDescription(meta.description);
      if (scope === "all" || scope === "keywords") setKeywords(meta.keywords);
      if (scope === "all" && meta.category) setCategory(meta.category);
      if (scope === "all" && meta.contentType) setContentType(meta.contentType);
      if (scope === "all" && meta.orientation) setOrientation(meta.orientation);
      if (scope === "all" && meta.commercialEditorial) setCommercialEditorial(meta.commercialEditorial);
      if (scope === "all" && meta.qualityNotes) setQualityNotes(meta.qualityNotes);

      const updatedAsset: AssetItem = {
        ...currentAsset,
        metadata: {
          ...meta,
          targetKeyword: targetKeyword,
        },
      };

      onAssetUpdated(updatedAsset);
      await saveAssetToDB(updatedAsset);
      onNotify("Metadata Generated", `Successfully generated AI metadata with ${meta.keywords?.length || 0} keywords`, "success");
    } catch (err: any) {
      console.error(err);
      onNotify("Generation Failed", err.message || "Could not generate metadata", "error");
    } finally {
      setIsGenerating(false);
    }
  };

  // Save manual modifications
  const handleSaveCurrent = async () => {
    if (!currentAsset) return;

    const cleanFilename = filename.trim() || currentAsset.filename;

    const updatedMeta: AssetMetadata = {
      assetId: currentAsset.id,
      filename: cleanFilename,
      title,
      description,
      keywords,
      primaryKeywords: keywords.slice(0, 10),
      secondaryKeywords: keywords.slice(10),
      category,
      contentType,
      orientation,
      commercialEditorial,
      qualityNotes,
      targetKeyword,
      qualityAssessment: currentAsset.metadata?.qualityAssessment,
    };

    const updatedAsset: AssetItem = {
      ...currentAsset,
      filename: cleanFilename,
      metadata: updatedMeta,
    };

    onAssetUpdated(updatedAsset);
    await saveAssetToDB(updatedAsset);
    onNotify("Metadata Saved", `Saved metadata for ${cleanFilename}`, "success");
  };

  // Batch rename callback
  const handleBatchRename = async (updatedAssets: AssetItem[]) => {
    for (const item of updatedAssets) {
      onAssetUpdated(item);
    }
    await saveAllAssetsToDB(updatedAssets);
    const activeUpdated = updatedAssets.find((a) => a.id === currentAsset?.id);
    if (activeUpdated) {
      setFilename(activeUpdated.filename);
    }
  };

  // State for Adobe Stock Export extension target: defaults to "svg" as requested
  const [adobeTargetExt, setAdobeTargetExt] = useState<"svg" | "jpg">("svg");

  // Count how many assets currently exceed Adobe Stock's 70-character title limit
  const overLimitTitlesCount = assets.filter((a) => (a.metadata?.title || "").length > 70).length;

  // Auto-trim all titles > 70 characters in batch
  const handleAutoTrimAllTitles = async () => {
    const overLimitAssets = assets.filter((a) => (a.metadata?.title || "").length > 70);
    if (overLimitAssets.length === 0) {
      onNotify("Semua Judul Aman", "Tidak ada judul yang melebihi batas 70 karakter Adobe Stock.", "info");
      return;
    }

    let updatedCount = 0;
    for (const asset of overLimitAssets) {
      if (asset.metadata?.title) {
        const trimmed = formatAdobeStockTitle(asset.metadata.title, 70);
        const updated: AssetItem = {
          ...asset,
          metadata: {
            ...asset.metadata,
            title: trimmed,
          },
        };
        onAssetUpdated(updated);
        await saveAssetToDB(updated);
        updatedCount++;
      }
    }

    // Also update current active title editor if it was over 70 characters
    if (title.length > 70) {
      setTitle(formatAdobeStockTitle(title, 70));
    }

    onNotify(
      "Auto-Trim Selesai",
      `Berhasil menyesuaikan ${updatedCount} judul menjadi ≤70 karakter sesuai batas resmi Adobe Stock!`,
      "success"
    );
  };

  // Export official Adobe Stock formatted CSV with strict limits (Filename <= 30 chars, Title <= 70 chars)
  const handleExportAdobeStockCsv = (
    scope: "all" | "selected" | "current" = "all",
    ext: "svg" | "jpg" = adobeTargetExt
  ) => {
    let targetList: AssetItem[] = [];
    if (scope === "current" && currentAsset) {
      targetList = [currentAsset];
    } else if (scope === "selected" && selectedAssetIds.size > 0) {
      targetList = assets.filter((a) => selectedAssetIds.has(a.id));
    } else {
      targetList = selectedAssetIds.size > 0
        ? assets.filter((a) => selectedAssetIds.has(a.id))
        : assets;
    }

    if (targetList.length === 0) {
      onNotify("No Assets", "No images found to export", "warning");
      return;
    }

    const withMeta = targetList.filter((a) => a.metadata && a.metadata.keywords && a.metadata.keywords.length > 0);
    if (withMeta.length === 0) {
      onNotify(
        "Metadata Belum Terisi",
        "Silakan generate atau isi metadata terlebih dahulu sebelum mengekspor CSV Adobe Stock.",
        "warning"
      );
      return;
    }

    // Strictly enforce: extension .svg, max filename <= 30 chars, max title <= 70 chars
    const csvContent = generateAdobeStockCsv(targetList, {
      extension: ext,
      maxFilenameLength: 30,
      maxTitleLength: 70,
    });
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(csvContent, `adobestock_${ext}_metadata_${dateStr}.csv`, "text/csv");
    onNotify(
      `Adobe Stock ${ext.toUpperCase()} CSV Berhasil Diekspor`,
      `Berhasil mengekspor ${targetList.length} data untuk file .${ext} (Filename ≤ 30 char, Title ≤ 70 char, Kategori ID)`,
      "success"
    );
  };

  // Selection handlers
  const handleToggleSelectAsset = (id: string) => {
    const next = new Set(selectedAssetIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedAssetIds(next);
  };

  const handleToggleSelectAll = () => {
    if (selectedAssetIds.size === assets.length) {
      setSelectedAssetIds(new Set());
    } else {
      setSelectedAssetIds(new Set(assets.map((a) => a.id)));
    }
  };

  // Open Bulk Modal with current values
  const handleOpenBulkModal = (initialScope: "all" | "missing" | "selected" = "all") => {
    setBulkScope(initialScope);
    setBulkTargetKeyword(targetKeyword);
    setBulkKeywordCount(keywordCount);
    setBulkPlatform(platform);
    setBulkLanguage(language);
    setBulkOverwrite(initialScope !== "missing");
    setIsBulkModalOpen(true);
  };

  // Stop Bulk Generation
  const handleStopBulkGeneration = () => {
    if (bulkAbortRef.current) {
      bulkAbortRef.current.abort();
      onNotify("Bulk Stopping", "Cancelling remaining bulk queue...", "warning");
    }
  };

  // Start Bulk Execution
  const handleStartBulkExecution = async () => {
    let targetList: AssetItem[] = [];
    if (bulkScope === "selected") {
      targetList = assets.filter((a) => selectedAssetIds.has(a.id));
      if (targetList.length === 0) {
        onNotify("No Images Selected", "Please select at least one image to process", "warning");
        return;
      }
    } else if (bulkScope === "missing") {
      targetList = assets.filter(
        (a) => !a.metadata || !a.metadata.keywords || a.metadata.keywords.length === 0
      );
      if (targetList.length === 0) {
        onNotify("All Images Completed", "All images already have metadata. Choose 'All Images' to overwrite.", "info");
        return;
      }
    } else {
      targetList = [...assets];
    }

    if (!bulkOverwrite && bulkScope === "all") {
      targetList = targetList.filter(
        (a) => !a.metadata || !a.metadata.keywords || a.metadata.keywords.length === 0
      );
      if (targetList.length === 0) {
        onNotify("Nothing to Generate", "All images already have metadata. Enable 'Overwrite existing metadata' to regenerate.", "info");
        return;
      }
    }

    setIsBulkModalOpen(false);

    // If user chose Background Queue Engine
    if (bulkExecutionMode === "queue" && onStartBulkQueue) {
      const overrides: BulkOverrides = {
        targetKeyword: bulkTargetKeyword,
        keywordCount: bulkKeywordCount,
        targetPlatform: bulkPlatform,
        language: bulkLanguage,
        overwriteExisting: bulkOverwrite,
      };
      onStartBulkQueue(targetList.map((a) => a.id), "metadata_only", overrides);
      onNavigate?.("bulk");
      onNotify(
        "Bulk Queue Started",
        `Enqueued ${targetList.length} images using SEO theme "${bulkTargetKeyword || 'auto'}" and ${bulkKeywordCount} keywords`,
        "info"
      );
      return;
    }

    // Direct in-Studio execution with live feedback and instant local updates
    const abortController = new AbortController();
    bulkAbortRef.current = abortController;
    setIsBulkRunning(true);
    setBulkProgress({
      current: 0,
      total: targetList.length,
      currentAssetId: "",
      currentFilename: "",
    });

    onNotify(
      "Bulk Metadata Started",
      `Generating metadata for ${targetList.length} images (${bulkKeywordCount} keywords each)...`,
      "info"
    );

    let completedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < targetList.length; i++) {
      if (abortController.signal.aborted) {
        break;
      }

      const item = targetList[i];
      setBulkProgress({
        current: i + 1,
        total: targetList.length,
        currentAssetId: item.id,
        currentFilename: item.filename,
      });

      try {
        const base64 = item.originalBlob
          ? await blobToBase64(item.originalBlob)
          : item.thumbnailUrl;

        const res = await generateStockMetadata({
          imageBase64: base64,
          mimeType: item.fileType || "image/jpeg",
          assetId: item.id,
          filename: item.filename,
          targetPlatform: bulkPlatform,
          targetKeyword: bulkTargetKeyword || item.metadata?.targetKeyword || "",
          keywordCount: bulkKeywordCount,
          language: bulkLanguage,
          model: settings.metadataModel,
          customApiKey: settings.customApiKey,
          signal: abortController.signal,
        });

        if (res.success && res.metadata) {
          const updatedItem: AssetItem = {
            ...item,
            status: "COMPLETED",
            metadata: {
              ...res.metadata,
              targetKeyword: bulkTargetKeyword || item.metadata?.targetKeyword || "",
            },
          };

          onAssetUpdated(updatedItem);
          await saveAssetToDB(updatedItem);
          completedCount++;

          // If the currently viewed asset is this item, refresh the form fields on screen
          if (currentAsset && currentAsset.id === item.id) {
            setTitle(res.metadata.title);
            setDescription(res.metadata.description);
            setKeywords(res.metadata.keywords);
            setCategory(res.metadata.category || category);
            setContentType(res.metadata.contentType || contentType);
            setOrientation(res.metadata.orientation || orientation);
            setCommercialEditorial(res.metadata.commercialEditorial || commercialEditorial);
            setQualityNotes(res.metadata.qualityNotes || "");
            setTargetKeyword(bulkTargetKeyword || res.metadata.targetKeyword || "");
          }
        } else {
          failedCount++;
        }
      } catch (err: any) {
        if (abortController.signal.aborted) break;
        console.error(`Failed to generate metadata for ${item.filename}:`, err);
        failedCount++;
      }
    }

    setIsBulkRunning(false);
    bulkAbortRef.current = null;

    if (abortController.signal.aborted) {
      onNotify("Bulk Generation Stopped", `Stopped after generating ${completedCount} images`, "warning");
    } else {
      onNotify(
        "Bulk Generation Complete",
        `Finished metadata for ${completedCount} images${failedCount > 0 ? ` (${failedCount} failed)` : ""}`,
        completedCount > 0 ? "success" : "error"
      );
    }
  };

  if (!currentAsset) {
    return (
      <div className="flex flex-col items-center justify-center h-96 p-8 rounded-2xl bg-[#151518] border border-white/7 text-center">
        <FileText className="w-12 h-12 text-[#FF8A00] mb-3" />
        <h3 className="text-base font-semibold text-white mb-1">No Image Selected</h3>
        <p className="text-xs text-[#B8B8BE] max-w-sm">
          Please upload or select an image from the Dashboard to use Metadata Studio.
        </p>
      </div>
    );
  }

  const risk = currentAsset.metadata?.qualityAssessment;
  const missingMetadataCount = assets.filter(
    (a) => !a.metadata || !a.metadata.keywords || a.metadata.keywords.length === 0
  ).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Top Workspace Image Selector Strip */}
      {assets.length > 1 && (
        <div className="p-3.5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#FF8A00]" />
              <span className="font-semibold text-white">Project Images ({assets.length})</span>
              <span className="text-[#74747D]">
                • {assets.length - missingMetadataCount}/{assets.length} generated
              </span>
              {selectedAssetIds.size > 0 && (
                <span className="text-sky-400 font-semibold">
                  • {selectedAssetIds.size} selected
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="text-[11px] text-[#B8B8BE] hover:text-white flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-all"
              >
                {selectedAssetIds.size === assets.length ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5 text-[#FF8A00]" />
                    <span>Deselect All</span>
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Select All</span>
                  </>
                )}
              </button>

              {missingMetadataCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleOpenBulkModal("missing")}
                  disabled={isBulkRunning}
                  className="text-[11px] text-amber-300 hover:text-white flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-all disabled:opacity-50"
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Generate Missing ({missingMetadataCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleOpenBulkModal(selectedAssetIds.size > 0 ? "selected" : "all")}
                disabled={isBulkRunning}
                className="text-[11px] font-semibold text-white flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] shadow-[0_0_12px_rgba(255,106,0,0.25)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Bulk Generate {selectedAssetIds.size > 0 ? `(${selectedAssetIds.size} Selected)` : `All (${assets.length})`}
                </span>
              </button>

              {/* Sequential Rename Button */}
              <button
                type="button"
                onClick={() => setIsRenameModalOpen(true)}
                className="text-[11px] font-semibold text-cyan-300 hover:text-white flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 transition-all active:scale-95 shadow-sm"
                title="Buka alat penamaan berurutan (misal: battery_passport_01.svg, battery_passport_02.svg, dst)"
              >
                <Hash className="w-3.5 h-3.5 text-cyan-400" />
                <span>Rename Berurutan</span>
              </button>

              {/* Adobe Stock Format Selector and Export */}
              <div className="flex items-center gap-1.5 p-0.5 rounded-xl bg-[#19191D] border border-rose-500/30">
                <div className="flex items-center rounded-lg bg-black/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => setAdobeTargetExt("svg")}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                      adobeTargetExt === "svg"
                        ? "bg-rose-500 text-white shadow-sm"
                        : "text-rose-300 hover:text-white"
                    }`}
                    title="Generate CSV for .svg uploads (Filename <= 30 chars, Title <= 70 chars)"
                  >
                    SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdobeTargetExt("jpg")}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                      adobeTargetExt === "jpg"
                        ? "bg-rose-500 text-white shadow-sm"
                        : "text-rose-300 hover:text-white"
                    }`}
                    title="Generate CSV for .jpg uploads (Filename <= 30 chars, Title <= 70 chars)"
                  >
                    JPG
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleExportAdobeStockCsv(selectedAssetIds.size > 0 ? "selected" : "all", adobeTargetExt)}
                  className="text-[11px] font-semibold text-rose-300 hover:text-white flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-rose-500/20 transition-all"
                  title={`Export CSV for Adobe Stock (${adobeTargetExt.toUpperCase()})`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-rose-400" />
                  <span>Export Adobe Stock {adobeTargetExt.toUpperCase()} CSV</span>
                </button>
              </div>
            </div>
          </div>

          {/* Warning banner if any titles exceed Adobe Stock 70-character limit */}
          {overLimitTitlesCount > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3 sm:px-4 sm:py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs shadow-sm">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  <strong>{overLimitTitlesCount} dari {assets.length} title</strong> melebihi batas maksimal 70 karakter Adobe Stock.
                </span>
              </div>
              <button
                type="button"
                onClick={handleAutoTrimAllTitles}
                className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold text-center shadow-sm transition-all active:scale-95 shrink-0"
                title="Pangkas rapi semua judul yang > 70 karakter agar pas dengan batas Adobe Stock"
              >
                Pangkas Otomatis ({overLimitTitlesCount} Judul ke ≤70 Chars)
              </button>
            </div>
          )}

          {/* Horizontally scrollable thumbnails */}
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-white/10">
            {assets.map((asset) => {
              const isSelected = selectedAssetIds.has(asset.id);
              const isCurrent = currentAsset?.id === asset.id;
              const hasMeta = Boolean(asset.metadata && asset.metadata.keywords?.length > 0);
              const isProcessingThis =
                isBulkRunning && bulkProgress.currentAssetId === asset.id;

              return (
                <div
                  key={asset.id}
                  onClick={() => onSelectAsset(asset)}
                  className={`group relative shrink-0 w-28 rounded-xl p-2 border transition-all cursor-pointer ${
                    isCurrent
                      ? "bg-[#1f1f25] border-[#FF8A00] ring-1 ring-[#FF8A00]/50"
                      : "bg-[#19191D] border-white/5 hover:border-white/20 hover:bg-[#1c1c20]"
                  }`}
                >
                  {/* Selection Checkbox */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSelectAsset(asset.id);
                    }}
                    className="absolute top-2.5 left-2.5 z-10 p-0.5 rounded bg-black/70 hover:bg-black text-white backdrop-blur-sm"
                    title={isSelected ? "Deselect" : "Select for bulk"}
                  >
                    {isSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[#FF8A00]" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-white/50" />
                    )}
                  </button>

                  <div className="w-full aspect-square rounded-lg bg-black/40 overflow-hidden flex items-center justify-center relative">
                    <img
                      src={asset.thumbnailUrl || asset.originalUrl}
                      alt={asset.filename}
                      className="w-full h-full object-contain"
                    />

                    {isProcessingThis && (
                      <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center gap-1 p-1">
                        <Loader2 className="w-4 h-4 text-[#FF8A00] animate-spin" />
                        <span className="text-[9px] text-[#FF8A00] font-semibold text-center leading-tight">
                          Generating
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="text-[10px] text-white truncate max-w-[65px]" title={asset.filename}>
                      {asset.filename}
                    </span>
                    {hasMeta ? (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-semibold shrink-0">
                        {asset.metadata?.keywords?.length || 0} kw
                      </span>
                    ) : (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-white/5 text-[#74747D] shrink-0">
                        Empty
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Bulk Processing Banner */}
      {isBulkRunning && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-950/60 via-[#19191D] to-orange-950/40 border border-sky-500/30 flex flex-col gap-2.5 shadow-[0_0_20px_rgba(14,165,233,0.15)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Loader2 className="w-5 h-5 text-sky-400 animate-spin shrink-0" />
              <div>
                <h4 className="text-xs font-bold text-white flex items-center gap-2">
                  <span>Generating AI Metadata in Bulk ({bulkProgress.current} of {bulkProgress.total})</span>
                  <span className="text-[11px] font-mono text-sky-300 font-normal">
                    {Math.round((bulkProgress.current / bulkProgress.total) * 100)}%
                  </span>
                </h4>
                <p className="text-[11px] text-[#B8B8BE] truncate max-w-md">
                  Analyzing: <span className="text-white font-medium">{bulkProgress.currentFilename || "Image"}</span> • Target: {bulkKeywordCount} keywords
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStopBulkGeneration}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 hover:text-white text-xs font-semibold border border-red-500/30 transition-all"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>Stop Bulk</span>
            </button>
          </div>

          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-[#FF8A00] transition-all duration-300 rounded-full"
              style={{ width: `${Math.max(5, (bulkProgress.current / bulkProgress.total) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <div className="flex flex-col xl:flex-row gap-6">
        {/* Left Column: Image Preview + Settings & Microstock Assistant */}
        <div className="w-full xl:w-[420px] flex flex-col gap-4 shrink-0">
          {/* Image Preview Card */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7">
            <div className="relative aspect-square w-full rounded-xl bg-[#090909] overflow-hidden flex items-center justify-center border border-white/5">
              <img
                src={currentAsset.thumbnailUrl || currentAsset.originalUrl}
                alt={currentAsset.filename}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-[#B8B8BE]">
              <span className="font-medium text-white truncate max-w-[200px]">
                {currentAsset.filename}
              </span>
              <span>
                {currentAsset.widthOriginal} x {currentAsset.heightOriginal} px
              </span>
            </div>
          </div>

          {/* AI Generation Settings Card */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-white tracking-tight flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-[#FF8A00]" />
                <span>AI Metadata Parameters</span>
              </h3>
              <span className="text-[10px] text-[#74747D]">Stock Strategy</span>
            </div>

            {/* Target Stock Platform */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-white flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Target Stock Platform</span>
              </label>
              <select
                value={platform}
                onChange={(e) => {
                  const val = e.target.value as TargetPlatform;
                  setPlatform(val);
                  setBulkPlatform(val);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs focus:border-[#FF6A00] outline-none"
              >
                <option value="universal">Universal (All Agencies)</option>
                <option value="adobe_stock">Adobe Stock</option>
                <option value="shutterstock">Shutterstock</option>
                <option value="freepik">Freepik</option>
                <option value="vecteezy">Vecteezy</option>
              </select>
            </div>

            {/* Target SEO Keyword / Theme */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-white flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Target SEO Keyword / Theme</span>
              </label>
              <input
                type="text"
                value={targetKeyword}
                onChange={(e) => handleTargetKeywordChange(e.target.value)}
                placeholder="e.g. Ramadan background, business office, food flatlay"
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs placeholder-[#74747D] focus:border-[#FF6A00] outline-none"
              />
              <p className="text-[10px] text-[#74747D]">
                Forces primary microstock ranking around this SEO topic.
              </p>
            </div>

            {/* Keyword Count Preset */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-white">Keyword Count</label>
                <span className="text-xs font-mono font-bold text-[#FF8A00]">{keywordCount} keywords</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[15, 25, 30, 40, 50].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => handleKeywordCountChange(count)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-all ${
                      keywordCount === count
                        ? "bg-[#FF6A00] border-[#FF6A00] text-white shadow-[0_0_10px_rgba(255,106,0,0.3)]"
                        : "bg-[#19191D] border-white/5 text-[#B8B8BE] hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            {/* Language */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-white">Language</label>
              <select
                value={language}
                onChange={(e) => {
                  const val = e.target.value as MetadataLanguage;
                  setLanguage(val);
                  setBulkLanguage(val);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs focus:border-[#FF6A00] outline-none"
              >
                <option value="en">English (Global Standard)</option>
                <option value="id">Indonesian</option>
                <option value="auto">Automatic Detection</option>
              </select>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => handleGenerateMetadata("all")}
                disabled={isGenerating || isBulkRunning}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isGenerating ? "Analyzing Image..." : "Generate AI Metadata (This Image)"}</span>
              </button>

              {assets.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleOpenBulkModal("all")}
                  disabled={isBulkRunning}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 hover:text-white font-semibold text-xs border border-sky-500/30 transition-all shadow-sm active:scale-95 disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  <span>Bulk Generate All ({assets.length} Images)</span>
                </button>
              )}
            </div>
          </div>

          {/* Microstock Quality Assistant Risk Assessment */}
          {risk && (
            <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-white tracking-tight flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Microstock Quality Assistant</span>
                </h4>
                <span className="text-[10px] text-[#74747D]">Agency Risk</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="flex justify-between p-2 rounded-lg bg-[#19191D] border border-white/5">
                  <span className="text-[#B8B8BE]">Focus / Blur:</span>
                  <span className={risk.focusBlurRisk === "LOW" ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                    {risk.focusBlurRisk}
                  </span>
                </div>
                <div className="flex justify-between p-2 rounded-lg bg-[#19191D] border border-white/5">
                  <span className="text-[#B8B8BE]">Noise:</span>
                  <span className={risk.noiseRisk === "LOW" ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                    {risk.noiseRisk}
                  </span>
                </div>
                <div className="flex justify-between p-2 rounded-lg bg-[#19191D] border border-white/5">
                  <span className="text-[#B8B8BE]">Compression:</span>
                  <span className={risk.compressionArtifactRisk === "LOW" ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                    {risk.compressionArtifactRisk}
                  </span>
                </div>
                <div className="flex justify-between p-2 rounded-lg bg-[#19191D] border border-white/5">
                  <span className="text-[#B8B8BE]">Upscale Artifact:</span>
                  <span className={risk.upscalingArtifactRisk === "LOW" ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                    {risk.upscalingArtifactRisk}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Metadata Editor Form */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#FF8A00]" />
                <span>Metadata Studio Editor</span>
              </h2>
              <p className="text-xs text-[#74747D]">
                Edit, refine, and save title, description, and keyword chips.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleExportAdobeStockCsv("all", adobeTargetExt)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#19191D] hover:bg-rose-500/10 text-rose-300 hover:text-white text-xs font-semibold border border-rose-500/30 hover:border-rose-500/50 transition-all shadow-sm"
                title={`Export CSV formatted strictly for Adobe Stock (${adobeTargetExt.toUpperCase()})`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-rose-400" />
                <span>Export Adobe Stock {adobeTargetExt.toUpperCase()} CSV</span>
              </button>

              <button
                type="button"
                onClick={handleSaveCurrent}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 whitespace-nowrap shrink-0 transition-all"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Metadata</span>
              </button>
            </div>
          </div>

          {/* Filename Field (Manual & Quick Sequential) */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-white">Filename (Nama File)</label>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[#B8B8BE]">
                  Maks. 30 Karakter (Adobe Stock)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsRenameModalOpen(true)}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline flex items-center gap-1 font-medium transition-colors"
                title="Buka alat penamaan massal berurutan (contoh: battery_passport_01.svg s/d 20.svg)"
              >
                <Hash className="w-3 h-3" />
                <span>Rename Massal Berurutan</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                placeholder="Contoh: battery_passport_01.svg"
                className={`flex-1 px-3.5 py-2.5 rounded-xl bg-[#19191D] border text-xs font-mono outline-none transition-colors ${
                  filename.length > 30
                    ? "border-amber-500/70 text-amber-200 focus:border-amber-500"
                    : "border-white/10 text-white focus:border-cyan-500"
                }`}
              />
              {filename !== currentAsset?.filename && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!currentAsset) return;
                    const cleanName = filename.trim() || currentAsset.filename;
                    const updatedAsset: AssetItem = {
                      ...currentAsset,
                      filename: cleanName,
                      metadata: currentAsset.metadata
                        ? { ...currentAsset.metadata, filename: cleanName }
                        : undefined,
                    };
                    onAssetUpdated(updatedAsset);
                    await saveAssetToDB(updatedAsset);
                    onNotify("Nama File Disimpan", `Nama file diperbarui menjadi "${cleanName}"`, "success");
                  }}
                  className="px-3 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs transition-colors shrink-0 shadow-sm"
                >
                  Update Nama
                </button>
              )}
            </div>
            <div className="flex justify-between items-center text-[10px]">
              <span className="text-[#74747D]">
                Nama file ini akan digunakan persis saat ekspor CSV Adobe Stock agar cocok dengan file luar Anda.
              </span>
              <span
                className={
                  filename.length > 30
                    ? "text-amber-400 font-bold"
                    : filename.length > 25
                    ? "text-yellow-400"
                    : "text-[#74747D]"
                }
              >
                {filename.length}/30 chars {filename.length > 30 && "⚠️ Melebihi 30 karakter"}
              </span>
            </div>
          </div>

          {/* Title Field */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-white">Title (SEO Aware)</label>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[#B8B8BE]">
                  Maks. 70 Karakter (Adobe Stock)
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleGenerateMetadata("title")}
                disabled={isGenerating || isBulkRunning}
                className="text-[11px] text-[#FF8A00] hover:underline flex items-center gap-1 disabled:opacity-50"
              >
                <RotateCw className="w-3 h-3" />
                <span>Regenerate Title</span>
              </button>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Modern business team discussing financial charts in contemporary conference room"
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#19191D] border text-xs outline-none transition-colors ${
                title.length > 70
                  ? "border-amber-500/70 text-amber-200 focus:border-amber-500"
                  : "border-white/10 text-white focus:border-[#FF6A00]"
              }`}
            />
            <div className="flex justify-between items-center text-[10px]">
              <div className="flex items-center gap-2">
                <span className="text-[#74747D]">
                  Rekomendasi: 5–10 kata, natural dan deskriptif
                </span>
                {title.length > 70 && (
                  <button
                    type="button"
                    onClick={() => setTitle(formatAdobeStockTitle(title, 70))}
                    className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold border border-amber-500/40 transition-colors"
                    title="Pangkas rapi teks judul ini ke batas maksimal 70 karakter"
                  >
                    Pangkas ke ≤70 Karakter
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={
                    title.length > 70
                      ? "text-amber-400 font-bold"
                      : title.length > 60
                      ? "text-yellow-400"
                      : "text-[#74747D]"
                  }
                >
                  {title.length}/70 chars {title.length > 70 && "⚠️ Melebihi batas"}
                </span>
                <span className="text-[#74747D]">
                  ({title.split(/\s+/).filter(Boolean).length} words)
                </span>
              </div>
            </div>
          </div>

          {/* Description Field */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-white">Description</label>
              <button
                type="button"
                onClick={() => handleGenerateMetadata("description")}
                disabled={isGenerating || isBulkRunning}
                className="text-[11px] text-[#FF8A00] hover:underline flex items-center gap-1 disabled:opacity-50"
              >
                <RotateCw className="w-3 h-3" />
                <span>Regenerate Description</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed stock description explaining subject, setting, lighting, and concept..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs focus:border-[#FF6A00] outline-none resize-y"
            />
          </div>

          {/* Microstock Classifications */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#151518] border border-white/7 space-y-1">
              <label className="text-[11px] text-[#74747D]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#19191D] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-[#FF6A00]"
              >
                <option value="Business">Business</option>
                <option value="Technology">Technology</option>
                <option value="Nature">Nature</option>
                <option value="People">People</option>
                <option value="Food & Drink">Food & Drink</option>
                <option value="Architecture">Architecture</option>
                <option value="Abstract">Abstract</option>
                <option value="Holidays">Holidays</option>
              </select>
            </div>

            <div className="p-3 rounded-xl bg-[#151518] border border-white/7 space-y-1">
              <label className="text-[11px] text-[#74747D]">Content Type</label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as any)}
                className="w-full bg-[#19191D] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-[#FF6A00]"
              >
                <option value="Photo">Photo</option>
                <option value="Illustration">Illustration</option>
                <option value="Vector">Vector</option>
                <option value="3D Render">3D Render</option>
              </select>
            </div>

            <div className="p-3 rounded-xl bg-[#151518] border border-white/7 space-y-1">
              <label className="text-[11px] text-[#74747D]">Orientation</label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as any)}
                className="w-full bg-[#19191D] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-[#FF6A00]"
              >
                <option value="Horizontal">Horizontal</option>
                <option value="Vertical">Vertical</option>
                <option value="Square">Square</option>
                <option value="Panoramic">Panoramic</option>
              </select>
            </div>

            <div className="p-3 rounded-xl bg-[#151518] border border-white/7 space-y-1">
              <label className="text-[11px] text-[#74747D]">Usage License</label>
              <select
                value={commercialEditorial}
                onChange={(e) => setCommercialEditorial(e.target.value as any)}
                className="w-full bg-[#19191D] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-[#FF6A00]"
              >
                <option value="Commercial">Commercial</option>
                <option value="Editorial">Editorial</option>
              </select>
            </div>
          </div>

          {/* Keyword Chips Editor */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-white">Keywords</label>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#FF6A00]/10 border border-[#FF6A00]/25 text-[#FF8A00] font-semibold">
                  {keywords.length} keywords
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateMetadata("keywords")}
                  disabled={isGenerating || isBulkRunning}
                  className="text-[11px] text-[#FF8A00] hover:underline flex items-center gap-1 disabled:opacity-50"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Regenerate Keywords</span>
                </button>
              </div>
            </div>

            {/* Add Keyword input */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newKeywordInput}
                onChange={(e) => setNewKeywordInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddKeyword()}
                placeholder="Type keyword and press Enter or click Add..."
                className="flex-1 px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs placeholder-[#74747D] focus:border-[#FF6A00] outline-none"
              />
              <button
                type="button"
                onClick={handleAddKeyword}
                className="px-3.5 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-medium flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Add</span>
              </button>
            </div>

            <div className="text-[11px] text-[#74747D]">
              Top 10 keywords are marked as <span className="text-[#FF8A00] font-bold">Primary</span> for microstock SEO rank. Reorder using arrows.
            </div>

            {/* Chips List */}
            <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto p-2 rounded-xl bg-[#111114] border border-white/5">
              {keywords.map((kw, idx) => {
                const isPrimary = idx < 10;

                return (
                  <div
                    key={`${kw}-${idx}`}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                      isPrimary
                        ? "bg-[#FF6A00]/15 border-[#FF6A00]/40 text-white"
                        : "bg-[#19191D] border-white/10 text-[#B8B8BE]"
                    }`}
                  >
                    {isPrimary && (
                      <span className="text-[#FF8A00] text-[10px] font-bold">#{idx + 1}</span>
                    )}
                    <span>{kw}</span>

                    <div className="flex items-center gap-0.5 ml-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMoveKeyword(idx, -1)}
                          className="text-[#74747D] hover:text-white text-[10px] px-0.5"
                          title="Move left"
                        >
                          ‹
                        </button>
                      )}
                      {idx < keywords.length - 1 && (
                        <button
                          type="button"
                          onClick={() => handleMoveKeyword(idx, 1)}
                          className="text-[#74747D] hover:text-white text-[10px] px-0.5"
                          title="Move right"
                        >
                          ›
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveKeyword(idx)}
                        className="text-[#74747D] hover:text-rose-400 ml-0.5"
                        title="Remove keyword"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {keywords.length === 0 && (
                <div className="py-6 text-center w-full text-xs text-[#74747D]">
                  No keywords generated yet. Click "Generate AI Metadata" or add keywords manually.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bulk AI Metadata Generator Modal */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#151518] border border-white/10 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#FF6A00]/15 flex items-center justify-center text-[#FF8A00]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Bulk AI Metadata Generator</h3>
                  <p className="text-[11px] text-[#74747D]">
                    Configure batch SEO keywords, count, and platform for all images
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1 rounded-lg text-[#74747D] hover:text-white hover:bg-white/5 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-3.5 text-xs">
              {/* Target SEO Keyword / Theme */}
              <div className="space-y-1">
                <label className="font-semibold text-white flex items-center justify-between">
                  <span>Target SEO Keyword / Theme (Optional)</span>
                  <span className="text-[10px] text-[#74747D]">Applied across batch</span>
                </label>
                <input
                  type="text"
                  value={bulkTargetKeyword}
                  onChange={(e) => setBulkTargetKeyword(e.target.value)}
                  placeholder="e.g. Ramadan background, business strategy, healthy organic food"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#19191D] border border-white/10 text-white placeholder-[#74747D] focus:border-[#FF6A00] outline-none"
                />
                <p className="text-[10px] text-[#74747D]">
                  Leave empty to let AI auto-detect individual subject context for each image.
                </p>
              </div>

              {/* Keyword Count */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-white">Keyword Count per Image</label>
                  <span className="font-mono font-bold text-[#FF8A00]">{bulkKeywordCount} keywords</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[15, 25, 30, 40, 50].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setBulkKeywordCount(cnt)}
                      className={`py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        bulkKeywordCount === cnt
                          ? "bg-[#FF6A00] border-[#FF6A00] text-white shadow-[0_0_10px_rgba(255,106,0,0.3)]"
                          : "bg-[#19191D] border-white/5 text-[#B8B8BE] hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Platform & Language Row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-white">Target Platform</label>
                  <select
                    value={bulkPlatform}
                    onChange={(e) => setBulkPlatform(e.target.value as TargetPlatform)}
                    className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white outline-none focus:border-[#FF6A00]"
                  >
                    <option value="universal">Universal</option>
                    <option value="adobe_stock">Adobe Stock</option>
                    <option value="shutterstock">Shutterstock</option>
                    <option value="freepik">Freepik</option>
                    <option value="vecteezy">Vecteezy</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-white">Language</label>
                  <select
                    value={bulkLanguage}
                    onChange={(e) => setBulkLanguage(e.target.value as MetadataLanguage)}
                    className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white outline-none focus:border-[#FF6A00]"
                  >
                    <option value="en">English (Global)</option>
                    <option value="id">Indonesian</option>
                    <option value="auto">Auto Detect</option>
                  </select>
                </div>
              </div>

              {/* Scope Selection */}
              <div className="space-y-1.5">
                <label className="font-semibold text-white">Target Images</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkScope("all")}
                    className={`py-2 px-2.5 rounded-xl text-center border text-xs transition-all ${
                      bulkScope === "all"
                        ? "bg-[#FF6A00]/15 border-[#FF6A00] text-white font-semibold"
                        : "bg-[#19191D] border-white/5 text-[#B8B8BE] hover:bg-white/5"
                    }`}
                  >
                    All Images ({assets.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setBulkScope("missing")}
                    className={`py-2 px-2.5 rounded-xl text-center border text-xs transition-all ${
                      bulkScope === "missing"
                        ? "bg-[#FF6A00]/15 border-[#FF6A00] text-white font-semibold"
                        : "bg-[#19191D] border-white/5 text-[#B8B8BE] hover:bg-white/5"
                    }`}
                  >
                    Without Meta ({missingMetadataCount})
                  </button>

                  <button
                    type="button"
                    onClick={() => setBulkScope("selected")}
                    disabled={selectedAssetIds.size === 0}
                    className={`py-2 px-2.5 rounded-xl text-center border text-xs transition-all disabled:opacity-40 ${
                      bulkScope === "selected"
                        ? "bg-[#FF6A00]/15 border-[#FF6A00] text-white font-semibold"
                        : "bg-[#19191D] border-white/5 text-[#B8B8BE] hover:bg-white/5"
                    }`}
                  >
                    Selected ({selectedAssetIds.size})
                  </button>
                </div>
              </div>

              {/* Overwrite Checkbox */}
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#19191D] border border-white/5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkOverwrite}
                  onChange={(e) => setBulkOverwrite(e.target.checked)}
                  className="rounded text-[#FF6A00] focus:ring-0"
                />
                <span className="text-white text-[11px]">
                  Regenerate and overwrite existing metadata
                </span>
              </label>

              {/* Execution Mode */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#19191D] border border-white/5">
                <span className="text-[11px] text-white">Execution Mode:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkExecutionMode("studio")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                      bulkExecutionMode === "studio"
                        ? "bg-[#FF6A00] text-white"
                        : "text-[#74747D] hover:text-white"
                    }`}
                  >
                    Studio Live
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkExecutionMode("queue")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                      bulkExecutionMode === "queue"
                        ? "bg-[#FF6A00] text-white"
                        : "text-[#74747D] hover:text-white"
                    }`}
                  >
                    Background Queue
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[#B8B8BE] hover:text-white hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleStartBulkExecution}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Start Bulk Generation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sequential Rename Modal */}
      <SequentialRenameModal
        isOpen={isRenameModalOpen}
        onClose={() => setIsRenameModalOpen(false)}
        assets={assets}
        selectedIds={selectedAssetIds}
        onApplyRename={handleBatchRename}
        onNotify={onNotify}
      />
    </div>
  );
};
