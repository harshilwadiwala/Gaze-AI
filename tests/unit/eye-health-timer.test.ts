/**
 * Tests for Eye Health Timer — 20-20-20 rule engine.
 */

import { describe, it, expect } from "vitest";
import { createEyeHealthTimer } from "@/health/eye-health-timer";
import type { HealthSettings } from "@/health/health-types";

// Short intervals for testing (1 second interval, 10s break — long enough to not auto-complete during ticks)
const TEST_SETTINGS: HealthSettings = {
  breakIntervalMs: 1000,
  breakDurationMs: 10000,
  autoPauseForBreak: true,
  soundReminder: false,
};

// For auto-complete test: short break duration
const SHORT_BREAK_SETTINGS: HealthSettings = {
  breakIntervalMs: 1000,
  breakDurationMs: 500,
  autoPauseForBreak: true,
  soundReminder: false,
};

describe("createEyeHealthTimer", () => {
  it("should start not running", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    expect(timer.isRunning()).toBe(false);
  });

  it("should start running after start()", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    timer.start();
    expect(timer.isRunning()).toBe(true);
  });

  it("should stop running after stop()", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    timer.start();
    timer.stop();
    expect(timer.isRunning()).toBe(false);
  });

  it("should have 100% compliance with no breaks due", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    expect(timer.getComplianceScore()).toBe(100);
  });

  it("should have empty break history initially", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    expect(timer.getBreakHistory()).toHaveLength(0);
  });
});

describe("tick and break triggering", () => {
  it("should accumulate watch time on tick", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);
    timer.tick(base + 500);
    const status = timer.getStatus();
    expect(status.continuousWatchTime).toBe(500);
  });

  it("should trigger break when interval reached", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Simulate ticks over 1.1 seconds (exceeds 1000ms interval)
    for (let i = 1; i <= 15; i++) {
      timer.tick(base + i * 100);
    }

    const status = timer.getStatus();
    expect(status.breakActive).toBe(true);
  });

  it("should not trigger break before interval", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Only 500ms — not enough
    for (let i = 1; i <= 5; i++) {
      timer.tick(base + i * 100);
    }

    const status = timer.getStatus();
    expect(status.breakActive).toBe(false);
    expect(status.breakDue).toBe(false);
  });

  it("should not accumulate time when not running", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = Date.now();
    timer.tick(base + 5000);
    expect(timer.getStatus().continuousWatchTime).toBe(0);
  });
});

describe("break completion", () => {
  it("should complete break and reset watch time", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Trigger break
    for (let i = 1; i <= 15; i++) {
      timer.tick(base + i * 100);
    }
    expect(timer.getStatus().breakActive).toBe(true);

    // Complete break
    timer.completeBreak(base + 2000);
    const status = timer.getStatus();
    expect(status.breakActive).toBe(false);
    expect(status.continuousWatchTime).toBe(0);
    expect(timer.getBreakHistory()).toHaveLength(1);
    expect(timer.getBreakHistory()[0]!.type).toBe("completed");
  });

  it("should auto-complete break after duration", () => {
    const timer = createEyeHealthTimer(SHORT_BREAK_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Trigger break at ~1000ms (11 ticks, break triggers on tick 10)
    for (let i = 1; i <= 11; i++) {
      timer.tick(base + i * 100);
    }
    expect(timer.getStatus().breakActive).toBe(true);

    // Tick well past break duration (500ms after break started at ~11000)
    timer.tick(base + 12000);
    expect(timer.getStatus().breakActive).toBe(false);
    expect(timer.getBreakHistory()).toHaveLength(1);
    expect(timer.getBreakHistory()[0]!.type).toBe("auto");
  });
});

describe("break skipping", () => {
  it("should record skipped break", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Trigger break
    for (let i = 1; i <= 15; i++) {
      timer.tick(base + i * 100);
    }

    timer.skipBreak(base + 1600);
    expect(timer.getBreakHistory()).toHaveLength(1);
    expect(timer.getBreakHistory()[0]!.type).toBe("skipped");
    expect(timer.getStatus().breakActive).toBe(false);
  });

  it("should reduce compliance score on skip", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Trigger and skip first break
    for (let i = 1; i <= 15; i++) {
      timer.tick(base + i * 100);
    }
    timer.skipBreak(base + 1600);

    expect(timer.getComplianceScore()).toBe(0);
  });

  it("should have 50% compliance with 1 skip and 1 complete", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);

    // Break 1: skip
    for (let i = 1; i <= 15; i++) timer.tick(base + i * 100);
    timer.skipBreak(base + 1600);

    // Break 2: complete
    for (let i = 1; i <= 15; i++) timer.tick(base + 2000 + i * 100);
    timer.completeBreak(base + 4000);

    expect(timer.getComplianceScore()).toBe(50);
  });
});

describe("reset", () => {
  it("should clear all state", () => {
    const timer = createEyeHealthTimer(TEST_SETTINGS);
    const base = 10000;
    timer.start(base);
    for (let i = 1; i <= 15; i++) timer.tick(base + i * 100);
    timer.completeBreak(base + 2000);

    timer.reset();
    expect(timer.isRunning()).toBe(false);
    expect(timer.getBreakHistory()).toHaveLength(0);
    expect(timer.getStatus().continuousWatchTime).toBe(0);
    expect(timer.getComplianceScore()).toBe(100);
  });
});
