import React from "react";
import {
  LayoutDashboard,
  Maximize2,
  FileText,
  Layers,
  CheckCircle2,
  Download,
  History,
  Settings,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Shapes,
} from "lucide-react";

export type NavTab =
  | "dashboard"
  | "upscale"
  | "vector"
  | "metadata"
  | "bulk"
  | "results"
  | "export"
  | "history"
  | "settings";

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  totalAssets: number;
  completedAssets: number;
  isQueueRunning: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  totalAssets,
  completedAssets,
  isQueueRunning,
}) => {
  const navItems = [
    {
      id: "dashboard" as NavTab,
      label: "Dashboard",
      icon: LayoutDashboard,
      badge: totalAssets > 0 ? totalAssets : undefined,
    },
    {
      id: "upscale" as NavTab,
      label: "Upscale Studio",
      icon: Maximize2,
    },
    {
      id: "vector" as NavTab,
      label: "Vector Studio (SVG)",
      icon: Shapes,
      specialBadge: "SVG",
    },
    {
      id: "metadata" as NavTab,
      label: "Metadata Studio",
      icon: FileText,
    },
    {
      id: "bulk" as NavTab,
      label: "Bulk Processor",
      icon: Layers,
      isPulse: isQueueRunning,
    },
    {
      id: "results" as NavTab,
      label: "Results",
      icon: CheckCircle2,
      badge: completedAssets > 0 ? completedAssets : undefined,
    },
    {
      id: "export" as NavTab,
      label: "Export Center",
      icon: Download,
    },
    {
      id: "history" as NavTab,
      label: "History",
      icon: History,
    },
    {
      id: "settings" as NavTab,
      label: "Settings",
      icon: Settings,
    },
  ];

  return (
    <aside
      id="app-sidebar"
      className={`hidden md:flex relative flex-col bg-[#0D0D0F] border-r border-white/7 transition-all duration-300 ease-in-out shrink-0 select-none z-20 ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-white/7">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FF4D00] to-[#FF8A00] p-0.5 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(255,106,0,0.35)]">
            <div className="w-full h-full bg-[#111114] rounded-[10px] flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-[#FF8A00]" />
            </div>
          </div>
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-semibold text-white tracking-tight text-sm truncate">
                PixelForge
              </span>
              <span className="text-[11px] text-[#FF8A00] font-medium tracking-wide uppercase">
                Studio Pro
              </span>
            </div>
          )}
        </div>

        <button
          id="sidebar-toggle-btn"
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg text-[#B8B8BE] hover:text-white hover:bg-white/5 transition-colors"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;

          return (
            <button
              key={item.id}
              id={`nav-${item.id}`}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative ${
                isActive
                  ? "bg-[#19191D] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] border border-white/10"
                  : "text-[#B8B8BE] hover:text-white hover:bg-white/5 border border-transparent"
              }`}
              title={collapsed ? item.label : undefined}
            >
              {/* Left active orange bar accent */}
              {isActive && (
                <div className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-gradient-to-b from-[#FF4D00] to-[#FF8A00]" />
              )}

              <Icon
                className={`w-5 h-5 shrink-0 transition-colors ${
                  isActive ? "text-[#FF8A00]" : "text-[#74747D] group-hover:text-white"
                }`}
              />

              {!collapsed && (
                <span className="truncate flex-1 text-left">{item.label}</span>
              )}

              {/* Badges */}
              {!collapsed && item.specialBadge && (
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  {item.specialBadge}
                </span>
              )}

              {!collapsed && item.badge !== undefined && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-white border border-white/10">
                  {item.badge}
                </span>
              )}

              {item.isPulse && (
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF8A00] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF6A00]"></span>
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Workspace Footer */}
      {!collapsed && (
        <div className="p-3 mx-2 mb-3 rounded-xl bg-[#151518] border border-white/5">
          <div className="text-[11px] font-medium text-[#74747D] uppercase tracking-wider mb-1">
            Engine Mode
          </div>
          <div className="flex items-center justify-between text-xs text-[#B8B8BE]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Microstock Ready
            </span>
            <span className="text-[11px] text-[#FF8A00] font-mono">v2.5</span>
          </div>
        </div>
      )}
    </aside>
  );
};
