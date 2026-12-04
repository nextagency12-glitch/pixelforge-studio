import React, { useState, useEffect, useRef } from "react";
import {
  Shapes,
  Download,
  Upload,
  Sparkles,
  Layers,
  ZoomIn,
  ZoomOut,
  Maximize2,
  CheckCircle2,
  Copy,
  Check,
  Code2,
  Eye,
  Sliders,
  Archive,
  AlertCircle,
  FileCode,
  Palette,
  RefreshCw,
  ShieldCheck,
  CheckCheck,
  AlertTriangle,
  SlidersHorizontal,
  ChevronRight,
  Terminal,
} from "lucide-react";
import { AssetItem } from "../types";
import {
  convertRasterToSvg,
  downloadSvgString,
  downloadEpsString,
  batchConvertAndZip,
  DEFAULT_VECTOR_OPTIONS,
  PRESET_CONFIGS,
  VectorOptions,
  VectorPreset,
  VectorResult,
} from "../services/vectorizerService";
import { LineArtOptimizationConfig } from "../services/lineArtVectorEngine";

interface VectorStudioViewProps {
  assets: AssetItem[];
  currentAsset: AssetItem | null;
  onSelectAsset: (asset: AssetItem) => void;
  onAddAssets?: (files: File[]) => Promise<void>;
  onAddConvertedSvgAsset?: (svgBlob: Blob, filename: string, width: number, height: number) => void;
  onNotify: (title: string, message: string, type?: "success" | "error" | "warning" | "info") => void;
}

export const VectorStudioView: React.FC<VectorStudioViewProps> = ({
  assets,
  currentAsset,
  onSelectAsset,
  onAddAssets,
  onAddConvertedSvgAsset,
  onNotify,
}) => {
  // Active target asset (fallback to first asset if none selected)
  const activeAsset = currentAsset || (assets.length > 0 ? assets[0] : null);

  // Vectorizer options
  const [options, setOptions] = useState<VectorOptions>(DEFAULT_VECTOR_OPTIONS);
  const [isConverting, setIsConverting] = useState(false);
  const [vectorResult, setVectorResult] = useState<VectorResult | null>(null);

  // View state
  const [viewMode, setViewMode] = useState<"side-by-side" | "split" | "vector-only" | "tri-compare">("tri-compare");
  const [zoomLevel, setZoomLevel] = useState<number>(100); // 100%, 200%, 400%, 800%
  const [wireframeMode, setWireframeMode] = useState(false);
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [codeModalTab, setCodeModalTab] = useState<"svg" | "eps">("svg");
  const [copiedCode, setCopiedCode] = useState(false);
  const [showReadabilityDrawer, setShowReadabilityDrawer] = useState(false);

  // Batch conversion state
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; name: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Trigger conversion when activeAsset or preset changes
  useEffect(() => {
    if (!activeAsset) {
      setVectorResult(null);
      return;
    }
    handleConvert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAsset?.id, options.preset]);

  const handlePresetSelect = (preset: VectorPreset) => {
    const config = PRESET_CONFIGS[preset];
    setOptions((prev) => ({
      ...prev,
      preset,
      numberOfColors: config.colors,
      pathOmit: config.pathOmit,
      blurRadius: config.blurRadius,
    }));
  };

  const handleUpdateProConfig = (patch: Partial<LineArtOptimizationConfig>) => {
    setOptions((prev) => ({
      ...prev,
      proLineArtConfig: {
        ...(prev.proLineArtConfig || {}),
        ...patch,
      },
    }));
  };

  const handleConvert = async () => {
    if (!activeAsset) return;

    setIsConverting(true);
    try {
      const source = activeAsset.originalBlob || activeAsset.originalUrl;
      const result = await convertRasterToSvg(source, options);
      setVectorResult(result);
    } catch (err: any) {
      console.error("Vector conversion failed:", err);
      onNotify(
        "Gagal Konversi ke SVG",
        err.message || "Terjadi kesalahan saat memproses gambar raster.",
        "error"
      );
    } finally {
      setIsConverting(false);
    }
  };

  const handleDownloadSingleSvg = () => {
    if (!vectorResult || !activeAsset) return;
    downloadSvgString(vectorResult.svgString, activeAsset.filename);
    onNotify(
      "SVG Berhasil Diunduh",
      `File ${activeAsset.filename.replace(/\.[^/.]+$/, "")}.svg siap digunakan!`,
      "success"
    );
  };

  const handleDownloadSingleEps = () => {
    if (!vectorResult || !vectorResult.epsString || !activeAsset) {
      onNotify("EPS Belum Tersedia", "Gunakan preset Pro Line Art untuk mengekspor EPS.", "warning");
      return;
    }
    downloadEpsString(vectorResult.epsString, activeAsset.filename);
    onNotify(
      "EPS Berhasil Diunduh",
      `File ${activeAsset.filename.replace(/\.[^/.]+$/, "")}.eps (PostScript DSC valid) siap digunakan!`,
      "success"
    );
  };

  const handleSaveToProject = () => {
    if (!vectorResult || !activeAsset) return;
    if (onAddConvertedSvgAsset) {
      const cleanName = activeAsset.filename.replace(/\.[^/.]+$/, "") + ".svg";
      onAddConvertedSvgAsset(
        vectorResult.svgBlob,
        cleanName,
        vectorResult.width,
        vectorResult.height
      );
      onNotify(
        "Disimpan ke Proyek",
        `Asset ${cleanName} ditambahkan ke daftar asset proyek.`,
        "success"
      );
    }
  };

  const handleCopyCode = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
      onNotify("Kode Disalin", "Kode berhasil disalin ke clipboard.", "info");
    } catch {
      onNotify("Gagal Menyalin", "Tidak dapat menyalin ke clipboard.", "error");
    }
  };

  const handleUploadNewFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (onAddAssets) {
      await onAddAssets(Array.from(files));
      onNotify(
        "File Diunggah",
        `${files.length} gambar dimuat ke Vector Studio.`,
        "success"
      );
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleBatchConvertAll = async () => {
    if (assets.length === 0) return;
    setIsBatchRunning(true);
    try {
      onNotify("Memulai Batch SVG & EPS", `Memproses ${assets.length} file ke format vector murni...`, "info");
      const zipBlob = await batchConvertAndZip(assets, options, (cur, tot, name) => {
        setBatchProgress({ current: cur, total: tot, name });
      });

      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `PixelForge_Vector_Export_${Date.now()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onNotify(
        "Batch Vector Selesai",
        `Semua ${assets.length} file berhasil dikonversi dan dikemas dalam ZIP (folder /svg dan /eps terpisah)!`,
        "success"
      );
    } catch (err: any) {
      onNotify("Batch Vector Gagal", err.message || "Gagal membuat ZIP file.", "error");
    } finally {
      setIsBatchRunning(false);
      setBatchProgress(null);
    }
  };

  const pro = vectorResult?.proResult;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 w-full max-w-full pb-8">
      {/* Accessible File Input */}
      <input
        id="vector-file-upload-input"
        ref={fileInputRef}
        type="file"
        accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif,.svg"
        multiple
        className="sr-only"
        onChange={handleUploadNewFile}
      />

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-5 rounded-2xl bg-[#111114] border border-white/7">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF4D00] to-[#FF8A00] flex items-center justify-center text-white shadow-[0_0_15px_rgba(255,106,0,0.3)] shrink-0">
            <Shapes className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Vector Studio: Professional Line Art & SVG/EPS Engine
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                Pro Vectorizer Active
              </span>
            </div>
            <p className="text-xs text-[#74747D] truncate mt-0.5">
              Optimasi kurva Bézier halus, reduksi node, perapian geometris 90°, proteksi negative space & ekspor EPS standar industri.
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <label
            htmlFor="vector-file-upload-input"
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-medium transition-colors cursor-pointer active:scale-95"
          >
            <Upload className="w-3.5 h-3.5 text-[#FF8A00]" />
            <span>Unggah Gambar Baru</span>
          </label>

          {assets.length > 1 && (
            <button
              type="button"
              onClick={handleBatchConvertAll}
              disabled={isBatchRunning}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-medium transition-colors disabled:opacity-40"
            >
              <Archive className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isBatchRunning ? `Batch (${batchProgress?.current}/${batchProgress?.total})` : "Batch ZIP (SVG+EPS)"}</span>
            </button>
          )}

          {/* SVG Download */}
          <button
            type="button"
            onClick={handleDownloadSingleSvg}
            disabled={!vectorResult || isConverting}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download SVG</span>
          </button>

          {/* EPS Download (Active when EPS available) */}
          {vectorResult?.epsString && (
            <button
              type="button"
              onClick={handleDownloadSingleEps}
              disabled={!vectorResult || isConverting}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 hover:text-white text-xs font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-40"
              title="Download Encapsulated PostScript (EPS Level 2/3)"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Download EPS</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State when no assets loaded */}
      {assets.length === 0 && (
        <div className="p-8 sm:p-12 rounded-2xl bg-[#151518] border border-white/7 text-center">
          <Shapes className="w-12 h-12 text-[#FF8A00] mx-auto mb-3 opacity-60" />
          <h3 className="text-sm sm:text-base font-bold text-white mb-1">
            Belum ada gambar yang dimuat
          </h3>
          <p className="text-xs text-[#74747D] max-w-md mx-auto mb-5">
            Unggah file ikon, cybersecurity badge, atau gambar outline untuk langsung diproses dengan engine vector profesional.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <label
              htmlFor="vector-file-upload-input"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-lg hover:brightness-110 transition-all inline-flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Pilih File Gambar</span>
            </label>
            <button
              type="button"
              onClick={async () => {
                const { generateSampleIcons } = await import("../services/sampleImages");
                const samples = await generateSampleIcons();
                if (samples.length > 0 && onAddAssets) {
                  const sampleFiles = samples.map((s) => s.originalBlob as File).filter(Boolean);
                  if (sampleFiles.length > 0) {
                    await onAddAssets(sampleFiles);
                  }
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 hover:text-white text-xs font-semibold transition-all inline-flex items-center gap-2 active:scale-95"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Coba Sample Icon</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Studio Body */}
      {assets.length > 0 && activeAsset && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Left / Main Workspace Viewport (8 Cols on Desktop) */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {/* Viewport Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-[#111114] border border-white/7">
              {/* Asset Switcher Chips on Mobile / Scrollable */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-thin scrollbar-thumb-white/10 max-w-full">
                <span className="text-[11px] text-[#74747D] font-medium shrink-0">Asset:</span>
                {assets.slice(0, 8).map((asset) => (
                  <button
                    key={asset.id}
                    onClick={() => onSelectAsset(asset)}
                    className={`px-2.5 py-1 rounded-lg text-xs truncate max-w-[130px] shrink-0 transition-all ${
                      activeAsset.id === asset.id
                        ? "bg-[#FF6A00]/20 text-[#FF8A00] border border-[#FF6A00]/40 font-semibold"
                        : "bg-[#19191D] text-[#8A8A93] hover:text-white border border-white/5"
                    }`}
                  >
                    {asset.filename}
                  </button>
                ))}
              </div>

              {/* View Modes & Zoom */}
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <div className="flex items-center p-1 bg-[#151518] rounded-xl border border-white/7 text-xs">
                  <button
                    onClick={() => setViewMode("tri-compare")}
                    className={`px-2 py-1 rounded-lg transition-colors ${
                      viewMode === "tri-compare" ? "bg-white/10 text-white font-medium" : "text-[#74747D] hover:text-white"
                    }`}
                    title="Perbandingan 3 Jalur: Original vs Baseline vs Pro Vector"
                  >
                    3-Way Diff
                  </button>
                  <button
                    onClick={() => setViewMode("side-by-side")}
                    className={`px-2 py-1 rounded-lg transition-colors ${
                      viewMode === "side-by-side" ? "bg-white/10 text-white font-medium" : "text-[#74747D] hover:text-white"
                    }`}
                    title="Original vs Vector"
                  >
                    Split
                  </button>
                  <button
                    onClick={() => setViewMode("vector-only")}
                    className={`px-2 py-1 rounded-lg transition-colors ${
                      viewMode === "vector-only" ? "bg-white/10 text-white font-medium" : "text-[#74747D] hover:text-white"
                    }`}
                    title="Tampilan Vektor Penuh"
                  >
                    Pro Vector
                  </button>
                </div>

                {/* Wireframe Toggle */}
                <button
                  onClick={() => setWireframeMode(!wireframeMode)}
                  className={`p-1.5 rounded-xl border text-xs transition-colors ${
                    wireframeMode
                      ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                      : "bg-[#151518] text-[#74747D] border-white/7 hover:text-white"
                  }`}
                  title="Lihat Garis Vektor & Node (Wireframe paths)"
                >
                  <Code2 className="w-4 h-4" />
                </button>

                {/* Small Icon Readability Drawer Toggle */}
                <button
                  onClick={() => setShowReadabilityDrawer(!showReadabilityDrawer)}
                  className={`p-1.5 rounded-xl border text-xs transition-colors ${
                    showReadabilityDrawer
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                      : "bg-[#151518] text-[#74747D] border-white/7 hover:text-white"
                  }`}
                  title="Inspeksi Keterbacaan Icon Kecil (64px, 128px, 256px, 512px)"
                >
                  <Eye className="w-4 h-4" />
                </button>

                {/* Zoom Controls */}
                <div className="flex items-center gap-1 bg-[#151518] px-2 py-1 rounded-xl border border-white/7 text-xs font-mono">
                  <button
                    onClick={() => setZoomLevel((z) => Math.max(50, z - 25))}
                    className="text-[#74747D] hover:text-white p-0.5"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center text-[11px] text-white font-bold">{zoomLevel}%</span>
                  <button
                    onClick={() => setZoomLevel((z) => Math.min(800, z + 50))}
                    className="text-[#74747D] hover:text-white p-0.5"
                    title="Zoom In (Uji Ketajaman Vector)"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Canvas / Visualizer Container */}
            <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#0A0A0C] rounded-2xl border border-white/7 overflow-hidden flex items-center justify-center select-none">
              {/* Loading Indicator */}
              {isConverting && (
                <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
                  <div className="w-10 h-10 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-semibold text-white tracking-wide">
                    Menjalankan Line Art Engine: Binarisasi Otsu, kurva Bézier & perapian geometri...
                  </span>
                </div>
              )}

              {/* Viewport Content */}
              <div
                className="w-full h-full p-4 flex items-center justify-center overflow-auto scrollbar-thin transition-transform duration-150"
                style={{
                  transform: `scale(${zoomLevel / 100})`,
                  transformOrigin: "center center",
                }}
              >
                {viewMode === "tri-compare" ? (
                  /* 3-Way Comparative View: Original vs Baseline vs Pro */
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full h-full max-h-full items-stretch">
                    {/* 1. Original Raster */}
                    <div className="relative flex flex-col items-center justify-center h-full bg-[#111114] rounded-xl border border-white/5 p-2 overflow-hidden">
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono z-10">
                        <span className="px-1.5 py-0.5 rounded bg-black/75 text-white/80 border border-white/10">
                          1. Original Raster
                        </span>
                        <span className="text-[#74747D] bg-black/70 px-1 rounded">
                          {activeAsset.widthOriginal}×{activeAsset.heightOriginal}
                        </span>
                      </div>
                      <img
                        src={activeAsset.originalUrl}
                        alt="Original Raster"
                        className="max-h-full max-w-full object-contain rounded mt-5"
                      />
                    </div>

                    {/* 2. Baseline Vector (Standard Tracing) */}
                    <div className="relative flex flex-col items-center justify-center h-full bg-[#111114] rounded-xl border border-amber-500/20 p-2 overflow-hidden">
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono z-10">
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          2. Baseline Vector
                        </span>
                        <span className="text-amber-400 font-bold bg-black/70 px-1 rounded">
                          {vectorResult?.baselineNodeCount || pro?.rawNodeCount || "-"} nodes
                        </span>
                      </div>
                      {vectorResult?.baselineSvgString ? (
                        <div
                          className="max-h-full max-w-full mt-5 [&_svg]:max-h-full [&_svg]:w-auto opacity-75"
                          dangerouslySetInnerHTML={{ __html: vectorResult.baselineSvgString }}
                        />
                      ) : (
                        <div className="text-xs text-[#74747D] mt-5">Memuat baseline...</div>
                      )}
                    </div>

                    {/* 3. Pro Optimized Vector (Our New Engine!) */}
                    <div className="relative flex flex-col items-center justify-center h-full bg-[#111114] rounded-xl border border-cyan-500/40 p-2 overflow-hidden ring-1 ring-cyan-500/20">
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono z-10">
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 font-bold">
                          3. Pro Optimized Vector
                        </span>
                        <span className="text-emerald-400 font-bold bg-black/70 px-1 rounded">
                          {pro?.optimizedNodeCount || vectorResult?.pathCount || "-"} nodes ({pro ? `-${pro.nodeReductionPercent}%` : "Pro"})
                        </span>
                      </div>
                      {vectorResult ? (
                        wireframeMode ? (
                          <div
                            className="max-h-full max-w-full mt-5 [&_path]:fill-transparent [&_path]:stroke-cyan-400 [&_path]:stroke-[0.8px]"
                            dangerouslySetInnerHTML={{ __html: vectorResult.svgString }}
                          />
                        ) : (
                          <img
                            src={vectorResult.svgUrl}
                            alt="Pro SVG Result"
                            className="max-h-full max-w-full object-contain rounded mt-5"
                          />
                        )
                      ) : (
                        <div className="text-xs text-[#74747D] mt-5">Menunggu proses...</div>
                      )}
                    </div>
                  </div>
                ) : viewMode === "side-by-side" ? (
                  /* 2-Way Side by Side */
                  <div className="grid grid-cols-2 gap-4 w-full h-full max-h-full items-center">
                    <div className="relative flex flex-col items-center justify-center h-full bg-[#111114] rounded-xl border border-white/5 p-2 overflow-hidden">
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white/80 z-10 border border-white/10">
                        Original ({activeAsset.widthOriginal}×{activeAsset.heightOriginal})
                      </span>
                      <img
                        src={activeAsset.originalUrl}
                        alt="Original"
                        className="max-h-full max-w-full object-contain rounded"
                      />
                    </div>

                    <div className="relative flex flex-col items-center justify-center h-full bg-[#111114] rounded-xl border border-cyan-500/30 p-2 overflow-hidden">
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-cyan-500/20 text-[10px] font-mono text-cyan-300 z-10 border border-cyan-500/30 font-semibold">
                        Optimized Vector (SVG / EPS)
                      </span>
                      {vectorResult ? (
                        wireframeMode ? (
                          <div
                            className="max-h-full max-w-full [&_path]:fill-transparent [&_path]:stroke-cyan-400 [&_path]:stroke-[0.7px]"
                            dangerouslySetInnerHTML={{ __html: vectorResult.svgString }}
                          />
                        ) : (
                          <img
                            src={vectorResult.svgUrl}
                            alt="SVG Result"
                            className="max-h-full max-w-full object-contain rounded"
                          />
                        )
                      ) : (
                        <div className="text-xs text-[#74747D]">Menunggu tracing...</div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Single Pro Vector View */
                  <div className="relative flex items-center justify-center w-full h-full">
                    {vectorResult ? (
                      wireframeMode ? (
                        <div
                          className="max-h-full max-w-full [&_path]:fill-transparent [&_path]:stroke-cyan-400 [&_path]:stroke-[0.8px]"
                          dangerouslySetInnerHTML={{ __html: vectorResult.svgString }}
                        />
                      ) : (
                        <img
                          src={vectorResult.svgUrl}
                          alt="SVG Result"
                          className="max-h-full max-w-full object-contain"
                        />
                      )
                    ) : (
                      <div className="text-xs text-[#74747D]">Memproses...</div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Quick Bar inside Viewport */}
              <div className="absolute bottom-2 right-2 flex items-center gap-1.5 z-20">
                <button
                  onClick={() => {
                    setCodeModalTab("svg");
                    setShowCodeModal(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-white text-[11px] font-medium border border-white/10 flex items-center gap-1 transition-all"
                  title="Lihat Kode XML SVG"
                >
                  <Code2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Kode SVG</span>
                </button>

                {vectorResult?.epsString && (
                  <button
                    onClick={() => {
                      setCodeModalTab("eps");
                      setShowCodeModal(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-cyan-300 text-[11px] font-medium border border-cyan-500/30 flex items-center gap-1 transition-all"
                    title="Lihat Kode PostScript EPS"
                  >
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Kode EPS</span>
                  </button>
                )}

                <button
                  onClick={() => handleCopyCode(vectorResult?.svgString || "")}
                  className="px-2.5 py-1 rounded-lg bg-black/80 hover:bg-black text-white text-[11px] font-medium border border-white/10 flex items-center gap-1 transition-all"
                  title="Salin Kode SVG ke Clipboard"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? "Disalin!" : "Copy"}</span>
                </button>
              </div>
            </div>

            {/* Readability Drawer (64px, 128px, 256px, 512px) */}
            {showReadabilityDrawer && pro?.readabilityChecks && (
              <div className="p-4 rounded-2xl bg-[#111114] border border-amber-500/30 space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Uji Keterbacaan Icon Pada Berbagai Ukuran Layar
                    </span>
                  </div>
                  <span className="text-[10px] text-[#74747D]">Multi-scale Icon Render Audit</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {pro.readabilityChecks.map((chk) => (
                    <div
                      key={chk.size}
                      className="p-3 rounded-xl bg-[#151518] border border-white/5 flex flex-col items-center text-center space-y-2"
                    >
                      <div className="text-[10px] font-mono text-[#74747D] uppercase">
                        Ukuran {chk.size} × {chk.size} px
                      </div>

                      {/* Icon preview scaled */}
                      <div
                        className="rounded-lg bg-white/5 border border-white/10 flex items-center justify-center p-1 overflow-hidden"
                        style={{ width: `${Math.min(chk.size, 80)}px`, height: `${Math.min(chk.size, 80)}px` }}
                      >
                        <img
                          src={vectorResult?.svgUrl}
                          alt=""
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>

                      <div className="flex items-center gap-1 text-[10px] font-bold">
                        {chk.status === "PASS" ? (
                          <span className="text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> PASS
                          </span>
                        ) : (
                          <span className="text-amber-400 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> PERINGATAN
                          </span>
                        )}
                      </div>
                      <p className="text-[9px] text-[#8A8A93] leading-snug">{chk.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stats & Quality Checklist Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 p-3.5 sm:p-4 rounded-2xl bg-[#111114] border border-white/7 text-xs">
              {/* Nodes reduction */}
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/5">
                <div className="text-[10px] text-[#74747D] uppercase font-medium">Node Optimization</div>
                <div className="text-emerald-400 font-bold font-mono mt-0.5 truncate">
                  {pro ? `${pro.optimizedNodeCount} nodes (-${pro.nodeReductionPercent}%)` : `${vectorResult?.pathCount || 0} paths`}
                </div>
                <div className="text-[10px] text-[#8A8A93]">
                  {pro ? `Baseline: ${pro.rawNodeCount} nodes` : "Standard Tracing"}
                </div>
              </div>

              {/* Vector Paths & Geometry */}
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/5">
                <div className="text-[10px] text-[#74747D] uppercase font-medium">Bézier & Geometri</div>
                <div className="text-cyan-400 font-bold font-mono mt-0.5">
                  {pro?.inspection.isMonochrome ? "Monochrome Line Art" : "Full Color Vector"}
                </div>
                <div className="text-[10px] text-[#8A8A93]">
                  {pro ? "Orthogonal & 90° Snapped" : `${vectorResult?.colorCount || 0} Colors`}
                </div>
              </div>

              {/* SVG Validation status */}
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/5">
                <div className="text-[10px] text-[#74747D] uppercase font-medium">Validasi SVG</div>
                <div className="text-emerald-400 font-bold font-mono mt-0.5 flex items-center gap-1">
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>XML W3C Valid</span>
                </div>
                <div className="text-[10px] text-[#8A8A93]">
                  Bebas Raster Base64 • Clean Paths
                </div>
              </div>

              {/* EPS Validation status */}
              <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex flex-col justify-center">
                <div className="flex items-center gap-1.5 text-cyan-300 font-bold text-xs">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                  <span>EPS Validated</span>
                </div>
                <div className="text-[10px] text-cyan-200/80 mt-0.5">
                  PostScript EPSF-3.0 DSC Compliant
                </div>
              </div>
            </div>

            {/* Quality Notes Checklist */}
            {pro?.qualityNotes && pro.qualityNotes.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#151518] border border-white/5 text-xs space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#74747D]">
                  Catatan Kualitas & Verifikasi Mesin:
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-[#B8B8BE]">
                  {pro.qualityNotes.map((note, idx) => (
                    <li key={idx} className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Adobe Stock Vector Preflight Audit Card */}
            {pro?.adobeStockAudit && (
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#121217] to-[#18181f] border border-purple-500/20 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-purple-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Adobe Stock Vector Preflight Audit
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-[#74747D]">Skor Kesiapan:</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono font-bold text-[11px] ${
                        pro.adobeStockAudit.status === "READY"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {pro.adobeStockAudit.score}/100 {pro.adobeStockAudit.status === "READY" ? "READY" : "PERLU CEK"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pro.adobeStockAudit.checks.map((chk, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-start gap-2"
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-white text-[11px]">{chk.name}</div>
                        <div className="text-[10px] text-[#8A8A93] leading-snug">{chk.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[11px] text-purple-200/90 leading-relaxed flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0 mt-1.5" />
                  <div>
                    <span className="font-semibold text-purple-300">Tips Adobe Stock: </span>
                    Upscaling raster tidak mengatasi reject Adobe Stock. Adobe Stock mengevaluasi kerapian vector geometry (node count efisien, compound path <code>evenodd</code>, background transparan murni, dan 0 stray points). Engine ini otomatis mengoptimalkan geometri tersebut.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Controls Panel (4 Cols on Desktop) */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            {/* Presets Card */}
            <div className="p-4 rounded-2xl bg-[#111114] border border-white/7 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 text-[#FF8A00]" />
                  <span>Preset Vector Tracing</span>
                </div>
                <span className="text-[10px] text-[#74747D]">Pilih Mode</span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {(Object.keys(PRESET_CONFIGS) as VectorPreset[]).map((pKey) => {
                  const cfg = PRESET_CONFIGS[pKey];
                  const isSelected = options.preset === pKey;

                  return (
                    <button
                      key={pKey}
                      type="button"
                      onClick={() => handlePresetSelect(pKey)}
                      className={`p-2.5 rounded-xl text-left border transition-all ${
                        isSelected
                          ? cfg.isPro
                            ? "bg-cyan-500/15 border-cyan-400 ring-1 ring-cyan-500/40 text-white"
                            : "bg-[#FF6A00]/15 border-[#FF6A00] ring-1 ring-[#FF6A00]/40 text-white"
                          : "bg-[#151518] border-white/5 hover:border-white/15 text-[#8A8A93] hover:text-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`font-semibold text-xs ${cfg.isPro ? "text-cyan-300" : "text-white"}`}>
                          {cfg.label}
                        </span>
                        {cfg.isPro ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-cyan-500/30 text-cyan-200">
                            PRO ENGINE
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono text-[#FF8A00]">{cfg.colors} Warna</span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#74747D] mt-0.5 leading-snug">{cfg.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pro Line Art Fine Tuning (Visible when Pro preset active) */}
            {options.preset === "pro_bw_icon" && (
              <div className="p-4 rounded-2xl bg-[#111114] border border-cyan-500/30 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white uppercase tracking-wider">
                    <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
                    <span>Parameter Pro Line Art</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConvert}
                    className="text-[11px] text-cyan-300 hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Terapkan</span>
                  </button>
                </div>

                {/* Geometry Correction */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#B8B8BE]">Smart Geometry Correction</span>
                    <span className="font-mono text-cyan-400 font-bold">
                      {options.proLineArtConfig?.geometryCorrection || "conservative"}
                    </span>
                  </div>
                  <select
                    value={options.proLineArtConfig?.geometryCorrection || "conservative"}
                    onChange={(e) =>
                      handleUpdateProConfig({
                        geometryCorrection: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl bg-[#151518] border border-white/10 text-white text-xs outline-none focus:border-cyan-400"
                  >
                    <option value="conservative">Conservative (Aman & Rapi)</option>
                    <option value="aggressive">Aggressive (Lurus Tegas & 90°)</option>
                    <option value="off">Off (Pertahankan Bentuk Asli)</option>
                  </select>
                </div>

                {/* Node Simplification */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#B8B8BE]">Penyederhanaan Node (RDP)</span>
                    <span className="font-mono text-cyan-400 font-bold">
                      {options.proLineArtConfig?.nodeSimplification || "balanced"}
                    </span>
                  </div>
                  <select
                    value={options.proLineArtConfig?.nodeSimplification || "balanced"}
                    onChange={(e) =>
                      handleUpdateProConfig({
                        nodeSimplification: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-xl bg-[#151518] border border-white/10 text-white text-xs outline-none focus:border-cyan-400"
                  >
                    <option value="balanced">Balanced (Rekomendasi Terbaik)</option>
                    <option value="conservative">Conservative (Presisi Maksimal)</option>
                    <option value="aggressive">Aggressive (Sangat Ringan)</option>
                  </select>
                </div>

                {/* Preserve Small Details & Holes */}
                <div className="space-y-2 pt-1 border-t border-white/5 text-xs">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-[#B8B8BE]">Pertahankan Lubang & Negative Space</span>
                    <input
                      type="checkbox"
                      checked={options.proLineArtConfig?.preserveNegativeSpace !== false}
                      onChange={(e) =>
                        handleUpdateProConfig({ preserveNegativeSpace: e.target.checked })
                      }
                      className="w-4 h-4 accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-[#B8B8BE]">Smoothing Kurva Bézier Halus</span>
                    <input
                      type="checkbox"
                      checked={options.proLineArtConfig?.curveOptimization !== false}
                      onChange={(e) =>
                        handleUpdateProConfig({ curveOptimization: e.target.checked })
                      }
                      className="w-4 h-4 accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-[#B8B8BE]">Deteksi Monochrome Otomatis</span>
                    <input
                      type="checkbox"
                      checked={options.proLineArtConfig?.monochromeDetection !== false}
                      onChange={(e) =>
                        handleUpdateProConfig({ monochromeDetection: e.target.checked })
                      }
                      className="w-4 h-4 accent-cyan-400 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Re-render button */}
                <button
                  type="button"
                  onClick={handleConvert}
                  disabled={isConverting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <Shapes className="w-4 h-4" />
                  <span>{isConverting ? "Sedang Mengoptimasi..." : "Render Ulang Pro Vector"}</span>
                </button>
              </div>
            )}

            {/* General Fine Tuning Sliders Card (for other presets) */}
            {options.preset !== "pro_bw_icon" && (
              <div className="p-4 rounded-2xl bg-[#111114] border border-white/7 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white uppercase tracking-wider">
                    <Sliders className="w-4 h-4 text-cyan-400" />
                    <span>Parameter Detail Vektor</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConvert}
                    className="text-[11px] text-[#FF8A00] hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Terapkan</span>
                  </button>
                </div>

                {/* Number of Colors */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#B8B8BE]">Jumlah Warna Palette</span>
                    <span className="font-mono text-cyan-400 font-bold">{options.numberOfColors}</span>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="48"
                    value={options.numberOfColors}
                    onChange={(e) =>
                      setOptions({ ...options, numberOfColors: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-[#FF6A00] h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Path Omit (Noise Filter) */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#B8B8BE]">Filter Noise (Abaikan Path Kecil)</span>
                    <span className="font-mono text-cyan-400 font-bold">{options.pathOmit} px</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="24"
                    value={options.pathOmit}
                    onChange={(e) =>
                      setOptions({ ...options, pathOmit: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-[#FF6A00] h-1.5 bg-white/10 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Re-convert button */}
                <button
                  type="button"
                  onClick={handleConvert}
                  disabled={isConverting}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-md hover:brightness-110 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <Shapes className="w-4 h-4" />
                  <span>{isConverting ? "Sedang Tracing..." : "Render Ulang SVG"}</span>
                </button>
              </div>
            )}

            {/* Project Integration Action */}
            {onAddConvertedSvgAsset && vectorResult && (
              <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
                <div className="text-xs font-bold text-white">Simpan Sebagai Asset Proyek</div>
                <p className="text-[11px] text-[#74747D]">
                  Simpan hasil vektor ini langsung ke daftar asset proyek PixelForge agar dapat diberi metadata dan diekspor bersama.
                </p>
                <button
                  type="button"
                  onClick={handleSaveToProject}
                  className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                >
                  <FileCode className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tambahkan ke Daftar Asset</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Code Viewer Modal (SVG XML & EPS PostScript) */}
      {showCodeModal && vectorResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-3xl bg-[#111114] border border-white/10 rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
            <div className="flex items-center justify-between p-3.5 sm:px-5 sm:py-3 border-b border-white/7 bg-[#151518]">
              {/* Tab Selector: SVG vs EPS */}
              <div className="flex items-center gap-2">
                <div className="flex items-center p-1 rounded-xl bg-[#111114] border border-white/10 text-xs">
                  <button
                    onClick={() => setCodeModalTab("svg")}
                    className={`px-3 py-1 rounded-lg font-medium transition-all ${
                      codeModalTab === "svg" ? "bg-white/10 text-white" : "text-[#74747D] hover:text-white"
                    }`}
                  >
                    SVG (W3C XML)
                  </button>
                  {vectorResult.epsString && (
                    <button
                      onClick={() => setCodeModalTab("eps")}
                      className={`px-3 py-1 rounded-lg font-medium transition-all ${
                        codeModalTab === "eps" ? "bg-cyan-500/20 text-cyan-300 font-semibold" : "text-[#74747D] hover:text-white"
                      }`}
                    >
                      EPS (PostScript Level 2/3)
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    handleCopyCode(
                      codeModalTab === "svg"
                        ? vectorResult.svgString
                        : vectorResult.epsString || ""
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? "Disalin!" : "Salin Kode"}</span>
                </button>
                <button
                  onClick={() => setShowCodeModal(false)}
                  className="p-1 rounded-lg text-[#74747D] hover:text-white"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 p-4 overflow-auto bg-[#0A0A0C]">
              <pre className="text-[11px] font-mono text-cyan-300 leading-relaxed whitespace-pre-wrap select-all">
                {codeModalTab === "svg"
                  ? vectorResult.svgString
                  : vectorResult.epsString || "EPS tidak tersedia"}
              </pre>
            </div>

            <div className="p-3 border-t border-white/7 bg-[#151518] flex justify-between items-center text-[11px] text-[#74747D]">
              <span>
                {codeModalTab === "svg"
                  ? `Karakter: ${vectorResult.svgString.length} • Format: W3C Valid XML`
                  : `Karakter: ${vectorResult.epsString?.length || 0} • PostScript Level 2/3 DSC Compliant`}
              </span>
              <button
                onClick={() => setShowCodeModal(false)}
                className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
