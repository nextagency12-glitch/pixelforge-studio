import React from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles,
  FileText,
  Maximize2,
  Sliders,
} from "lucide-react";
import { AssetItem, AppSettings, ProcessingStatus, UpscaleMode } from "../types";
import { BulkWorkflow } from "../services/queueEngine";

interface BulkProcessorViewProps {
  assets: AssetItem[];
  isQueueRunning: boolean;
  isQueuePaused: boolean;
  activeWorkers: number;
  workflow: BulkWorkflow;
  onSetWorkflow: (wf: BulkWorkflow) => void;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  onStartQueue: () => void;
  onPauseQueue: () => void;
  onResumeQueue: () => void;
  onCancelQueue: () => void;
  onRetryFailed: () => void;
  onClearCompleted: () => void;
  onRetrySingle: (asset: AssetItem) => void;
}

export const BulkProcessorView: React.FC<BulkProcessorViewProps> = ({
  assets,
  isQueueRunning,
  isQueuePaused,
  activeWorkers,
  workflow,
  onSetWorkflow,
  settings,
  onUpdateSettings,
  onStartQueue,
  onPauseQueue,
  onResumeQueue,
  onCancelQueue,
  onRetryFailed,
  onClearCompleted,
  onRetrySingle,
}) => {
  const total = assets.length;
  const completed = assets.filter((a) => a.status === "COMPLETED").length;
  const failed = assets.filter((a) => a.status === "FAILED").length;
  const active = assets.filter(
    (a) =>
      a.status === "GENERATING_METADATA" ||
      a.status === "UPSCALING" ||
      a.status === "ENHANCING"
  ).length;
  const waiting = assets.filter((a) => a.status === "WAITING").length;

  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header & Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#FF8A00]" />
            <span>Bulk Processing Engine</span>
          </h2>
          <p className="text-xs text-[#74747D]">
            Automated microstock batch processing for AI Metadata, Resolution Upscaling, or Full Dual-Pipeline.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          {!isQueueRunning && (
            <button
              onClick={onStartQueue}
              disabled={waiting === 0 && failed === 0}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-40 w-full sm:w-auto"
            >
              <Play className="w-4 h-4" />
              <span>
                {workflow === "metadata_only"
                  ? `Start Bulk Metadata (${waiting + failed})`
                  : workflow === "upscale_only"
                  ? `Start Bulk Upscale (${waiting + failed})`
                  : `Start Full Pipeline (${waiting + failed})`}
              </span>
            </button>
          )}

          {isQueueRunning && !isQueuePaused && (
            <button
              onClick={onPauseQueue}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/40 text-xs font-semibold transition-all"
            >
              <Pause className="w-4 h-4" />
              <span>Pause</span>
            </button>
          )}

          {isQueueRunning && isQueuePaused && (
            <button
              onClick={onResumeQueue}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 transition-all"
            >
              <Play className="w-4 h-4" />
              <span>Resume</span>
            </button>
          )}

          {isQueueRunning && (
            <button
              onClick={onCancelQueue}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 border border-rose-500/40 text-xs font-semibold transition-all"
            >
              <Square className="w-4 h-4" />
              <span>Cancel</span>
            </button>
          )}

          {failed > 0 && !isQueueRunning && (
            <button
              onClick={onRetryFailed}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#19191D] hover:bg-white/10 text-white border border-white/10 text-xs font-medium transition-all"
            >
              <RotateCcw className="w-4 h-4 text-[#FF8A00]" />
              <span>Retry Failed ({failed})</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress & Concurrency Bar */}
      <div className="p-5 rounded-2xl bg-[#151518] border border-white/7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-white">Overall Batch Progress</span>
            <span className="font-mono text-[#FF8A00] font-bold">{percent}%</span>
          </div>
          <div className="flex items-center gap-4 text-[#B8B8BE]">
            <span>
              <strong className="text-white">{completed}</strong> of{" "}
              <strong className="text-white">{total}</strong> done
            </span>
            {active > 0 && (
              <span className="text-[#FF8A00]">
                {active} in flight ({activeWorkers} active threads)
              </span>
            )}
          </div>
        </div>

        {/* Main Progress Bar */}
        <div className="w-full h-2.5 rounded-full bg-[#111114] overflow-hidden p-0.5 border border-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] transition-all duration-300 shadow-[0_0_10px_rgba(255,106,0,0.5)]"
            style={{ width: `${percent}%` }}
          />
        </div>

        {/* Workflow & Concurrency Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/5 text-xs">
          {/* Workflow Selection */}
          <div>
            <label className="block text-[#B8B8BE] font-medium mb-1.5">Processing Pipeline Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onSetWorkflow("metadata_only")}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  workflow === "metadata_only"
                    ? "bg-sky-500/10 border-sky-500/60 text-white ring-1 ring-sky-500/40"
                    : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                }`}
              >
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  <span>Bulk Metadata</span>
                </div>
                <div className="text-[10px] text-[#74747D] mt-0.5">AI Title, Description & 30-50 Keywords</div>
              </button>

              <button
                onClick={() => onSetWorkflow("upscale_only")}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  workflow === "upscale_only"
                    ? "bg-[#FF8A00]/10 border-[#FF8A00]/60 text-white ring-1 ring-[#FF8A00]/40"
                    : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                }`}
              >
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-[#FF8A00]" />
                  <span>Bulk Upscale</span>
                </div>
                <div className="text-[10px] text-[#74747D] mt-0.5">Resolution upscale (2X / 4X / 4K / 8K UHD) with anti-halo filters</div>
              </button>

              <button
                onClick={() => onSetWorkflow("metadata_upscale")}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  workflow === "metadata_upscale"
                    ? "bg-[#FF6A00]/10 border-[#FF6A00] text-white ring-1 ring-[#FF6A00]/40"
                    : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                }`}
              >
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-[#FF8A00]" />
                  <span>Meta → Upscale</span>
                </div>
                <div className="text-[10px] text-[#74747D] mt-0.5">Analyze metadata first, then upscale</div>
              </button>

              <button
                onClick={() => onSetWorkflow("upscale_metadata")}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  workflow === "upscale_metadata"
                    ? "bg-[#FF6A00]/10 border-[#FF6A00] text-white ring-1 ring-[#FF6A00]/40"
                    : "bg-[#19191D] border-white/10 text-[#74747D] hover:text-white"
                }`}
              >
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-[#FF8A00]" />
                  <span>Upscale → Meta</span>
                </div>
                <div className="text-[10px] text-[#74747D] mt-0.5">Upscale first, then generate metadata</div>
              </button>
            </div>

            {/* Target Upscale Mode (Applied during upscale jobs) */}
            <div className="mt-3 pt-3 border-t border-white/5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#B8B8BE] font-medium text-xs">Bulk Upscale Target Resolution:</span>
                <span className="font-mono text-[#FF8A00] font-bold text-[11px] bg-[#FF6A00]/10 px-2 py-0.5 rounded border border-[#FF6A00]/20">
                  {settings.defaultUpscaleMode} {settings.defaultUpscaleMode === "8K" ? "(7680px UHD)" : settings.defaultUpscaleMode === "4K" ? "(3840px)" : ""}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {(["AUTO", "2X", "4X", "4K", "8K"] as UpscaleMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, defaultUpscaleMode: m })}
                    className={`py-1.5 px-1 rounded-xl text-xs font-semibold border transition-all text-center ${
                      settings.defaultUpscaleMode === m
                        ? "bg-[#FF6A00] text-white border-transparent shadow-[0_0_10px_rgba(255,106,0,0.3)]"
                        : "bg-[#19191D] border-white/10 text-[#B8B8BE] hover:text-white hover:border-white/20"
                    }`}
                  >
                    <div>{m}</div>
                    <div className="text-[9px] opacity-75 font-normal">
                      {m === "8K" ? "7680px" : m === "4K" ? "3840px" : m === "4X" ? "400%" : m === "2X" ? "200%" : "Smart"}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Concurrency Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-[#B8B8BE]">
              <span className="font-medium">Parallel Concurrency Pool:</span>
              <span className="font-mono text-[#FF8A00] font-bold">{settings.concurrency} concurrent tasks</span>
            </div>
            <input
              type="range"
              min="1"
              max="6"
              value={settings.concurrency}
              onChange={(e) =>
                onUpdateSettings({ ...settings, concurrency: parseInt(e.target.value) })
              }
              className="w-full accent-[#FF6A00] cursor-pointer"
            />
            <p className="text-[10px] text-[#74747D]">
              Controls how many images are processed at the same time. Higher values speed up processing; 2-3 is recommended for API quota safety.
            </p>
          </div>
        </div>
      </div>

      {/* Queue Items Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-semibold text-white tracking-tight">Queue Status ({total} assets)</h3>
          {completed > 0 && (
            <button
              onClick={onClearCompleted}
              className="text-[#74747D] hover:text-white transition-colors"
            >
              Clear Completed
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-white/7 bg-[#151518] overflow-hidden">
          <div className="divide-y divide-white/5 max-h-[500px] overflow-y-auto">
            {assets.map((asset) => {
              return (
                <div
                  key={asset.id}
                  className="p-3.5 flex items-center justify-between gap-4 hover:bg-[#19191D] transition-colors text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#090909] overflow-hidden border border-white/10 shrink-0">
                      <img
                        src={asset.thumbnailUrl || asset.originalUrl}
                        alt={asset.filename}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate max-w-xs sm:max-w-md">
                        {asset.filename}
                      </div>
                      <div className="text-[11px] text-[#74747D] flex items-center gap-2 mt-0.5 font-mono">
                        <span>
                          {asset.widthOriginal}×{asset.heightOriginal}
                        </span>
                        {asset.widthOutput && (
                          <span className="text-[#FF8A00]">
                            → {asset.widthOutput}×{asset.heightOutput}
                          </span>
                        )}
                        {asset.metadata?.keywords && (
                          <span className="text-emerald-400">
                            • {asset.metadata.keywords.length} kw
                          </span>
                        )}
                      </div>
                      {asset.error && (
                        <div className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span className="truncate">{asset.error}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status Indicator & Retry Action */}
                  <div className="flex items-center gap-2 shrink-0">
                    {asset.status === "COMPLETED" && (
                      <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Done</span>
                      </span>
                    )}

                    {asset.status === "FAILED" && (
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-950/80 border border-rose-500/30 text-rose-400 text-[11px] font-semibold">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Failed</span>
                        </span>
                        <button
                          onClick={() => onRetrySingle(asset)}
                          className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-white"
                          title="Retry"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[#FF8A00]" />
                        </button>
                      </div>
                    )}

                    {(asset.status === "GENERATING_METADATA" ||
                      asset.status === "UPSCALING" ||
                      asset.status === "ENHANCING") && (
                      <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF6A00]/20 border border-[#FF6A00]/40 text-[#FF8A00] text-[11px] font-semibold animate-pulse">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{asset.status.replace("_", " ")}</span>
                      </span>
                    )}

                    {asset.status === "WAITING" && (
                      <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[#74747D] text-[11px]">
                        Waiting
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {assets.length === 0 && (
              <div className="p-8 text-center text-xs text-[#74747D]">
                No assets loaded in the workspace. Upload images to begin bulk processing.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
