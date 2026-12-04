import React from "react";
import {
  Upload,
  Settings as SettingsIcon,
  CheckCircle2,
  AlertCircle,
  Clock,
  Zap,
  Play,
  Pause,
  Menu,
  Sparkles,
} from "lucide-react";
import { NavTab } from "./Sidebar";

interface TopBarProps {
  imagesLoaded: number;
  completedCount: number;
  failedCount: number;
  isQueueRunning: boolean;
  isQueuePaused: boolean;
  activeWorkers: number;
  apiStatus: "connected" | "unconfigured" | "testing" | "error";
  onOpenSettings: () => void;
  onQuickUpload: () => void;
  onToggleQueue?: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenMobileDrawer?: () => void;
  currentTab?: NavTab;
}

export const TopBar: React.FC<TopBarProps> = ({
  imagesLoaded,
  completedCount,
  failedCount,
  isQueueRunning,
  isQueuePaused,
  activeWorkers,
  apiStatus,
  onOpenSettings,
  onQuickUpload,
  onToggleQueue,
  onNavigate,
  onOpenMobileDrawer,
  currentTab = "dashboard",
}) => {
  const getTabLabel = (tab?: string) => {
    switch (tab) {
      case "dashboard":
        return "Dashboard";
      case "upscale":
        return "8K Upscale";
      case "vector":
        return "Vector Studio (SVG)";
      case "metadata":
        return "Metadata Studio";
      case "bulk":
        return "Bulk Queue";
      case "results":
        return "Results";
      case "export":
        return "Export Center";
      case "history":
        return "History";
      case "settings":
        return "Settings";
      default:
        return "Studio Pro";
    }
  };

  return (
    <header
      id="app-topbar"
      className="h-14 sm:h-16 bg-[#0D0D0F] border-b border-white/7 px-3 sm:px-6 flex items-center justify-between select-none z-10 shrink-0"
    >
      {/* Left: Mobile Brand / Desktop Workspace breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {/* Mobile Hamburger Drawer Button */}
        {onOpenMobileDrawer && (
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            className="md:hidden p-2 -ml-1 text-[#B8B8BE] hover:text-white hover:bg-white/5 rounded-xl transition-colors active:scale-95"
            title="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* Mobile Brand & Current View */}
        <div className="flex md:hidden items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#FF4D00] to-[#FF8A00] p-0.5 flex items-center justify-center shrink-0">
            <div className="w-full h-full bg-[#111114] rounded-[6px] flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-[#FF8A00]" />
            </div>
          </div>
          <span className="text-xs font-bold text-white truncate">
            {getTabLabel(currentTab)}
          </span>
        </div>

        {/* Desktop Breadcrumb */}
        <div className="hidden md:flex items-center gap-2 text-xs font-medium text-[#74747D]">
          <span>Workspace</span>
          <span>/</span>
          <span className="text-white font-semibold">Microstock Production Studio</span>
        </div>

        {/* Queue status badge */}
        <div className="hidden md:flex items-center">
          {isQueueRunning ? (
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#FF6A00]/10 border border-[#FF6A00]/25 text-[#FF8A00] text-xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF8A00] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF6A00]"></span>
              </span>
              <span>
                {isQueuePaused ? "Queue Paused" : `Processing (${activeWorkers} active)`}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/7 text-[#74747D] text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#74747D]" />
              <span>Queue Idle</span>
            </div>
          )}
        </div>
      </div>

      {/* Right: Metrics & Actions */}
      <div className="flex items-center gap-3">
        {/* Statistics Pills */}
        <div className="hidden lg:flex items-center gap-2 bg-[#151518] px-3 py-1.5 rounded-xl border border-white/7 text-xs">
          <div
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-1.5 cursor-pointer hover:text-white transition-colors"
          >
            <Clock className="w-3.5 h-3.5 text-[#B8B8BE]" />
            <span className="text-[#B8B8BE]">Loaded:</span>
            <span className="font-semibold text-white">{imagesLoaded}</span>
          </div>

          <div className="w-px h-3.5 bg-white/10" />

          <div
            onClick={() => onNavigate("results")}
            className="flex items-center gap-1.5 cursor-pointer hover:text-white transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[#B8B8BE]">Done:</span>
            <span className="font-semibold text-emerald-400">{completedCount}</span>
          </div>

          {failedCount > 0 && (
            <>
              <div className="w-px h-3.5 bg-white/10" />
              <div
                onClick={() => onNavigate("bulk")}
                className="flex items-center gap-1.5 cursor-pointer text-red-400"
              >
                <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                <span>Failed:</span>
                <span className="font-semibold">{failedCount}</span>
              </div>
            </>
          )}
        </div>

        {/* API Status */}
        <button
          id="api-status-indicator"
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl bg-[#151518] border border-white/7 text-xs hover:border-white/15 transition-all text-[#B8B8BE] shrink-0"
          title="Click to configure Gemini API"
        >
          <Zap
            className={`w-3.5 h-3.5 ${
              apiStatus === "connected"
                ? "text-emerald-400"
                : apiStatus === "testing"
                ? "text-[#FF8A00] animate-pulse"
                : "text-[#74747D]"
            }`}
          />
          <span className="hidden sm:inline">
            {apiStatus === "connected"
              ? "Gemini Ready"
              : apiStatus === "testing"
              ? "Testing..."
              : "API Config"}
          </span>
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              apiStatus === "connected"
                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                : apiStatus === "testing"
                ? "bg-[#FF8A00]"
                : "bg-amber-400"
            }`}
          />
        </button>

        {/* Quick Upload Button (Native touch label for mobile & desktop) */}
        <label
          id="topbar-upload-btn"
          htmlFor="app-quick-upload-input"
          className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Upload</span>
        </label>

        {/* Settings button */}
        <button
          id="topbar-settings-btn"
          onClick={onOpenSettings}
          className="p-2 rounded-xl bg-[#151518] border border-white/7 text-[#B8B8BE] hover:text-white hover:bg-white/10 transition-colors shrink-0"
          title="Settings"
        >
          <SettingsIcon className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
