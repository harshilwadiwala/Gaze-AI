/**
 * Tests for the Analytics Tracker module.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { createAnalyticsTracker } from "@/analytics/tracker";
import { createAttentionEngine, processAttention } from "@/content/attention-engine";
import { DEFAULT_SETTINGS } from "@/shared/constants";
import type { GazeData } from "@/shared/types";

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

describe("createAnalyticsTracker", () => {
  it("should start inactive", () => {
    const tracker = createAnalyticsTracker();
    expect(tracker.isActive()).toBe(false);
    expect(tracker.getCurrentSession()).toBeNull();
  });

  it("should start a session", () => {
    const tracker = createAnalyticsTracker();
    const session = tracker.startSession("https://youtube.com/watch?v=test", "youtube");

    expect(tracker.isActive()).toBe(true);
    expect(session.id).toMatch(/^session_/);
    expect(session.url).toBe("https://youtube.com/watch?v=test");
    expect(session.platform).toBe("youtube");
    expect(session.endTime).toBeNull();
  });

  it("should return a copy of current session", () => {
    const tracker = createAnalyticsTracker();
    tracker.startSession("https://youtube.com/watch?v=test", "youtube");

    const session1 = tracker.getCurrentSession();
    const session2 = tracker.getCurrentSession();
    expect(session1).not.toBe(session2); // Different references
    expect(session1).toEqual(session2);  // Same content
  });

  it("should update session from attention state", () => {
    const tracker = createAnalyticsTracker();
    tracker.startSession("https://youtube.com/watch?v=test", "youtube");

    // Create a state with some focus time
    let state = createAttentionEngine();
    for (let i = 0; i < 3; i++) {
      const result = processAttention(state, createFocusedGazeData(), DEFAULT_SETTINGS);
      state = result.state;
    }

    const updated = tracker.updateFromState(state, 0.5);
    expect(updated).not.toBeNull();
    expect(updated!.completionRate).toBe(50);
    expect(updated!.focusScore).toBeGreaterThanOrEqual(0);
  });

  it("should end a session", async () => {
    const tracker = createAnalyticsTracker();
    tracker.startSession("https://youtube.com/watch?v=test", "youtube");

    const state = createAttentionEngine();
    const finalSession = await tracker.endSession(state, 1.0);

    expect(finalSession).not.toBeNull();
    expect(finalSession!.endTime).not.toBeNull();
    expect(tracker.isActive()).toBe(false);
    expect(tracker.getCurrentSession()).toBeNull();
  });

  it("should return null when ending without a session", async () => {
    const tracker = createAnalyticsTracker();
    const result = await tracker.endSession(createAttentionEngine(), 0);
    expect(result).toBeNull();
  });

  it("should return null when updating without a session", () => {
    const tracker = createAnalyticsTracker();
    const result = tracker.updateFromState(createAttentionEngine(), 0.5);
    expect(result).toBeNull();
  });
});
