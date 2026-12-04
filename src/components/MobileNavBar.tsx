import React from "react";
import {
  LayoutDashboard,
  Maximize2,
  FileText,
  Layers,
  Menu,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { NavTab } from "./Sidebar";

interface MobileNavBarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  totalAssets: number;
  completedAssets: number;
  failedAssets: number;
  isQueueRunning: boolean;
  onOpenDrawer: () => void;
  isDrawerOpen: boolean;
}

export const MobileNavBar: React.FC<MobileNavBarProps> = ({
  currentTab,
  onSelectTab,
  totalAssets,
  completedAssets,
  failedAssets,
  isQueueRunning,
  onOpenDrawer,
  isDrawerOpen,
}) => {
  const tabs = [
    {
      id: "dashboard" as NavTab,
      label: "Home",
      icon: LayoutDashboard,
      badge: totalAssets > 0 ? totalAssets : undefined,
    },
    {
      id: "upscale" as NavTab,
      label: "8K Upscale",
      icon: Maximize2,
      specialBadge: "8K",
    },
    {
      id: "metadata" as NavTab,
      label: "Metadata",
      icon: FileText,
    },
    {
      id: "bulk" as NavTab,
      label: "Bulk",
      icon: Layers,
      isPulse: isQueueRunning,
    },
  ];

  return (
    <nav
      id="mobile-bottom-nav"
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D0D0F]/95 backdrop-blur-xl border-t border-white/10 px-2 pt-1 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-[0_-8px_25px_rgba(0,0,0,0.6)] select-none"
    >
      <div className="flex items-center justify-around gap-1 max-w-lg mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id && !isDrawerOpen;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all active:scale-90 relative ${
                isActive
                  ? "text-[#FF8A00]"
                  : "text-[#8A8A93] hover:text-[#B8B8BE]"
              }`}
            >
              {/* Active glow indicator */}
              {isActive && (
                <span className="absolute -top-1 w-8 h-1 rounded-full bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] shadow-[0_0_8px_rgba(255,106,0,0.8)]" />
              )}

              <div className="relative flex items-center justify-center">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? "scale-110 text-[#FF8A00]" : ""
                  }`}
                />

                {/* Counter / Special Badges */}
                {tab.specialBadge && (
                  <span className="absolute -top-1.5 -right-3 px-1 py-0.2 rounded bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-black font-extrabold text-[8px] leading-tight shadow-sm">
                    {tab.specialBadge}
                  </span>
                )}

                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 px-1.5 py-0.2 rounded-full bg-white/15 text-white font-bold text-[8px] min-w-4 text-center leading-tight">
                    {tab.badge > 99 ? "99+" : tab.badge}
                  </span>
                )}

                {tab.isPulse && (
                  <span className="absolute -top-1 -right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF8A00] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF6A00]"></span>
                  </span>
                )}
              </div>

              <span
                className={`text-[10px] mt-1 font-medium tracking-tight ${
                  isActive ? "text-white font-semibold" : "text-[#74747D]"
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}

        {/* More / Menu Drawer Toggle */}
        <button
          type="button"
          onClick={onOpenDrawer}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all active:scale-90 relative ${
            isDrawerOpen ||
            ["results", "export", "history", "settings"].includes(currentTab)
              ? "text-[#FF8A00]"
              : "text-[#8A8A93] hover:text-[#B8B8BE]"
          }`}
        >
          {isDrawerOpen && (
            <span className="absolute -top-1 w-8 h-1 rounded-full bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] shadow-[0_0_8px_rgba(255,106,0,0.8)]" />
          )}

          <div className="relative flex items-center justify-center">
            <Menu className="w-5 h-5" />

            {/* Notification badge if completed or failed assets exist */}
            {failedAssets > 0 ? (
              <span className="absolute -top-1.5 -right-2 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-[#0D0D0F]" />
            ) : completedAssets > 0 ? (
              <span className="absolute -top-1.5 -right-2 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0D0D0F]" />
            ) : null}
          </div>

          <span
            className={`text-[10px] mt-1 font-medium tracking-tight ${
              isDrawerOpen ||
              ["results", "export", "history", "settings"].includes(currentTab)
                ? "text-white font-semibold"
                : "text-[#74747D]"
            }`}
          >
            Menu
          </span>
        </button>
      </div>
    </nav>
  );
};
