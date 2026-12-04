import React, { useState, useMemo, useEffect } from "react";
import {
  X,
  Check,
  AlertCircle,
  Hash,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Eye,
  FileSpreadsheet,
} from "lucide-react";
import { AssetItem } from "../types";

interface SequentialRenameModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: AssetItem[];
  selectedIds: Set<string>;
  onApplyRename: (renamedAssets: AssetItem[]) => Promise<void>;
  onNotify: (title: string, message: string, type?: "success" | "error" | "warning" | "info") => void;
}

export const SequentialRenameModal: React.FC<SequentialRenameModalProps> = ({
  isOpen,
  onClose,
  assets,
  selectedIds,
  onApplyRename,
  onNotify,
}) => {
  // Target scope: "all" or "selected"
  const [scope, setScope] = useState<"all" | "selected">(
    selectedIds.size > 0 ? "selected" : "all"
  );

  // Quick smart pattern input, e.g. "battery_passport_01.svg"
  const [patternInput, setPatternInput] = useState("battery_passport_01.svg");

  // Detailed broken down parameters
  const [prefix, setPrefix] = useState("battery_passport_");
  const [startNumber, setStartNumber] = useState(1);
  const [digitPadding, setDigitPadding] = useState<number>(2); // 2 => "01", 3 => "001", 1 => "1"
  const [extension, setExtension] = useState<string>("svg"); // "svg", "jpg", "png", "original"
  const [isApplying, setIsApplying] = useState(false);

  // Sync scope when selectedIds change or modal opens
  useEffect(() => {
    if (selectedIds.size > 0) {
      setScope("selected");
    } else {
      setScope("all");
    }
  }, [selectedIds, isOpen]);

  // Smart parser when user types a pattern like "battery_passport_01.svg" or "icon_001.png"
  const parsePatternString = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;

    // Match pattern: [prefix][number].[ext] or [prefix][number]
    const match = trimmed.match(/^(.*?)(?:[_\-\s]*)(\d+)(?:\.([a-zA-Z0-9]+))?$/);
    if (match) {
      const rawPrefix = match[1];
      const rawNumStr = match[2];
      const rawExt = match[3];

      // Maintain delimiter if present
      let cleanPrefix = rawPrefix;
      if (trimmed.includes("_") && !cleanPrefix.endsWith("_")) {
        cleanPrefix = `${cleanPrefix}_`;
      } else if (trimmed.includes("-") && !cleanPrefix.endsWith("-")) {
        cleanPrefix = `${cleanPrefix}-`;
      }

      setPrefix(cleanPrefix);
      setStartNumber(parseInt(rawNumStr, 10) || 1);
      setDigitPadding(Math.max(1, rawNumStr.length));
      if (rawExt) {
        setExtension(rawExt.toLowerCase());
      }
    } else {
      // If no digits detected, set as prefix
      const strippedExt = trimmed.replace(/\.[^/.]+$/, "");
      const extMatch = trimmed.match(/\.([a-zA-Z0-9]+)$/);
      setPrefix(strippedExt.endsWith("_") ? strippedExt : `${strippedExt}_`);
      if (extMatch) {
        setExtension(extMatch[1].toLowerCase());
      }
    }
  };

  const handlePatternChange = (val: string) => {
    setPatternInput(val);
    parsePatternString(val);
  };

  // Preset suggestions
  const presets = [
    "battery_passport_01.svg",
    "vector_icon_01.svg",
    "clean_graphic_01.svg",
    "tech_badge_01.svg",
    "energy_element_01.svg",
  ];

  // Filter target assets
  const targetAssets = useMemo(() => {
    if (scope === "selected" && selectedIds.size > 0) {
      return assets.filter((a) => selectedIds.has(a.id));
    }
    return assets;
  }, [assets, scope, selectedIds]);

  // Generate new filenames list with preview & validation
  const previewList = useMemo(() => {
    return targetAssets.map((asset, index) => {
      const currentNum = startNumber + index;
      const numStr = String(currentNum).padStart(digitPadding, "0");
      
      let finalExt = extension;
      if (extension === "original") {
        const parts = asset.filename.split(".");
        finalExt = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : "svg";
      }

      const cleanExt = finalExt.startsWith(".") ? finalExt : `.${finalExt}`;
      const newFilename = `${prefix}${numStr}${cleanExt}`;
      const isOverAdobeLimit = newFilename.length > 30;

      return {
        id: asset.id,
        originalFilename: asset.filename,
        newFilename,
        charCount: newFilename.length,
        isOverLimit: isOverAdobeLimit,
        thumbnailUrl: asset.thumbnailUrl || asset.originalUrl,
      };
    });
  }, [targetAssets, prefix, startNumber, digitPadding, extension]);

  const overLimitCount = useMemo(() => {
    return previewList.filter((item) => item.isOverLimit).length;
  }, [previewList]);

  // Handle Apply
  const handleApply = async () => {
    if (targetAssets.length === 0) {
      onNotify("Tidak Ada File", "Tidak ada file yang dipilih untuk di-rename.", "warning");
      return;
    }

    setIsApplying(true);
    try {
      const renameMap = new Map(previewList.map((p) => [p.id, p.newFilename]));
      
      const updatedAssets: AssetItem[] = assets.map((asset) => {
        if (renameMap.has(asset.id)) {
          const newName = renameMap.get(asset.id)!;
          return {
            ...asset,
            filename: newName,
            metadata: asset.metadata
              ? {
                  ...asset.metadata,
                  filename: newName,
                }
              : undefined,
          };
        }
        return asset;
      });

      await onApplyRename(updatedAssets);

      const firstItem = previewList[0]?.newFilename || "";
      const lastItem = previewList[previewList.length - 1]?.newFilename || "";

      onNotify(
        "Penamaan Berurutan Berhasil!",
        `Berhasil mengubah nama ${previewList.length} file (dari ${firstItem} hingga ${lastItem}). Nama kini siap disamakan dengan file luar & Adobe Stock!`,
        "success"
      );
      onClose();
    } catch (err) {
      console.error("Batch rename error:", err);
      onNotify("Gagal Mengubah Nama", "Terjadi kesalahan saat menyimpan nama file baru.", "error");
    } finally {
      setIsApplying(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl rounded-2xl sm:rounded-3xl bg-[#111114] border border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/8 bg-[#151518]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-sm shrink-0">
              <Hash className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2 flex-wrap">
                <span className="truncate">Penamaan Berurutan</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 font-semibold border border-cyan-500/20 shrink-0">
                  Adobe Stock Ready
                </span>
              </h2>
              <p className="text-[10px] sm:text-xs text-[#8A8A93] truncate">
                Atur nama file berurutan otomatis agar sama persis dengan file di komputer Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-xl text-[#8A8A93] hover:text-white hover:bg-white/5 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-3.5 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1 scrollbar-thin scrollbar-thumb-white/10">
          {/* Target Scope Selection */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#151518] border border-white/6">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B8B8BE] font-medium">Terapkan ke:</span>
              <div className="flex items-center rounded-xl bg-black/40 p-1 border border-white/6">
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    scope === "all"
                      ? "bg-cyan-500 text-black shadow-sm"
                      : "text-[#B8B8BE] hover:text-white"
                  }`}
                >
                  Semua Aset ({assets.length} file)
                </button>
                <button
                  type="button"
                  onClick={() => setScope("selected")}
                  disabled={selectedIds.size === 0}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    scope === "selected"
                      ? "bg-cyan-500 text-black shadow-sm"
                      : selectedIds.size > 0
                      ? "text-[#B8B8BE] hover:text-white"
                      : "text-white/20 cursor-not-allowed"
                  }`}
                >
                  Hanya yang Dipilih ({selectedIds.size} file)
                </button>
              </div>
            </div>

            <div className="text-[11px] text-[#8A8A93]">
              Target: <strong className="text-white">{targetAssets.length} file</strong>
            </div>
          </div>

          {/* Quick Smart Pattern Input */}
          <div className="p-4 rounded-2xl bg-[#16161B] border border-cyan-500/25 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <label className="text-xs font-bold text-white">
                  Ketik Pola Nama File Contoh (Otomatis Dideteksi)
                </label>
              </div>
              <span className="text-[10px] text-cyan-300 font-mono">
                Contoh: battery_passport_01.svg
              </span>
            </div>

            <input
              type="text"
              value={patternInput}
              onChange={(e) => handlePatternChange(e.target.value)}
              placeholder="Contoh: battery_passport_01.svg"
              className="w-full px-4 py-2.5 rounded-xl bg-[#0D0D10] border border-cyan-500/40 text-cyan-200 text-sm font-mono outline-none focus:border-cyan-400 shadow-inner"
            />

            {/* Presets Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[#74747D]">Preset Cepat:</span>
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePatternChange(p)}
                  className={`text-[10px] font-mono px-2 py-1 rounded-md border transition-all ${
                    patternInput === p
                      ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                      : "bg-white/5 text-[#A0A0AA] border-white/5 hover:border-white/15 hover:text-white"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Fine Tuning Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-[#151518] border border-white/6">
            {/* Prefix */}
            <div className="space-y-1.5 sm:col-span-1">
              <label className="text-[11px] font-semibold text-[#B8B8BE]">Prefix / Kata Depan</label>
              <input
                type="text"
                value={prefix}
                onChange={(e) => {
                  setPrefix(e.target.value);
                  setPatternInput(`${e.target.value}${String(startNumber).padStart(digitPadding, "0")}.${extension}`);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs font-mono outline-none focus:border-cyan-500"
                placeholder="battery_passport_"
              />
            </div>

            {/* Start Number */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#B8B8BE]">Nomor Awal</label>
              <input
                type="number"
                min={0}
                value={startNumber}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10) || 0;
                  setStartNumber(val);
                  setPatternInput(`${prefix}${String(val).padStart(digitPadding, "0")}.${extension}`);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs font-mono outline-none focus:border-cyan-500"
              />
            </div>

            {/* Digit Padding */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#B8B8BE]">Format Angka</label>
              <select
                value={digitPadding}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDigitPadding(val);
                  setPatternInput(`${prefix}${String(startNumber).padStart(val, "0")}.${extension}`);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs outline-none focus:border-cyan-500"
              >
                <option value={2}>01, 02, 03... (2 Digit)</option>
                <option value={3}>001, 002... (3 Digit)</option>
                <option value={1}>1, 2, 3... (Tanpa 0)</option>
                <option value={4}>0001, 0002... (4 Digit)</option>
              </select>
            </div>

            {/* Extension */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[#B8B8BE]">Ekstensi File</label>
              <select
                value={extension}
                onChange={(e) => {
                  const val = e.target.value;
                  setExtension(val);
                  setPatternInput(`${prefix}${String(startNumber).padStart(digitPadding, "0")}.${val}`);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white text-xs outline-none focus:border-cyan-500 font-mono"
              >
                <option value="svg">.svg (Adobe Stock Vector)</option>
                <option value="jpg">.jpg (Adobe Stock Photo)</option>
                <option value="png">.png</option>
                <option value="original">Pertahankan Ekstensi Asli</option>
              </select>
            </div>
          </div>

          {/* Over-Limit Warning if filenames > 30 characters */}
          {overLimitCount > 0 && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <strong>Perhatian:</strong> {overLimitCount} nama file melebihi batas maksimal 30 karakter Adobe Stock. Sebaiknya perpendek prefix agar tidak ditolak Adobe Stock.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  // Shorten prefix cleanly
                  const shortened = prefix.slice(0, Math.max(5, 26 - digitPadding - 4));
                  setPrefix(shortened);
                  setPatternInput(`${shortened}${String(startNumber).padStart(digitPadding, "0")}.${extension}`);
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold whitespace-nowrap transition-colors"
              >
                Perpendek Prefix
              </button>
            </div>
          )}

          {/* Live Preview List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-cyan-400" />
                <span>Pratinjau Hasil Penamaan ({previewList.length} file)</span>
              </span>
              <span className="text-[11px] text-[#8A8A93]">
                Batas Aman Adobe Stock: <strong>≤ 30 karakter</strong>
              </span>
            </div>

            <div className="rounded-2xl border border-white/8 bg-[#141417] overflow-hidden max-h-64 overflow-y-auto divide-y divide-white/5 scrollbar-thin scrollbar-thumb-white/10">
              {previewList.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#74747D]">
                  Tidak ada aset untuk ditampilkan dalam cakupan ini.
                </div>
              ) : (
                previewList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3.5 py-2 hover:bg-white/2 transition-colors gap-3 text-xs"
                  >
                    {/* Index & Thumbnail */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-[10px] font-mono text-[#74747D] w-5 shrink-0 text-right">
                        {idx + 1}.
                      </span>
                      <div className="w-7 h-7 rounded-lg bg-black/40 overflow-hidden shrink-0 border border-white/5">
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-[11px] text-[#8A8A93] truncate max-w-[140px]" title={item.originalFilename}>
                        {item.originalFilename}
                      </span>
                    </div>

                    <ArrowRight className="w-3.5 h-3.5 text-cyan-500 shrink-0" />

                    {/* New Filename */}
                    <div className="flex items-center justify-end gap-2 flex-1 min-w-0">
                      <span
                        className={`text-xs font-mono font-semibold truncate ${
                          item.isOverLimit ? "text-amber-300" : "text-emerald-400"
                        }`}
                        title={item.newFilename}
                      >
                        {item.newFilename}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono shrink-0 ${
                          item.isOverLimit
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                            : "bg-emerald-500/15 text-emerald-400"
                        }`}
                      >
                        {item.charCount}/30
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-t border-white/8 bg-[#151518]">
          <div className="text-[11px] sm:text-xs text-[#8A8A93]">
            Akan memperbarui nama <strong className="text-white">{previewList.length} file</strong> di proyek dan ekspor CSV.
          </div>

          <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isApplying}
              className="flex-1 sm:flex-initial px-3 sm:px-4 py-2 rounded-xl text-xs text-[#B8B8BE] hover:text-white hover:bg-white/5 transition-colors text-center"
            >
              Batal
            </button>

            <button
              type="button"
              onClick={handleApply}
              disabled={isApplying || previewList.length === 0}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-black text-xs font-bold shadow-[0_0_20px_rgba(6,182,212,0.3)] transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isApplying ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Menerapkan...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Terapkan ({previewList.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
