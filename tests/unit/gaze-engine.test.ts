/**
 * Tests for the GazeEngine internal functions.
 * Tests the pure math functions (head pose, eye direction, smoothing)
 * without needing actual MediaPipe runtime.
 */

import { describe, it, expect } from "vitest";
import { _testing } from "@/content/gaze-engine";
import { createEmptySmoothingBuffer } from "@/shared/constants";
import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

const {
  estimateHeadPoseGeometric,
  estimateEyeDirection,
  calculateConfidence,
  smoothHeadPose,
  clearSmoothingBuffer,
  extractHeadPoseFromMatrix,
} = _testing;

// Helper: create a minimal landmark array with key positions
function createMockLandmarks(overrides: Partial<Record<number, { x: number; y: number; z: number; visibility: number }>> = {}): NormalizedLandmark[] {
  const defaults: Record<number, { x: number; y: number; z: number; visibility: number }> = {
    1: { x: 0.5, y: 0.5, z: 0, visibility: 1 },      // NOSE_TIP
    6: { x: 0.5, y: 0.4, z: 0, visibility: 1 },      // NOSE_BRIDGE
    152: { x: 0.5, y: 0.8, z: 0, visibility: 1 },    // CHIN
    10: { x: 0.5, y: 0.2, z: 0, visibility: 1 },     // FOREHEAD
    234: { x: 0.2, y: 0.5, z: 0, visibility: 1 },    // LEFT_CHEEK
    454: { x: 0.8, y: 0.5, z: 0, visibility: 1 },    // RIGHT_CHEEK
    33: { x: 0.3, y: 0.4, z: 0, visibility: 1 },     // LEFT_EYE_OUTER
    133: { x: 0.4, y: 0.4, z: 0, visibility: 1 },    // LEFT_EYE_INNER
    159: { x: 0.35, y: 0.38, z: 0, visibility: 1 },  // LEFT_EYE_TOP
    145: { x: 0.35, y: 0.42, z: 0, visibility: 1 },  // LEFT_EYE_BOTTOM
    362: { x: 0.7, y: 0.4, z: 0, visibility: 1 },    // RIGHT_EYE_OUTER
    263: { x: 0.6, y: 0.4, z: 0, visibility: 1 },    // RIGHT_EYE_INNER
    386: { x: 0.65, y: 0.38, z: 0, visibility: 1 },  // RIGHT_EYE_TOP
    374: { x: 0.65, y: 0.42, z: 0, visibility: 1 },  // RIGHT_EYE_BOTTOM
    468: { x: 0.35, y: 0.4, z: 0, visibility: 1 },   // LEFT_IRIS_CENTER
    473: { x: 0.65, y: 0.4, z: 0, visibility: 1 },   // RIGHT_IRIS_CENTER
  };

  const merged = { ...defaults, ...overrides };
  const arr: NormalizedLandmark[] = [];

  // Fill up to index 478 (max iris index + 1)
  for (let i = 0; i < 478; i++) {
    arr[i] = merged[i] ?? { x: 0.5, y: 0.5, z: 0, visibility: 1 };
  }

  return arr;
}

describe("estimateHeadPoseGeometric", () => {
  it("should return ~0 yaw/pitch for centered face", () => {
    const landmarks = createMockLandmarks();
    const pose = estimateHeadPoseGeometric(landmarks);

    expect(Math.abs(pose.yaw)).toBeLessThan(5);
    expect(Math.abs(pose.pitch)).toBeLessThan(15);
  });

  it("should detect yaw when nose is shifted right", () => {
    const landmarks = createMockLandmarks({
      1: { x: 0.65, y: 0.5, z: 0, visibility: 1 }, // Nose shifted right
    });
    const pose = estimateHeadPoseGeometric(landmarks);

    // Nose closer to right cheek → positive yaw
    expect(pose.yaw).not.toBe(0);
  });

  it("should detect pitch when nose is shifted down", () => {
    const landmarks = createMockLandmarks({
      1: { x: 0.5, y: 0.6, z: 0, visibility: 1 }, // Nose shifted down
    });
    const pose = estimateHeadPoseGeometric(landmarks);

    expect(pose.pitch).not.toBe(0);
  });

  it("should detect roll when eyes are tilted", () => {
    const landmarks = createMockLandmarks({
      33: { x: 0.3, y: 0.38, z: 0, visibility: 1 },  // Left eye higher
      362: { x: 0.7, y: 0.42, z: 0, visibility: 1 }, // Right eye lower
    });
    const pose = estimateHeadPoseGeometric(landmarks);

    expect(Math.abs(pose.roll)).toBeGreaterThan(0);
  });
});

describe("estimateEyeDirection", () => {
  it("should return ~0 direction for centered irises", () => {
    const landmarks = createMockLandmarks();
    const dir = estimateEyeDirection(landmarks);

    expect(Math.abs(dir.averageX)).toBeLessThan(0.3);
    expect(Math.abs(dir.averageY)).toBeLessThan(0.3);
  });

  it("should detect leftward gaze", () => {
    const landmarks = createMockLandmarks({
      468: { x: 0.31, y: 0.4, z: 0, visibility: 1 }, // Left iris shifted left
      473: { x: 0.61, y: 0.4, z: 0, visibility: 1 }, // Right iris shifted left
    });
    const dir = estimateEyeDirection(landmarks);

    expect(dir.averageX).toBeLessThan(0); // Negative = looking left
  });

  it("should detect rightward gaze", () => {
    const landmarks = createMockLandmarks({
      468: { x: 0.39, y: 0.4, z: 0, visibility: 1 }, // Left iris shifted right
      473: { x: 0.69, y: 0.4, z: 0, visibility: 1 }, // Right iris shifted right
    });
    const dir = estimateEyeDirection(landmarks);

    expect(dir.averageX).toBeGreaterThan(0); // Positive = looking right
  });

  it("should calculate eye openness", () => {
    const landmarks = createMockLandmarks();
    const dir = estimateEyeDirection(landmarks);

    expect(dir.leftEye.openness).toBeGreaterThan(0);
    expect(dir.rightEye.openness).toBeGreaterThan(0);
  });
});

describe("calculateConfidence", () => {
  it("should return high confidence for centered landmarks", () => {
    const landmarks = createMockLandmarks();
    const confidence = calculateConfidence(landmarks);
    expect(confidence).toBeGreaterThanOrEqual(0.8);
  });

  it("should return lower confidence for edge landmarks", () => {
    const landmarks = createMockLandmarks({
      1: { x: 0.02, y: 0.02, z: 0, visibility: 1 },   // Nose at edge
      33: { x: 0.01, y: 0.01, z: 0, visibility: 1 },   // Eye at edge
    });
    const confidence = calculateConfidence(landmarks);
    expect(confidence).toBeLessThan(1.0);
  });
});

describe("smoothHeadPose", () => {
  it("should return the exact value with 1 frame", () => {
    const buffer = createEmptySmoothingBuffer();
    const pose = { yaw: 10, pitch: 5, roll: -2 };
    const smoothed = smoothHeadPose(pose, buffer, 5);

    expect(smoothed.yaw).toBe(10);
    expect(smoothed.pitch).toBe(5);
    expect(smoothed.roll).toBe(-2);
  });

  it("should average over multiple frames", () => {
    const buffer = createEmptySmoothingBuffer();

    smoothHeadPose({ yaw: 10, pitch: 0, roll: 0 }, buffer, 3);
    smoothHeadPose({ yaw: 20, pitch: 0, roll: 0 }, buffer, 3);
    const result = smoothHeadPose({ yaw: 30, pitch: 0, roll: 0 }, buffer, 3);

    expect(result.yaw).toBe(20); // Average of 10, 20, 30
  });

  it("should discard old frames beyond buffer size", () => {
    const buffer = createEmptySmoothingBuffer();

    smoothHeadPose({ yaw: 100, pitch: 0, roll: 0 }, buffer, 2);
    smoothHeadPose({ yaw: 10, pitch: 0, roll: 0 }, buffer, 2);
    const result = smoothHeadPose({ yaw: 20, pitch: 0, roll: 0 }, buffer, 2);

    // Only last 2 frames: 10, 20 → average 15
    expect(result.yaw).toBe(15);
  });
});

describe("clearSmoothingBuffer", () => {
  it("should clear all arrays", () => {
    const buffer = createEmptySmoothingBuffer();
    buffer.headYaw.push(1, 2, 3);
    buffer.eyeX.push(0.5);

    clearSmoothingBuffer(buffer);

    expect(buffer.headYaw).toHaveLength(0);
    expect(buffer.headPitch).toHaveLength(0);
    expect(buffer.headRoll).toHaveLength(0);
    expect(buffer.eyeX).toHaveLength(0);
    expect(buffer.eyeY).toHaveLength(0);
  });
});

describe("extractHeadPoseFromMatrix", () => {
  it("should extract zero rotation from identity matrix", () => {
    const identity = {
      rows: 4,
      columns: 4,
      data: [
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1,
      ],
    };
    const pose = extractHeadPoseFromMatrix(identity);

    expect(Math.abs(pose.yaw)).toBeLessThan(1);
    expect(Math.abs(pose.pitch)).toBeLessThan(1);
    expect(Math.abs(pose.roll)).toBeLessThan(1);
  });

  it("should return zeros for invalid matrix data", () => {
    const invalid = { rows: 4, columns: 4, data: [] };
    const pose = extractHeadPoseFromMatrix(invalid);

    expect(pose.yaw).toBe(0);
    expect(pose.pitch).toBe(0);
    expect(pose.roll).toBe(0);
  });
});
