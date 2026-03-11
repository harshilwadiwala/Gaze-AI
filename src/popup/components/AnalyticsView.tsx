import React from "react";
import { useStore } from "@/store/use-store";
import { formatDuration } from "@/shared/utils";

export const AnalyticsView: React.FC = () => {
  const { sessions, dailyStats } = useStore();

  const totalSessions = sessions.length;
  const totalFocusTime = sessions.reduce((sum, s) => sum + s.focusTime, 0);
  const avgFocusScore =
    totalSessions > 0
      ? Math.round(sessions.reduce((sum, s) => sum + s.focusScore, 0) / totalSessions)
      : 0;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="bg-slate-800 rounded-xl p-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
          Overview
        </h3>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-lg font-bold text-white">{totalSessions}</div>
            <div className="text-[10px] text-slate-500">Sessions</div>
          </div>
          <div>
            <div className="text-lg font-bold text-emerald-400">{formatDuration(totalFocusTime)}</div>
            <div className="text-[10px] text-slate-500">Focus Time</div>
          </div>
          <div>
            <div className="text-lg font-bold text-cyan-400">{avgFocusScore}%</div>
            <div className="text-[10px] text-slate-500">Avg Score</div>
          </div>
        </div>
      </div>

      {/* Recent Sessions */}
      <div className="bg-slate-800 rounded-xl p-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
          Recent Sessions
        </h3>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            No sessions yet. Start watching a video!
          </p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {sessions.slice(-10).reverse().map((session) => (
              <div key={session.id} className="flex items-center justify-between py-1.5 border-b border-slate-700 last:border-0">
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-white truncate">
                    {new URL(session.url).hostname}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {formatDuration(session.totalDuration)} · {session.distractionCount} breaks
                  </div>
                </div>
                <div className="text-xs font-semibold text-emerald-400 ml-2">
                  {session.focusScore}%
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daily Stats */}
      {dailyStats.length > 0 && (
        <div className="bg-slate-800 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
            Daily Trend
          </h3>
          <div className="space-y-1">
            {dailyStats.slice(-7).reverse().map((day) => (
              <div key={day.date} className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 w-16">{day.date.slice(5)}</span>
                <div className="flex-1 bg-slate-700 rounded-full h-1.5">
                  <div
                    className="bg-emerald-500 h-1.5 rounded-full transition-all"
                    style={{ width: `${day.focusScore}%` }}
                  />
                </div>
                <span className="text-slate-400 w-8 text-right">{Math.round(day.focusScore)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
