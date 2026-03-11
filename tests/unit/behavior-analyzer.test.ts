/**
 * Tests for Behavior Analyzer — circular buffer + temporal pattern detection.
 */

import { describe, it, expect } from "vitest";
import { createBehaviorAnalyzer } from "@/distraction/behavior-analyzer";
import type { GazeData } from "@/shared/types";

// ─── Helpers ───

function makeGaze(overrides: Partial<{
  yaw: number;
  pitch: number;
  leftOpenness: number;
  rightOpenness: number;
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
      leftEye: { irisX: 0, irisY: 0, openness: overrides.leftOpenness ?? 0.8 },
      rightEye: { irisX: 0, irisY: 0, openness: overrides.rightOpenness ?? 0.8 },
      averageX: 0,
      averageY: 0,
    },
    confidence: overrides.confidence ?? 0.9,
    timestamp: overrides.timestamp ?? Date.now(),
  };
}

function addFrames(
  analyzer: ReturnType<typeof createBehaviorAnalyzer>,
  count: number,
  overrides: Parameters<typeof makeGaze>[0] = {},
  startTime: number = 1000,
  intervalMs: number = 83,
): void {
  for (let i = 0; i < count; i++) {
    analyzer.addFrame(makeGaze({ ...overrides, timestamp: startTime + i * intervalMs }));
  }
}

describe("createBehaviorAnalyzer", () => {
  it("should start with empty buffer", () => {
    const analyzer = createBehaviorAnalyzer(10);
    expect(analyzer.getSize()).toBe(0);
    expect(analyzer.getBuffer()).toHaveLength(0);
  });

  it("should add frames to buffer", () => {
    const analyzer = createBehaviorAnalyzer(10);
    analyzer.addFrame(makeGaze());
    expect(analyzer.getSize()).toBe(1);
  });

  it("should wrap around at max size (circular buffer)", () => {
    const analyzer = createBehaviorAnalyzer(5);
    addFrames(analyzer, 8);
    expect(analyzer.getSize()).toBe(5);
    expect(analyzer.getBuffer()).toHaveLength(5);
  });

  it("should maintain chronological order after wrap", () => {
    const analyzer = createBehaviorAnalyzer(3);
    analyzer.addFrame(makeGaze({ timestamp: 100 }));
    analyzer.addFrame(makeGaze({ timestamp: 200 }));
    analyzer.addFrame(makeGaze({ timestamp: 300 }));
    analyzer.addFrame(makeGaze({ timestamp: 400 }));

    const buf = analyzer.getBuffer();
    expect(buf).toHaveLength(3);
    expect(buf[0]!.timestamp).toBe(200);
    expect(buf[1]!.timestamp).toBe(300);
    expect(buf[2]!.timestamp).toBe(400);
  });

  it("should reset correctly", () => {
    const analyzer = createBehaviorAnalyzer(10);
    addFrames(analyzer, 5);
    expect(analyzer.getSize()).toBe(5);
    analyzer.reset();
    expect(analyzer.getSize()).toBe(0);
  });
});

describe("detectPhoneUsage", () => {
  it("should detect sustained downward pitch", () => {
    const analyzer = createBehaviorAnalyzer(60);
    // 30 frames at 83ms each = ~2.5s of looking down at -35°
    addFrames(analyzer, 30, { pitch: -35 }, 1000, 83);
    expect(analyzer.detectPhoneUsage(-30, 2000)).toBe(true);
  });

  it("should not detect phone usage with brief downward glance", () => {
    const analyzer = createBehaviorAnalyzer(60);
    // Only 10 frames = ~0.83s
    addFrames(analyzer, 10, { pitch: -35 }, 1000, 83);
    expect(analyzer.detectPhoneUsage(-30, 2000)).toBe(false);
  });

  it("should not detect phone usage with normal pitch", () => {
    const analyzer = createBehaviorAnalyzer(60);
    addFrames(analyzer, 30, { pitch: -5 }, 1000, 83);
    expect(analyzer.detectPhoneUsage(-30, 2000)).toBe(false);
  });

  it("should not detect when face not detected", () => {
    const analyzer = createBehaviorAnalyzer(60);
    addFrames(analyzer, 30, { pitch: -35, faceDetected: false }, 1000, 83);
    expect(analyzer.detectPhoneUsage(-30, 2000)).toBe(false);
  });

  it("should return false with insufficient frames", () => {
    const analyzer = createBehaviorAnalyzer(60);
    analyzer.addFrame(makeGaze({ pitch: -35, timestamp: 1000 }));
    expect(analyzer.detectPhoneUsage(-30, 2000)).toBe(false);
  });
});

describe("detectSideGlances", () => {
  it("should detect repeated side-to-side oscillations", () => {
    const analyzer = createBehaviorAnalyzer(60);
    const base = 1000;
    // Left-right-left-right pattern
    analyzer.addFrame(makeGaze({ yaw: 20, timestamp: base }));
    analyzer.addFrame(makeGaze({ yaw: -20, timestamp: base + 500 }));
    analyzer.addFrame(makeGaze({ yaw: 20, timestamp: base + 1000 }));
    analyzer.addFrame(makeGaze({ yaw: -20, timestamp: base + 1500 }));
    analyzer.addFrame(makeGaze({ yaw: 20, timestamp: base + 2000 }));

    expect(analyzer.detectSideGlances(15, 3, 10000)).toBe(true);
  });

  it("should not detect with too few oscillations", () => {
    const analyzer = createBehaviorAnalyzer(60);
    const base = 1000;
    analyzer.addFrame(makeGaze({ yaw: 20, timestamp: base }));
    analyzer.addFrame(makeGaze({ yaw: -20, timestamp: base + 500 }));
    analyzer.addFrame(makeGaze({ yaw: 20, timestamp: base + 1000 }));

    // Only 2 direction changes, need 3
    expect(analyzer.detectSideGlances(15, 3, 10000)).toBe(false);
  });

  it("should not detect with yaw below threshold", () => {
    const analyzer = createBehaviorAnalyzer(60);
    const base = 1000;
    for (let i = 0; i < 10; i++) {
      const yaw = i % 2 === 0 ? 10 : -10; // Below 15° threshold
      analyzer.addFrame(makeGaze({ yaw, timestamp: base + i * 200 }));
    }
    expect(analyzer.detectSideGlances(15, 3, 10000)).toBe(false);
  });
});

describe("detectFatigue", () => {
  it("should detect sustained low eye openness", () => {
    const analyzer = createBehaviorAnalyzer(60);
    addFrames(analyzer, 40, { leftOpenness: 0.1, rightOpenness: 0.1 }, 1000, 83);
    expect(analyzer.detectFatigue(0.15, 3000)).toBe(true);
  });

  it("should not detect with normal openness", () => {
    const analyzer = createBehaviorAnalyzer(60);
    addFrames(analyzer, 40, { leftOpenness: 0.7, rightOpenness: 0.7 }, 1000, 83);
    expect(analyzer.detectFatigue(0.15, 3000)).toBe(false);
  });

  it("should not detect with brief eye closure", () => {
    const analyzer = createBehaviorAnalyzer(60);
    addFrames(analyzer, 10, { leftOpenness: 0.1, rightOpenness: 0.1 }, 1000, 83);
    expect(analyzer.detectFatigue(0.15, 3000)).toBe(false);
  });
});

describe("detectDrowsiness", () => {
  it("should detect repeated eye closure events", () => {
    const analyzer = createBehaviorAnalyzer(60);
    const base = 1000;
    let t = base;

    // Simulate 5 open→close transitions
    for (let cycle = 0; cycle < 5; cycle++) {
      // Open
      for (let i = 0; i < 3; i++) {
        analyzer.addFrame(makeGaze({ leftOpenness: 0.8, rightOpenness: 0.8, timestamp: t }));
        t += 83;
      }
      // Closed
      for (let i = 0; i < 3; i++) {
        analyzer.addFrame(makeGaze({ leftOpenness: 0.05, rightOpenness: 0.05, timestamp: t }));
        t += 83;
      }
    }

    expect(analyzer.detectDrowsiness(0.15, 4, 15000)).toBe(true);
  });

  it("should not detect with steady open eyes", () => {
    const analyzer = createBehaviorAnalyzer(60);
    addFrames(analyzer, 30, { leftOpenness: 0.8, rightOpenness: 0.8 }, 1000, 83);
    expect(analyzer.detectDrowsiness(0.15, 4, 15000)).toBe(false);
  });

  it("should not detect with too few closures", () => {
    const analyzer = createBehaviorAnalyzer(60);
    const base = 1000;
    // Only 2 closure events
    analyzer.addFrame(makeGaze({ leftOpenness: 0.8, rightOpenness: 0.8, timestamp: base }));
    analyzer.addFrame(makeGaze({ leftOpenness: 0.05, rightOpenness: 0.05, timestamp: base + 100 }));
    analyzer.addFrame(makeGaze({ leftOpenness: 0.8, rightOpenness: 0.8, timestamp: base + 200 }));
    analyzer.addFrame(makeGaze({ leftOpenness: 0.05, rightOpenness: 0.05, timestamp: base + 300 }));
    analyzer.addFrame(makeGaze({ leftOpenness: 0.8, rightOpenness: 0.8, timestamp: base + 400 }));

    expect(analyzer.detectDrowsiness(0.15, 4, 15000)).toBe(false);
  });
});
