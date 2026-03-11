/**
 * Gaze AI 2.0 — Exam Mode Types
 * Type definitions for proctoring/violation detection.
 */

// ─── Violation Types ───

export type ViolationType =
  | "face_absent"           // No face for > threshold
  | "looking_away"          // Head turned beyond exam threshold
  | "multiple_faces"        // More than 1 face detected
  | "tab_switch"            // document.visibilityState === "hidden"
  | "extended_distraction"  // Distracted for > threshold
  | "suspicious_movement";  // Rapid head turns

export type ViolationSeverity = "low" | "medium" | "high";

export interface ViolationEvent {
  readonly id: string;
  readonly type: ViolationType;
  readonly timestamp: number;
  readonly duration: number;
  readonly severity: ViolationSeverity;
  readonly details: string;
}

// ─── Exam Session ───

export interface ExamSessionResult {
  readonly sessionId: string;
  readonly startTime: number;
  readonly endTime: number;
  readonly totalDuration: number;
  readonly violations: ViolationEvent[];
  readonly totalViolationTime: number;
  readonly integrityScore: number;       // 0-100, higher = cleaner
}

// ─── Settings ───

export type ExamStrictness = "low" | "medium" | "high";

export interface ExamSettings {
  readonly strictness: ExamStrictness;
  readonly tabSwitchDetection: boolean;
  readonly multiFaceDetection: boolean;
  readonly faceAbsenceThresholdMs: number;
  readonly lookAwayThresholdMs: number;
  readonly suspiciousMovementDetection: boolean;
}

export const DEFAULT_EXAM_SETTINGS: ExamSettings = {
  strictness: "high",
  tabSwitchDetection: true,
  multiFaceDetection: false,       // Requires extra FaceLandmarker instance
  faceAbsenceThresholdMs: 1000,
  lookAwayThresholdMs: 300,
  suspiciousMovementDetection: true,
} as const;

// ─── Strictness Thresholds ───

export interface StrictnessThresholds {
  readonly yawThreshold: number;          // degrees
  readonly pitchThreshold: number;        // degrees
  readonly faceAbsenceMs: number;         // ms before violation
  readonly lookAwayMs: number;            // ms before violation
  readonly rapidTurnThreshold: number;    // degrees per frame
  readonly rapidTurnWindow: number;       // frames
}

export const STRICTNESS_PRESETS: Record<ExamStrictness, StrictnessThresholds> = {
  low: {
    yawThreshold: 22,
    pitchThreshold: 18,
    faceAbsenceMs: 3000,
    lookAwayMs: 1500,
    rapidTurnThreshold: 15,
    rapidTurnWindow: 5,
  },
  medium: {
    yawThreshold: 15,
    pitchThreshold: 13,
    faceAbsenceMs: 2000,
    lookAwayMs: 500,
    rapidTurnThreshold: 10,
    rapidTurnWindow: 4,
  },
  high: {
    yawThreshold: 10,
    pitchThreshold: 8,
    faceAbsenceMs: 1000,
    lookAwayMs: 300,
    rapidTurnThreshold: 6,
    rapidTurnWindow: 3,
  },
} as const;
