/**
 * Gaze AI 2.0 — Premium Badge Component
 * Wraps children with a premium gate. Shows lock + upgrade prompt when not available.
 */

import React from "react";
import { useStore } from "@/store/use-store";
import type { PremiumFeature } from "@/premium/feature-gate";
import { isFeatureAvailable, getRequiredPlan, FEATURE_DISPLAY_NAMES } from "@/premium/feature-gate";

interface PremiumBadgeProps {
  feature: PremiumFeature;
  children: React.ReactNode;
}

export const PremiumBadge: React.FC<PremiumBadgeProps> = ({ feature, children }) => {
  const { premiumState } = useStore();
  const available = isFeatureAvailable(feature, premiumState.plan);

  if (available) {
    return <>{children}</>;
  }

  const requiredPlan = getRequiredPlan(feature);
  const displayName = FEATURE_DISPLAY_NAMES[feature];

  return (
    <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
      <div className="text-4xl mb-3">🔒</div>
      <h3 className="text-sm font-semibold text-slate-300 mb-1">{displayName}</h3>
      <p className="text-xs text-slate-500 mb-3">
        Requires <span className="text-emerald-400 capitalize">{requiredPlan}</span> plan
      </p>
      <button
        className="px-4 py-1.5 bg-emerald-500/20 text-emerald-400 text-xs font-medium rounded-full
                   hover:bg-emerald-500/30 transition-colors border border-emerald-500/30"
      >
        Upgrade to {requiredPlan.charAt(0).toUpperCase() + requiredPlan.slice(1)}
      </button>
    </div>
  );
};
