import React, { useRef, useState } from "react";
import { Upload, FolderUp, Image as ImageIcon, Sparkles, CheckCircle2 } from "lucide-react";
import { AssetItem } from "../types";
import { createImmediateThumbnail } from "../services/imageProcessing";
import { generateSampleIcons } from "../services/sampleImages";

interface ImageUploadZoneProps {
  onImagesAdded: (newAssets: AssetItem[]) => void;
  isCompact?: boolean;
}

export const ImageUploadZone: React.FC<ImageUploadZoneProps> = ({
  onImagesAdded,
  isCompact = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | File[]) => {
    if (!fileList || fileList.length === 0) return;

    const validFiles: File[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      // Accept all image types and mobile camera outputs
      const isImg =
        (file.type && file.type.startsWith("image/")) ||
        /\.(jpe?g|png|webp|heic|heif|svg|bmp|tiff|gif)$/i.test(file.name) ||
        file.size > 0;

      if (isImg) {
        validFiles.push(file);
      }
    }

    if (validFiles.length === 0) {
      alert("Format file tidak didukung. Harap pilih gambar (JPG, PNG, WEBP, HEIC, dsb).");
      return;
    }

    setIsProcessing(true);
    const newAssets: AssetItem[] = [];
    const total = validFiles.length;

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      setProgressText(`Memuat ${i + 1} dari ${total}: ${file.name}...`);

      try {
        const { thumbnailUrl, width, height, megapixels, actualBlob, actualMime } =
          await createImmediateThumbnail(file);

        const assetId = `asset_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        const blobToStore = actualBlob || file;
        const originalUrl = URL.createObjectURL(blobToStore);

        newAssets.push({
          id: assetId,
          filename: file.name,
          fileSize: blobToStore.size,
          fileType: actualMime || file.type || "image/jpeg",
          widthOriginal: width,
          heightOriginal: height,
          megapixels,
          thumbnailUrl,
          originalBlob: blobToStore,
          originalUrl,
          status: "WAITING",
          createdAt: Date.now(),
        });
      } catch (err) {
        console.warn(`Gagal memproses file ${file.name}:`, err);
      }
    }

    setIsProcessing(false);
    setProgressText("");

    if (newAssets.length > 0) {
      onImagesAdded(newAssets);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleLoadSamples = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsProcessing(true);
    setProgressText("Membuat contoh icon line art...");
    try {
      const samples = await generateSampleIcons();
      if (samples.length > 0) {
        onImagesAdded(samples);
      }
    } catch (e) {
      console.warn("Gagal membuat sample:", e);
    } finally {
      setIsProcessing(false);
      setProgressText("");
    }
  };

  if (isCompact) {
    return (
      <div className="flex items-center gap-2">
        <input
          id="compact-upload-input"
          type="file"
          ref={fileInputRef}
          multiple
          accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif,.svg"
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="sr-only"
        />
        <label
          htmlFor="compact-upload-input"
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#151518] hover:bg-[#19191D] border border-white/10 text-white text-xs font-medium transition-all cursor-pointer active:scale-95"
        >
          <Upload className="w-3.5 h-3.5 text-[#FF8A00]" />
          <span>{isProcessing ? "Processing..." : "Add Images"}</span>
        </label>
      </div>
    );
  }

  return (
    <div
      id="upload-dropzone"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative rounded-2xl border-2 border-dashed transition-all p-6 sm:p-8 flex flex-col items-center justify-center text-center select-none cursor-pointer ${
        isDragging
          ? "border-[#FF6A00] bg-[#FF6A00]/5 shadow-[0_0_30px_rgba(255,106,0,0.15)]"
          : "border-white/10 bg-[#111114] hover:border-white/25 hover:bg-[#151518]/60 active:border-[#FF6A00]/50"
      }`}
      onClick={(e) => {
        // Trigger file input click safely if clicking empty dropzone background
        if ((e.target as HTMLElement).closest("button") || (e.target as HTMLElement).closest("label")) {
          return;
        }
        fileInputRef.current?.click();
      }}
    >
      {/* Primary Accessible File Input */}
      <input
        id="main-file-upload-input"
        type="file"
        ref={fileInputRef}
        multiple
        accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif,.svg"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFiles(e.target.files);
          }
          e.target.value = "";
        }}
        className="sr-only"
      />

      {/* Folder Input for desktop */}
      <input
        id="main-folder-upload-input"
        type="file"
        ref={folderInputRef}
        {...({ webkitdirectory: "", directory: "" } as any)}
        multiple
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFiles(e.target.files);
          }
          e.target.value = "";
        }}
        className="sr-only"
      />

      {isProcessing ? (
        <div className="flex flex-col items-center gap-3 py-6">
          <div className="relative flex h-8 w-8">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF8A00] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-8 w-8 bg-[#FF6A00] items-center justify-center">
              <Upload className="w-4 h-4 text-white animate-bounce" />
            </span>
          </div>
          <div className="text-sm font-medium text-white">{progressText}</div>
          <div className="text-xs text-[#74747D]">Membaca dimensi dan membuat thumbnail instan...</div>
        </div>
      ) : (
        <>
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#19191D] border border-white/10 flex items-center justify-center mb-3 sm:mb-4 text-[#FF8A00] shadow-[0_0_20px_rgba(255,106,0,0.15)]">
            <ImageIcon className="w-7 h-7 sm:w-8 sm:h-8" />
          </div>

          <h3 className="text-sm sm:text-base font-semibold text-white tracking-tight mb-1">
            Ketuk untuk memilih foto atau seret gambar ke sini
          </h3>
          <p className="text-xs text-[#B8B8BE] max-w-md mb-5 leading-relaxed px-2">
            Mendukung <span className="text-white font-medium">Galeri HP, Kamera, JPG, PNG, WEBP, HEIC, SVG</span>. Cocok untuk 1 hingga 500 gambar sekaligus.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 w-full max-w-md">
            {/* Direct Native Touch Label */}
            <label
              htmlFor="main-file-upload-input"
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Pilih Gambar / Galeri</span>
            </label>

            {/* Instant Sample Test Button for mobile users */}
            <button
              type="button"
              onClick={handleLoadSamples}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 hover:text-white text-xs font-semibold active:scale-95 transition-all"
              title="Coba dengan contoh icon keamanan cybersecurity"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Coba Sample Icon</span>
            </button>

            {/* Desktop Folder Upload Button */}
            <label
              htmlFor="main-folder-upload-input"
              className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white text-xs font-semibold transition-all cursor-pointer active:scale-95"
            >
              <FolderUp className="w-4 h-4 text-[#B8B8BE]" />
              <span>Pilih Folder</span>
            </label>
          </div>
        </>
      )}
    </div>
  );
};
