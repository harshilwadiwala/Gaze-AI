/**
 * Tests for Chrome storage wrapper with Zod validation.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { setMockStorage, getMockStorage } from "../setup";
import {
  getSettings,
  saveSettings,
  getSessions,
  saveSession,
  getDailyStats,
  updateDailyStats,
  getAnalyticsSummary,
  generateSessionId,
  clearAllData,
} from "@/shared/storage";
import { DEFAULT_SETTINGS, STORAGE_KEYS } from "@/shared/constants";
import type { SessionData } from "@/shared/types";

describe("getSettings", () => {
  it("should return default settings when storage is empty", async () => {
    const settings = await getSettings();
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });

  it("should return stored settings merged with defaults", async () => {
    setMockStorage({
      [STORAGE_KEYS.SETTINGS]: { headYawThreshold: 30, enabled: false },
    });

    const settings = await getSettings();
    expect(settings.headYawThreshold).toBe(30);
    expect(settings.enabled).toBe(false);
    // Other fields should have defaults
    expect(settings.detectionFps).toBe(DEFAULT_SETTINGS.detectionFps);
  });

  it("should return defaults when stored data is invalid", async () => {
    setMockStorage({
      [STORAGE_KEYS.SETTINGS]: { headYawThreshold: 999 }, // out of Zod range
    });

    const settings = await getSettings();
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe("saveSettings", () => {
  it("should merge and save partial settings", async () => {
    await saveSettings({ headYawThreshold: 30 });

    const storage = getMockStorage();
    const stored = storage[STORAGE_KEYS.SETTINGS] as Record<string, unknown>;
    expect(stored.headYawThreshold).toBe(30);
    expect(stored.enabled).toBe(DEFAULT_SETTINGS.enabled);
  });
});

describe("getSessions", () => {
  const validSession: SessionData = {
    id: "session_123_abc",
    startTime: Date.now() - 60000,
    endTime: Date.now(),
    url: "https://youtube.com/watch?v=test",
    platform: "youtube",
    totalDuration: 60000,
    focusTime: 45000,
    distractionCount: 2,
    distractionEvents: [],
    completionRate: 80,
    focusScore: 75,
  };

  it("should return empty array when no sessions stored", async () => {
    const sessions = await getSessions();
    expect(sessions).toEqual([]);
  });

  it("should return valid sessions", async () => {
    setMockStorage({ [STORAGE_KEYS.SESSIONS]: [validSession] });
    const sessions = await getSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.id).toBe("session_123_abc");
  });

  it("should filter out invalid sessions", async () => {
    setMockStorage({
      [STORAGE_KEYS.SESSIONS]: [
        validSession,
        { id: "", startTime: "invalid" }, // invalid
        { ...validSession, id: "session_456_def" },
      ],
    });

    const sessions = await getSessions();
    expect(sessions).toHaveLength(2);
  });
});

describe("saveSession", () => {
  it("should append a session", async () => {
    const session: SessionData = {
      id: "session_test",
      startTime: Date.now(),
      endTime: null,
      url: "https://youtube.com/watch?v=test",
      platform: "youtube",
      totalDuration: 0,
      focusTime: 0,
      distractionCount: 0,
      distractionEvents: [],
      completionRate: 0,
      focusScore: 0,
    };

    await saveSession(session);
    const storage = getMockStorage();
    const sessions = storage[STORAGE_KEYS.SESSIONS] as SessionData[];
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.id).toBe("session_test");
  });
});

describe("getDailyStats", () => {
  it("should return empty array when no stats stored", async () => {
    const stats = await getDailyStats();
    expect(stats).toEqual([]);
  });
});

describe("updateDailyStats", () => {
  it("should create a new daily stat entry", async () => {
    const session: SessionData = {
      id: "session_daily",
      startTime: Date.now() - 60000,
      endTime: Date.now(),
      url: "https://youtube.com/watch?v=test",
      platform: "youtube",
      totalDuration: 60000,
      focusTime: 45000,
      distractionCount: 2,
      distractionEvents: [],
      completionRate: 100,
      focusScore: 75,
    };

    await updateDailyStats(session);

    const stats = await getDailyStats();
    expect(stats).toHaveLength(1);
    expect(stats[0]!.focusTime).toBe(45000);
    expect(stats[0]!.sessions).toBe(1);
  });

  it("should accumulate stats for the same day", async () => {
    const session1: SessionData = {
      id: "s1",
      startTime: Date.now() - 120000,
      endTime: Date.now() - 60000,
      url: "https://youtube.com/watch?v=1",
      platform: "youtube",
      totalDuration: 60000,
      focusTime: 30000,
      distractionCount: 1,
      distractionEvents: [],
      completionRate: 50,
      focusScore: 50,
    };

    const session2: SessionData = {
      id: "s2",
      startTime: Date.now() - 60000,
      endTime: Date.now(),
      url: "https://youtube.com/watch?v=2",
      platform: "youtube",
      totalDuration: 60000,
      focusTime: 50000,
      distractionCount: 0,
      distractionEvents: [],
      completionRate: 100,
      focusScore: 83,
    };

    await updateDailyStats(session1);
    await updateDailyStats(session2);

    const stats = await getDailyStats();
    expect(stats).toHaveLength(1);
    expect(stats[0]!.focusTime).toBe(80000); // 30000 + 50000
    expect(stats[0]!.sessions).toBe(2);
  });
});

describe("getAnalyticsSummary", () => {
  it("should return zero summary when no data", async () => {
    const summary = await getAnalyticsSummary();
    expect(summary.totalSessions).toBe(0);
    expect(summary.totalFocusTime).toBe(0);
    expect(summary.averageFocusScore).toBe(0);
  });
});

describe("generateSessionId", () => {
  it("should generate unique IDs", () => {
    const id1 = generateSessionId();
    const id2 = generateSessionId();
    expect(id1).not.toBe(id2);
    expect(id1).toMatch(/^session_\d+_\w+$/);
  });
});

describe("clearAllData", () => {
  it("should clear all storage", async () => {
    setMockStorage({ [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS });
    await clearAllData();
    expect(getMockStorage()).toEqual({});
  });
});
