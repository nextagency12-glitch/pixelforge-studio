import { AppSettings, AssetItem, JobHistoryItem } from "../types";
import { CENTRAL_MODELS } from "../config/models";

const DB_NAME = "PixelForgeDB";
const DB_VERSION = 1;
const STORE_ASSETS = "assets";
const STORE_SETTINGS = "settings";
const STORE_HISTORY = "history";

export const DEFAULT_SETTINGS: AppSettings = {
  aiProvider: "gemini",
  customApiKey: "",
  metadataModel: CENTRAL_MODELS.defaultMetadataModel,
  imageModel: CENTRAL_MODELS.defaultImageModel,
  concurrency: 2,
  retryCount: 2,
  timeoutSeconds: 60,
  defaultUpscaleMode: "AUTO",
  defaultEngine: "fast",
  defaultQualityPreset: "Stock Ready",
  defaultOutputFormat: "image/jpeg",
  jpgQuality: 97,
  defaultKeywordCount: 30,
  targetPlatform: "Universal",
  metadataLanguage: "English",
  autoDownload: "none",
  outputNaming: "suffix",
  customNamingPattern: "{filename}_upscaled",
  aiStrength: 55,
  sharpness: 40,
  denoise: 22,
  detailRecovery: 30,
  compressionCleanup: 35,
  preservationStrength: 88,
};

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// 1. Assets Operations
export async function saveAssetToDB(asset: AssetItem): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_ASSETS, "readwrite");
    const store = tx.objectStore(STORE_ASSETS);
    
    try {
      store.put({
        ...asset,
        originalBlob: asset.originalBlob,
        processedBlob: asset.processedBlob,
      });
    } catch (cloneErr) {
      console.warn("DataClone fallback for asset:", cloneErr);
      // Fallback: save without raw blob if browser cannot clone Blobs in IDB
      store.put({
        ...asset,
        originalBlob: undefined,
        processedBlob: undefined,
      });
    }
    
    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        console.warn("Could not commit asset to IDB:", tx.error);
        resolve();
      };
    });
  } catch (err) {
    console.warn("Could not persist asset to IndexedDB:", err);
  }
}

export async function saveAllAssetsToDB(assets: AssetItem[]): Promise<void> {
  if (!assets || assets.length === 0) return;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_ASSETS, "readwrite");
    const store = tx.objectStore(STORE_ASSETS);

    for (const asset of assets) {
      try {
        store.put({
          ...asset,
          originalBlob: asset.originalBlob,
          processedBlob: asset.processedBlob,
        });
      } catch (cloneErr) {
        console.warn("DataClone fallback in batch:", cloneErr);
        store.put({
          ...asset,
          originalBlob: undefined,
          processedBlob: undefined,
        });
      }
    }

    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        console.warn("Could not commit batch to IDB:", tx.error);
        resolve();
      };
    });
  } catch (err) {
    console.warn("Could not persist batch assets to IndexedDB:", err);
  }
}

export async function loadAssetsFromDB(): Promise<AssetItem[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_ASSETS, "readonly");
    const store = tx.objectStore(STORE_ASSETS);
    const request = store.getAll();

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const records = request.result || [];
        const reconstructed: AssetItem[] = records.map((rec: any) => {
          // Robust deserialization for stored blobs
          let originalBlob = rec.originalBlob;
          if (originalBlob && !(originalBlob instanceof Blob)) {
            try {
              originalBlob = new Blob([originalBlob], { type: rec.fileType || "image/jpeg" });
            } catch (e) {
              console.warn("Could not wrap stored originalBlob into Blob:", e);
            }
          }

          let processedBlob = rec.processedBlob;
          if (processedBlob && !(processedBlob instanceof Blob)) {
            try {
              processedBlob = new Blob([processedBlob], { type: "image/jpeg" });
            } catch (e) {
              console.warn("Could not wrap stored processedBlob into Blob:", e);
            }
          }

          const originalUrl = originalBlob instanceof Blob ? URL.createObjectURL(originalBlob) : rec.originalUrl;
          const processedUrl = processedBlob instanceof Blob ? URL.createObjectURL(processedBlob) : rec.processedUrl;

          return {
            ...rec,
            originalBlob,
            processedBlob,
            originalUrl,
            processedUrl,
          };
        });
        resolve(reconstructed);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn("Failed to load assets from IndexedDB:", err);
    return [];
  }
}

export async function deleteAssetFromDB(id: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_ASSETS, "readwrite");
    tx.objectStore(STORE_ASSETS).delete(id);
  } catch (err) {
    console.warn("Failed to delete asset from IndexedDB:", err);
  }
}

export async function clearAllAssetsFromDB(): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_ASSETS, "readwrite");
    tx.objectStore(STORE_ASSETS).clear();
  } catch (err) {
    console.warn("Failed to clear assets from IndexedDB:", err);
  }
}

export const getAllAssetsFromDB = loadAssetsFromDB;

// 2. Settings Operations
export function loadSettings(): AppSettings {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const local = localStorage.getItem("pixelforge_settings");
      if (local) {
        const parsed = JSON.parse(local);
        // Automatically upgrade deprecated, high-demand, or paid-only models with 0-limit on free tier to current stable recommended model
        if (
          !parsed.metadataModel ||
          parsed.metadataModel.includes("3.1-pro") ||
          parsed.metadataModel.includes("pro-preview") ||
          parsed.metadataModel.includes("3.6-flash") ||
          parsed.metadataModel.includes("2.5-flash") ||
          parsed.metadataModel.includes("2.0-flash") ||
          parsed.metadataModel.includes("1.5-flash") ||
          parsed.metadataModel.includes("3.8-flash")
        ) {
          parsed.metadataModel = CENTRAL_MODELS.defaultMetadataModel;
        }
        if (
          !parsed.imageModel ||
          parsed.imageModel.includes("imagen-3.0")
        ) {
          parsed.imageModel = CENTRAL_MODELS.defaultImageModel;
        }
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    }
  } catch (e) {
    // Ignore parse error
  }
  return DEFAULT_SETTINGS;
}

export function saveSettings(settings: AppSettings): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem("pixelforge_settings", JSON.stringify(settings));
    }
  } catch (e) {
    console.warn("Failed to save settings to localStorage:", e);
  }
}

// 3. History Operations
export function loadJobHistory(): JobHistoryItem[] {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const local = localStorage.getItem("pixelforge_history");
      if (local) {
        return JSON.parse(local);
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveJobHistory(history: JobHistoryItem[]): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem("pixelforge_history", JSON.stringify(history.slice(0, 50)));
    }
  } catch {
    // ignore
  }
}

export async function loadHistoryFromDB(): Promise<JobHistoryItem[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_HISTORY, "readonly");
    const request = tx.objectStore(STORE_HISTORY).getAll();

    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve((request.result || []).reverse());
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    try {
      const local = localStorage.getItem("pixelforge_history");
      return local ? JSON.parse(local) : [];
    } catch {
      return [];
    }
  }
}

export async function saveHistoryItemToDB(item: JobHistoryItem): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_HISTORY, "readwrite");
    tx.objectStore(STORE_HISTORY).put(item);
  } catch {
    try {
      const local = localStorage.getItem("pixelforge_history");
      const list: JobHistoryItem[] = local ? JSON.parse(local) : [];
      list.unshift(item);
      localStorage.setItem("pixelforge_history", JSON.stringify(list.slice(0, 50)));
    } catch {
      // ignore
    }
  }
}

export async function deleteHistoryItemFromDB(id: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_HISTORY, "readwrite");
    tx.objectStore(STORE_HISTORY).delete(id);
  } catch {
    // ignore
  }
}
