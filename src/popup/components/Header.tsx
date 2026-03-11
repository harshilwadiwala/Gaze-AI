import React from "react";

export const Header: React.FC = () => {
  return (
    <div className="px-4 py-3 border-b border-slate-800">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center">
          <span className="text-white text-sm font-bold">👁</span>
        </div>
        <div>
          <h1 className="text-sm font-semibold text-white">Gaze AI</h1>
          <p className="text-xs text-slate-400">Attention-Aware Video Control</p>
        </div>
      </div>
    </div>
  );
};
