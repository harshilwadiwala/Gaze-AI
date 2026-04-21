/**
 * Gaze AI 2.0 — Eye Health Types
 * Type definitions for the 20-20-20 rule eye health system.
 */

// ─── Health Status ───

export interface HealthStatus {
  readonly continuousWatchTime: number;    // ms since last break
  readonly breakDue: boolean;              // true when interval reached
  readonly breakActive: boolean;           // true when showing break overlay
  readonly breakTimeRemaining: number;     // ms left in current break
  readonly totalBreaks: number;
  readonly breaksComplied: number;
  readonly breaksSkipped: number;
  readonly complianceScore: number;        // 0-100
}

// ─── Break Events ───

export type BreakType = "completed" | "skipped" | "auto";

export interface BreakEvent {
  readonly timestamp: number;
  readonly type: BreakType;
  readonly duration: number;             // actual break duration in ms
  readonly scheduledDuration: number;    // expected duration (e.g., 20s)
}

// ─── Settings ───

export interface HealthSettings {
  readonly breakIntervalMs: number;       // default 20 * 60 * 1000 = 1,200,000
  readonly breakDurationMs: number;       // default 20 * 1000 = 20,000
  readonly autoPauseForBreak: boolean;    // pause video during break
  readonly soundReminder: boolean;        // play sound on break
}

export const DEFAULT_HEALTH_SETTINGS: HealthSettings = {
  breakIntervalMs: 20 * 60 * 1000,        // 20 minutes of screen time
  breakDurationMs: 2 * 60 * 1000,         // 2 minute break
  autoPauseForBreak: true,
  soundReminder: false,
} as const;

// ─── Eye Health Mode (Distance/Posture) ───

export type DistanceState = "near" | "normal" | "far" | "unknown";
export type PostureState = "ok" | "bad" | "unknown";
export type EyeHealthAlertLevel = "none" | "warning" | "strong" | "enforce" | "calibrating";
export type EyeHealthColor = "green" | "yellow" | "red" | "gray";

export interface EyeHealthStatus {
  readonly calibrated: boolean;
  readonly distanceState: DistanceState;
  readonly postureState: PostureState;
  readonly alertLevel: EyeHealthAlertLevel;
  readonly healthColor: EyeHealthColor;
  readonly message: string | null;
  readonly enforcementActive: boolean;
  readonly cooldownRemainingMs: number;
}

export interface EyeHealthUpdate {
  readonly status: EyeHealthStatus;
  readonly action: "none" | "pause" | "resume";
}
