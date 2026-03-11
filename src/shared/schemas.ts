/**
 * Gaze AI 2.0 — Zod Schemas
 * Runtime validation schemas mirroring TypeScript types.
 * Used at storage boundaries and message passing.
 */

import { z } from "zod";

// ─── Enums ───

export const AttentionStateSchema = z.enum([
  "FOCUSED",
  "DISTRACTED",
  "ABSENT",
  "CALIBRATING",
  "INITIALIZING",
  "ERROR",
]);

export const VideoPlatformSchema = z.enum([
  "youtube",
  "udemy",
  "coursera",
  "netflix",
  "html5",
  "unknown",
]);

export const OverlayPositionSchema = z.enum([
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
]);

export const UserPlanSchema = z.enum(["free", "pro", "enterprise"]);

export const DistractionTypeSchema = z.enum([
  "look_away",
  "face_absent",
  "eyes_closed",
]);

// ─── Core Data ───

export const HeadPoseSchema = z.object({
  yaw: z.number(),
  pitch: z.number(),
  roll: z.number(),
});

export const EyeVectorSchema = z.object({
  irisX: z.number().min(-1).max(1),
  irisY: z.number().min(-1).max(1),
  openness: z.number().min(0).max(1),
});

export const EyeDirectionSchema = z.object({
  leftEye: EyeVectorSchema,
  rightEye: EyeVectorSchema,
  averageX: z.number().min(-1).max(1),
  averageY: z.number().min(-1).max(1),
});

export const GazeDataSchema = z.object({
  faceDetected: z.boolean(),
  headPose: HeadPoseSchema,
  eyeDirection: EyeDirectionSchema,
  confidence: z.number().min(0).max(1),
  timestamp: z.number(),
});

// ─── Analytics ───

export const DistractionEventSchema = z.object({
  timestamp: z.number(),
  duration: z.number().min(0),
  type: DistractionTypeSchema,
});

export const SessionDataSchema = z.object({
  id: z.string().min(1),
  startTime: z.number(),
  endTime: z.number().nullable(),
  url: z.string().url(),
  platform: VideoPlatformSchema,
  totalDuration: z.number().min(0),
  focusTime: z.number().min(0),
  distractionCount: z.number().min(0),
  distractionEvents: z.array(DistractionEventSchema),
  completionRate: z.number().min(0).max(100),
  focusScore: z.number().min(0).max(100),
});

export const DailyStatSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  focusTime: z.number().min(0),
  watchTime: z.number().min(0),
  sessions: z.number().min(0),
  focusScore: z.number().min(0).max(100),
});

export const AnalyticsSummarySchema = z.object({
  totalSessions: z.number().min(0),
  totalFocusTime: z.number().min(0),
  totalWatchTime: z.number().min(0),
  averageFocusScore: z.number().min(0).max(100),
  averageDistractionRate: z.number().min(0),
  dailyStats: z.array(DailyStatSchema),
});

// ─── Settings ───

export const GazeSettingsSchema = z.object({
  // Core
  enabled: z.boolean(),
  autoStart: z.boolean(),

  // Sensitivity
  headYawThreshold: z.number().min(5).max(60),
  headPitchThreshold: z.number().min(5).max(60),
  eyeDeviationThreshold: z.number().min(0.1).max(1.0),
  absenceTimeout: z.number().min(500).max(10000),
  resumeDelay: z.number().min(0).max(5000),

  // Detection
  detectionFps: z.number().min(1).max(30),
  smoothingFrames: z.number().min(1).max(20),
  confidenceThreshold: z.number().min(0.1).max(1.0),

  // UI
  showOverlay: z.boolean(),
  showNotifications: z.boolean(),
  overlayPosition: OverlayPositionSchema,

  // Privacy
  cameraIndicator: z.boolean(),
  localOnly: z.boolean(),

  // Premium
  plan: UserPlanSchema,
  studyMode: z.boolean(),
  cloudSync: z.boolean(),
});

// ─── Calibration ───

export const CalibrationDataSchema = z.object({
  baselineHeadPose: HeadPoseSchema,
  baselineEyeDirection: EyeDirectionSchema,
  completed: z.boolean(),
  timestamp: z.number(),
});

// ─── Premium Schemas ───

export const PremiumFeatureSchema = z.enum([
  "exam_mode",
  "distraction_ai",
  "productivity_mode",
  "eye_health",
  "session_reports",
]);

export const PremiumStateSchema = z.object({
  plan: UserPlanSchema,
  enabledFeatures: z.array(PremiumFeatureSchema),
  activatedAt: z.number().nullable(),
});

export const ViolationTypeSchema = z.enum([
  "face_absent",
  "looking_away",
  "multiple_faces",
  "tab_switch",
  "extended_distraction",
  "suspicious_movement",
]);

export const ViolationEventSchema = z.object({
  id: z.string(),
  type: ViolationTypeSchema,
  timestamp: z.number(),
  duration: z.number().min(0),
  severity: z.enum(["low", "medium", "high"]),
  details: z.string(),
});

export const DistractionCategorySchema = z.enum([
  "micro_distraction",
  "major_distraction",
  "absence",
  "phone_usage",
  "side_glance",
  "fatigue",
  "drowsiness",
]);

export const PremiumDistractionEventSchema = z.object({
  id: z.string(),
  category: DistractionCategorySchema,
  timestamp: z.number(),
  duration: z.number().min(0),
  confidence: z.number().min(0).max(1),
  details: z.string(),
});

export const BreakEventSchema = z.object({
  timestamp: z.number(),
  type: z.enum(["completed", "skipped", "auto"]),
  duration: z.number().min(0),
  scheduledDuration: z.number().min(0),
});
