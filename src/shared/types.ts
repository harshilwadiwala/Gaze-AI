/**
 * Gaze AI 2.0 — Type Definitions
 * All TypeScript interfaces, enums, and type aliases.
 */

// ─── Attention States ───

export enum AttentionState {
  FOCUSED = "FOCUSED",
  DISTRACTED = "DISTRACTED",
  ABSENT = "ABSENT",
  CALIBRATING = "CALIBRATING",
  INITIALIZING = "INITIALIZING",
  ERROR = "ERROR",
}

// ─── Gaze Data from MediaPipe ───

export interface GazeData {
  readonly faceDetected: boolean;
  readonly headPose: HeadPose;
  readonly eyeDirection: EyeDirection;
  readonly confidence: number;
  readonly timestamp: number;
  /** Raw (unsmoothed) head pose — available when smoothing is active. Used by exam monitor for instant response. */
  readonly rawHeadPose?: HeadPose;
}

export interface HeadPose {
  readonly yaw: number; // left-right rotation (degrees)
  readonly pitch: number; // up-down rotation (degrees)
  readonly roll: number; // tilt rotation (degrees)
}

export interface EyeDirection {
  readonly leftEye: EyeVector;
  readonly rightEye: EyeVector;
  readonly averageX: number; // -1 (left) to 1 (right)
  readonly averageY: number; // -1 (down) to 1 (up)
}

export interface EyeVector {
  readonly irisX: number;
  readonly irisY: number;
  readonly openness: number; // 0 (closed) to 1 (fully open)
}

// ─── Attention Engine ───

export interface AttentionResult {
  readonly state: AttentionState;
  readonly previousState: AttentionState;
  readonly stateChanged: boolean;
  readonly shouldPause: boolean;
  readonly shouldPlay: boolean;
  readonly focusDuration: number;
  readonly distractionDuration: number;
  readonly currentEvent: DistractionEvent | null;
}

export interface AttentionEngineState {
  state: AttentionState;
  previousState: AttentionState;
  focusStartTime: number;
  distractionStartTime: number;
  lastFaceDetectedTime: number;
  lastStateChangeTime: number;
  currentDistraction: DistractionEvent | null;
  distractionHistory: DistractionEvent[];
  totalFocusTime: number;
  totalDistractionTime: number;
  consecutiveFocusFrames: number;
  consecutiveDistractionFrames: number;
}

// ─── Analytics ───

export interface SessionData {
  readonly id: string;
  readonly startTime: number;
  endTime: number | null;
  readonly url: string;
  readonly platform: VideoPlatform;
  totalDuration: number;
  focusTime: number;
  distractionCount: number;
  distractionEvents: DistractionEvent[];
  completionRate: number;
  focusScore: number;
}

export interface DistractionEvent {
  readonly timestamp: number;
  duration: number;
  readonly type: DistractionType;
}

export type DistractionType = "look_away" | "face_absent" | "eyes_closed";

export interface AnalyticsSummary {
  readonly totalSessions: number;
  readonly totalFocusTime: number;
  readonly totalWatchTime: number;
  readonly averageFocusScore: number;
  readonly averageDistractionRate: number;
  readonly dailyStats: DailyStat[];
}

export interface DailyStat {
  readonly date: string;
  focusTime: number;
  watchTime: number;
  sessions: number;
  focusScore: number;
}

// ─── Video Platforms ───

export type VideoPlatform =
  | "youtube"
  | "udemy"
  | "coursera"
  | "netflix"
  | "html5"
  | "unknown";

// ─── Extension Settings ───

export interface GazeSettings {
  // Core
  readonly enabled: boolean;
  readonly autoStart: boolean;

  // Sensitivity
  readonly headYawThreshold: number; // degrees, default 25
  readonly headPitchThreshold: number; // degrees, default 20
  readonly eyeDeviationThreshold: number; // 0-1, default 0.35
  readonly absenceTimeout: number; // ms before marking absent, default 2000
  readonly resumeDelay: number; // ms before resuming play, default 500

  // Detection
  readonly detectionFps: number; // frames per second, default 12
  readonly smoothingFrames: number; // frames to average, default 5
  readonly confidenceThreshold: number; // min confidence, default 0.7

  // UI
  readonly showOverlay: boolean;
  readonly showNotifications: boolean;
  readonly overlayPosition: OverlayPosition;

  // Privacy
  readonly cameraIndicator: boolean;
  readonly localOnly: boolean;

  // Premium
  readonly plan: UserPlan;
  readonly studyMode: boolean;
  readonly cloudSync: boolean;
}

export type OverlayPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";
export type UserPlan = "free" | "pro" | "enterprise";

// ─── Messages ───

export enum MessageType {
  // Background ↔ Content
  INIT_TRACKING = "INIT_TRACKING",
  STOP_TRACKING = "STOP_TRACKING",
  TRACKING_STATUS = "TRACKING_STATUS",
  ATTENTION_UPDATE = "ATTENTION_UPDATE",
  VIDEO_STATE = "VIDEO_STATE",

  // Background ↔ Popup
  GET_STATUS = "GET_STATUS",
  GET_ANALYTICS = "GET_ANALYTICS",
  GET_SETTINGS = "GET_SETTINGS",
  UPDATE_SETTINGS = "UPDATE_SETTINGS",
  TOGGLE_TRACKING = "TOGGLE_TRACKING",
  GET_SESSION = "GET_SESSION",

  // Content → Background
  SESSION_UPDATE = "SESSION_UPDATE",
  SESSION_END = "SESSION_END",
  INJECT_WASM_LOADER = "INJECT_WASM_LOADER",

  // Premium
  GET_PREMIUM_STATE = "GET_PREMIUM_STATE",
  SET_PREMIUM_PLAN = "SET_PREMIUM_PLAN",
  TOGGLE_PREMIUM_FEATURE = "TOGGLE_PREMIUM_FEATURE",
  GET_EXAM_STATUS = "GET_EXAM_STATUS",
  START_EXAM_MODE = "START_EXAM_MODE",
  STOP_EXAM_MODE = "STOP_EXAM_MODE",
  GET_DISTRACTION_SUMMARY = "GET_DISTRACTION_SUMMARY",
  GET_PRODUCTIVITY_STATS = "GET_PRODUCTIVITY_STATS",
  START_PRODUCTIVITY_MODE = "START_PRODUCTIVITY_MODE",
  STOP_PRODUCTIVITY_MODE = "STOP_PRODUCTIVITY_MODE",
  GET_HEALTH_STATUS = "GET_HEALTH_STATUS",
  ACKNOWLEDGE_BREAK = "ACKNOWLEDGE_BREAK",
  SKIP_BREAK = "SKIP_BREAK",
  GET_REPORT = "GET_REPORT",
  EXPORT_REPORT = "EXPORT_REPORT",
}

// Discriminated union message types
export type ExtensionMessage =
  | { type: MessageType.INIT_TRACKING }
  | { type: MessageType.STOP_TRACKING }
  | { type: MessageType.TOGGLE_TRACKING }
  | { type: MessageType.GET_STATUS }
  | { type: MessageType.GET_SETTINGS }
  | { type: MessageType.GET_ANALYTICS }
  | { type: MessageType.GET_SESSION }
  | { type: MessageType.UPDATE_SETTINGS; payload: Partial<GazeSettings> }
  | { type: MessageType.TRACKING_STATUS; payload: TrackingStatusPayload }
  | { type: MessageType.ATTENTION_UPDATE; payload: AttentionResult }
  | { type: MessageType.VIDEO_STATE; payload: VideoStatePayload }
  | { type: MessageType.SESSION_UPDATE; payload: SessionData }
  | { type: MessageType.SESSION_END; payload: SessionData }
  | { type: MessageType.INJECT_WASM_LOADER; payload: { variant: string } }
  // Premium messages
  | { type: MessageType.GET_PREMIUM_STATE }
  | { type: MessageType.SET_PREMIUM_PLAN; payload: { plan: UserPlan } }
  | { type: MessageType.TOGGLE_PREMIUM_FEATURE; payload: { feature: string; enabled: boolean } }
  | { type: MessageType.GET_EXAM_STATUS }
  | { type: MessageType.START_EXAM_MODE }
  | { type: MessageType.STOP_EXAM_MODE }
  | { type: MessageType.GET_DISTRACTION_SUMMARY }
  | { type: MessageType.GET_PRODUCTIVITY_STATS }
  | { type: MessageType.START_PRODUCTIVITY_MODE }
  | { type: MessageType.STOP_PRODUCTIVITY_MODE }
  | { type: MessageType.GET_HEALTH_STATUS }
  | { type: MessageType.ACKNOWLEDGE_BREAK }
  | { type: MessageType.SKIP_BREAK }
  | { type: MessageType.GET_REPORT }
  | { type: MessageType.EXPORT_REPORT; payload: { format: "json" | "csv" } };

export interface TrackingStatusPayload {
  readonly isRunning: boolean;
  readonly hasVideo: boolean;
  readonly platform: VideoPlatform;
}

export interface VideoStatePayload {
  readonly isPlaying: boolean;
  readonly currentTime: number;
  readonly duration: number;
}

// ─── Content Script Status (for popup) ───

export interface ContentScriptStatus {
  readonly isRunning: boolean;
  readonly hasVideo: boolean;
  readonly isPlaying: boolean;
  readonly attentionState: AttentionState;
  readonly focusScore: number;
  readonly distractionCount: number;
  readonly focusTime: number;
  readonly platform: VideoPlatform;
  readonly session: SessionData | null;
  readonly cameraActive: boolean;
  readonly error?: string;
  /** Number of distractions in the recent rolling window */
  readonly recentDistractions?: number;
  /** Rolling window duration in ms */
  readonly recentWindowMs?: number;
}

// ─── Calibration ───

export interface CalibrationData {
  readonly baselineHeadPose: HeadPose;
  readonly baselineEyeDirection: EyeDirection;
  readonly completed: boolean;
  readonly timestamp: number;
}

// ─── Smoothing Buffer ───

export interface SmoothingBuffer {
  headYaw: number[];
  headPitch: number[];
  headRoll: number[];
  eyeX: number[];
  eyeY: number[];
}
