import React from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  message?: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      id="toast-container"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl bg-[#19191D] border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.5)] text-xs animate-in slide-in-from-bottom-3 duration-200"
        >
          {t.type === "success" && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          {t.type === "error" && (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          )}
          {t.type === "warning" && (
            <AlertCircle className="w-4 h-4 text-[#FF8A00] shrink-0 mt-0.5" />
          )}
          {t.type === "info" && (
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          )}

          <div className="flex-1 min-w-0">
            <div className="font-semibold text-white tracking-tight">{t.title}</div>
            {t.message && <div className="text-[#B8B8BE] mt-0.5 leading-relaxed">{t.message}</div>}
          </div>

          <button
            onClick={() => onDismiss(t.id)}
            className="p-1 rounded-md text-[#74747D] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
