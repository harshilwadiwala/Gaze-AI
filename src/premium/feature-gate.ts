/**
 * Gaze AI 2.0 — Premium Feature Gate
 * Pure functions for checking plan access and feature availability.
 * No side effects — all checks are deterministic.
 */

import type { UserPlan } from "@/shared/types";
import { DEV_UNLOCK } from "@/shared/constants";

// ─── Premium Feature IDs ───

export type PremiumFeature =
  | "exam_mode"
  | "distraction_ai"
  | "productivity_mode"
  | "eye_health"
  | "session_reports";

export const ALL_PREMIUM_FEATURES: readonly PremiumFeature[] = [
  "exam_mode",
  "distraction_ai",
  "productivity_mode",
  "eye_health",
  "session_reports",
] as const;

// ─── Premium State (stored in chrome.storage) ───

export interface PremiumState {
  readonly plan: UserPlan;
  readonly enabledFeatures: PremiumFeature[];
  readonly activatedAt: number | null;
}

// ─── Feature → Plan Mapping ───

const FEATURE_PLAN_MAP: Record<PremiumFeature, readonly UserPlan[]> = {
  exam_mode: ["pro", "enterprise"],
  distraction_ai: ["pro", "enterprise"],
  productivity_mode: ["pro", "enterprise"],
  eye_health: ["free", "pro", "enterprise"], // Free tier gets eye health
  session_reports: ["pro", "enterprise"],
} as const;

// ─── Feature Display Names ───

export const FEATURE_DISPLAY_NAMES: Record<PremiumFeature, string> = {
  exam_mode: "Exam Mode",
  distraction_ai: "Distraction AI",
  productivity_mode: "Productivity Mode",
  eye_health: "Eye Health",
  session_reports: "Session Reports",
} as const;

// ─── Default State ───

export const DEFAULT_PREMIUM_STATE: PremiumState = {
  plan: "free",
  enabledFeatures: [],
  activatedAt: null,
} as const;

// ─── Pure Check Functions ───

/** Check if a plan qualifies as premium (not free). */
export function isPremiumPlan(plan: UserPlan): boolean {
  if (DEV_UNLOCK) return true;
  return plan === "pro" || plan === "enterprise";
}

/** Check if a specific feature is available under a given plan. */
export function isFeatureAvailable(feature: PremiumFeature, plan: UserPlan): boolean {
  if (DEV_UNLOCK) return true;
  const allowedPlans = FEATURE_PLAN_MAP[feature];
  return allowedPlans.includes(plan);
}

/** Check if a feature is both available (plan-level) AND enabled (user toggle). */
export function isFeatureEnabled(feature: PremiumFeature, state: PremiumState): boolean {
  if (DEV_UNLOCK) return true;
  if (!isFeatureAvailable(feature, state.plan)) return false;
  return state.enabledFeatures.includes(feature);
}

/** Get all features available under a plan. */
export function getAvailableFeatures(plan: UserPlan): PremiumFeature[] {
  return ALL_PREMIUM_FEATURES.filter((f) => isFeatureAvailable(f, plan));
}

/** Get all features that require upgrade from the current plan. */
export function getLockedFeatures(plan: UserPlan): PremiumFeature[] {
  return ALL_PREMIUM_FEATURES.filter((f) => !isFeatureAvailable(f, plan));
}

/** Get the minimum plan required for a feature. */
export function getRequiredPlan(feature: PremiumFeature): UserPlan {
  const plans = FEATURE_PLAN_MAP[feature];
  if (plans.includes("free")) return "free";
  if (plans.includes("pro")) return "pro";
  return "enterprise";
}

/** Toggle a feature on/off in the state (returns new state). */
export function toggleFeature(
  state: PremiumState,
  feature: PremiumFeature,
  enabled: boolean,
): PremiumState {
  if (!isFeatureAvailable(feature, state.plan)) return state;

  const enabledFeatures = enabled
    ? state.enabledFeatures.includes(feature)
      ? state.enabledFeatures
      : [...state.enabledFeatures, feature]
    : state.enabledFeatures.filter((f) => f !== feature);

  return { ...state, enabledFeatures };
}

/** Set plan and auto-enable all available features under that plan. */
export function setPlan(state: PremiumState, plan: UserPlan): PremiumState {
  const available = getAvailableFeatures(plan);
  return {
    plan,
    enabledFeatures: available,
    activatedAt: isPremiumPlan(plan) ? Date.now() : state.activatedAt,
  };
}
