/**
 * Tests for Premium Manager — runtime state management.
 * Mock DEV_UNLOCK=false so we test real plan-based gating.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("@/shared/constants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/shared/constants")>();
  return { ...actual, DEV_UNLOCK: false };
});

import { createPremiumManager } from "@/premium/premium-manager";
import { DEFAULT_PREMIUM_STATE, ALL_PREMIUM_FEATURES } from "@/premium/feature-gate";
import type { PremiumState } from "@/premium/feature-gate";

describe("createPremiumManager", () => {
  it("should initialize with default state", () => {
    const manager = createPremiumManager();
    expect(manager.getState()).toEqual(DEFAULT_PREMIUM_STATE);
  });

  it("should initialize with custom partial state", () => {
    const manager = createPremiumManager({ plan: "pro" });
    expect(manager.getState().plan).toBe("pro");
    expect(manager.getState().activatedAt).toBeNull();
  });

  it("should not be premium on free plan", () => {
    const manager = createPremiumManager();
    expect(manager.isPremium()).toBe(false);
  });

  it("should report no features enabled by default", () => {
    const manager = createPremiumManager();
    expect(manager.isEnabled("productivity_mode")).toBe(false);
    expect(manager.isEnabled("eye_health")).toBe(false);
  });
});

describe("setPlan", () => {
  it("should upgrade to pro and auto-enable all features", () => {
    const manager = createPremiumManager();
    manager.setPlan("pro");
    expect(manager.isPremium()).toBe(true);
    expect(manager.getState().plan).toBe("pro");
    expect(manager.getState().enabledFeatures).toEqual(ALL_PREMIUM_FEATURES);
  });

  it("should downgrade to free and keep only eye_health", () => {
    const manager = createPremiumManager();
    manager.setPlan("pro");
    manager.setPlan("free");
    expect(manager.isPremium()).toBe(false);
    expect(manager.getState().enabledFeatures).toEqual(["eye_health"]);
  });

  it("should call onStateChange callback", () => {
    const onChange = vi.fn();
    const manager = createPremiumManager(undefined, onChange);
    manager.setPlan("pro");
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ plan: "pro" }),
    );
  });
});

describe("toggleFeature", () => {
  it("should enable a feature on pro plan", () => {
    const manager = createPremiumManager({ plan: "pro", enabledFeatures: [] });
    manager.toggleFeature("productivity_mode", true);
    expect(manager.isEnabled("productivity_mode")).toBe(true);
  });

  it("should disable an enabled feature", () => {
    const manager = createPremiumManager();
    manager.setPlan("pro");
    expect(manager.isEnabled("productivity_mode")).toBe(true);
    manager.toggleFeature("productivity_mode", false);
    expect(manager.isEnabled("productivity_mode")).toBe(false);
  });

  it("should refuse to enable feature on free plan", () => {
    const manager = createPremiumManager();
    manager.toggleFeature("productivity_mode", true);
    expect(manager.isEnabled("productivity_mode")).toBe(false);
  });

  it("should call onStateChange callback", () => {
    const onChange = vi.fn();
    const manager = createPremiumManager({ plan: "pro", enabledFeatures: [] }, onChange);
    manager.toggleFeature("productivity_mode", true);
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe("getAvailable / getLocked", () => {
  it("should list only eye_health as available on free plan", () => {
    const manager = createPremiumManager();
    expect(manager.getAvailable()).toEqual(["eye_health"]);
  });

  it("should list productivity_mode as locked on free plan", () => {
    const manager = createPremiumManager();
    expect(manager.getLocked()).toEqual(["productivity_mode"]);
  });

  it("should list all features as available on pro plan", () => {
    const manager = createPremiumManager();
    manager.setPlan("pro");
    expect(manager.getAvailable()).toEqual(ALL_PREMIUM_FEATURES);
    expect(manager.getLocked()).toHaveLength(0);
  });
});

describe("restore", () => {
  it("should restore from a saved state", () => {
    const saved: PremiumState = {
      plan: "enterprise",
      enabledFeatures: ["productivity_mode", "eye_health"],
      activatedAt: 1700000000000,
    };
    const manager = createPremiumManager();
    manager.restore(saved);
    expect(manager.getState().plan).toBe("enterprise");
    expect(manager.isEnabled("productivity_mode")).toBe(true);
    expect(manager.isEnabled("eye_health")).toBe(true);
  });
});

describe("cleanup", () => {
  it("should reset to default state", () => {
    const manager = createPremiumManager();
    manager.setPlan("pro");
    expect(manager.isPremium()).toBe(true);
    manager.cleanup();
    expect(manager.isPremium()).toBe(false);
    expect(manager.getState()).toEqual(DEFAULT_PREMIUM_STATE);
  });
});
