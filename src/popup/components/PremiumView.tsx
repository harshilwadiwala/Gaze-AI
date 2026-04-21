/**
 * Gaze AI 2.0 — Premium View Container
 * Panels for the remaining premium features (Productivity + Eye Health).
 */

import React, { useEffect, useState, useCallback } from "react";
import { useStore } from "@/store/use-store";
import { sendToBackground } from "@/shared/messaging";
import {
  createGetHealthStatusMessage,
  createStartProductivityModeMessage,
  createStopProductivityModeMessage,
  createGetProductivityStatsMessage,
  createGetPremiumStateMessage,
  createTogglePremiumFeatureMessage,
} from "@/shared/messaging";
import { toggleFeature } from "@/premium/feature-gate";
import { PremiumBadge } from "./PremiumBadge";

const premiumTabs = [
  { id: "productivity" as const, label: "Productivity", icon: "📈" },
  { id: "health" as const, label: "Health", icon: "👁️" },
  { id: "audio" as const, label: "Audio", icon: "🔊" },
];

export const PremiumView: React.FC = () => {
  const { premiumTab, setPremiumTab, premiumState, setPremiumState, status } = useStore();

  useEffect(() => {
    const loadPremium = async () => {
      try {
        const state = (await sendToBackground(createGetPremiumStateMessage())) as Record<string, unknown> | null;
        if (state) {
          setPremiumState(state as Parameters<typeof setPremiumState>[0]);
        }
      } catch {
        /* */
      }
    };
    loadPremium();
  }, [setPremiumState]);

  return (
    <div className="space-y-3">
      {/* Premium Status + Tracking Indicator */}
      <div className="flex items-center justify-between bg-slate-800/50 rounded-lg px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs">⭐</span>
          <span className="text-xs font-medium text-slate-300">
            {premiumState.plan === "free"
              ? "Free Plan"
              : `${premiumState.plan.charAt(0).toUpperCase() + premiumState.plan.slice(1)} Plan`}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${status.isRunning ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`}
          />
          <span className="text-[10px] text-slate-500">
            {status.isRunning ? "AI Active" : "AI Inactive"}
          </span>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex gap-1 bg-slate-800/30 rounded-lg p-1">
        {premiumTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setPremiumTab(tab.id)}
            className={`flex-1 flex flex-col items-center py-1.5 rounded-md text-[9px] transition-colors ${
              premiumTab === tab.id
                ? "bg-slate-700/50 text-emerald-400"
                : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <span className="text-sm">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Feature Content */}
      <div className="min-h-[200px]">
        {premiumTab === "productivity" && <ProductivityPanel />}
        {premiumTab === "health" && <HealthPanel />}
        {premiumTab === "audio" && <AudioPanel />}
      </div>
    </div>
  );
};

// ─── Productivity Panel ───

const ProductivityPanel: React.FC = () => {
  const { status } = useStore();
  const [enforcing, setEnforcing] = useState(false);
  interface ProdStats {
    totalPauses: number;
    tabSwitchPauses: number;
    windowBlurPauses: number;
    seekBlocks: number;
    autoResumes: number;
    totalPauseTime: number;
    enforcementRate: number;
  }
  const [stats, setStats] = useState<ProdStats | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshStats = useCallback(async () => {
    try {
      const res = (await sendToBackground(createGetProductivityStatsMessage())) as {
        isEnforcing: boolean;
        stats: ProdStats | null;
      } | null;
      if (res) {
        setEnforcing(res.isEnforcing);
        if (res.stats) setStats(res.stats);
      }
    } catch {
      /* */
    }
  }, []);

  useEffect(() => {
    refreshStats();
    const interval = setInterval(refreshStats, 2000);
    return () => clearInterval(interval);
  }, [refreshStats]);

  const handleToggle = async () => {
    setLoading(true);
    try {
      if (enforcing) {
        await sendToBackground(createStopProductivityModeMessage());
        setEnforcing(false);
      } else {
        const res = (await sendToBackground(createStartProductivityModeMessage())) as { ok: boolean };
        if (res?.ok) setEnforcing(true);
      }
    } catch {
      /* */
    }
    setLoading(false);
    setTimeout(refreshStats, 500); // small delay for content script to settle
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-300">📈 Productivity Mode</h3>
          <p className="text-[10px] text-slate-500">Pauses video when you switch tabs or leave</p>
        </div>
        <button
          onClick={handleToggle}
          disabled={loading || !status.isRunning}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            enforcing
              ? "bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30"
              : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30"
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          {loading ? "..." : enforcing ? "Stop" : "Start"}
        </button>
      </div>

      {!status.isRunning && (
        <div className="text-[10px] text-amber-400/80 bg-amber-500/10 px-2 py-1.5 rounded-md">
          ⚠ Start AI tracking first to use Productivity Mode
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 gap-2">
          <StatBox label="Tab Pauses" value={String(stats.tabSwitchPauses)} />
          <StatBox label="Focus Rate" value={`${stats.enforcementRate}%`} />
          <StatBox label="Total Pauses" value={String(stats.totalPauses)} />
          <StatBox
            label="Pause Time"
            value={stats.totalPauseTime > 0 ? `${(stats.totalPauseTime / 1000).toFixed(1)}s` : "0s"}
          />
        </div>
      )}

      {enforcing && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2 text-center">
          <span className="text-[10px] text-emerald-400">🔒 Enforcing — video pauses on tab switch</span>
        </div>
      )}
    </div>
  );
};

// ─── Eye Health Panel ───

const HealthPanel: React.FC = () => {
  const { status } = useStore();
  interface EyeHealthStatus {
    calibrated: boolean;
    distanceState: "near" | "normal" | "far" | "unknown";
    postureState: "ok" | "bad" | "unknown";
    alertLevel: "none" | "warning" | "strong" | "enforce" | "calibrating";
    healthColor: "green" | "yellow" | "red" | "gray";
    message: string | null;
    enforcementActive: boolean;
    cooldownRemainingMs: number;
  }
  const [health, setHealth] = useState<EyeHealthStatus | null>(null);

  const refreshHealth = useCallback(async () => {
    try {
      const res = (await sendToBackground(createGetHealthStatusMessage())) as EyeHealthStatus | null;
      if (res) setHealth(res);
    } catch {
      /* */
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    const interval = setInterval(refreshHealth, 1000);
    return () => clearInterval(interval);
  }, [refreshHealth]);

  const formatCooldown = (ms: number): string => {
    if (ms <= 0) return "Ready";
    const sec = Math.ceil(ms / 1000);
    return `${sec}s`;
  };

  const palette: Record<EyeHealthStatus["healthColor"], string> = {
    green: "#10b981",
    yellow: "#f59e0b",
    red: "#ef4444",
    gray: "#94a3b8",
  };

  const statusLabel = (() => {
    if (!health) return "";
    if (health.alertLevel === "calibrating") return "Calibrating";
    if (health.enforcementActive) return "Enforcing";
    if (health.alertLevel === "strong") return "Strong Alert";
    if (health.alertLevel === "warning") return "Warning";
    return "All Good";
  })();

  const statusMessage = health?.message ?? (health ? "Healthy distance and posture" : "");

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-300">👁️ Eye Health Mode</h3>
        <p className="text-[10px] text-slate-500">Premium-only distance + posture enforcement</p>
      </div>

      {!status.isRunning && (
        <div className="text-[10px] text-amber-400/80 bg-amber-500/10 px-2 py-1.5 rounded-md">
          ⚠ Start AI tracking to enable eye health monitoring
        </div>
      )}

      {health && (
        <div className="bg-slate-800/40 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full"
                style={{ background: palette[health.healthColor] }}
              />
              <span className="text-[11px] font-semibold text-slate-200">{statusLabel}</span>
            </div>
            <span className="text-[10px] text-slate-500">
              Cooldown: {formatCooldown(health.cooldownRemainingMs)}
            </span>
          </div>
          <p className="text-[11px] text-slate-300">{statusMessage}</p>
          {health.alertLevel === "calibrating" && (
            <p className="text-[10px] text-slate-500">
              Hold steady for a few seconds while we set your baseline.
            </p>
          )}
        </div>
      )}

      {health && (
        <div className="grid grid-cols-3 gap-2">
          <StatBox label="Distance" value={health.distanceState} />
          <StatBox label="Posture" value={health.postureState} />
          <StatBox
            label="Enforcement"
            value={health.enforcementActive ? "Active" : "Off"}
          />
        </div>
      )}

      {!health && status.isRunning && (
        <div className="text-center py-4">
          <span className="text-[10px] text-slate-500">Waiting for eye health data...</span>
        </div>
      )}
    </div>
  );
};

// ─── Audio Clarity Boost Panel ───

const AudioPanel: React.FC = () => {
  const { premiumState, setPremiumState } = useStore();
  const [loading, setLoading] = useState(false);

  const isEnabled = premiumState.enabledFeatures.includes("audio_clarity_boost");

  const handleToggle = async () => {
    const nextEnabled = !isEnabled;
    setLoading(true);
    try {
      await sendToBackground(createTogglePremiumFeatureMessage("audio_clarity_boost", nextEnabled));
      const nextState = toggleFeature(premiumState, "audio_clarity_boost", nextEnabled);
      setPremiumState(nextState);
    } catch {
      /* */
    }
    setLoading(false);
  };

  return (
    <PremiumBadge feature="audio_clarity_boost">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-300">🔊 Auto Audio Clarity Boost</h3>
            <p className="text-[10px] text-slate-500">Subtle clarity enhancement for video audio</p>
          </div>
          <button
            onClick={handleToggle}
            disabled={loading}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              isEnabled
                ? "bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30"
                : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30"
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {loading ? "..." : isEnabled ? "Disable" : "Enable"}
          </button>
        </div>

        <div className="text-[10px] text-slate-500 bg-slate-800/40 px-3 py-2 rounded-lg">
          Works automatically on the current video once enabled.
        </div>
      </div>
    </PremiumBadge>
  );
};

// ─── Reusable Stat Box ───

const StatBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-slate-800/40 rounded-lg px-2.5 py-2 text-center">
    <p className="text-xs font-bold text-slate-200">{value}</p>
    <p className="text-[9px] text-slate-500 mt-0.5">{label}</p>
  </div>
);
