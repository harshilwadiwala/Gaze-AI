/**
 * Gaze AI 2.0 — Premium View Container
 * Full interactive panels for all premium features with live status & controls.
 */

import React, { useEffect, useState, useCallback } from "react";
import { useStore } from "@/store/use-store";
import { sendToBackground } from "@/shared/messaging";
import {
  createGetExamStatusMessage,
  createStartExamModeMessage,
  createStopExamModeMessage,
  createGetDistractionSummaryMessage,
  createGetHealthStatusMessage,
  createAcknowledgeBreakMessage,
  createSkipBreakMessage,
  createGetReportMessage,
  createExportReportMessage,
  createStartProductivityModeMessage,
  createStopProductivityModeMessage,
  createGetProductivityStatsMessage,
} from "@/shared/messaging";

const premiumTabs = [
  { id: "exam" as const, label: "Exam", icon: "🎓" },
  { id: "distraction" as const, label: "Focus AI", icon: "🧠" },
  { id: "productivity" as const, label: "Productivity", icon: "📈" },
  { id: "health" as const, label: "Health", icon: "👁️" },
  { id: "reports" as const, label: "Reports", icon: "📋" },
];

export const PremiumView: React.FC = () => {
  const { premiumTab, setPremiumTab, premiumState, status } = useStore();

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
        {premiumTab === "exam" && <ExamPanel />}
        {premiumTab === "distraction" && <DistractionPanel />}
        {premiumTab === "productivity" && <ProductivityPanel />}
        {premiumTab === "health" && <HealthPanel />}
        {premiumTab === "reports" && <ReportsPanel />}
      </div>
    </div>
  );
};

// ─── Exam Mode Panel ───

const ExamPanel: React.FC = () => {
  const { status } = useStore();
  const [examActive, setExamActive] = useState(false);
  const [violations, setViolations] = useState<Array<{ type: string; details: string; timestamp: number }>>([]);
  const [score, setScore] = useState(100);
  const [loading, setLoading] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await sendToBackground(createGetExamStatusMessage()) as {
        active: boolean;
        violations: Array<{ type: string; details: string; timestamp: number }>;
        score: number;
      };
      if (res) {
        setExamActive(res.active);
        setViolations(res.violations ?? []);
        setScore(res.score ?? 100);
      }
    } catch { /* content script not ready */ }
  }, []);

  useEffect(() => {
    refreshStatus();
    const interval = setInterval(refreshStatus, 2000);
    return () => clearInterval(interval);
  }, [refreshStatus]);

  const handleToggle = async () => {
    setLoading(true);
    try {
      if (examActive) {
        const res = await sendToBackground(createStopExamModeMessage()) as { ok: boolean; result?: unknown };
        if (res?.ok) setExamActive(false);
      } else {
        const res = await sendToBackground(createStartExamModeMessage()) as { ok: boolean };
        if (res?.ok) setExamActive(true);
      }
    } catch { /* */ }
    setLoading(false);
    refreshStatus();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-300">🎓 Exam Mode</h3>
          <p className="text-[10px] text-slate-500">Proctor-like monitoring with violation tracking</p>
        </div>
        <button
          onClick={handleToggle}
          disabled={loading || !status.isRunning}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            examActive
              ? "bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30"
              : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30"
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          {loading ? "..." : examActive ? "Stop Exam" : "Start Exam"}
        </button>
      </div>

      {!status.isRunning && (
        <div className="text-[10px] text-amber-400/80 bg-amber-500/10 px-2 py-1.5 rounded-md">
          ⚠ Start AI tracking first to use Exam Mode
        </div>
      )}

      {/* Integrity Score */}
      <div className="bg-slate-800/40 rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">Integrity Score</span>
          <span className={`text-lg font-bold ${score >= 80 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-red-400"}`}>
            {score}%
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${score >= 80 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : "bg-red-500"}`}
            style={{ width: `${score}%` }}
          />
        </div>
      </div>

      {/* Violations */}
      {violations.length > 0 && (
        <div className="space-y-1.5 max-h-32 overflow-y-auto">
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">
            Violations ({violations.length})
          </span>
          {violations.slice(-5).reverse().map((v, i) => (
            <div key={i} className="flex items-start gap-2 bg-red-500/5 border border-red-500/10 rounded-md px-2 py-1.5">
              <span className="text-[10px]">🚨</span>
              <div className="flex-1 min-w-0">
                <span className="text-[10px] font-medium text-red-400 capitalize">{v.type.replace(/_/g, " ")}</span>
                <p className="text-[9px] text-slate-500 truncate">{v.details}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {examActive && violations.length === 0 && (
        <div className="text-center py-3">
          <span className="text-[10px] text-emerald-400">✓ No violations detected</span>
        </div>
      )}
    </div>
  );
};

// ─── Distraction AI Panel ───

const DistractionPanel: React.FC = () => {
  const { status } = useStore();
  interface Summary {
    totalEvents: number;
    byCategory: Record<string, number>;
    totalDistractionTime: number;
    averageDuration: number;
    mostFrequent: string | null;
    distractionRate: number;
  }
  const [summary, setSummary] = useState<Summary | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      const res = await sendToBackground(createGetDistractionSummaryMessage()) as Summary | null;
      if (res) setSummary(res);
    } catch { /* */ }
  }, []);

  useEffect(() => {
    refreshSummary();
    const interval = setInterval(refreshSummary, 3000);
    return () => clearInterval(interval);
  }, [refreshSummary]);

  const categoryIcons: Record<string, string> = {
    micro_distraction: "⚡",
    major_distraction: "⚠️",
    absence: "👤",
    phone_usage: "📱",
    side_glance: "👀",
    fatigue: "😴",
    drowsiness: "💤",
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-300">🧠 Distraction AI</h3>
        <p className="text-[10px] text-slate-500">Real-time behavior analysis — auto-active when AI runs</p>
      </div>

      {!status.isRunning && (
        <div className="text-[10px] text-amber-400/80 bg-amber-500/10 px-2 py-1.5 rounded-md">
          ⚠ Start AI tracking to see distraction analysis
        </div>
      )}

      {summary && (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2">
            <StatBox label="Events" value={String(summary.totalEvents)} />
            <StatBox label="Rate/min" value={summary.distractionRate.toFixed(1)} />
            <StatBox
              label="Avg Duration"
              value={summary.averageDuration > 0 ? `${(summary.averageDuration / 1000).toFixed(1)}s` : "—"}
            />
          </div>

          {/* Most Frequent */}
          {summary.mostFrequent && (
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              <span className="text-[10px] text-amber-400">
                Most frequent: {categoryIcons[summary.mostFrequent] ?? "❓"}{" "}
                {summary.mostFrequent.replace(/_/g, " ")}
              </span>
            </div>
          )}

          {/* Breakdown */}
          <div className="space-y-1">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Breakdown</span>
            {Object.entries(summary.byCategory)
              .filter(([, count]) => count > 0)
              .map(([cat, count]) => (
                <div key={cat} className="flex items-center justify-between bg-slate-800/30 rounded-md px-2 py-1.5">
                  <span className="text-[10px] text-slate-400">
                    {categoryIcons[cat] ?? "❓"} {cat.replace(/_/g, " ")}
                  </span>
                  <span className="text-[10px] font-medium text-slate-300">{count}</span>
                </div>
              ))}
            {Object.values(summary.byCategory).every((c) => c === 0) && (
              <div className="text-center py-2">
                <span className="text-[10px] text-emerald-400">✓ No distractions detected yet</span>
              </div>
            )}
          </div>
        </>
      )}

      {!summary && status.isRunning && (
        <div className="text-center py-4">
          <span className="text-[10px] text-slate-500">Analyzing behavior...</span>
        </div>
      )}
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
      const res = await sendToBackground(createGetProductivityStatsMessage()) as {
        isEnforcing: boolean;
        stats: ProdStats | null;
      } | null;
      if (res) {
        setEnforcing(res.isEnforcing);
        if (res.stats) setStats(res.stats);
      }
    } catch { /* */ }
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
        const res = await sendToBackground(createStartProductivityModeMessage()) as { ok: boolean };
        if (res?.ok) setEnforcing(true);
      }
    } catch { /* */ }
    setLoading(false);
    setTimeout(refreshStats, 500);  // small delay for content script to settle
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
  interface HealthData {
    continuousWatchTime: number;
    breakDue: boolean;
    breakActive: boolean;
    breakTimeRemaining: number;
    totalBreaks: number;
    breaksComplied: number;
    breaksSkipped: number;
    complianceScore: number;
  }
  const [health, setHealth] = useState<HealthData | null>(null);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await sendToBackground(createGetHealthStatusMessage()) as HealthData | null;
      if (res) setHealth(res);
    } catch { /* */ }
  }, []);

  useEffect(() => {
    refreshHealth();
    const interval = setInterval(refreshHealth, 1000);
    return () => clearInterval(interval);
  }, [refreshHealth]);

  const handleAcknowledge = async () => {
    await sendToBackground(createAcknowledgeBreakMessage());
    refreshHealth();
  };

  const handleSkip = async () => {
    await sendToBackground(createSkipBreakMessage());
    refreshHealth();
  };

  const watchSec = health ? Math.floor(health.continuousWatchTime / 1000) : 0;
  const breakIntervalSec = 20 * 60; // 20 minutes
  const breakDurationSec = 2 * 60;  // 2 minute break

  const formatTime = (totalSec: number): string => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return m > 0 ? `${m}m ${s.toString().padStart(2, "0")}s` : `${s}s`;
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-300">👁️ Eye Health</h3>
        <p className="text-[10px] text-slate-500">20-20-20 rule — auto-active when AI runs</p>
      </div>

      {!status.isRunning && (
        <div className="text-[10px] text-amber-400/80 bg-amber-500/10 px-2 py-1.5 rounded-md">
          ⚠ Start AI tracking for eye health monitoring
        </div>
      )}

      {health && (
        <>
          {/* Break Active Alert */}
          {health.breakActive && (
            <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-lg p-3 text-center space-y-2">
              <div className="text-2xl">👁️</div>
              <p className="text-xs font-semibold text-emerald-400">Break Time!</p>
              <p className="text-[10px] text-slate-400">Look 20 feet away</p>
              <p className="text-lg font-bold text-emerald-400">
                {formatTime(Math.ceil(health.breakTimeRemaining / 1000))}
              </p>
              <div className="flex gap-2 justify-center">
                <button
                  onClick={handleAcknowledge}
                  className="px-3 py-1 text-[10px] bg-emerald-500/20 text-emerald-400 rounded-md border border-emerald-500/30 hover:bg-emerald-500/30"
                >
                  ✓ Done
                </button>
                <button
                  onClick={handleSkip}
                  className="px-3 py-1 text-[10px] bg-slate-700/50 text-slate-400 rounded-md border border-slate-600/30 hover:bg-slate-700/70"
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {/* Watch Timer */}
          {!health.breakActive && (
            <div className="bg-slate-800/40 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-slate-500">Next break in</span>
                <span className="text-sm font-bold text-slate-300">
                  {formatTime(Math.max(0, breakIntervalSec - watchSec))}
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, (watchSec / breakIntervalSec) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2">
            <StatBox label="Breaks" value={String(health.totalBreaks)} />
            <StatBox label="Complied" value={String(health.breaksComplied)} />
            <StatBox label="Compliance" value={`${health.complianceScore}%`} />
          </div>
        </>
      )}

      {!health && status.isRunning && (
        <div className="text-center py-4">
          <span className="text-[10px] text-slate-500">Monitoring eye health...</span>
        </div>
      )}
    </div>
  );
};

// ─── Reports Panel ───

const ReportsPanel: React.FC = () => {
  const { status } = useStore();
  interface Report {
    focusPercentage: number;
    distractionPercentage: number;
    productivityScore: number;
    violationCount: number;
    integrityScore: number | null;
    healthCompliance: number | null;
    recommendations: string[];
    session: { totalDuration: number; focusTime: number; distractionCount: number };
    generatedAt: number;
  }
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await sendToBackground(createGetReportMessage()) as Report | null;
      if (res) setReport(res);
    } catch { /* */ }
    setLoading(false);
  }, []);

  // Auto-fetch on mount + when tracking stops
  useEffect(() => {
    fetchReport();
  }, [fetchReport, status.isRunning]);

  const handleExportJSON = async () => {
    try {
      const res = await sendToBackground(createExportReportMessage("json")) as { data: string } | null;
      if (res?.data) {
        const blob = new Blob([res.data], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `gaze-report-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch { /* */ }
  };

  const handleExportCSV = async () => {
    try {
      const res = await sendToBackground(createExportReportMessage("csv")) as { data: string } | null;
      if (res?.data) {
        const blob = new Blob([res.data], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `gaze-report-${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch { /* */ }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-300">📋 Session Reports</h3>
          <p className="text-[10px] text-slate-500">
            {status.isRunning ? "Live report from active session" : "Report from last session"}
          </p>
        </div>
        <button
          onClick={fetchReport}
          disabled={loading}
          className="px-2 py-1 text-[10px] bg-slate-700/50 text-slate-400 rounded-md hover:bg-slate-700/70 disabled:opacity-40"
        >
          {loading ? "..." : "↻ Refresh"}
        </button>
      </div>

      {report ? (
        <>
          {/* Key Metrics */}
          <div className="grid grid-cols-2 gap-2">
            <StatBox label="Focus" value={`${report.focusPercentage.toFixed(1)}%`} />
            <StatBox label="Productivity" value={`${report.productivityScore}`} />
            <StatBox
              label="Duration"
              value={`${(report.session.totalDuration / 60000).toFixed(1)}m`}
            />
            <StatBox label="Distractions" value={String(report.session.distractionCount)} />
          </div>

          {/* Integrity & Health */}
          {(report.integrityScore !== null || report.healthCompliance !== null) && (
            <div className="grid grid-cols-2 gap-2">
              {report.integrityScore !== null && (
                <StatBox label="Integrity" value={`${report.integrityScore}%`} />
              )}
              {report.healthCompliance !== null && (
                <StatBox label="Health" value={`${report.healthCompliance}%`} />
              )}
            </div>
          )}

          {/* Recommendations */}
          {report.recommendations.length > 0 && (
            <div className="space-y-1">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Recommendations</span>
              {report.recommendations.map((r, i) => (
                <div key={i} className="flex items-start gap-1.5 bg-slate-800/30 rounded-md px-2 py-1.5">
                  <span className="text-[9px]">💡</span>
                  <span className="text-[10px] text-slate-400">{r}</span>
                </div>
              ))}
            </div>
          )}

          {/* Export */}
          <div className="flex gap-2">
            <button
              onClick={handleExportJSON}
              className="flex-1 px-2 py-1.5 text-[10px] bg-blue-500/15 text-blue-400 rounded-md border border-blue-500/20 hover:bg-blue-500/25"
            >
              📥 Export JSON
            </button>
            <button
              onClick={handleExportCSV}
              className="flex-1 px-2 py-1.5 text-[10px] bg-blue-500/15 text-blue-400 rounded-md border border-blue-500/20 hover:bg-blue-500/25"
            >
              📥 Export CSV
            </button>
          </div>
        </>
      ) : (
        <div className="text-center py-6">
          <div className="text-2xl mb-2">📋</div>
          <p className="text-[10px] text-slate-500">
            {status.isRunning
              ? "Report will appear once data is collected..."
              : "No session data yet — start a tracking session first"}
          </p>
        </div>
      )}
    </div>
  );
};

// ─── Reusable Stat Box ───

const StatBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-slate-800/40 rounded-lg px-2.5 py-2 text-center">
    <p className="text-xs font-bold text-slate-200">{value}</p>
    <p className="text-[9px] text-slate-500 mt-0.5">{label}</p>
  </div>
);
