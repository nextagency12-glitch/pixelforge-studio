import React, { useState, useEffect, useRef, useCallback } from "react";
import { Sidebar, NavTab } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ToastContainer, ToastMessage } from "./components/ToastContainer";
import { DashboardView } from "./components/DashboardView";
import { UpscaleStudioView } from "./components/UpscaleStudioView";
import { MetadataStudioView } from "./components/MetadataStudioView";
import { BulkProcessorView } from "./components/BulkProcessorView";
import { ResultsView } from "./components/ResultsView";
import { ExportCenterView } from "./components/ExportCenterView";
import { HistoryView } from "./components/HistoryView";
import { SettingsModal } from "./components/SettingsModal";
import { InspectModal } from "./components/InspectModal";
import { MobileNavBar } from "./components/MobileNavBar";
import { MobileDrawer } from "./components/MobileDrawer";
import { VectorStudioView } from "./components/VectorStudioView";

import { AssetItem, AppSettings, JobHistoryItem } from "./types";
import {
  loadSettings,
  saveSettings,
  loadJobHistory,
  saveJobHistory,
  getAllAssetsFromDB,
  saveAssetToDB,
  saveAllAssetsToDB,
  deleteAssetFromDB,
  clearAllAssetsFromDB,
} from "./services/storage";
import { QueueEngine, BulkWorkflow, BulkOverrides } from "./services/queueEngine";

export function App() {
  // Navigation State
  const [currentTab, setCurrentTab] = useState<NavTab>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Core Data State
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedAsset, setSelectedAsset] = useState<AssetItem | null>(null);
  const [inspectAsset, setInspectAsset] = useState<AssetItem | null>(null);

  // Settings & History
  const [settings, setSettings] = useState<AppSettings>(loadSettings());
  const [history, setHistory] = useState<JobHistoryItem[]>(loadJobHistory());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // API Status
  const [apiStatus, setApiStatus] = useState<"connected" | "unconfigured" | "testing" | "error">("unconfigured");

  // Queue Processing State
  const [isQueueRunning, setIsQueueRunning] = useState(false);
  const [isQueuePaused, setIsQueuePaused] = useState(false);
  const [activeWorkers, setActiveWorkers] = useState(0);
  const [bulkWorkflow, setBulkWorkflow] = useState<BulkWorkflow>("metadata_upscale");

  // Toast Notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // Upload trigger ref for topbar quick upload
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const addToast = useCallback(
    (title: string, message?: string, type: ToastMessage["type"] = "info") => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, title, message, type }]);

      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
      toastTimeoutRef.current.set(id, timer);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimeoutRef.current.get(id);
    if (timer) clearTimeout(timer);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Queue Engine Instance Ref
  const queueEngineRef = useRef<QueueEngine | null>(null);

  // Initialize or update QueueEngine callbacks
  useEffect(() => {
    const engine = new QueueEngine(settings, {
      onAssetUpdated: (updated) => {
        setAssets((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
        if (selectedAsset && selectedAsset.id === updated.id) {
          setSelectedAsset(updated);
        }
      },
      onQueueStateChanged: (running, paused) => {
        setIsQueueRunning(running);
        setIsQueuePaused(paused);
        const st = engine.getStatus();
        setActiveWorkers(st.activeWorkers);
      },
      onAssetCompleted: (completed) => {
        addToast(
          "Asset Processed",
          `${completed.filename} completed successfully`,
          "success"
        );
      },
      onAssetFailed: (failed, err) => {
        addToast("Asset Failed", `${failed.filename}: ${err}`, "error");
      },
      onBatchFinished: (completedCount, failedCount) => {
        addToast(
          "Batch Processing Finished",
          `Completed: ${completedCount}, Failed: ${failedCount}`,
          failedCount > 0 ? "warning" : "success"
        );

        // Record into history
        const newHistoryItem: JobHistoryItem = {
          id: `job_${Date.now()}`,
          timestamp: Date.now(),
          name: `Batch Job (${completedCount + failedCount} assets)`,
          totalImages: completedCount + failedCount,
          completedCount,
          failedCount,
          durationMs: 0,
          exported: false,
        };

        setHistory((prev) => {
          const next = [newHistoryItem, ...prev].slice(0, 50);
          saveJobHistory(next);
          return next;
        });
      },
    });

    engine.setWorkflow(bulkWorkflow);
    queueEngineRef.current = engine;
  }, [settings, bulkWorkflow, selectedAsset, addToast]);

  // Keep assets synchronized with queue engine lookup
  useEffect(() => {
    if (queueEngineRef.current) {
      queueEngineRef.current.registerAssets(assets);
    }
  }, [assets]);

  // Initial Load from IndexedDB and Check Gemini Connection
  useEffect(() => {
    let mounted = true;

    async function initWorkspace() {
      try {
        const stored = await getAllAssetsFromDB();
        if (mounted && stored.length > 0) {
          // Re-create object URLs from stored blobs
          const hydrated = stored.map((a) => {
            if (a.originalBlob && !a.originalUrl) {
              a.originalUrl = URL.createObjectURL(a.originalBlob);
            }
            if (a.processedBlob && !a.processedUrl) {
              a.processedUrl = URL.createObjectURL(a.processedBlob);
            }
            return a;
          });
          setAssets(hydrated);
        }
      } catch (err) {
        console.warn("Could not load assets from DB:", err);
      }

      // Check Gemini API Status
      if (!settings.customApiKey?.trim()) {
        if (mounted) setApiStatus("unconfigured");
      } else {
        try {
          const res = await fetch("/api/gemini/test-connection", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ customApiKey: settings.customApiKey.trim() }),
          });
          const data = await res.json();
          if (mounted) {
            if (res.ok && data.success) {
              setApiStatus("connected");
            } else {
              setApiStatus("unconfigured");
            }
          }
        } catch {
          if (mounted) setApiStatus("unconfigured");
        }
      }
    }

    initWorkspace();
    return () => {
      mounted = false;
    };
  }, []);

  // Handlers for assets
  const handleImagesAdded = async (newAssets: AssetItem[]) => {
    setAssets((prev) => [...prev, ...newAssets]);
    try {
      await saveAllAssetsToDB(newAssets);
    } catch (err) {
      console.warn("Could not save to IndexedDB:", err);
    }
    if (!selectedAsset && newAssets.length > 0) {
      setSelectedAsset(newAssets[0]);
    }
    addToast(
      "Gambar Berhasil Ditambahkan",
      `Berhasil memuat ${newAssets.length} gambar ke workspace`,
      "success"
    );
  };

  const handleDeleteAsset = async (id: string) => {
    setAssets((prev) => prev.filter((a) => a.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    if (selectedAsset?.id === id) {
      setSelectedAsset(null);
    }
    if (inspectAsset?.id === id) {
      setInspectAsset(null);
    }
    await deleteAssetFromDB(id);
  };

  const handleDeleteSelected = async () => {
    const idsToDelete: string[] = Array.from(selectedIds);
    setAssets((prev) => prev.filter((a) => !selectedIds.has(a.id)));
    setSelectedIds(new Set());
    for (const id of idsToDelete) {
      await deleteAssetFromDB(id);
    }
    addToast("Deleted", `Removed ${idsToDelete.length} selected assets`, "info");
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(assets.map((a) => a.id)));
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleAssetUpdated = (updated: AssetItem) => {
    setAssets((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    if (selectedAsset && selectedAsset.id === updated.id) {
      setSelectedAsset(updated);
    }
  };

  const handleBatchAssetsUpdated = async (updatedAssets: AssetItem[]) => {
    const updatedMap = new Map(updatedAssets.map((a) => [a.id, a]));
    setAssets((prev) =>
      prev.map((item) => updatedMap.get(item.id) || item)
    );
    if (selectedAsset && updatedMap.has(selectedAsset.id)) {
      setSelectedAsset(updatedMap.get(selectedAsset.id)!);
    }
    await saveAllAssetsToDB(updatedAssets);
  };

  // Queue Control Handlers
  const handleStartBulkQueue = (
    ids?: string[],
    workflow?: BulkWorkflow,
    overrides?: BulkOverrides
  ) => {
    if (!queueEngineRef.current) return;
    const targetWf = workflow || bulkWorkflow;
    if (workflow) {
      setBulkWorkflow(workflow);
    }
    queueEngineRef.current.setWorkflow(targetWf);
    queueEngineRef.current.registerAssets(assets);
    queueEngineRef.current.start(ids, overrides);
  };

  const handlePauseQueue = () => {
    queueEngineRef.current?.pause();
  };

  const handleResumeQueue = () => {
    queueEngineRef.current?.resume();
  };

  const handleCancelQueue = () => {
    queueEngineRef.current?.cancel();
    addToast("Queue Cancelled", "Active batch job stopped", "info");
  };

  const handleRetryFailed = () => {
    queueEngineRef.current?.retryFailed();
    addToast("Retrying", "Re-enqueued all failed items", "info");
  };

  const handleClearCompleted = () => {
    setAssets((prev) => prev.filter((a) => a.status !== "COMPLETED"));
    addToast("Cleared", "Removed completed items from active view", "info");
  };

  const handleRetrySingle = (asset: AssetItem) => {
    const updated: AssetItem = { ...asset, status: "WAITING", error: undefined };
    handleAssetUpdated(updated);
    handleStartBulkQueue([asset.id]);
  };

  // Settings Handlers
  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    saveSettings(newSettings);
    queueEngineRef.current?.updateSettings(newSettings);
  };

  // History Handlers
  const handleClearHistory = () => {
    setHistory([]);
    saveJobHistory([]);
    addToast("History Cleared", "Past job logs removed", "info");
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveJobHistory(next);
      return next;
    });
  };

  // Quick file upload from hidden topbar input
  const handleQuickUploadFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    import("./services/imageProcessing").then(async ({ createImmediateThumbnail }) => {
      const newAssets: AssetItem[] = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        try {
          const { thumbnailUrl, width, height, megapixels, actualBlob, actualMime } =
            await createImmediateThumbnail(file);
          const blobToStore = actualBlob || file;
          newAssets.push({
            id: `asset_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
            filename: file.name,
            fileSize: blobToStore.size,
            fileType: actualMime || file.type || "image/jpeg",
            widthOriginal: width,
            heightOriginal: height,
            megapixels,
            thumbnailUrl,
            originalBlob: blobToStore,
            originalUrl: URL.createObjectURL(blobToStore),
            status: "WAITING",
            createdAt: Date.now(),
          });
        } catch (e) {
          console.warn("Upload thumb error:", e);
        }
      }
      if (newAssets.length > 0) {
        handleImagesAdded(newAssets);
      } else {
        addToast("Format Gambar", "Pastikan memilih file gambar valid (JPG, PNG, WEBP, HEIC)", "warning");
      }
    });
  };

  const handleUploadRawFiles = async (files: File[]) => {
    const { createImmediateThumbnail } = await import("./services/imageProcessing");
    const newAssets: AssetItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const { thumbnailUrl, width, height, megapixels, actualBlob, actualMime } =
          await createImmediateThumbnail(file);
        const blobToStore = actualBlob || file;
        newAssets.push({
          id: `asset_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          filename: file.name,
          fileSize: blobToStore.size,
          fileType: actualMime || file.type || "image/jpeg",
          widthOriginal: width,
          heightOriginal: height,
          megapixels,
          thumbnailUrl,
          originalBlob: blobToStore,
          originalUrl: URL.createObjectURL(blobToStore),
          status: "WAITING",
          createdAt: Date.now(),
        });
      } catch (e) {
        console.warn("Upload raw thumb error:", e);
      }
    }
    if (newAssets.length > 0) {
      await handleImagesAdded(newAssets);
    } else {
      addToast("Format Gambar", "Pastikan memilih file gambar valid (JPG, PNG, WEBP, HEIC)", "warning");
    }
  };

  const handleAddConvertedSvgAsset = async (
    svgBlob: Blob,
    filename: string,
    width: number,
    height: number
  ) => {
    const url = URL.createObjectURL(svgBlob);
    const newAsset: AssetItem = {
      id: `asset_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      filename,
      fileSize: svgBlob.size,
      fileType: "image/svg+xml",
      widthOriginal: width,
      heightOriginal: height,
      megapixels: Number(((width * height) / 1000000).toFixed(2)),
      thumbnailUrl: url,
      originalBlob: svgBlob,
      originalUrl: url,
      processedBlob: svgBlob,
      processedUrl: url,
      widthOutput: width,
      heightOutput: height,
      status: "COMPLETED",
      createdAt: Date.now(),
      completedAt: Date.now(),
      scaleMode: "CUSTOM",
      metadata: {
        assetId: "",
        filename,
        title: filename.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " "),
        description: `Vector graphic illustration created with PixelForge SVG Vectorizer. High precision scalable vector paths.`,
        keywords: ["vector", "svg", "illustration", "graphic", "design", "scalable", "art", "isolated", "digital"],
        primaryKeywords: ["vector", "svg", "illustration"],
        secondaryKeywords: ["graphic", "design", "scalable"],
        category: "Vectors",
        contentType: "Vector",
        orientation: width >= height ? "Horizontal" : "Vertical",
        commercialEditorial: "Commercial",
      },
    };
    newAsset.metadata!.assetId = newAsset.id;
    await handleImagesAdded([newAsset]);
  };

  const completedCount = assets.filter((a) => a.status === "COMPLETED").length;
  const failedCount = assets.filter((a) => a.status === "FAILED").length;

  return (
    <div className="flex h-[100dvh] w-full max-w-full overflow-hidden bg-[#090909] text-[#B8B8BE] font-sans antialiased relative">
      {/* Accessible file input for TopBar Quick Upload */}
      <input
        id="app-quick-upload-input"
        type="file"
        ref={uploadInputRef}
        multiple
        accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif,.svg"
        onChange={(e) => {
          handleQuickUploadFiles(e.target.files);
          e.target.value = "";
        }}
        className="sr-only"
      />

      {/* Desktop Sidebar (hidden on mobile) */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === "settings") {
            setIsSettingsOpen(true);
          } else {
            setCurrentTab(tab);
          }
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        totalAssets={assets.length}
        completedAssets={completedCount}
        isQueueRunning={isQueueRunning}
      />

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden w-full max-w-full">
        {/* TopBar */}
        <TopBar
          imagesLoaded={assets.length}
          completedCount={completedCount}
          failedCount={failedCount}
          isQueueRunning={isQueueRunning}
          isQueuePaused={isQueuePaused}
          activeWorkers={activeWorkers}
          apiStatus={apiStatus}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onQuickUpload={() => uploadInputRef.current?.click()}
          onNavigate={(tab) => setCurrentTab(tab)}
          onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
          currentTab={currentTab}
        />

        {/* Dynamic Main View Area - Smooth scrolling, no horizontal scroll, comfortable mobile padding */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 md:p-6 pb-28 md:pb-6 bg-[#090909] w-full max-w-full">
          <div className="max-w-7xl mx-auto w-full min-w-0">
            {currentTab === "dashboard" && (
              <DashboardView
                assets={assets}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                onSelectAll={handleSelectAll}
                onDeselectAll={handleDeselectAll}
                onDeleteAsset={handleDeleteAsset}
                onDeleteSelected={handleDeleteSelected}
                onImagesAdded={handleImagesAdded}
                onNavigate={setCurrentTab}
                onOpenMetadataEditor={(asset) => {
                  setSelectedAsset(asset);
                  setCurrentTab("metadata");
                }}
                onOpenUpscaleStudio={(asset) => {
                  setSelectedAsset(asset);
                  setCurrentTab("upscale");
                }}
                onOpenVectorStudio={(asset) => {
                  setSelectedAsset(asset);
                  setCurrentTab("vector");
                }}
                onInspectAsset={(asset) => setInspectAsset(asset)}
                onStartBulkQueue={handleStartBulkQueue}
                onBatchAssetsUpdated={handleBatchAssetsUpdated}
                onNotify={addToast}
              />
            )}

            {currentTab === "upscale" && (
              <UpscaleStudioView
                assets={assets}
                selectedAsset={selectedAsset}
                onSelectAsset={setSelectedAsset}
                settings={settings}
                onUpdateSettings={setSettings}
                onAssetUpdated={handleAssetUpdated}
                onStartBulkQueue={handleStartBulkQueue}
                onNavigate={setCurrentTab}
                onNotify={addToast}
              />
            )}

            {currentTab === "vector" && (
              <VectorStudioView
                assets={assets}
                currentAsset={selectedAsset}
                onSelectAsset={setSelectedAsset}
                onAddAssets={handleUploadRawFiles}
                onAddConvertedSvgAsset={handleAddConvertedSvgAsset}
                onNotify={addToast}
              />
            )}

            {currentTab === "metadata" && (
              <MetadataStudioView
                assets={assets}
                selectedAsset={selectedAsset}
                onSelectAsset={setSelectedAsset}
                settings={settings}
                onUpdateSettings={setSettings}
                onAssetUpdated={handleAssetUpdated}
                onStartBulkQueue={handleStartBulkQueue}
                onNavigate={setCurrentTab}
                onNotify={addToast}
              />
            )}

            {currentTab === "bulk" && (
              <BulkProcessorView
                assets={assets}
                isQueueRunning={isQueueRunning}
                isQueuePaused={isQueuePaused}
                activeWorkers={activeWorkers}
                workflow={bulkWorkflow}
                onSetWorkflow={setBulkWorkflow}
                settings={settings}
                onUpdateSettings={setSettings}
                onStartQueue={() => handleStartBulkQueue()}
                onPauseQueue={handlePauseQueue}
                onResumeQueue={handleResumeQueue}
                onCancelQueue={handleCancelQueue}
                onRetryFailed={handleRetryFailed}
                onClearCompleted={handleClearCompleted}
                onRetrySingle={handleRetrySingle}
              />
            )}

            {currentTab === "results" && (
              <ResultsView
                assets={assets}
                onInspectAsset={(asset) => setInspectAsset(asset)}
                onNotify={addToast}
              />
            )}

            {currentTab === "export" && (
              <ExportCenterView
                assets={assets}
                selectedIds={selectedIds}
                onNotify={addToast}
              />
            )}

            {currentTab === "history" && (
              <HistoryView
                history={history}
                onClearHistory={handleClearHistory}
                onDeleteHistoryItem={handleDeleteHistoryItem}
              />
            )}
          </div>
        </main>
      </div>

      {/* Inspect Modal */}
      {inspectAsset && (
        <InspectModal
          asset={inspectAsset}
          onClose={() => setInspectAsset(null)}
          onOpenUpscaleStudio={(asset) => {
            setSelectedAsset(asset);
            setCurrentTab("upscale");
          }}
          onOpenMetadataStudio={(asset) => {
            setSelectedAsset(asset);
            setCurrentTab("metadata");
          }}
          onOpenVectorStudio={(asset) => {
            setSelectedAsset(asset);
            setCurrentTab("vector");
          }}
        />
      )}

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onNotify={addToast}
      />

      {/* Global Toast Stack */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Mobile Bottom Navigation Bar */}
      <MobileNavBar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === "settings") {
            setIsSettingsOpen(true);
          } else {
            setCurrentTab(tab);
          }
        }}
        totalAssets={assets.length}
        completedAssets={completedCount}
        failedAssets={failedCount}
        isQueueRunning={isQueueRunning}
        onOpenDrawer={() => setIsMobileDrawerOpen(true)}
        isDrawerOpen={isMobileDrawerOpen}
      />

      {/* Mobile Drawer Menu Sheet */}
      <MobileDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === "settings") {
            setIsSettingsOpen(true);
          } else {
            setCurrentTab(tab);
          }
        }}
        totalAssets={assets.length}
        completedAssets={completedCount}
        failedAssets={failedCount}
        apiStatus={apiStatus}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onQuickUpload={() => uploadInputRef.current?.click()}
      />
    </div>
  );
}

export default App;
