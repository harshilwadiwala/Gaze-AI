/**
 * Tests for Productivity Enforcer — tab/focus/seek enforcement.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { createProductivityEnforcer } from "@/productivity/productivity-enforcer";
import type { ProductivityVideoTarget } from "@/productivity/productivity-enforcer";
import type { ProductivitySettings } from "@/productivity/productivity-types";

// ─── Mock Video Target ───

function createMockVideo(): ProductivityVideoTarget & { _playing: boolean } {
  const mock = {
    _playing: true,
    pause: vi.fn(() => { mock._playing = false; }),
    play: vi.fn(() => { mock._playing = true; }),
    isPlaying: vi.fn(() => mock._playing),
    getCurrentTime: vi.fn(() => 0),
    setCurrentTime: vi.fn(),
    getVideoElement: vi.fn(() => null),
  };
  return mock;
}

const FULL_SETTINGS: ProductivitySettings = {
  pauseOnTabSwitch: true,
  pauseOnWindowBlur: true,
  preventSkipping: false,
  forcedFocusMode: true,
  autoResumeOnReturn: true,
};

const TAB_ONLY_SETTINGS: ProductivitySettings = {
  pauseOnTabSwitch: true,
  pauseOnWindowBlur: false,
  preventSkipping: false,
  forcedFocusMode: false,
  autoResumeOnReturn: true,
};

describe("createProductivityEnforcer", () => {
  it("should start not enforcing", () => {
    const enforcer = createProductivityEnforcer(FULL_SETTINGS);
    expect(enforcer.isEnforcing()).toBe(false);
  });

  it("should start enforcing after start()", () => {
    const enforcer = createProductivityEnforcer(FULL_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);
    expect(enforcer.isEnforcing()).toBe(true);
    enforcer.stop();
  });

  it("should stop enforcing after stop()", () => {
    const enforcer = createProductivityEnforcer(FULL_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);
    enforcer.stop();
    expect(enforcer.isEnforcing()).toBe(false);
  });

  it("should log forced_focus_active event on start", () => {
    const enforcer = createProductivityEnforcer(FULL_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);
    const events = enforcer.getEvents();
    expect(events).toHaveLength(1);
    expect(events[0]!.type).toBe("forced_focus_active");
    enforcer.stop();
  });
});

describe("tab visibility enforcement", () => {
  it("should pause video when tab becomes hidden", () => {
    const enforcer = createProductivityEnforcer(TAB_ONLY_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    // Simulate tab hidden
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(video.pause).toHaveBeenCalled();
    const events = enforcer.getEvents();
    expect(events.some((e) => e.type === "tab_hidden_pause")).toBe(true);

    // Cleanup
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    enforcer.stop();
  });

  it("should resume video when tab becomes visible again", () => {
    const enforcer = createProductivityEnforcer(TAB_ONLY_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    // Hide tab
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));

    // Show tab
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(video.play).toHaveBeenCalled();
    const events = enforcer.getEvents();
    expect(events.some((e) => e.type === "auto_resumed")).toBe(true);

    enforcer.stop();
  });

  it("should not pause when tab switch detection is disabled", () => {
    const settings: ProductivitySettings = {
      ...TAB_ONLY_SETTINGS,
      pauseOnTabSwitch: false,
    };
    const enforcer = createProductivityEnforcer(settings);
    const video = createMockVideo();
    enforcer.start(video);

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));

    // pause should NOT have been called (beyond initial state)
    expect(video.pause).not.toHaveBeenCalled();

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    enforcer.stop();
  });
});

describe("window blur enforcement", () => {
  it("should pause video on window blur when enabled", () => {
    const enforcer = createProductivityEnforcer(FULL_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    window.dispatchEvent(new Event("blur"));

    expect(video.pause).toHaveBeenCalled();
    const events = enforcer.getEvents();
    expect(events.some((e) => e.type === "window_blur_pause")).toBe(true);

    enforcer.stop();
  });

  it("should resume on focus when autoResumeOnReturn is true", () => {
    const enforcer = createProductivityEnforcer(FULL_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));

    expect(video.play).toHaveBeenCalled();
    enforcer.stop();
  });
});

describe("stats", () => {
  it("should track enforcement statistics", () => {
    const enforcer = createProductivityEnforcer(TAB_ONLY_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    // Simulate tab switch
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));

    const stats = enforcer.getStats();
    expect(stats.tabSwitchPauses).toBe(1);
    expect(stats.totalPauses).toBe(1);

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    enforcer.stop();
  });

  it("should return 100% enforcement rate with no pauses", () => {
    const enforcer = createProductivityEnforcer(TAB_ONLY_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    const stats = enforcer.getStats();
    expect(stats.enforcementRate).toBe(100);

    enforcer.stop();
  });
});

describe("reset", () => {
  it("should clear all state", () => {
    const enforcer = createProductivityEnforcer(TAB_ONLY_SETTINGS);
    const video = createMockVideo();
    enforcer.start(video);

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });

    enforcer.reset();

    expect(enforcer.isEnforcing()).toBe(false);
    expect(enforcer.getEvents()).toHaveLength(0);
    expect(enforcer.getStats().totalPauses).toBe(0);
  });
});
