import React from "react";
import { History, Trash2, CheckCircle2, AlertCircle, Clock, Calendar } from "lucide-react";
import { JobHistoryItem } from "../types";

interface HistoryViewProps {
  history: JobHistoryItem[];
  onClearHistory: () => void;
  onDeleteHistoryItem: (id: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onClearHistory,
  onDeleteHistoryItem,
}) => {
  const formatDate = (timestamp: number) => {
    const d = new Date(timestamp);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };

  const formatDuration = (ms: number) => {
    const sec = Math.round(ms / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${min}m ${rem}s`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <History className="w-5 h-5 text-[#FF8A00]" />
            <span>Processing History & Job Logs</span>
          </h2>
          <p className="text-xs text-[#74747D]">
            Track past batch production sessions, telemetry durations, and completion metrics.
          </p>
        </div>

        {history.length > 0 && (
          <button
            onClick={onClearHistory}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#19191D] hover:bg-rose-500/20 text-[#B8B8BE] hover:text-rose-400 border border-white/10 text-xs font-medium transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* History Table */}
      <div className="rounded-2xl border border-white/7 bg-[#151518] overflow-hidden">
        {history.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#74747D]">
            <History className="w-8 h-8 text-[#74747D] mx-auto mb-2 opacity-50" />
            <p>No past processing jobs recorded yet. Once you run batch jobs, summary records will appear here.</p>
          </div>
        ) : (
          <>
            {/* Mobile Card View (No horizontal scrolling on phones) */}
            <div className="md:hidden divide-y divide-white/5">
              {history.map((job) => (
                <div key={job.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-white text-xs truncate">{job.name}</div>
                      <div className="text-[11px] text-[#74747D] font-mono mt-0.5">{formatDate(job.timestamp)}</div>
                    </div>
                    <button
                      onClick={() => onDeleteHistoryItem(job.id)}
                      className="p-1.5 rounded-lg bg-white/5 text-[#74747D] hover:text-rose-400 active:scale-95 transition-all"
                      title="Delete log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono bg-[#111114] p-2 rounded-xl border border-white/5">
                    <div>
                      <div className="text-[9px] text-[#74747D] uppercase font-sans">Total</div>
                      <div className="text-white font-bold">{job.totalImages}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-[#74747D] uppercase font-sans">Done</div>
                      <div className="text-emerald-400 font-bold">{job.completedCount}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-[#74747D] uppercase font-sans">Duration</div>
                      <div className="text-[#B8B8BE]">{formatDuration(job.durationMs)}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px]">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        job.exported
                          ? "bg-emerald-500/10 text-emerald-400"
                          : "bg-white/5 text-[#74747D]"
                      }`}
                    >
                      {job.exported ? "Exported" : "Saved in LocalDB"}
                    </span>
                    {job.failedCount > 0 && (
                      <span className="text-rose-400 font-semibold">
                        {job.failedCount} Failed
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block w-full overflow-x-auto">
              <table className="w-full text-left text-xs text-[#B8B8BE] border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-white/7 bg-[#111114] text-[#74747D] uppercase tracking-wider text-[10px]">
                    <th className="p-3.5">Session / Date</th>
                    <th className="p-3.5">Job Name</th>
                    <th className="p-3.5">Total Assets</th>
                    <th className="p-3.5">Completed</th>
                    <th className="p-3.5">Failed</th>
                    <th className="p-3.5">Duration</th>
                    <th className="p-3.5">Export Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-sans">
                  {history.map((job) => (
                    <tr key={job.id} className="hover:bg-[#19191D] transition-colors">
                      <td className="p-3.5 whitespace-nowrap text-white font-mono text-[11px]">
                        {formatDate(job.timestamp)}
                      </td>
                      <td className="p-3.5 font-medium text-white">{job.name}</td>
                      <td className="p-3.5 font-mono">{job.totalImages}</td>
                      <td className="p-3.5 text-emerald-400 font-semibold">{job.completedCount}</td>
                      <td className="p-3.5">
                        <span className={job.failedCount > 0 ? "text-rose-400 font-semibold" : "text-[#74747D]"}>
                          {job.failedCount}
                        </span>
                      </td>
                      <td className="p-3.5 text-[#B8B8BE] font-mono text-[11px]">
                        {formatDuration(job.durationMs)}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            job.exported
                              ? "bg-emerald-500/10 text-emerald-400"
                              : "bg-white/5 text-[#74747D]"
                          }`}
                        >
                          {job.exported ? "Exported" : "Saved in LocalDB"}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => onDeleteHistoryItem(job.id)}
                          className="p-1 rounded-md text-[#74747D] hover:text-rose-400 transition-colors"
                          title="Delete log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
