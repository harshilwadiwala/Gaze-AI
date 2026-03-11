/**
 * Tests for Zod schemas — validate that schemas correctly accept/reject data.
 */

import { describe, it, expect } from "vitest";
import {
  GazeSettingsSchema,
  SessionDataSchema,
  DailyStatSchema,
  GazeDataSchema,
  HeadPoseSchema,
  EyeVectorSchema,
  DistractionEventSchema,
} from "@/shared/schemas";
import { DEFAULT_SETTINGS } from "@/shared/constants";

describe("GazeSettingsSchema", () => {
  it("should accept valid default settings", () => {
    const result = GazeSettingsSchema.safeParse(DEFAULT_SETTINGS);
    expect(result.success).toBe(true);
  });

  it("should reject headYawThreshold below minimum", () => {
    const invalid = { ...DEFAULT_SETTINGS, headYawThreshold: 2 };
    const result = GazeSettingsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("should reject headYawThreshold above maximum", () => {
    const invalid = { ...DEFAULT_SETTINGS, headYawThreshold: 100 };
    const result = GazeSettingsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("should reject invalid overlay position", () => {
    const invalid = { ...DEFAULT_SETTINGS, overlayPosition: "center" };
    const result = GazeSettingsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("should reject invalid plan", () => {
    const invalid = { ...DEFAULT_SETTINGS, plan: "premium" };
    const result = GazeSettingsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("should reject missing fields", () => {
    const result = GazeSettingsSchema.safeParse({ enabled: true });
    expect(result.success).toBe(false);
  });

  it("should reject eyeDeviationThreshold out of range", () => {
    const invalid = { ...DEFAULT_SETTINGS, eyeDeviationThreshold: 1.5 };
    const result = GazeSettingsSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});

describe("HeadPoseSchema", () => {
  it("should accept valid head pose", () => {
    const result = HeadPoseSchema.safeParse({ yaw: 15.5, pitch: -10, roll: 2.3 });
    expect(result.success).toBe(true);
  });

  it("should reject non-numeric values", () => {
    const result = HeadPoseSchema.safeParse({ yaw: "fifteen", pitch: 0, roll: 0 });
    expect(result.success).toBe(false);
  });
});

describe("EyeVectorSchema", () => {
  it("should accept valid eye vector", () => {
    const result = EyeVectorSchema.safeParse({ irisX: 0.5, irisY: -0.3, openness: 0.8 });
    expect(result.success).toBe(true);
  });

  it("should reject irisX out of range", () => {
    const result = EyeVectorSchema.safeParse({ irisX: 1.5, irisY: 0, openness: 0.5 });
    expect(result.success).toBe(false);
  });

  it("should reject negative openness", () => {
    const result = EyeVectorSchema.safeParse({ irisX: 0, irisY: 0, openness: -0.1 });
    expect(result.success).toBe(false);
  });
});

describe("GazeDataSchema", () => {
  it("should accept valid gaze data", () => {
    const data = {
      faceDetected: true,
      headPose: { yaw: 10, pitch: 5, roll: -2 },
      eyeDirection: {
        leftEye: { irisX: 0.1, irisY: 0.2, openness: 0.8 },
        rightEye: { irisX: 0.15, irisY: 0.18, openness: 0.75 },
        averageX: 0.125,
        averageY: 0.19,
      },
      confidence: 0.95,
      timestamp: Date.now(),
    };
    const result = GazeDataSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it("should reject confidence above 1", () => {
    const data = {
      faceDetected: true,
      headPose: { yaw: 0, pitch: 0, roll: 0 },
      eyeDirection: {
        leftEye: { irisX: 0, irisY: 0, openness: 0 },
        rightEye: { irisX: 0, irisY: 0, openness: 0 },
        averageX: 0,
        averageY: 0,
      },
      confidence: 1.5,
      timestamp: Date.now(),
    };
    const result = GazeDataSchema.safeParse(data);
    expect(result.success).toBe(false);
  });
});

describe("DistractionEventSchema", () => {
  it("should accept valid distraction event", () => {
    const result = DistractionEventSchema.safeParse({
      timestamp: Date.now(),
      duration: 3000,
      type: "look_away",
    });
    expect(result.success).toBe(true);
  });

  it("should reject invalid distraction type", () => {
    const result = DistractionEventSchema.safeParse({
      timestamp: Date.now(),
      duration: 3000,
      type: "sleeping",
    });
    expect(result.success).toBe(false);
  });

  it("should reject negative duration", () => {
    const result = DistractionEventSchema.safeParse({
      timestamp: Date.now(),
      duration: -100,
      type: "look_away",
    });
    expect(result.success).toBe(false);
  });
});

describe("SessionDataSchema", () => {
  const validSession = {
    id: "session_123_abc",
    startTime: Date.now() - 60000,
    endTime: Date.now(),
    url: "https://youtube.com/watch?v=test",
    platform: "youtube" as const,
    totalDuration: 60000,
    focusTime: 45000,
    distractionCount: 3,
    distractionEvents: [],
    completionRate: 50,
    focusScore: 75,
  };

  it("should accept valid session", () => {
    const result = SessionDataSchema.safeParse(validSession);
    expect(result.success).toBe(true);
  });

  it("should accept null endTime", () => {
    const result = SessionDataSchema.safeParse({ ...validSession, endTime: null });
    expect(result.success).toBe(true);
  });

  it("should reject empty id", () => {
    const result = SessionDataSchema.safeParse({ ...validSession, id: "" });
    expect(result.success).toBe(false);
  });

  it("should reject invalid platform", () => {
    const result = SessionDataSchema.safeParse({ ...validSession, platform: "hulu" });
    expect(result.success).toBe(false);
  });

  it("should reject focusScore above 100", () => {
    const result = SessionDataSchema.safeParse({ ...validSession, focusScore: 150 });
    expect(result.success).toBe(false);
  });
});

describe("DailyStatSchema", () => {
  it("should accept valid daily stat", () => {
    const result = DailyStatSchema.safeParse({
      date: "2026-03-11",
      focusTime: 3600000,
      watchTime: 4800000,
      sessions: 5,
      focusScore: 85,
    });
    expect(result.success).toBe(true);
  });

  it("should reject invalid date format", () => {
    const result = DailyStatSchema.safeParse({
      date: "March 11, 2026",
      focusTime: 0,
      watchTime: 0,
      sessions: 0,
      focusScore: 0,
    });
    expect(result.success).toBe(false);
  });
});
