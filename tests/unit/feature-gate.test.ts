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

  it("should deny productivity_mode for free plan", () => {
    expect(isFeatureAvailable("productivity_mode", "free")).toBe(false);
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
    expect(isFeatureEnabled("productivity_mode", DEFAULT_PREMIUM_STATE)).toBe(false);
  });

  it("should return false even if feature toggled on but plan too low", () => {
    const state: PremiumState = {
      plan: "free",
      enabledFeatures: ["productivity_mode"],
      activatedAt: null,
    };
    expect(isFeatureEnabled("productivity_mode", state)).toBe(false);
  });

  it("should return true when plan allows and feature is enabled", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: ["productivity_mode"],
      activatedAt: Date.now(),
    };
    expect(isFeatureEnabled("productivity_mode", state)).toBe(true);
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
});

describe("getLockedFeatures", () => {
  it("should lock productivity_mode for free plan", () => {
    const locked = getLockedFeatures("free");
    expect(locked).toEqual(["productivity_mode"]);
  });

  it("should lock zero features for pro plan", () => {
    expect(getLockedFeatures("pro")).toHaveLength(0);
  });
});

describe("getRequiredPlan", () => {
  it("should return free for eye_health", () => {
    expect(getRequiredPlan("eye_health")).toBe("free");
  });

  it("should return pro for productivity_mode", () => {
    expect(getRequiredPlan("productivity_mode")).toBe("pro");
  });
});

describe("toggleFeature", () => {
  it("should enable a feature on pro plan", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: [],
      activatedAt: Date.now(),
    };
    const updated = toggleFeature(state, "productivity_mode", true);
    expect(updated.enabledFeatures).toContain("productivity_mode");
  });

  it("should disable an enabled feature", () => {
    const state: PremiumState = {
      plan: "pro",
      enabledFeatures: ["productivity_mode"],
      activatedAt: Date.now(),
    };
    const updated = toggleFeature(state, "productivity_mode", false);
    expect(updated.enabledFeatures).not.toContain("productivity_mode");
  });

  it("should refuse to enable a feature not available for plan", () => {
    const state: PremiumState = {
      plan: "free",
      enabledFeatures: [],
      activatedAt: null,
    };
    const updated = toggleFeature(state, "productivity_mode", true);
    expect(updated.enabledFeatures).not.toContain("productivity_mode");
    expect(updated).toBe(state);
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
});

describe("ALL_PREMIUM_FEATURES", () => {
  it("should contain exactly 2 features", () => {
    expect(ALL_PREMIUM_FEATURES).toHaveLength(2);
  });

  it("should contain all expected feature IDs", () => {
    const expected: PremiumFeature[] = ["productivity_mode", "eye_health"];
    expect(ALL_PREMIUM_FEATURES).toEqual(expected);
  });
});
