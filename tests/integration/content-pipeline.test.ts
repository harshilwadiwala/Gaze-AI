/**
 * Integration test: Full content script pipeline
 * Tests Camera → GazeEngine → AttentionEngine → VideoController flow.
 */

import { describe, it, expect } from "vitest";
import {
  createAttentionEngine,
  processAttention,
  getFocusScore,
  getDistractionCount,
  isUserFocused,
} from "@/content/attention-engine";
import { createDetectionLoop } from "@/content/detection-loop";
import { DEFAULT_SETTINGS, createEmptyGazeData } from "@/shared/constants";
import type { GazeData, GazeSettings, AttentionEngineState } from "@/shared/types";
import { AttentionState } from "@/shared/types";

// Simulates the full pipeline: gaze data → attention → result
function simulateSession(
  frames: GazeData[],
  settings: GazeSettings = DEFAULT_SETTINGS,
): { finalState: AttentionEngineState; pauseCount: number; playCount: number } {
  let state = createAttentionEngine();
  let pauseCount = 0;
  let playCount = 0;

  for (const frame of frames) {
    const { state: newState, result } = processAttention(state, frame, settings);
    state = newState;

    if (result.shouldPause) pauseCount++;
    if (result.shouldPlay) playCount++;
  }

  return { finalState: state, pauseCount, playCount };
}

function focusedFrame(): GazeData {
  return {
    faceDetected: true,
    headPose: { yaw: 2, pitch: -1, roll: 0.5 },
    eyeDirection: {
      leftEye: { irisX: 0.05, irisY: 0.02, openness: 0.85 },
      rightEye: { irisX: 0.04, irisY: 0.01, openness: 0.82 },
      averageX: 0.045,
      averageY: 0.015,
    },
    faceScale: 0.08,
    faceCenter: { x: 0.5, y: 0.5 },
    confidence: 0.92,
    timestamp: Date.now(),
  };
}

function distractedFrame(): GazeData {
  return {
    faceDetected: true,
    headPose: { yaw: 35, pitch: 5, roll: 0 },
    eyeDirection: {
      leftEye: { irisX: 0.7, irisY: 0, openness: 0.8 },
      rightEye: { irisX: 0.7, irisY: 0, openness: 0.8 },
      averageX: 0.7,
      averageY: 0,
    },
    faceScale: 0.08,
    faceCenter: { x: 0.5, y: 0.5 },
    confidence: 0.88,
    timestamp: Date.now(),
  };
}

function absentFrame(): GazeData {
  return createEmptyGazeData();
}

describe("Full Pipeline Integration", () => {
  it("should handle a typical study session: focus → distraction → refocus", () => {
    const frames: GazeData[] = [
      // 5 focused frames (transitions to FOCUSED after 3)
      ...Array.from({ length: 5 }, focusedFrame),
      // 6 distracted frames (transitions to DISTRACTED after 4)
      ...Array.from({ length: 6 }, distractedFrame),
      // 5 focused frames (transitions back to FOCUSED after 3)
      ...Array.from({ length: 5 }, focusedFrame),
    ];

    const { finalState, pauseCount, playCount } = simulateSession(frames);

    expect(finalState.state).toBe(AttentionState.FOCUSED);
    expect(pauseCount).toBe(1); // One pause event
    expect(playCount).toBe(1);  // One play event
    expect(getDistractionCount(finalState)).toBe(1);
    expect(getFocusScore(finalState)).toBeGreaterThan(0);
  });

  it("should handle multiple distraction cycles", () => {
    const frames: GazeData[] = [];

    // Cycle 1: focus → distract → focus
    frames.push(...Array.from({ length: 5 }, focusedFrame));
    frames.push(...Array.from({ length: 5 }, distractedFrame));
    frames.push(...Array.from({ length: 5 }, focusedFrame));

    // Cycle 2: focus → distract → focus
    frames.push(...Array.from({ length: 5 }, distractedFrame));
    frames.push(...Array.from({ length: 5 }, focusedFrame));

    const { finalState, pauseCount, playCount } = simulateSession(frames);

    expect(finalState.state).toBe(AttentionState.FOCUSED);
    expect(pauseCount).toBe(2);
    expect(playCount).toBe(2);
    expect(getDistractionCount(finalState)).toBe(2);
  });

  it("should not flicker on brief glances away", () => {
    const frames: GazeData[] = [
      // Get to focused
      ...Array.from({ length: 5 }, focusedFrame),
      // Brief 2-frame glance away (below DISTRACTION_FRAMES_REQUIRED=4)
      distractedFrame(),
      distractedFrame(),
      // Back to focused
      ...Array.from({ length: 5 }, focusedFrame),
    ];

    const { finalState, pauseCount } = simulateSession(frames);

    expect(finalState.state).toBe(AttentionState.FOCUSED);
    expect(pauseCount).toBe(0); // No pause — debounced out
  });

  it("should handle face absence → absent state", () => {
    const fastSettings = { ...DEFAULT_SETTINGS, absenceTimeout: 0 };

    const frames: GazeData[] = [
      // Focus
      ...Array.from({ length: 5 }, focusedFrame),
      // Face disappears
      ...Array.from({ length: 6 }, absentFrame),
    ];

    const { finalState } = simulateSession(frames, fastSettings);

    expect(finalState.state).toBe(AttentionState.ABSENT);
  });

  it("should respect custom sensitivity settings", () => {
    // Very loose thresholds — 35° yaw should NOT trigger distraction
    const looseSettings: GazeSettings = {
      ...DEFAULT_SETTINGS,
      headYawThreshold: 45, // Very permissive
      eyeDeviationThreshold: 0.9, // Very permissive
    };

    const frame = distractedFrame(); // yaw=35, averageX=0.7
    expect(isUserFocused(frame, DEFAULT_SETTINGS)).toBe(false);
    expect(isUserFocused(frame, looseSettings)).toBe(true);
  });

  it("should ignore low-confidence frames", () => {
    const frames: GazeData[] = [
      ...Array.from({ length: 5 }, focusedFrame),
      // Low confidence distracted frames — should be ignored
      ...Array.from({ length: 10 }, () => ({
        ...distractedFrame(),
        confidence: 0.3,
      })),
    ];

    const { finalState, pauseCount } = simulateSession(frames);

    expect(finalState.state).toBe(AttentionState.FOCUSED);
    expect(pauseCount).toBe(0);
  });
});

describe("DetectionLoop", () => {
  it("should create a loop handle", () => {
    const loop = createDetectionLoop(() => {}, 12);
    expect(loop.isRunning()).toBe(false);
  });

  it("should start and stop", () => {
    const loop = createDetectionLoop(() => {}, 12);
    loop.start();
    expect(loop.isRunning()).toBe(true);

    loop.stop();
    expect(loop.isRunning()).toBe(false);
  });

  it("should allow FPS changes", () => {
    const loop = createDetectionLoop(() => {}, 12);
    loop.setFps(24);
    // No assertion needed — just ensure no throw
    expect(loop.isRunning()).toBe(false);
  });
});
