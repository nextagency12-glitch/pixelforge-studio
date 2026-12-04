import React, { useState } from "react";
import {
  X,
  Key,
  Sliders,
  Cpu,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  Trash2,
  ExternalLink,
} from "lucide-react";
import { AppSettings, TargetPlatform, MetadataLanguage, UpscaleMode, QualityPreset } from "../types";
import { CENTRAL_MODELS, GEMINI_MODELS } from "../config/models";
import { testGeminiApiKey } from "../services/geminiClient";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
  onNotify: (title: string, message?: string, type?: "success" | "error" | "info" | "warning") => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  onNotify,
}) => {
  if (!isOpen) return null;

  const [form, setForm] = useState<AppSettings>({ ...settings });
  const [showKey, setShowKey] = useState(false);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: "idle" | "success" | "error";
    message: string;
  }>({ status: "idle", message: "" });

  const handleTestKey = async () => {
    setIsTestingKey(true);
    setTestResult({ status: "idle", message: "" });

    try {
      const safeTestModel = form.metadataModel && !form.metadataModel.includes("pro") && !form.metadataModel.includes("3.8-flash") ? form.metadataModel : "gemini-3.1-flash-lite";
      const result = await testGeminiApiKey(form.customApiKey, safeTestModel);
      if (result.success) {
        setTestResult({
          status: "success",
          message: result.message,
        });
        onNotify("API Connection Valid", result.message, "success");
      } else {
        setTestResult({
          status: "error",
          message: result.message || "Connection failed. Please check API Key.",
        });
        onNotify("API Error", result.message || "Connection failed", "error");
      }
    } catch (err: any) {
      setTestResult({
        status: "error",
        message: err?.message || "Failed to reach Gemini API",
      });
    } finally {
      setIsTestingKey(false);
    }
  };

  const handleClearKey = () => {
    setForm({ ...form, customApiKey: "" });
    setTestResult({ status: "idle", message: "" });
    onNotify("API Key Cleared", "Will fall back to server environment variable if set", "info");
  };

  const handleSave = () => {
    onSaveSettings(form);
    onNotify("Settings Saved", "Preferences updated successfully", "success");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        id="settings-modal"
        className="w-full max-w-2xl bg-[#111114] border border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-3.5 sm:p-5 border-b border-white/7 bg-[#151518]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#FF6A00]/10 border border-[#FF6A00]/25 flex items-center justify-center text-[#FF8A00] shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">Studio Settings</h2>
              <p className="text-[10px] sm:text-[11px] text-[#74747D] truncate">
                Configure AI models, API keys, concurrency, and export defaults.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-xl text-[#74747D] hover:text-white hover:bg-white/5 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto text-xs flex-1">
          {/* Section: Gemini API Key */}
          <div className="space-y-3 p-4 rounded-2xl bg-[#151518] border border-white/7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-[#FF8A00]" />
                <h3 className="font-semibold text-white">Google Gemini API Key</h3>
              </div>
              <span className="text-[10px] text-[#74747D]">Stored securely in local browser</span>
            </div>

            <p className="text-[#B8B8BE] text-[11px] leading-relaxed">
              If an API key is configured in the container environment, this field can be left blank. Enter a custom key if you wish to use your own personal quota.
            </p>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? "text" : "password"}
                  value={form.customApiKey || ""}
                  onChange={(e) => setForm({ ...form, customApiKey: e.target.value })}
                  placeholder="AIzaSy... (leave blank to use environment default)"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#19191D] border border-white/10 text-white font-mono placeholder-[#74747D] focus:border-[#FF6A00] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#74747D] hover:text-white"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              <button
                type="button"
                onClick={handleTestKey}
                disabled={isTestingKey}
                className="px-4 py-2.5 rounded-xl bg-[#19191D] hover:bg-white/10 border border-white/10 text-white font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#FF8A00] ${isTestingKey ? "animate-spin" : ""}`} />
                <span>{isTestingKey ? "Testing..." : "Test"}</span>
              </button>

              {form.customApiKey && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="p-2.5 rounded-xl bg-[#19191D] hover:bg-rose-500/20 text-[#74747D] hover:text-rose-400 border border-white/10 transition-colors"
                  title="Clear Key"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {testResult.message && (
              <div
                className={`p-3 rounded-xl flex flex-col gap-1.5 text-[11px] leading-relaxed ${
                  testResult.status === "success"
                    ? "bg-emerald-950/60 border border-emerald-500/30 text-emerald-300"
                    : "bg-rose-950/60 border border-rose-500/30 text-rose-300"
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  {testResult.status === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  )}
                  <span>{testResult.status === "success" ? "Connection Successful" : "API Connection Issue"}</span>
                </div>
                <p className="text-white/85 pl-6">{testResult.message}</p>
                {testResult.status !== "success" &&
                  (testResult.message.includes("denied access") ||
                    testResult.message.includes("403") ||
                    testResult.message.includes("not valid")) && (
                    <div className="mt-1 pl-6">
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FF6A00]/15 border border-[#FF6A00]/30 text-[#FF8A00] hover:bg-[#FF6A00]/25 transition-colors font-medium text-[11px]"
                      >
                        <span>Create API Key at Google AI Studio</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Section: AI Models */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
              <label className="font-semibold text-white flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Metadata Model</span>
              </label>
              <select
                value={form.metadataModel}
                onChange={(e) => setForm({ ...form, metadataModel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white focus:border-[#FF6A00] outline-none"
              >
                {CENTRAL_MODELS.metadataModels.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-[#74747D]">
                Extracts descriptive titles, SEO keywords, and agency taxonomy.
              </p>
              {form.metadataModel?.includes("pro") && (
                <p className="text-[10px] text-[#FFAA00] bg-[#FFAA00]/10 p-2 rounded-lg border border-[#FFAA00]/20">
                  Notice: Pro models have limit: 0 on free tier and require a paid billing account in Google AI Studio. Gemini 3.1 Flash Lite is recommended for standard free keys.
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-2">
              <label className="font-semibold text-white flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#FF8A00]" />
                <span>Image Enhancement Model</span>
              </label>
              <select
                value={form.imageModel}
                onChange={(e) => setForm({ ...form, imageModel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white focus:border-[#FF6A00] outline-none"
              >
                {CENTRAL_MODELS.imageModels.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-[#74747D]">
                Enhances texture clarity without hallucinating new subject identities.
              </p>
            </div>
          </div>

          {/* Section: Queue Concurrency & Retries */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-4">
            <h3 className="font-semibold text-white">Queue Concurrency & Network Tolerances</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[#B8B8BE]">
                  <span>Concurrency Limit:</span>
                  <span className="font-mono text-[#FF8A00] font-bold">{form.concurrency} threads</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="6"
                  value={form.concurrency}
                  onChange={(e) => setForm({ ...form, concurrency: parseInt(e.target.value) })}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[#B8B8BE]">
                  <span>Automatic Retry Attempts:</span>
                  <span className="font-mono text-white font-bold">{form.retryCount} times</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="5"
                  value={form.retryCount}
                  onChange={(e) => setForm({ ...form, retryCount: parseInt(e.target.value) })}
                  className="w-full accent-[#FF6A00] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Section: Defaults & Microstock Target */}
          <div className="p-4 rounded-2xl bg-[#151518] border border-white/7 space-y-3">
            <h3 className="font-semibold text-white">Microstock Defaults</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#B8B8BE] mb-1 font-medium">Default Platform</label>
                <select
                  value={form.targetPlatform}
                  onChange={(e) =>
                    setForm({ ...form, targetPlatform: e.target.value as TargetPlatform })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white focus:border-[#FF6A00] outline-none"
                >
                  <option value="Universal">Universal</option>
                  <option value="Adobe Stock">Adobe Stock</option>
                  <option value="Shutterstock">Shutterstock</option>
                  <option value="Freepik">Freepik</option>
                  <option value="Vecteezy">Vecteezy</option>
                </select>
              </div>

              <div>
                <label className="block text-[#B8B8BE] mb-1 font-medium">Default Upscale</label>
                <select
                  value={form.defaultUpscaleMode}
                  onChange={(e) =>
                    setForm({ ...form, defaultUpscaleMode: e.target.value as UpscaleMode })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white focus:border-[#FF6A00] outline-none"
                >
                  <option value="AUTO">AUTO (Smart Stock ≥4.2 MP)</option>
                  <option value="2X">2X Double (200%)</option>
                  <option value="4X">4X Quad (400%)</option>
                  <option value="4K">4K UHD (3840px)</option>
                  <option value="8K">8K UHD (7680px - Ultra Resolution)</option>
                </select>
              </div>

              <div>
                <label className="block text-[#B8B8BE] mb-1 font-medium">Output Format</label>
                <select
                  value={form.defaultOutputFormat}
                  onChange={(e) => setForm({ ...form, defaultOutputFormat: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#19191D] border border-white/10 text-white focus:border-[#FF6A00] outline-none"
                >
                  <option value="image/jpeg">JPEG (Microstock Standard)</option>
                  <option value="image/png">PNG (Lossless)</option>
                  <option value="image/webp">WEBP</option>
                  <option value="same">Same as Input</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-white/7 bg-[#151518]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#19191D] hover:bg-white/10 text-[#B8B8BE] hover:text-white font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#FF4D00] to-[#FF8A00] text-white font-semibold shadow-[0_0_15px_rgba(255,106,0,0.3)] hover:brightness-110 active:scale-95 transition-all"
          >
            <Save className="w-4 h-4" />
            <span>Save Preferences</span>
          </button>
        </div>
      </div>
    </div>
  );
};
