import React, { useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FileCode,
  Archive,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Shapes,
} from "lucide-react";
import { AssetItem, PreExportQualityCheck } from "../types";
import {
  generateMicrostockCsv,
  generateAdobeStockCsv,
  generateJsonExport,
  downloadTextFile,
  downloadAssetsAsZip,
  runPreExportQualityCheck,
} from "../services/exportService";
import { batchConvertAndZip } from "../services/vectorizerService";

interface ExportCenterViewProps {
  assets: AssetItem[];
  selectedIds: Set<string>;
  onNotify: (title: string, message?: string, type?: "success" | "error" | "info" | "warning") => void;
}

type ExportScope = "all" | "completed" | "selected";

export const ExportCenterView: React.FC<ExportCenterViewProps> = ({
  assets,
  selectedIds,
  onNotify,
}) => {
  const [scope, setScope] = useState<ExportScope>("completed");
  const [isZipping, setIsZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);

  // Filter assets by scope
  const targetAssets = React.useMemo(() => {
    if (scope === "completed") {
      return assets.filter((a) => a.status === "COMPLETED");
    }
    if (scope === "selected") {
      return assets.filter((a) => selectedIds.has(a.id));
    }
    return assets;
  }, [assets, scope, selectedIds]);

  // Adobe Stock format state: defaults to "svg" as requested
  const [adobeFormat, setAdobeFormat] = useState<"svg" | "jpg">("svg");

  // Run Pre-Export Quality Audit
  const audit: PreExportQualityCheck = React.useMemo(() => {
    return runPreExportQualityCheck(targetAssets);
  }, [targetAssets]);

  // Download Adobe Stock CSV
  const handleExportAdobeStockCsv = (ext: "svg" | "jpg" = adobeFormat) => {
    if (targetAssets.length === 0) {
      onNotify("No Assets", "No assets match current export scope", "warning");
      return;
    }
    const csv = generateAdobeStockCsv(targetAssets, {
      extension: ext,
      maxFilenameLength: 30,
      maxTitleLength: 70,
    });
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(csv, `adobestock_${ext}_metadata_${dateStr}.csv`, "text/csv");
    onNotify(
      `Adobe Stock ${ext.toUpperCase()} CSV Exported`,
      `Generated Adobe Stock CSV for ${targetAssets.length} assets with .${ext} extension (Filename ≤ 30 char, Title ≤ 70 char)`,
      "success"
    );
  };

  // Download CSV
  const handleExportCsv = () => {
    if (targetAssets.length === 0) {
      onNotify("No Assets", "No assets match current export scope", "warning");
      return;
    }
    const csv = generateMicrostockCsv(targetAssets);
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(csv, `pixelforge_microstock_${dateStr}.csv`, "text/csv");
    onNotify("CSV Exported", `Generated spreadsheet with ${targetAssets.length} records`, "success");
  };

  // Download JSON
  const handleExportJson = () => {
    if (targetAssets.length === 0) {
      onNotify("No Assets", "No assets match current export scope", "warning");
      return;
    }
    const json = generateJsonExport(targetAssets);
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(json, `pixelforge_export_${dateStr}.json`, "application/json");
    onNotify("JSON Exported", `Generated structured JSON for ${targetAssets.length} assets`, "success");
  };

  // Download ZIP Archive
  const handleExportZip = async () => {
    if (targetAssets.length === 0) {
      onNotify("No Assets", "No assets match current export scope", "warning");
      return;
    }
    setIsZipping(true);
    setZipProgress(0);

    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      await downloadAssetsAsZip(
        targetAssets,
        `pixelforge_submission_bundle_${dateStr}.zip`,
        (pct) => setZipProgress(pct)
      );
      onNotify("ZIP Download Ready", "Archive created with high-res images & CSV metadata", "success");
    } catch (err: any) {
      console.error("ZIP creation error:", err);
      onNotify("ZIP Export Failed", err?.message || "Failed to package ZIP archive", "error");
    } finally {
      setIsZipping(false);
    }
  };

  const [isVectorZipping, setIsVectorZipping] = useState(false);
  const [vectorZipProgress, setVectorZipProgress] = useState(0);

  const handleExportVectorZip = async () => {
    if (targetAssets.length === 0) {
      onNotify("No Assets", "No assets available in current scope to convert to SVG", "warning");
      return;
    }

    setIsVectorZipping(true);
    setVectorZipProgress(0);
    try {
      onNotify("Memproses Vektor SVG", `Mengonversi ${targetAssets.length} asset ke format vector SVG...`, "info");
      const zipBlob = await batchConvertAndZip(targetAssets, {}, (cur, tot) => {
        setVectorZipProgress(Math.round((cur / tot) * 100));
      });

      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `PixelForge_Vector_SVG_${Date.now()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onNotify("Paket Vektor Siap", `Berhasil mengunduh ZIP dengan ${targetAssets.length} file SVG vektor!`, "success");
    } catch (err: any) {
      console.error("Vector ZIP error:", err);
      onNotify("Export Vektor Gagal", err?.message || "Gagal mengemas SVG", "error");
    } finally {
      setIsVectorZipping(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Download className="w-5 h-5 text-[#FF8A00]" />
            <span>Export & Packaging Center</span>
          </h2>
          <p className="text-xs text-[#74747D]">
            Export agency-compliant CSV spreadsheets, JSON schemas, or bundled ZIP archives with pre-flight quality checks.
          </p>
        </div>

        {/* Scope selector tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[#151518] rounded-xl border border-white/7 text-xs">
          <button
            onClick={() => setScope("completed")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              scope === "completed"
                ? "bg-[#19191D] text-white shadow"
                : "text-[#74747D] hover:text-white"
            }`}
          >
            Completed ({assets.filter((a) => a.status === "COMPLETED").length})
          </button>
          <button
            onClick={() => setScope("all")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              scope === "all"
                ? "bg-[#19191D] text-white shadow"
                : "text-[#74747D] hover:text-white"
            }`}
          >
            All Loaded ({assets.length})
          </button>
          <button
            onClick={() => setScope("selected")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
              scope === "selected"
                ? "bg-[#19191D] text-white shadow"
                : "text-[#74747D] hover:text-white"
            }`}
          >
            Selected ({selectedIds.size})
          </button>
        </div>
      </div>

      {/* Export Format Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* Adobe Stock Official CSV Card */}
        <div className="p-5 rounded-2xl bg-[#151518] border border-rose-500/25 hover:border-rose-500/40 flex flex-col justify-between space-y-4 transition-all">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              {/* Format Switcher: SVG vs JPG */}
              <div className="flex items-center rounded-lg bg-black/40 p-0.5 border border-rose-500/20">
                <button
                  type="button"
                  onClick={() => setAdobeFormat("svg")}
                  className={`px-2 py-1 rounded text-[10px] font-bold transition-all ${
                    adobeFormat === "svg"
                      ? "bg-rose-500 text-white shadow-sm"
                      : "text-rose-300 hover:text-white"
                  }`}
                >
                  .SVG
                </button>
                <button
                  type="button"
                  onClick={() => setAdobeFormat("jpg")}
                  className={`px-2 py-1 rounded text-[10px] font-bold transition-all ${
                    adobeFormat === "jpg"
                      ? "bg-rose-500 text-white shadow-sm"
                      : "text-rose-300 hover:text-white"
                  }`}
                >
                  .JPG
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-white">Adobe Stock CSV</h3>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">100% Match</span>
            </div>

            <p className="text-xs text-[#B8B8BE] leading-relaxed">
              Strictly follows Adobe Stock guidelines: filenames truncated to ≤30 chars matching <code className="text-rose-300">.{adobeFormat}</code>, titles cleanly capped to ≤70 chars, and numeric categories (1–21).
            </p>

            {/* Compliance Badges */}
            <div className="flex flex-wrap gap-1 text-[9px] font-mono">
              <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                Filename ≤ 30 chars
              </span>
              <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                Title ≤ 70 chars
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/5 text-[#A0A0AA]">
                Format: .{adobeFormat.toUpperCase()}
              </span>
            </div>
          </div>

          <button
            onClick={() => handleExportAdobeStockCsv(adobeFormat)}
            className="w-full py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-200 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm active:scale-95"
          >
            <Download className="w-3.5 h-3.5 text-rose-400" />
            <span>Download Adobe Stock {adobeFormat.toUpperCase()} CSV</span>
          </button>
        </div>

        {/* Standard Microstock CSV Format Card */}
        <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-white">Microstock CSV</h3>
            <p className="text-xs text-[#B8B8BE] leading-relaxed">
              RFC 4180 compliant universal CSV for Shutterstock, Freepik, and spreadsheets with complete telemetry.
            </p>
          </div>

          <button
            onClick={handleExportCsv}
            className="w-full py-2.5 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Download CSV ({targetAssets.length} rows)</span>
          </button>
        </div>

        {/* JSON Format Card */}
        <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <FileCode className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-white">Structured JSON</h3>
            <p className="text-xs text-[#B8B8BE] leading-relaxed">
              Complete machine-readable JSON representation including quality assessment, orientation, dominant subject, and timestamp telemetry.
            </p>
          </div>

          <button
            onClick={handleExportJson}
            className="w-full py-2.5 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span>Download JSON</span>
          </button>
        </div>

        {/* ZIP Package Card */}
        <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/20 flex items-center justify-center text-[#FF8A00]">
              <Archive className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-white">Full ZIP Package</h3>
            <p className="text-xs text-[#B8B8BE] leading-relaxed">
              Bundles all upscaled images together into a clean folder hierarchy along with the synchronized metadata CSV file ready for batch submission.
            </p>
          </div>

          <button
            onClick={handleExportZip}
            disabled={isZipping || targetAssets.length === 0}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isZipping
                ? `Compiling ZIP (${zipProgress}%)...`
                : `Download ZIP Archive (${targetAssets.length})`}
            </span>
          </button>
        </div>

        {/* SVG Vector Package Card */}
        <div className="p-5 rounded-2xl bg-[#151518] border border-cyan-500/25 hover:border-cyan-500/40 flex flex-col justify-between space-y-4 transition-all">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Shapes className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-white">SVG Vector Package</h3>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">New</span>
            </div>
            <p className="text-xs text-[#B8B8BE] leading-relaxed">
              Konversi semua gambar bitmap terpilih menjadi grafik vektor SVG (.svg) terpisah dan kemas ke dalam satu file ZIP untuk microstock.
            </p>
          </div>

          <button
            onClick={handleExportVectorZip}
            disabled={isVectorZipping || targetAssets.length === 0}
            className="w-full py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-200 hover:text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-40 flex items-center justify-center gap-2 active:scale-95"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {isVectorZipping
                ? `Tracing SVG (${vectorZipProgress}%)...`
                : `Download SVG ZIP (${targetAssets.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* Pre-Export Quality Check Audit */}
      <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#FF8A00]" />
            <div>
              <h3 className="text-sm font-semibold text-white">Pre-Flight Quality Audit</h3>
              <p className="text-[11px] text-[#74747D]">
                Automated compliance scanner for titles, descriptions, keyword thresholds, and file integrity.
              </p>
            </div>
          </div>

          {/* Metric Badges */}
          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{audit.passedCount} Pass</span>
            </span>

            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-500/30 text-amber-400 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{audit.warningCount} Warning</span>
            </span>

            <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-950/80 border border-rose-500/30 text-rose-400 font-semibold">
              <XCircle className="w-3.5 h-3.5" />
              <span>{audit.failedCount} Fail</span>
            </span>
          </div>
        </div>

        {/* Issue Details List */}
        <div className="rounded-xl border border-white/5 bg-[#111114] overflow-hidden">
          <div className="divide-y divide-white/5 max-h-72 overflow-y-auto">
            {audit.issues.map((item) => (
              <div
                key={item.assetId}
                className="p-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {item.severity === "PASS" && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  {item.severity === "WARNING" && (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  {item.severity === "FAIL" && (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}

                  <span className="font-semibold text-white truncate max-w-xs">{item.filename}</span>
                  <span className="text-[#74747D] truncate">• {item.message}</span>
                </div>

                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                    item.severity === "PASS"
                      ? "bg-emerald-500/10 text-emerald-400"
                      : item.severity === "WARNING"
                      ? "bg-amber-500/10 text-amber-400"
                      : "bg-rose-500/10 text-rose-400"
                  }`}
                >
                  {item.severity}
                </span>
              </div>
            ))}

            {audit.issues.length === 0 && (
              <div className="p-6 text-center text-xs text-[#74747D]">
                No assets in the selected scope.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
