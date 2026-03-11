import React from "react";
import { useStore } from "@/store/use-store";
import { formatDuration } from "@/shared/utils";

export const QuickStats: React.FC = () => {
  const { status, isLoading } = useStore();

  if (isLoading) {
    return (
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-slate-800 rounded-xl p-3 animate-pulse">
            <div className="h-10 bg-slate-700 rounded" />
          </div>
        ))}
      </div>
    );
  }

  const stats = [
    {
      label: "Focus Time",
      value: formatDuration(status.focusTime),
      icon: "⏱️",
      color: "text-emerald-400",
    },
    {
      label: "Distractions",
      value: String(status.distractionCount),
      icon: "📊",
      color: "text-amber-400",
    },
    {
      label: "Focus Score",
      value: `${status.focusScore}%`,
      icon: "🏆",
      color: "text-cyan-400",
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2">
      {stats.map((stat) => (
        <div key={stat.label} className="bg-slate-800 rounded-xl p-3 text-center">
          <div className="text-lg mb-1">{stat.icon}</div>
          <div className={`text-sm font-semibold ${stat.color}`}>{stat.value}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">{stat.label}</div>
        </div>
      ))}
    </div>
  );
};
