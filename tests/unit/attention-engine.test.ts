/**
 * Tests for the Attention Engine — pure function state machine.
 */

import { describe, it, expect } from "vitest";
import {
  createAttentionEngine,
  processAttention,
  resetAttention,
  getTotalFocusTime,
  getDistractionCount,
  getFocusScore,
  isUserFocused,
} from "@/content/attention-engine";
import { AttentionState } from "@/shared/types";
import type { GazeData, GazeSettings } from "@/shared/types";
import { DEFAULT_SETTINGS, createEmptyGazeData } from "@/shared/constants";

// ─── Helpers ───

function createFocusedGazeData(): GazeData {
  return {
    faceDetected: true,
    headPose: { yaw: 0, pitch: 0, roll: 0 },
    eyeDirection: {
      leftEye: { irisX: 0, irisY: 0, openness: 0.8 },
      rightEye: { irisX: 0, irisY: 0, openness: 0.8 },
      averageX: 0,
      averageY: 0,
    },
    faceScale: 0.08,
    faceCenter: { x: 0.5, y: 0.5 },
    confidence: 0.95,
    timestamp: Date.now(),
  };
}

function createDistractedGazeData(): GazeData {
  return {
    faceDetected: true,
    headPose: { yaw: 40, pitch: 0, roll: 0 }, // Head turned far right
    eyeDirection: {
      leftEye: { irisX: 0.8, irisY: 0, openness: 0.8 },
      rightEye: { irisX: 0.8, irisY: 0, openness: 0.8 },
      averageX: 0.8,
      averageY: 0,
    },
    faceScale: 0.08,
    faceCenter: { x: 0.5, y: 0.5 },
    confidence: 0.9,
    timestamp: Date.now(),
  };
}

function createAbsentGazeData(): GazeData {
  return createEmptyGazeData(); // faceDetected = false
}

const settings: GazeSettings = DEFAULT_SETTINGS;

// Run N frames of the same gaze data through the engine
function processNFrames(
  state: ReturnType<typeof createAttentionEngine>,
  gazeData: GazeData,
  n: number,
  gazeSettings: GazeSettings = settings,
) {
  let current = state;
  let lastResult;
  for (let i = 0; i < n; i++) {
    const { state: newState, result } = processAttention(current, gazeData, gazeSettings);
    current = newState;
    lastResult = result;
  }
  return { state: current, result: lastResult! };
}

// ─── Tests ───

describe("createAttentionEngine", () => {
  it("should create initial state", () => {
    const state = createAttentionEngine();
    expect(state.state).toBe(AttentionState.INITIALIZING);
    expect(state.consecutiveFocusFrames).toBe(0);
    expect(state.consecutiveDistractionFrames).toBe(0);
    expect(state.distractionHistory).toHaveLength(0);
  });
});

describe("processAttention", () => {
  it("should transition to FOCUSED after enough focus frames", () => {
    const state = createAttentionEngine();
    const { state: newState, result } = processNFrames(state, createFocusedGazeData(), 3);

    expect(newState.state).toBe(AttentionState.FOCUSED);
    expect(result.state).toBe(AttentionState.FOCUSED);
    expect(result.stateChanged).toBe(true);
  });

  it("should NOT transition to FOCUSED before required frames", () => {
    const state = createAttentionEngine();
    const { state: newState } = processNFrames(state, createFocusedGazeData(), 2);

    expect(newState.state).toBe(AttentionState.INITIALIZING);
  });

  it("should transition FOCUSED → DISTRACTED after enough distraction frames", () => {
    const state = createAttentionEngine();

    // First get to FOCUSED
    const { state: focused } = processNFrames(state, createFocusedGazeData(), 3);
    expect(focused.state).toBe(AttentionState.FOCUSED);

    // Now send distracted frames
    const { state: distracted, result } = processNFrames(
      focused,
      createDistractedGazeData(),
      4,
    );

    expect(distracted.state).toBe(AttentionState.DISTRACTED);
    expect(result.shouldPause).toBe(true);
    expect(result.shouldPlay).toBe(false);
  });

  it("should transition DISTRACTED → FOCUSED when gaze returns", () => {
    const state = createAttentionEngine();

    // INITIALIZING → FOCUSED
    const { state: focused } = processNFrames(state, createFocusedGazeData(), 3);
    // FOCUSED → DISTRACTED
    const { state: distracted } = processNFrames(focused, createDistractedGazeData(), 4);
    expect(distracted.state).toBe(AttentionState.DISTRACTED);

    // DISTRACTED → FOCUSED
    const { state: refocused, result } = processNFrames(
      distracted,
      createFocusedGazeData(),
      3,
    );

    expect(refocused.state).toBe(AttentionState.FOCUSED);
    expect(result.shouldPlay).toBe(true);
    expect(result.shouldPause).toBe(false);
  });

  it("should track distraction events in history", () => {
    const state = createAttentionEngine();

    // Focus → Distract → Refocus
    const { state: focused } = processNFrames(state, createFocusedGazeData(), 3);
    const { state: distracted } = processNFrames(focused, createDistractedGazeData(), 4);
    const { state: refocused } = processNFrames(distracted, createFocusedGazeData(), 3);

    expect(getDistractionCount(refocused)).toBe(1);
    expect(refocused.distractionHistory).toHaveLength(1);
    expect(refocused.distractionHistory[0]!.type).toBe("look_away");
  });

  it("should not change state on low confidence", () => {
    const state = createAttentionEngine();
    const { state: focused } = processNFrames(state, createFocusedGazeData(), 3);

    const lowConfidence: GazeData = {
      ...createDistractedGazeData(),
      confidence: 0.3, // Below threshold
    };

    const { state: afterLowConf } = processNFrames(focused, lowConfidence, 10);
    expect(afterLowConf.state).toBe(AttentionState.FOCUSED); // Unchanged
  });

  it("should transition to ABSENT when face disappears for too long", () => {
    const state = createAttentionEngine();
    const { state: focused } = processNFrames(state, createFocusedGazeData(), 3);

    // Face absent → DISTRACTED first
    const { state: distracted } = processNFrames(focused, createAbsentGazeData(), 4);
    expect(distracted.state).toBe(AttentionState.DISTRACTED);

    // Wait for absence timeout (simulate many frames)
    // Since absenceTimeout is 2000ms and we're calling Date.now() in real time,
    // we need to use a modified settings or just check the logic
    const fastSettings = { ...settings, absenceTimeout: 0 };
    const { state: absent } = processNFrames(distracted, createAbsentGazeData(), 1, fastSettings);
    expect(absent.state).toBe(AttentionState.ABSENT);
  });
});

describe("resetAttention", () => {
  it("should return fresh initial state", () => {
    const state = resetAttention();
    expect(state.state).toBe(AttentionState.INITIALIZING);
    expect(state.totalFocusTime).toBe(0);
    expect(state.distractionHistory).toHaveLength(0);
  });
});

describe("isUserFocused", () => {
  it("should return true when looking at screen", () => {
    const result = isUserFocused(createFocusedGazeData(), settings);
    expect(result).toBe(true);
  });

  it("should return false when head yaw exceeds threshold", () => {
    const data = createFocusedGazeData();
    const modified = { ...data, headPose: { yaw: 30, pitch: 0, roll: 0 } };
    const result = isUserFocused(modified, settings);
    expect(result).toBe(false);
  });

  it("should return false when head pitch exceeds threshold", () => {
    const data = createFocusedGazeData();
    const modified = { ...data, headPose: { yaw: 0, pitch: 25, roll: 0 } };
    const result = isUserFocused(modified, settings);
    expect(result).toBe(false);
  });

  it("should return false when eye deviation exceeds threshold", () => {
    const data: GazeData = {
      ...createFocusedGazeData(),
      eyeDirection: {
        leftEye: { irisX: 0.5, irisY: 0, openness: 0.8 },
        rightEye: { irisX: 0.5, irisY: 0, openness: 0.8 },
        averageX: 0.5,
        averageY: 0,
      },
    };
    // sqrt(0.5^2 + 0^2) = 0.5 > 0.35 threshold
    const result = isUserFocused(data, settings);
    expect(result).toBe(false);
  });
});

describe("getFocusScore", () => {
  it("should return 100 when no time has passed", () => {
    const state = createAttentionEngine();
    expect(getFocusScore(state)).toBe(100);
  });
});

describe("getTotalFocusTime", () => {
  it("should return 0 for initial state", () => {
    const state = createAttentionEngine();
    expect(getTotalFocusTime(state)).toBe(0);
  });
});
