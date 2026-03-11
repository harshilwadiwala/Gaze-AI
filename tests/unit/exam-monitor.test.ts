/**
 * Tests for Exam Monitor — violation detection engine.
 */

import { describe, it, expect } from "vitest";
import { createExamMonitor } from "@/exam/exam-monitor";
import type { GazeData, AttentionResult } from "@/shared/types";
import { AttentionState } from "@/shared/types";
import type { ExamSettings } from "@/exam/exam-types";

// ─── Helpers ───

function makeGaze(overrides: Partial<{
  yaw: number;
  pitch: number;
  faceDetected: boolean;
  confidence: number;
  timestamp: number;
}> = {}): GazeData {
  return {
    faceDetected: overrides.faceDetected ?? true,
    headPose: {
      yaw: overrides.yaw ?? 0,
      pitch: overrides.pitch ?? 0,
      roll: 0,
    },
    eyeDirection: {
      leftEye: { irisX: 0, irisY: 0, openness: 0.8 },
      rightEye: { irisX: 0, irisY: 0, openness: 0.8 },
      averageX: 0,
      averageY: 0,
    },
    confidence: overrides.confidence ?? 0.9,
    timestamp: overrides.timestamp ?? Date.now(),
  };
}

function makeFocusedResult(): AttentionResult {
  return {
    state: AttentionState.FOCUSED,
    previousState: AttentionState.FOCUSED,
    stateChanged: false,
    shouldPause: false,
    shouldPlay: false,
    focusDuration: 5000,
    distractionDuration: 0,
    currentEvent: null,
  };
}

function makeDistractedResult(duration: number = 5000): AttentionResult {
  return {
    state: AttentionState.DISTRACTED,
    previousState: AttentionState.FOCUSED,
    stateChanged: true,
    shouldPause: true,
    shouldPlay: false,
    focusDuration: 0,
    distractionDuration: duration,
    currentEvent: null,
  };
}

const STRICT_SETTINGS: ExamSettings = {
  strictness: "high",
  tabSwitchDetection: true,
  multiFaceDetection: false,
  faceAbsenceThresholdMs: 1000,
  lookAwayThresholdMs: 300,
  suspiciousMovementDetection: true,
};

describe("createExamMonitor", () => {
  it("should start not active", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    expect(monitor.isActive()).toBe(false);
  });

  it("should be active after start()", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test-session");
    expect(monitor.isActive()).toBe(true);
    monitor.reset();
  });

  it("should have 100 score with no violations", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test-session");
    expect(monitor.getScore()).toBe(100);
    monitor.reset();
  });

  it("should have empty violations initially", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test-session");
    expect(monitor.getViolations()).toHaveLength(0);
    monitor.reset();
  });

  it("should return null from process when not active", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    const result = monitor.process(makeGaze(), makeFocusedResult());
    expect(result).toBeNull();
  });
});

describe("face absence detection", () => {
  it("should detect face absence after threshold", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Face absent for 1.2s (threshold is 1000ms for high strictness)
    let violation = null;
    for (let i = 0; i < 15; i++) {
      violation = monitor.process(
        makeGaze({ faceDetected: false, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
      if (violation) break;
    }

    expect(violation).not.toBeNull();
    expect(violation!.type).toBe("face_absent");
    expect(violation!.severity).toBe("medium");
    monitor.reset();
  });

  it("should not trigger face absence for brief absence", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Only 400ms of absence (under 1000ms threshold)
    let violation = null;
    for (let i = 0; i < 5; i++) {
      violation = monitor.process(
        makeGaze({ faceDetected: false, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }

    expect(violation).toBeNull();
    monitor.reset();
  });
});

describe("looking away detection", () => {
  it("should detect looking away using raw head pose after threshold time", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Yaw 15° for 400ms (high strictness: yawThreshold=10°, lookAwayMs=300ms)
    let violation = null;
    for (let i = 0; i < 6; i++) {
      violation = monitor.process(
        makeGaze({ yaw: 15, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
      if (violation) break;
    }

    expect(violation).not.toBeNull();
    expect(violation!.type).toBe("looking_away");
    monitor.reset();
  });

  it("should not trigger for brief glance under threshold time", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Only 160ms of yaw 15° (under 300ms threshold for high strictness)
    let violation = null;
    for (let i = 0; i < 2; i++) {
      violation = monitor.process(
        makeGaze({ yaw: 15, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }

    expect(violation).toBeNull();
    monitor.reset();
  });

  it("should not trigger for normal gaze within thresholds", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    let violation = null;
    for (let i = 0; i < 20; i++) {
      violation = monitor.process(
        makeGaze({ yaw: 5, pitch: 3, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }

    expect(violation).toBeNull();
    monitor.reset();
  });

  it("should reset look-away timer when user looks back", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Look away for 160ms (under 300ms threshold)
    for (let i = 0; i < 2; i++) {
      monitor.process(
        makeGaze({ yaw: 15, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }
    // Look back
    monitor.process(
      makeGaze({ yaw: 2, timestamp: base + 200 }),
      makeFocusedResult(),
    );
    // Look away again — timer restarts from 0
    let violation = null;
    for (let i = 0; i < 2; i++) {
      violation = monitor.process(
        makeGaze({ yaw: 15, timestamp: base + 300 + i * 83 }),
        makeFocusedResult(),
      );
    }

    // Only ~160ms of new look-away — should not fire
    expect(violation).toBeNull();
    monitor.reset();
  });

  it("should fire repeated violations for continuous long look-away", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Look away for 3 seconds continuously (36 frames at 12fps)
    let violationCount = 0;
    for (let i = 0; i < 36; i++) {
      const v = monitor.process(
        makeGaze({ yaw: 15, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
      if (v?.type === "looking_away") violationCount++;
    }

    // Should have at least 2 violations (one at ~300ms, then every 1s)
    expect(violationCount).toBeGreaterThanOrEqual(2);
    monitor.reset();
  });
});

describe("suspicious movement detection", () => {
  it("should detect rapid head turns", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    const base = Date.now();

    // Alternate yaw rapidly: 0, 20, 0, 20 — delta > 6° each time, window=3
    let violation = null;
    for (let i = 0; i < 6; i++) {
      const yaw = i % 2 === 0 ? 0 : 20;
      violation = monitor.process(
        makeGaze({ yaw, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
      if (violation?.type === "suspicious_movement") break;
    }

    expect(violation).not.toBeNull();
    expect(violation!.type).toBe("suspicious_movement");
    monitor.reset();
  });
});

describe("tab switch detection", () => {
  it("should log violation on tab switch", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");

    // Simulate tab hidden
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(monitor.getViolations().some((v) => v.type === "tab_switch")).toBe(true);

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    monitor.reset();
  });
});

describe("stop and session result", () => {
  it("should produce session result on stop", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test-123");
    const base = Date.now();

    // Generate one violation — face absent for 1.2s (threshold 1000ms)
    for (let i = 0; i < 15; i++) {
      monitor.process(
        makeGaze({ faceDetected: false, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }

    const result = monitor.stop();
    expect(result.sessionId).toBe("test-123");
    expect(result.violations.length).toBeGreaterThan(0);
    expect(result.integrityScore).toBeGreaterThanOrEqual(0);
    expect(result.integrityScore).toBeLessThanOrEqual(100);
    expect(result.totalViolationTime).toBeGreaterThan(0);
  });

  it("should return perfect score with no violations", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("clean-session");
    const result = monitor.stop();
    expect(result.integrityScore).toBe(100);
    expect(result.violations).toHaveLength(0);
  });
});

describe("reset", () => {
  it("should clear all state", () => {
    const monitor = createExamMonitor(STRICT_SETTINGS);
    monitor.start("test");
    monitor.process(makeGaze({ faceDetected: false, timestamp: Date.now() }), makeFocusedResult());
    monitor.reset();

    expect(monitor.isActive()).toBe(false);
    expect(monitor.getViolations()).toHaveLength(0);
  });
});
