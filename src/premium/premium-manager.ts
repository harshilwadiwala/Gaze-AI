/**
 * Gaze AI 2.0 — Premium Manager
 * Runtime premium state management.
 * Wraps feature-gate pure functions with storage persistence.
 */

import type { PremiumFeature, PremiumState } from "./feature-gate";
import {
  ALL_PREMIUM_FEATURES,
  DEFAULT_PREMIUM_STATE,
  isFeatureEnabled,
  toggleFeature,
  setPlan as setPlanPure,
  getAvailableFeatures,
  getLockedFeatures,
  isPremiumPlan,
} from "./feature-gate";
import type { UserPlan } from "@/shared/types";
import { DEV_UNLOCK } from "@/shared/constants";

// ─── Handle Interface ───

export interface PremiumManagerHandle {
  /** Check if a specific feature is currently active. */
  isEnabled(feature: PremiumFeature): boolean;
  /** Get full premium state snapshot. */
  getState(): PremiumState;
  /** Change the user's plan. Auto-enables available features. */
  setPlan(plan: UserPlan): void;
  /** Toggle a specific feature on/off. */
  toggleFeature(feature: PremiumFeature, enabled: boolean): void;
  /** Get features available under current plan. */
  getAvailable(): PremiumFeature[];
  /** Get features locked under current plan. */
  getLocked(): PremiumFeature[];
  /** Check if current plan is premium. */
  isPremium(): boolean;
  /** Restore state from storage. */
  restore(state: PremiumState): void;
  /** Cleanup. */
  cleanup(): void;
}

// ─── Factory ───

export function createPremiumManager(
  initialState?: Partial<PremiumState>,
  onStateChange?: (state: PremiumState) => void,
): PremiumManagerHandle {
  // DEV_UNLOCK: force enterprise with all features enabled
  const devOverride: Partial<PremiumState> | undefined = DEV_UNLOCK
    ? { plan: "enterprise" as const, enabledFeatures: [...ALL_PREMIUM_FEATURES] }
    : undefined;

  let state: PremiumState = {
    ...DEFAULT_PREMIUM_STATE,
    ...initialState,
    ...devOverride,
  };

  function notifyChange(): void {
    onStateChange?.(state);
  }

  return {
    isEnabled(feature: PremiumFeature): boolean {
      return isFeatureEnabled(feature, state);
    },

    getState(): PremiumState {
      return { ...state };
    },

    setPlan(plan: UserPlan): void {
      state = setPlanPure(state, plan);
      notifyChange();
    },

    toggleFeature(feature: PremiumFeature, enabled: boolean): void {
      state = toggleFeature(state, feature, enabled);
      notifyChange();
    },

    getAvailable(): PremiumFeature[] {
      return getAvailableFeatures(state.plan);
    },

    getLocked(): PremiumFeature[] {
      return getLockedFeatures(state.plan);
    },

    isPremium(): boolean {
      return isPremiumPlan(state.plan);
    },

    restore(newState: PremiumState): void {
      state = { ...newState };
    },

    cleanup(): void {
      state = { ...DEFAULT_PREMIUM_STATE };
    },
  };
}
