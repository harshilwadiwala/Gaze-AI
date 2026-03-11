/**
 * Tests for Distraction Classifier — category classification engine.
 */

import { describe, it, expect } from "vitest";
import { createDistractionClassifier, DISTRACTION_THRESHOLDS } from "@/distraction/distraction-classifier";
import type { GazeData, AttentionResult } from "@/shared/types";
import { AttentionState } from "@/shared/types";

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

function makeDistractedResult(duration: number): AttentionResult {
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

function makeAbsentResult(): AttentionResult {
  return {
    state: AttentionState.ABSENT,
    previousState: AttentionState.DISTRACTED,
    stateChanged: true,
    shouldPause: true,
    shouldPlay: false,
    focusDuration: 0,
    distractionDuration: 15000,
    currentEvent: null,
  };
}

describe("createDistractionClassifier", () => {
  it("should start with empty history", () => {
    const classifier = createDistractionClassifier();
    expect(classifier.getHistory()).toHaveLength(0);
  });

  it("should return null for focused frames", () => {
    const classifier = createDistractionClassifier();
    const result = classifier.process(makeGaze(), makeFocusedResult());
    expect(result).toBeNull();
  });

  it("should classify micro_distraction for brief distraction", () => {
    const classifier = createDistractionClassifier();
    const gaze = makeGaze({ yaw: 30, timestamp: Date.now() });
    const result = classifier.process(gaze, makeDistractedResult(1500));

    expect(result).not.toBeNull();
    expect(result!.category).toBe("micro_distraction");
  });

  it("should classify major_distraction for extended distraction", () => {
    const classifier = createDistractionClassifier();
    const gaze = makeGaze({ yaw: 30, timestamp: Date.now() });
    const result = classifier.process(gaze, makeDistractedResult(5000));

    expect(result).not.toBeNull();
    expect(result!.category).toBe("major_distraction");
  });

  it("should classify absence for very long distraction", () => {
    const classifier = createDistractionClassifier();
    const gaze = makeGaze({ faceDetected: false, timestamp: Date.now() });
    const result = classifier.process(gaze, makeAbsentResult());

    expect(result).not.toBeNull();
    expect(result!.category).toBe("absence");
  });
});

describe("phone usage detection", () => {
  it("should detect phone usage from sustained downward pitch", () => {
    const classifier = createDistractionClassifier(undefined, 60);
    const base = Date.now();

    // Feed 30 frames of looking down for ~2.5s
    for (let i = 0; i < 30; i++) {
      classifier.process(
        makeGaze({ pitch: -35, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }

    // Now a distracted frame should classify as phone_usage
    const result = classifier.process(
      makeGaze({ pitch: -35, timestamp: base + 30 * 83 }),
      makeDistractedResult(2500),
    );

    expect(result).not.toBeNull();
    expect(result!.category).toBe("phone_usage");
    expect(result!.confidence).toBeGreaterThanOrEqual(0.7);
  });
});

describe("fatigue detection", () => {
  it("should detect fatigue from sustained low openness", () => {
    const classifier = createDistractionClassifier(undefined, 60);
    const base = Date.now();

    // Feed 40 frames (~3.3s) of low eye openness
    for (let i = 0; i < 40; i++) {
      classifier.process(
        makeGaze({ leftOpenness: 0.1, rightOpenness: 0.1, timestamp: base + i * 83 }),
        makeFocusedResult(),
      );
    }

    // Now a distracted frame
    const result = classifier.process(
      makeGaze({ leftOpenness: 0.1, rightOpenness: 0.1, timestamp: base + 40 * 83 }),
      makeDistractedResult(3500),
    );

    expect(result).not.toBeNull();
    expect(result!.category).toBe("fatigue");
  });
});

describe("history and summary", () => {
  it("should accumulate events in history", () => {
    const classifier = createDistractionClassifier();

    classifier.process(makeGaze({ timestamp: 1000 }), makeDistractedResult(1500));
    // Reset distraction to generate a new event
    classifier.process(makeGaze({ timestamp: 2000 }), makeFocusedResult());
    classifier.process(makeGaze({ timestamp: 3000 }), makeDistractedResult(5000));

    expect(classifier.getHistory()).toHaveLength(2);
  });

  it("should not duplicate events for same ongoing distraction", () => {
    const classifier = createDistractionClassifier();
    const base = Date.now();

    // Same distraction category, consecutive frames
    classifier.process(makeGaze({ timestamp: base }), makeDistractedResult(1000));
    classifier.process(makeGaze({ timestamp: base + 83 }), makeDistractedResult(1083));
    classifier.process(makeGaze({ timestamp: base + 166 }), makeDistractedResult(1166));

    // Should only log ONE event, not three
    expect(classifier.getHistory()).toHaveLength(1);
  });

  it("should produce valid summary", () => {
    const classifier = createDistractionClassifier();

    classifier.process(makeGaze({ timestamp: Date.now() }), makeDistractedResult(1500));
    classifier.process(makeGaze({ timestamp: Date.now() + 100 }), makeFocusedResult());
    classifier.process(makeGaze({ timestamp: Date.now() + 200 }), makeAbsentResult());

    const summary = classifier.getSummary();
    expect(summary.totalEvents).toBe(2);
    expect(summary.byCategory).toBeDefined();
    expect(summary.sessionDuration).toBeGreaterThanOrEqual(0);
  });

  it("should reset all state", () => {
    const classifier = createDistractionClassifier();
    classifier.process(makeGaze({ timestamp: Date.now() }), makeDistractedResult(1500));
    expect(classifier.getHistory()).toHaveLength(1);

    classifier.reset();
    expect(classifier.getHistory()).toHaveLength(0);
    expect(classifier.getSummary().totalEvents).toBe(0);
  });
});

describe("DISTRACTION_THRESHOLDS", () => {
  it("should have expected values", () => {
    expect(DISTRACTION_THRESHOLDS.MICRO_MAX_DURATION).toBe(3000);
    expect(DISTRACTION_THRESHOLDS.MAJOR_MAX_DURATION).toBe(10000);
    expect(DISTRACTION_THRESHOLDS.PHONE_PITCH_THRESHOLD).toBe(-30);
    expect(DISTRACTION_THRESHOLDS.FATIGUE_OPENNESS_THRESHOLD).toBe(0.15);
  });
});
