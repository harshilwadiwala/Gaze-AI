/**
 * Gaze AI 2.0 — Chrome Storage Wrapper
 * All storage operations with Zod validation on reads.
 */

import type { GazeSettings, SessionData, DailyStat, AnalyticsSummary } from "./types";
import { GazeSettingsSchema, SessionDataSchema, DailyStatSchema } from "./schemas";
import { STORAGE_KEYS, DEFAULT_SETTINGS, MAX_SESSIONS_STORED, MAX_DAILY_STATS_STORED } from "./constants";

// ─── Generic Storage Helpers ───

function storageGet<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (result) => {
      resolve(result[key] as T | undefined);
    });
  });
}

function storageSet(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.set(items, resolve);
  });
}

// ─── Settings ───

export async function getSettings(): Promise<GazeSettings> {
  const stored = await storageGet<unknown>(STORAGE_KEYS.SETTINGS);
  if (!stored) return { ...DEFAULT_SETTINGS };

  // Merge with defaults to handle missing fields from older versions
  const merged = { ...DEFAULT_SETTINGS, ...(stored as Record<string, unknown>) };

  // Validate with Zod — return defaults on failure
  const result = GazeSettingsSchema.safeParse(merged);
  if (result.success) {
    return result.data;
  }

  return { ...DEFAULT_SETTINGS };
}

export async function saveSettings(settings: Partial<GazeSettings>): Promise<void> {
  const current = await getSettings();
  const updated = { ...current, ...settings };
  await storageSet({ [STORAGE_KEYS.SETTINGS]: updated });
}

// ─── Sessions ───

export async function getSessions(): Promise<SessionData[]> {
  const stored = await storageGet<unknown[]>(STORAGE_KEYS.SESSIONS);
  if (!Array.isArray(stored)) return [];

  // Validate each session, filter out invalid ones
  return stored
    .map((item) => SessionDataSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data);
}

export async function saveSession(session: SessionData): Promise<void> {
  const sessions = await getSessions();
  const updated = [...sessions, session].slice(-MAX_SESSIONS_STORED);
  await storageSet({ [STORAGE_KEYS.SESSIONS]: updated });
}

export async function setCurrentSession(session: SessionData | null): Promise<void> {
  await storageSet({ [STORAGE_KEYS.CURRENT_SESSION]: session });
}

export async function getCurrentSession(): Promise<SessionData | null> {
  const stored = await storageGet<unknown>(STORAGE_KEYS.CURRENT_SESSION);
  if (!stored) return null;

  const result = SessionDataSchema.safeParse(stored);
  return result.success ? result.data : null;
}

// ─── Daily Stats ───

export async function getDailyStats(): Promise<DailyStat[]> {
  const stored = await storageGet<unknown[]>(STORAGE_KEYS.DAILY_STATS);
  if (!Array.isArray(stored)) return [];

  return stored
    .map((item) => DailyStatSchema.safeParse(item))
    .filter((result) => result.success)
    .map((result) => result.data);
}

export async function updateDailyStats(session: SessionData): Promise<void> {
  const stats = await getDailyStats();
  const today = new Date().toISOString().split("T")[0]!;
  const existing = stats.find((s) => s.date === today);

  if (existing) {
    existing.focusTime += session.focusTime;
    existing.watchTime += session.totalDuration;
    existing.sessions += 1;
    existing.focusScore =
      (existing.focusScore * (existing.sessions - 1) + session.focusScore) / existing.sessions;
  } else {
    stats.push({
      date: today,
      focusTime: session.focusTime,
      watchTime: session.totalDuration,
      sessions: 1,
      focusScore: session.focusScore,
    });
  }

  const trimmed = stats.slice(-MAX_DAILY_STATS_STORED);
  await storageSet({ [STORAGE_KEYS.DAILY_STATS]: trimmed });
}

// ─── Analytics Summary ───

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const sessions = await getSessions();
  const dailyStats = await getDailyStats();

  const totalSessions = sessions.length;
  const totalFocusTime = sessions.reduce((sum, s) => sum + s.focusTime, 0);
  const totalWatchTime = sessions.reduce((sum, s) => sum + s.totalDuration, 0);
  const averageFocusScore =
    totalSessions > 0
      ? sessions.reduce((sum, s) => sum + s.focusScore, 0) / totalSessions
      : 0;
  const totalDistractions = sessions.reduce((sum, s) => sum + s.distractionCount, 0);
  const averageDistractionRate =
    totalWatchTime > 0 ? totalDistractions / (totalWatchTime / 60000) : 0;

  return {
    totalSessions,
    totalFocusTime,
    totalWatchTime,
    averageFocusScore,
    averageDistractionRate,
    dailyStats,
  };
}

// ─── Utilities ───

export function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

export async function clearAllData(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.clear(resolve);
  });
}

export async function getStorageUsage(): Promise<number> {
  return new Promise((resolve) => {
    chrome.storage.local.getBytesInUse(null, resolve);
  });
}

// ─── Premium Storage ───

import { PremiumStateSchema } from "./schemas";
import type { PremiumState } from "@/premium/feature-gate";
import { DEFAULT_PREMIUM_STATE } from "@/premium/feature-gate";

export async function getPremiumState(): Promise<PremiumState> {
  const stored = await storageGet<unknown>(STORAGE_KEYS.PREMIUM_STATE);
  if (!stored) return { ...DEFAULT_PREMIUM_STATE };

  const result = PremiumStateSchema.safeParse(stored);
  return result.success ? result.data : { ...DEFAULT_PREMIUM_STATE };
}

export async function savePremiumState(state: PremiumState): Promise<void> {
  await storageSet({ [STORAGE_KEYS.PREMIUM_STATE]: state });
}
