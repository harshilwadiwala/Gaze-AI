import React, { useState } from "react";
import { useStore } from "@/store/use-store";
import { AttentionState, MessageType } from "@/shared/types";

const stateConfig: Record<string, { color: string; bg: string; label: string; icon: string }> = {
  [AttentionState.FOCUSED]: { color: "text-emerald-400", bg: "bg-emerald-500", label: "Focused", icon: "🎯" },
  [AttentionState.DISTRACTED]: { color: "text-amber-400", bg: "bg-amber-500", label: "Distracted", icon: "👀" },
  [AttentionState.ABSENT]: { color: "text-red-400", bg: "bg-red-500", label: "Away", icon: "🚶" },
  [AttentionState.CALIBRATING]: { color: "text-violet-400", bg: "bg-violet-500", label: "Calibrating", icon: "⚙️" },
  [AttentionState.INITIALIZING]: { color: "text-slate-400", bg: "bg-slate-500", label: "Ready", icon: "⏳" },
  [AttentionState.ERROR]: { color: "text-red-400", bg: "bg-red-500", label: "Error", icon: "⚠️" },
};

export const StatusCard: React.FC = () => {
  const { status, setStatus, isLoading } = useStore();
  const [toggling, setToggling] = useState(false);
  const config = stateConfig[status.attentionState] ?? stateConfig[AttentionState.INITIALIZING]!;

  const handleToggle = () => {
    setToggling(true);
    chrome.runtime.sendMessage(
      { type: MessageType.TOGGLE_TRACKING },
      (response: { isRunning?: boolean; error?: string } | undefined) => {
        setToggling(false);
        if (chrome.runtime.lastError) {
          setStatus({ error: chrome.runtime.lastError.message });
          return;
        }
        if (response) {
          setStatus({
            isRunning: response.isRunning ?? false,
            error: response.error,
          });
          if (response.error) {
            console.error("[Gaze AI Popup] Toggle error:", response.error);
          }
        }
      },
    );
  };

  if (isLoading) {
    return (
      <div className="bg-slate-800 rounded-xl p-4 animate-pulse">
        <div className="h-16 bg-slate-700 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="bg-slate-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded-full ${config.bg} ${status.isRunning ? "animate-pulse" : ""}`} />
          <span className={`text-sm font-medium ${config.color}`}>
            {config.icon} {config.label}
          </span>
        </div>

        {status.hasVideo && (
          <button
            onClick={handleToggle}
            disabled={toggling}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              toggling
                ? "bg-slate-600/20 text-slate-400 cursor-wait"
                : status.isRunning
                  ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
                  : "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
            }`}
          >
            {toggling ? "..." : status.isRunning ? "Stop" : "Start"}
          </button>
        )}
      </div>

      {!status.hasVideo && (
        <p className="text-xs text-slate-500">
          No video detected. Navigate to a video page.
        </p>
      )}

      {status.hasVideo && !status.isRunning && (
        <p className="text-xs text-slate-500">
          Video detected on {status.platform}. Click Start to begin tracking.
        </p>
      )}

      {status.isRunning && (
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>📹 Camera active</span>
          <span>·</span>
          <span>🎬 {status.platform}</span>
        </div>
      )}

      {status.error && (
        <div className="mt-2 p-2 rounded-lg bg-red-500/10 border border-red-500/20">
          <p className="text-xs text-red-400">⚠️ {status.error}</p>
        </div>
      )}
    </div>
  );
};
