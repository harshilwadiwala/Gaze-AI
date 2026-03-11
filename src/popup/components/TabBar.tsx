import React from "react";
import { useStore } from "@/store/use-store";

const tabs = [
  { id: "home" as const, label: "Home", icon: "🏠" },
  { id: "analytics" as const, label: "Analytics", icon: "📊" },
  { id: "premium" as const, label: "Premium", icon: "⭐" },
  { id: "settings" as const, label: "Settings", icon: "⚙️" },
];

export const TabBar: React.FC = () => {
  const { activeTab, setActiveTab } = useStore();

  return (
    <nav className="flex border-t border-slate-800 bg-slate-900">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => setActiveTab(tab.id)}
          className={`flex-1 flex flex-col items-center py-2 text-[10px] transition-colors ${
            activeTab === tab.id
              ? "text-emerald-400"
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="text-base mb-0.5">{tab.icon}</span>
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
};
