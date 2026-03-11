/**
 * Tests for Premium Feature Gate — pure functions only.
 * Mock DEV_UNLOCK=false so we test real plan-based gating.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("@/shared/constants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/constants")>();
  return { ...actual, DEV_UNLOCK: false };
});

import {
  isPremiumPlan,
  isFeatureAvailable,
  isFeatureEnabled,
  getAvailableFeatures,
  getLockedFeatures,
  getRequiredPlan,
  toggleFeature,
  setPlan,
  DEFAULT_PREMIUM_STATE,
  ALL_PREMIUM_FEATURES,
} from "@/premium/feature-gate";
import type { PremiumState, PremiumFeature } from "@/premium/feature-gate";

describe("isPremiumPlan", () => {
  it("should return false for free plan", () => {
    expect(isPremiumPlan("free")).toBe(false);
  });

  it("should return true for pro plan", () => {
    expect(isPremiumPlan("pro")).toBe(true);
  });

  it("should return true for enterprise plan", () => {
    expect(isPremiumPlan("enterprise")).toBe(true);
  });
});

describe("isFeatureAvailable", () => {
  it("should allow eye_health for free plan", () => {
    expect(isFeatureAvailable("eye_health", "free")).toBe(true);
  });

  it("should deny exam_mode for free plan", () => {
    expect(isFeatureAvailable("exam_mode", "free")).toBe(false);
  });

  it("should deny distraction_ai for free plan", () => {
    expect(isFeatureAvailable("distraction_ai", "free")).toBe(false);
  });

  it("should deny productivity_mode for free plan", () => {
    expect(isFeatureAvailable("productivity_mode", "free")).toBe(false);
  });

  it("should deny session_reports for free plan", () => {
    expect(isFeatureAvailable("session_reports", "free")).toBe(false);
  });

  it("should allow all features for pro plan", () => {
    for (const feature of ALL_PREMIUM_FEATURES) {
      expect(isFeatureAvailable(feature, "pro")).toBe(true);
    }
  });

  it("should allow all features for enterprise plan", () => {
    for (const feature of ALL_PREMIUM_FEATURES) {
      expect(isFeatureAvailable(feature, "enterprise")).toBe(true);
    }
  });
});

describe("isFeatureEnabled", () => {
  it("should return false for default state (free, no enabled features)", () => {
    expect(isFeatureEnabled("exam_mode", DEFAULT_PREMIUM_STATE)).toBe(false);
  });

  it("should return false even if feature toggled on but plan too low", () => {
    const state: PremiumState = {
      plan: "free",
      enabledFeatures: ["exam_mode"],
      activatedAt: null,
    };
    expect(isFeatureEnabled("exam_mode", state)).toBe(false);
  });

  it("should return true when plan allows and feature is enabled", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: ["exam_mode"],
      activatedAt: Date.now(),
    };
    expect(isFeatureEnabled("exam_mode", state)).toBe(true);
  });

  it("should return false when plan allows but feature not in enabled list", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: [],
      activatedAt: Date.now(),
    };
    expect(isFeatureEnabled("exam_mode", state)).toBe(false);
  });

  it("should allow eye_health on free plan when enabled", () => {
    const state: PremiumState = {
      plan: "free",
      enabledFeatures: ["eye_health"],
      activatedAt: null,
    };
    expect(isFeatureEnabled("eye_health", state)).toBe(true);
  });
});

describe("getAvailableFeatures", () => {
  it("should return only eye_health for free plan", () => {
    const available = getAvailableFeatures("free");
    expect(available).toEqual(["eye_health"]);
  });

  it("should return all features for pro plan", () => {
    const available = getAvailableFeatures("pro");
    expect(available).toEqual(ALL_PREMIUM_FEATURES);
  });

  it("should return all features for enterprise plan", () => {
    const available = getAvailableFeatures("enterprise");
    expect(available).toEqual(ALL_PREMIUM_FEATURES);
  });
});

describe("getLockedFeatures", () => {
  it("should lock 4 features for free plan", () => {
    const locked = getLockedFeatures("free");
    expect(locked).toHaveLength(4);
    expect(locked).toContain("exam_mode");
    expect(locked).toContain("distraction_ai");
    expect(locked).toContain("productivity_mode");
    expect(locked).toContain("session_reports");
  });

  it("should lock zero features for pro plan", () => {
    expect(getLockedFeatures("pro")).toHaveLength(0);
  });
});

describe("getRequiredPlan", () => {
  it("should return free for eye_health", () => {
    expect(getRequiredPlan("eye_health")).toBe("free");
  });

  it("should return pro for exam_mode", () => {
    expect(getRequiredPlan("exam_mode")).toBe("pro");
  });

  it("should return pro for distraction_ai", () => {
    expect(getRequiredPlan("distraction_ai")).toBe("pro");
  });
});

describe("toggleFeature", () => {
  it("should enable a feature on pro plan", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: [],
      activatedAt: Date.now(),
    };
    const updated = toggleFeature(state, "exam_mode", true);
    expect(updated.enabledFeatures).toContain("exam_mode");
  });

  it("should disable an enabled feature", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: ["exam_mode", "distraction_ai"],
      activatedAt: Date.now(),
    };
    const updated = toggleFeature(state, "exam_mode", false);
    expect(updated.enabledFeatures).not.toContain("exam_mode");
    expect(updated.enabledFeatures).toContain("distraction_ai");
  });

  it("should not add duplicate features", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: ["exam_mode"],
      activatedAt: Date.now(),
    };
    const updated = toggleFeature(state, "exam_mode", true);
    expect(updated.enabledFeatures.filter((f) => f === "exam_mode")).toHaveLength(1);
  });

  it("should refuse to enable a feature not available for plan", () => {
    const state: PremiumState = {
      plan: "free",
      enabledFeatures: [],
      activatedAt: null,
    };
    const updated = toggleFeature(state, "exam_mode", true);
    expect(updated.enabledFeatures).not.toContain("exam_mode");
    // Returns same reference since nothing changed
    expect(updated).toBe(state);
  });

  it("should not mutate original state", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: ["distraction_ai"],
      activatedAt: Date.now(),
    };
    const updated = toggleFeature(state, "exam_mode", true);
    expect(state.enabledFeatures).toHaveLength(1);
    expect(updated.enabledFeatures).toHaveLength(2);
  });
});

describe("setPlan", () => {
  it("should set plan to pro and auto-enable all available features", () => {
    const updated = setPlan(DEFAULT_PREMIUM_STATE, "pro");
    expect(updated.plan).toBe("pro");
    expect(updated.enabledFeatures).toEqual(ALL_PREMIUM_FEATURES);
    expect(updated.activatedAt).toBeTypeOf("number");
    expect(updated.activatedAt).toBeGreaterThan(0);
  });

  it("should set plan to free and only enable eye_health", () => {
    const proState: PremiumState = {
      plan: "pro",
      enabledFeatures: [...ALL_PREMIUM_FEATURES],
      activatedAt: Date.now(),
    };
    const updated = setPlan(proState, "free");
    expect(updated.plan).toBe("free");
    expect(updated.enabledFeatures).toEqual(["eye_health"]);
  });

  it("should preserve activatedAt when downgrading to free", () => {
    const activatedAt = Date.now() - 100000;
    const proState: PremiumState = {
      plan: "pro",
      enabledFeatures: [...ALL_PREMIUM_FEATURES],
      activatedAt,
    };
    const updated = setPlan(proState, "free");
    // activatedAt preserved because we don't overwrite when going to free
    expect(updated.activatedAt).toBe(activatedAt);
  });

  it("should not mutate original state", () => {
    const original = { ...DEFAULT_PREMIUM_STATE };
    setPlan(original, "pro");
    expect(original.plan).toBe("free");
    expect(original.enabledFeatures).toHaveLength(0);
  });
});

describe("DEFAULT_PREMIUM_STATE", () => {
  it("should start on free plan", () => {
    expect(DEFAULT_PREMIUM_STATE.plan).toBe("free");
  });

  it("should have no enabled features", () => {
    expect(DEFAULT_PREMIUM_STATE.enabledFeatures).toHaveLength(0);
  });

  it("should have null activatedAt", () => {
    expect(DEFAULT_PREMIUM_STATE.activatedAt).toBeNull();
  });
});

describe("ALL_PREMIUM_FEATURES", () => {
  it("should contain exactly 5 features", () => {
    expect(ALL_PREMIUM_FEATURES).toHaveLength(5);
  });

  it("should contain all expected feature IDs", () => {
    const expected: PremiumFeature[] = [
      "exam_mode",
      "distraction_ai",
      "productivity_mode",
      "eye_health",
      "session_reports",
    ];
    expect(ALL_PREMIUM_FEATURES).toEqual(expected);
  });
});
