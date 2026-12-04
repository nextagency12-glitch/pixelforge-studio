import React from "react";
import {
  X,
  LayoutDashboard,
  Maximize2,
  FileText,
  Layers,
  CheckCircle2,
  Download,
  History,
  Settings,
  Sparkles,
  Zap,
  Hash,
  Upload,
  Shapes,
} from "lucide-react";
import { NavTab } from "./Sidebar";

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  totalAssets: number;
  completedAssets: number;
  failedAssets: number;
  apiStatus: "connected" | "unconfigured" | "testing" | "error";
  onOpenSettings: () => void;
  onQuickUpload: () => void;
  onOpenRenameModal?: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({
  isOpen,
  onClose,
  currentTab,
  onSelectTab,
  totalAssets,
  completedAssets,
  failedAssets,
  apiStatus,
  onOpenSettings,
  onQuickUpload,
  onOpenRenameModal,
}) => {
  if (!isOpen) return null;

  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    onClose();
  };

  const navSections = [
    {
      title: "Core Workflows",
      items: [
        {
          id: "dashboard" as NavTab,
          label: "Dashboard",
          subtitle: "Asset overview & management",
          icon: LayoutDashboard,
          badge: totalAssets > 0 ? `${totalAssets} items` : undefined,
        },
        {
          id: "upscale" as NavTab,
          label: "Upscale Studio (8K UHD)",
          subtitle: "Anti-rejection AI & upscaling to 7680px",
          icon: Maximize2,
          highlight: true,
        },
        {
          id: "vector" as NavTab,
          label: "Vector Studio (JPG to SVG)",
          subtitle: "Konversi raster ke vektor SVG murni",
          icon: Shapes,
          badge: "SVG",
          badgeColor: "cyan",
        },
        {
          id: "metadata" as NavTab,
          label: "Metadata Studio",
          subtitle: "AI SEO titles, descriptions & keywords",
          icon: FileText,
        },
        {
          id: "bulk" as NavTab,
          label: "Bulk Processor",
          subtitle: "Batch queue engine & concurrency",
          icon: Layers,
        },
      ],
    },
    {
      title: "Export & History",
      items: [
        {
          id: "results" as NavTab,
          label: "Completed Results",
          subtitle: "Inspect finished processed assets",
          icon: CheckCircle2,
          badge: completedAssets > 0 ? `${completedAssets} done` : undefined,
          badgeColor: "emerald",
        },
        {
          id: "export" as NavTab,
          label: "Export Center",
          subtitle: "Adobe Stock CSV, ZIP archive, & JSON",
          icon: Download,
        },
        {
          id: "history" as NavTab,
          label: "Processing History",
          subtitle: "Past batch logs and statistics",
          icon: History,
        },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
      />

      {/* Drawer Content */}
      <div className="relative bg-[#111114] border-t border-white/10 rounded-t-3xl max-h-[85vh] overflow-y-auto flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-300 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {/* Handle bar */}
        <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto my-3 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-2 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF4D00] to-[#FF8A00] p-0.5 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(255,106,0,0.35)]">
              <div className="w-full h-full bg-[#111114] rounded-[10px] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#FF8A00]" />
              </div>
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-1.5">
                PixelForge
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#FF6A00]/20 text-[#FF8A00] font-semibold">
                  8K PRO
                </span>
              </div>
              <div className="text-[11px] text-[#74747D]">Microstock Production Studio</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#74747D] hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Actions Row */}
        <div className="p-4 grid grid-cols-2 gap-2 border-b border-white/5">
          <label
            htmlFor="app-quick-upload-input"
            onClick={() => {
              // Delay closing slightly so iOS Safari / Android native file picker triggers reliably
              setTimeout(() => onClose(), 250);
            }}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white text-xs font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] active:scale-95 transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Images</span>
          </label>

          {onOpenRenameModal && (
            <button
              type="button"
              onClick={() => {
                onOpenRenameModal();
                onClose();
              }}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:text-white text-xs font-semibold active:scale-95 transition-all"
            >
              <Hash className="w-4 h-4 text-cyan-400" />
              <span>Rename Urut</span>
            </button>
          )}
        </div>

        {/* Navigation Sections */}
        <div className="p-4 space-y-4">
          {navSections.map((sec) => (
            <div key={sec.title} className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#74747D] px-2">
                {sec.title}
              </div>
              <div className="space-y-1">
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentTab === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl transition-all text-left active:scale-[0.98] ${
                        isActive
                          ? "bg-[#19191D] border border-[#FF6A00]/40 text-white shadow-sm"
                          : "hover:bg-white/5 border border-transparent text-[#B8B8BE]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive
                              ? "bg-[#FF6A00]/20 text-[#FF8A00]"
                              : "bg-white/5 text-[#8A8A93]"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-medium truncate ${
                              isActive ? "text-white font-semibold" : ""
                            }`}
                          >
                            {item.label}
                          </div>
                          <div className="text-[10px] text-[#74747D] truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>

                      {item.badge && (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            item.badgeColor === "emerald"
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25"
                              : item.badgeColor === "cyan"
                              ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/25"
                              : "bg-white/10 text-white"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Settings & API Config Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onClose();
              }}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-[#151518] border border-white/7 hover:border-white/15 text-white active:scale-[0.98] transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[#B8B8BE]">
                  <Settings className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">Settings & API</div>
                  <div className="text-[10px] text-[#74747D]">
                    Gemini API, Default Upscale (8K), Presets
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/40 text-[10px] border border-white/5">
                <Zap
                  className={`w-3 h-3 ${
                    apiStatus === "connected"
                      ? "text-emerald-400"
                      : apiStatus === "testing"
                      ? "text-[#FF8A00]"
                      : "text-amber-400"
                  }`}
                />
                <span className="text-[#B8B8BE] font-mono">
                  {apiStatus === "connected" ? "Ready" : "Config"}
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="px-5 py-3 border-t border-white/5 flex items-center justify-between text-[11px] text-[#74747D]">
          <span>Microstock Anti-Rejection Engine</span>
          <span className="font-mono text-[#FF8A00]">v2.5 (8K Support)</span>
        </div>
      </div>
    </div>
  );
};
