/**
 * Gaze AI 2.0 — Constants
 * Default settings, MediaPipe landmark indices, and magic numbers.
 */

import type { GazeSettings, GazeData, AttentionEngineState, SmoothingBuffer } from "./types";
import { AttentionState } from "./types";

// ─── Developer Override ───
// Set to `true` for personal/dev builds → unlocks all premium features.
// MUST be `false` before publishing to Chrome Web Store.
export const DEV_UNLOCK = true;

// ─── Default Settings ───

export const DEFAULT_SETTINGS: GazeSettings = {
  enabled: true,
  autoStart: true,
  headYawThreshold: 25,
  headPitchThreshold: 20,
  eyeDeviationThreshold: 0.35,
  absenceTimeout: 2000,
  resumeDelay: 500,
  detectionFps: 12,
  smoothingFrames: 5,
  confidenceThreshold: 0.7,
  showOverlay: true,
  showNotifications: true,
  overlayPosition: "top-right",
  cameraIndicator: true,
  localOnly: true,
  plan: "free",
  studyMode: false,
  cloudSync: false,
} as const;

// ─── MediaPipe FaceMesh Landmark Indices ───
// Full mesh: 468 face landmarks + 10 iris landmarks (refineLandmarks=true)

export const LANDMARKS = {
  // Nose
  NOSE_TIP: 1,
  NOSE_BRIDGE: 6,

  // Face outline
  CHIN: 152,
  FOREHEAD: 10,
  LEFT_CHEEK: 234,
  RIGHT_CHEEK: 454,

  // Left eye contour
  LEFT_EYE_OUTER: 33,
  LEFT_EYE_INNER: 133,
  LEFT_EYE_TOP: 159,
  LEFT_EYE_BOTTOM: 145,

  // Right eye contour
  RIGHT_EYE_OUTER: 362,
  RIGHT_EYE_INNER: 263,
  RIGHT_EYE_TOP: 386,
  RIGHT_EYE_BOTTOM: 374,

  // Left iris (indices 468-472 with refineLandmarks=true)
  LEFT_IRIS_CENTER: 468,
  LEFT_IRIS_RIGHT: 469,
  LEFT_IRIS_TOP: 470,
  LEFT_IRIS_LEFT: 471,
  LEFT_IRIS_BOTTOM: 472,

  // Right iris (indices 473-477)
  RIGHT_IRIS_CENTER: 473,
  RIGHT_IRIS_RIGHT: 474,
  RIGHT_IRIS_TOP: 475,
  RIGHT_IRIS_LEFT: 476,
  RIGHT_IRIS_BOTTOM: 477,
} as const;

// ─── Attention Engine Constants ───

export const FOCUS_FRAMES_REQUIRED = 3;
export const DISTRACTION_FRAMES_REQUIRED = 4;
export const EYE_CLOSED_MULTIPLIER = 2; // eyes-closed needs 2x distraction frames
export const EYE_OPENNESS_THRESHOLD = 0.2;

// ─── Camera Constraints ───

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    width: { ideal: 640, max: 1280 },
    height: { ideal: 480, max: 720 },
    frameRate: { ideal: 15, max: 30 },
    facingMode: "user",
  },
  audio: false,
};

// ─── Storage Keys ───

export const STORAGE_KEYS = {
  SETTINGS: "gaze_settings",
  SESSIONS: "gaze_sessions",
  DAILY_STATS: "gaze_daily_stats",
  CURRENT_SESSION: "gaze_current_session",
  CALIBRATION: "gaze_calibration",
  INSTALL_DATE: "gaze_install_date",
  TOTAL_FOCUS_TIME: "gaze_total_focus_time",

  // Premium
  PREMIUM_STATE: "gaze_premium_state",
  EXAM_SESSIONS: "gaze_exam_sessions",
  DISTRACTION_HISTORY: "gaze_distraction_history",
  PRODUCTIVITY_EVENTS: "gaze_productivity_events",
  HEALTH_EVENTS: "gaze_health_events",
  REPORTS: "gaze_reports",
} as const;

// ─── Limits ───

export const MAX_SESSIONS_STORED = 500;
export const MAX_DAILY_STATS_STORED = 90;
export const ANALYTICS_SYNC_INTERVAL_MS = 5000;

// ─── EAR Normalization Factor ───
// Eye Aspect Ratio: eyeHeight/eyeWidth normalized by this value
export const EAR_NORMALIZATION = 0.3;

// ─── Premium Feature Defaults ───
// Imported by premium modules; kept here for centralized constants.

export const PREMIUM_DEFAULTS = {
  // Exam Mode
  examStrictness: "medium" as const,
  examTabSwitchDetection: true,
  examMultiFaceDetection: false,
  examFaceAbsenceThresholdMs: 3000,
  examLookAwayThresholdMs: 2000,

  // Distraction AI
  distractionPhoneDetection: true,
  distractionFatigueDetection: true,
  distractionDrowsinessDetection: true,
  distractionSideGlanceDetection: true,

  // Productivity
  productivityPauseOnTabSwitch: true,
  productivityPauseOnWindowBlur: false,
  productivityPreventSkipping: false,
  productivityAutoResumeOnReturn: true,

  // Eye Health (20-20-20 rule) — DEV: 10s interval for testing
  healthBreakIntervalMs: 20 * 60 * 1000,  // 20 minutes of screen time
  healthBreakDurationMs: 2 * 60 * 1000,   // 2 minute break
  healthAutoPauseForBreak: true,
} as const;

// ─── Factory Functions ───

export function createEmptyGazeData(): GazeData {
  return {
    faceDetected: false,
    headPose: { yaw: 0, pitch: 0, roll: 0 },
    eyeDirection: {
      leftEye: { irisX: 0, irisY: 0, openness: 0 },
      rightEye: { irisX: 0, irisY: 0, openness: 0 },
      averageX: 0,
      averageY: 0,
    },
    confidence: 0,
    timestamp: Date.now(),
  };
}

export function createInitialAttentionState(): AttentionEngineState {
  return {
    state: AttentionState.INITIALIZING,
    previousState: AttentionState.INITIALIZING,
    focusStartTime: 0,
    distractionStartTime: 0,
    lastFaceDetectedTime: 0,
    lastStateChangeTime: 0,
    currentDistraction: null,
    distractionHistory: [],
    totalFocusTime: 0,
    totalDistractionTime: 0,
    consecutiveFocusFrames: 0,
    consecutiveDistractionFrames: 0,
  };
}

export function createEmptySmoothingBuffer(): SmoothingBuffer {
  return {
    headYaw: [],
    headPitch: [],
    headRoll: [],
    eyeX: [],
    eyeY: [],
  };
}
