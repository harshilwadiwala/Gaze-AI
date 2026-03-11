/**
 * Gaze AI 2.0 — Distraction Detection Types
 * Type definitions for distraction classification and behavior analysis.
 */

// ─── Distraction Categories ───

export type DistractionCategory =
  | "micro_distraction"    // Brief glance away (<3s)
  | "major_distraction"    // Extended look away (3-10s)
  | "absence"              // Face gone (>10s)
  | "phone_usage"          // Head pitch down significantly
  | "side_glance"          // Repeated yaw deviations
  | "fatigue"              // Eyes closing/closed for extended period
  | "drowsiness";          // Repeated eye closure patterns

// ─── Distraction Events ───

export interface PremiumDistractionEvent {
  readonly id: string;
  readonly category: DistractionCategory;
  readonly timestamp: number;
  readonly duration: number;
  readonly confidence: number;
  readonly details: string;
}

// ─── Distraction Summary ───

export interface DistractionSummary {
  readonly totalEvents: number;
  readonly byCategory: Readonly<Record<DistractionCategory, number>>;
  readonly totalDistractionTime: number;
  readonly averageDuration: number;
  readonly mostFrequent: DistractionCategory | null;
  readonly sessionDuration: number;
  readonly distractionRate: number; // events per minute
}

// ─── Behavior Pattern Frame ───

export interface BehaviorFrame {
  readonly timestamp: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly leftOpenness: number;
  readonly rightOpenness: number;
  readonly faceDetected: boolean;
  readonly confidence: number;
}

// ─── Settings ───

export interface DistractionSettings {
  readonly phoneDetection: boolean;
  readonly fatigueDetection: boolean;
  readonly drowsinessDetection: boolean;
  readonly sideGlanceDetection: boolean;
  readonly microDistractionThresholdMs: number;
  readonly majorDistractionThresholdMs: number;
}

export const DEFAULT_DISTRACTION_SETTINGS: DistractionSettings = {
  phoneDetection: true,
  fatigueDetection: true,
  drowsinessDetection: true,
  sideGlanceDetection: true,
  microDistractionThresholdMs: 3000,
  majorDistractionThresholdMs: 10000,
} as const;
