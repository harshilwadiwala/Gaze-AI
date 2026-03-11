# Gaze AI — Premium Features Integration Plan

> **Status:** DRAFT — Awaiting approval before any implementation.
> **Rule #1:** Existing free-tier logic is FROZEN. Zero modifications to working core modules.

---

## Table of Contents

1. [Existing Architecture Snapshot](#1-existing-architecture-snapshot)
2. [Integration Principles](#2-integration-principles)
3. [Premium Feature Gate System](#3-premium-feature-gate-system)
4. [New Module Structure](#4-new-module-structure)
5. [Feature 1 — Exam Mode](#5-feature-1--exam-mode)
6. [Feature 2 — Distraction Detection AI](#6-feature-2--distraction-detection-ai)
7. [Feature 3 — Productivity Mode](#7-feature-3--productivity-mode)
8. [Feature 4 — Eye Health Mode](#8-feature-4--eye-health-mode)
9. [Feature 5 — Session Reports](#9-feature-5--session-reports)
10. [Popup UI Additions](#10-popup-ui-additions)
11. [Data & Storage Schema](#11-data--storage-schema)
12. [Message Types](#12-message-types)
13. [Settings Additions](#13-settings-additions)
14. [Performance Impact Analysis](#14-performance-impact-analysis)
15. [Testing Strategy](#15-testing-strategy)
16. [Development Phases](#16-development-phases)
17. [Risk Analysis](#17-risk-analysis)

---

## 1. Existing Architecture Snapshot

### Current Module Map (FROZEN — do NOT modify)

```
src/
├── content/
│   ├── index.ts              ← Orchestrator (Camera → Gaze → Attention → Video)
│   ├── camera.ts             ← getUserMedia, CameraHandle
│   ├── gaze-engine.ts        ← MediaPipe FaceLandmarker → GazeData
│   ├── attention-engine.ts   ← Pure state machine: FOCUSED / DISTRACTED / ABSENT
│   ├── detection-loop.ts     ← rAF loop with FPS throttle
│   ├── video-controller.ts   ← YouTube/Udemy/Coursera/Netflix pause/play
│   └── overlay.ts            ← Shadow DOM status indicator
├── analytics/tracker.ts      ← SessionData collector
├── background/service-worker.ts ← Message router, badge, keep-alive
├── popup/                    ← React 19 + Zustand 5 popup UI
├── shared/                   ← types, constants, schemas, messaging, storage, utils
├── store/use-store.ts        ← Zustand popup state
└── options/                  ← Options/welcome page
```

### Current Data Flow (per frame, ~12 FPS)

```
Camera.videoElement
  → gazeEngine.processFrame()     → GazeData { faceDetected, headPose, eyeDirection, confidence }
  → processAttention(state, gaze) → AttentionResult { state, shouldPause, shouldPlay }
  → videoController.pause/play()
  → overlay.update()
```

### Key Integration Points (read-only hooks for premium)

| Point | Data Available | Where |
|---|---|---|
| **GazeData** | headPose (yaw/pitch/roll), eyeDirection (irisX/Y, openness), faceDetected, confidence | `processFrame()` return in content/index.ts |
| **AttentionResult** | state, shouldPause, shouldPlay, focusDuration, distractionDuration | `processAttention()` return in content/index.ts |
| **VideoState** | isPlaying, currentTime, duration, progress | `videoController` handle |
| **SessionData** | focusTime, distractionCount, distractionEvents, focusScore | `tracker` handle |
| **Detection loop tick** | Runs every ~83ms (12 FPS) | `processFrame()` in content/index.ts |

### What We Do NOT Touch

- `attention-engine.ts` — existing pure state machine stays as-is
- `gaze-engine.ts` — MediaPipe init, processFrame, smoothing
- `camera.ts` — getUserMedia, cleanup
- `detection-loop.ts` — rAF throttling
- `video-controller.ts` — platform detection, pause/play logic
- `overlay.ts` — existing Shadow DOM overlay
- All existing test files (129 tests must keep passing)
- WASM loading, service worker message routing, existing schemas

---

## 2. Integration Principles

### How Premium Features Attach to Existing Code

Premium modules are **consumers** — they receive the same `GazeData` and `AttentionResult` that the core pipeline already produces. They **never** modify the core pipeline.

```
Camera → GazeEngine → GazeData ──┬── AttentionEngine → VideoController (FREE — unchanged)
                                  │
                                  ├── ExamMonitor.process(gazeData)        (PREMIUM)
                                  ├── DistractionClassifier.process(gazeData) (PREMIUM)
                                  ├── ProductivityEnforcer.check()         (PREMIUM)
                                  ├── EyeHealthTimer.tick()                (PREMIUM)
                                  └── SessionReporter.record(result)       (PREMIUM)
```

### Architecture Rules

1. **Additive only** — New files, new directories, new types. Zero edits to existing module internals.
2. **Feature-gated** — Every premium module checks `isPremiumEnabled(featureId)` before executing.
3. **Same frame budget** — Premium processing shares the existing detection loop tick. No second rAF loop.
4. **Pure functions where possible** — Exam scoring, distraction classification, report generation are all pure.
5. **Graceful degradation** — If premium is disabled mid-session, modules stop cleanly with no side effects.

### The ONLY Existing File Modifications Allowed

| File | Change | Reason |
|---|---|---|
| `content/index.ts` | Add premium module calls inside `processFrame()` and `startTracking()`/`stopTracking()` | This is the orchestrator — premium modules hook in here |
| `shared/types.ts` | Add new interfaces/enums (append only, no edits to existing types) | Type definitions for premium features |
| `shared/constants.ts` | Add new constants (append only) | Default thresholds for premium features |
| `shared/schemas.ts` | Add new Zod schemas (append only) | Validation for premium data |
| `shared/storage.ts` | Add new storage functions (append only) | CRUD for premium data |
| `shared/messaging.ts` | Add new message factories (append only) | Premium message types |
| `store/use-store.ts` | Add premium state slices | Popup needs premium data |
| `popup/App.tsx` | Add premium tab routing | New dashboard views |
| `popup/components/TabBar.tsx` | Add premium tabs | Navigation |
| `manifest.json` | No changes needed | Current permissions suffice |
| `background/service-worker.ts` | Add handlers for new premium message types | Message routing |

---

## 3. Premium Feature Gate System

### New Module: `src/premium/feature-gate.ts`

```typescript
// Feature IDs
export type PremiumFeature =
  | "exam_mode"
  | "distraction_ai"
  | "productivity_mode"
  | "eye_health"
  | "session_reports";

// Feature access state (stored in chrome.storage)
export interface PremiumState {
  plan: UserPlan;                          // "free" | "pro" | "enterprise"
  enabledFeatures: PremiumFeature[];       // per-feature toggles within plan
  activatedAt: number | null;              // timestamp
}

// Pure check functions
export function isPremiumPlan(plan: UserPlan): boolean;
export function isFeatureAvailable(feature: PremiumFeature, plan: UserPlan): boolean;
export function isFeatureEnabled(feature: PremiumFeature, state: PremiumState): boolean;

// Feature → plan mapping
const FEATURE_PLAN_MAP: Record<PremiumFeature, UserPlan[]> = {
  exam_mode:         ["pro", "enterprise"],
  distraction_ai:    ["pro", "enterprise"],
  productivity_mode: ["pro", "enterprise"],
  eye_health:        ["free", "pro", "enterprise"],  // eye health = free tier too
  session_reports:   ["pro", "enterprise"],
};
```

### New Module: `src/premium/premium-manager.ts`

```typescript
export interface PremiumManagerHandle {
  isEnabled(feature: PremiumFeature): boolean;
  getState(): PremiumState;
  setPlan(plan: UserPlan): void;
  toggleFeature(feature: PremiumFeature, enabled: boolean): void;
  cleanup(): void;
}

export function createPremiumManager(initialSettings: GazeSettings): PremiumManagerHandle;
```

### Gating Pattern (used in every premium module)

```typescript
// Inside processFrame:
if (premiumManager.isEnabled("exam_mode")) {
  examMonitor.process(gazeData, attentionResult);
}
```

---

## 4. New Module Structure

```
src/
├── premium/
│   ├── feature-gate.ts        ← Pure plan/feature check functions
│   └── premium-manager.ts     ← Runtime premium state manager
│
├── exam/
│   ├── exam-monitor.ts        ← Violation detection engine (pure functions + handle)
│   ├── exam-types.ts          ← ViolationEvent, ExamSession, ViolationTimeline types
│   └── exam-scorer.ts         ← Pure: violation scoring formula
│
├── distraction/
│   ├── distraction-classifier.ts  ← Classifies GazeData into distraction categories
│   ├── behavior-analyzer.ts       ← Temporal pattern analysis (sliding windows)
│   └── distraction-types.ts       ← DistractionCategory, BehaviorPattern types
│
├── productivity/
│   ├── productivity-enforcer.ts   ← Tab visibility, window focus, seek monitoring
│   └── productivity-types.ts      ← ProductivityEvent types
│
├── health/
│   ├── eye-health-timer.ts    ← 20-20-20 rule timer + break scheduler
│   ├── health-overlay.ts      ← Break reminder overlay (separate Shadow DOM)
│   └── health-types.ts        ← HealthEvent, BreakCompliance types
│
├── reports/
│   ├── report-generator.ts    ← Pure: SessionData → StructuredReport
│   ├── attention-scorer.ts    ← Pure: weighted scoring formula
│   ├── timeline-builder.ts    ← Pure: events → timeline data structure
│   └── report-types.ts        ← SessionReport, TimelineEntry types
│
├── popup/components/
│   ├── ExamDashboard.tsx      ← Violation timeline, exam session UI
│   ├── DistractionView.tsx    ← Distraction category breakdown
│   ├── ProductivityView.tsx   ← Productivity enforcement controls
│   ├── HealthView.tsx         ← 20-20-20 timer, break history
│   ├── ReportsView.tsx        ← Session report dashboard + export
│   └── PremiumBadge.tsx       ← Lock/upgrade indicators
```

---

## 5. Feature 1 — Exam Mode

### Purpose
Proctor-like monitoring: detect and log suspicious behaviors during focused study/exam sessions.

### Data Source (from existing pipeline — read-only)
- `gazeData.faceDetected` → face presence
- `gazeData.confidence` → presence confidence
- `gazeData.headPose.yaw/pitch` → looking away angles
- `FaceLandmarkerResult.faceLandmarks.length` → face count (requires gaze-engine tweak: see below)
- `document.visibilityState` → tab switching (Page Visibility API)

### Multi-Face Detection
The current `gaze-engine.ts` creates FaceLandmarker with `numFaces: 1`. For exam mode, we need to detect multiple faces. **Instead of modifying the existing engine**, we create a second lightweight `FaceLandmarker` instance in `exam-monitor.ts` with `numFaces: 4` that only runs when exam mode is active. This instance shares the already-loaded WASM runtime (no double WASM load).

**Cost:** ~2ms extra per frame for multi-face detection. Acceptable at 12 FPS.

### `src/exam/exam-monitor.ts`

```typescript
export interface ExamMonitorHandle {
  start(sessionId: string): void;
  process(gazeData: GazeData, result: AttentionResult): void;
  stop(): ExamSessionResult;
  getViolations(): ViolationEvent[];
  getScore(): number;
  cleanup(): void;
}

export function createExamMonitor(settings: ExamSettings): Promise<ExamMonitorHandle>;
```

### Violation Types

```typescript
export type ViolationType =
  | "face_absent"           // No face for > threshold
  | "looking_away"          // Head turned beyond exam threshold (stricter than normal)
  | "multiple_faces"        // More than 1 face detected
  | "tab_switch"            // document.visibilityState === "hidden"
  | "extended_distraction"  // Distracted for > threshold
  | "suspicious_movement";  // Rapid head turns (potential cheating pattern)

export interface ViolationEvent {
  readonly id: string;
  readonly type: ViolationType;
  readonly timestamp: number;
  duration: number;
  readonly severity: "low" | "medium" | "high";
  readonly details: string;
}

export interface ExamSessionResult {
  readonly sessionId: string;
  readonly startTime: number;
  readonly endTime: number;
  readonly violations: ViolationEvent[];
  readonly totalViolationTime: number;
  readonly violationScore: number;      // 0-100, lower = more violations
  readonly integrityScore: number;      // 0-100, higher = cleaner session
}
```

### Violation Scoring (`src/exam/exam-scorer.ts`) — Pure Function

```typescript
// Weights per violation type
const SEVERITY_WEIGHTS: Record<ViolationType, number> = {
  face_absent:          10,
  looking_away:          3,
  multiple_faces:       15,
  tab_switch:           20,
  extended_distraction:  5,
  suspicious_movement:   8,
};

export function calculateIntegrityScore(violations: ViolationEvent[], sessionDuration: number): number;
export function buildViolationTimeline(violations: ViolationEvent[]): TimelineEntry[];
```

### Tab Visibility Detection (inside `exam-monitor.ts`)

```typescript
// Uses standard Page Visibility API — no extra permissions needed
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    logViolation("tab_switch", "high");
  }
});
```

---

## 6. Feature 2 — Distraction Detection AI

### Purpose
Classify distractions beyond simple look-away into specific behavioral categories.

### Data Source (from existing pipeline — read-only)
- `gazeData.headPose.pitch` → looking down = phone usage
- `gazeData.headPose.yaw` → repeated side glances
- `gazeData.faceDetected` → prolonged absence
- `gazeData.eyeDirection.*.openness` → eyes closed = fatigue/sleep
- Temporal patterns across sliding window of recent frames

### `src/distraction/distraction-classifier.ts`

```typescript
export type DistractionCategory =
  | "micro_distraction"    // Brief glance away (<3s)
  | "major_distraction"    // Extended look away (3-10s)
  | "absence"              // Face gone (>10s)
  | "phone_usage"          // Head pitch down significantly
  | "side_glance"          // Repeated yaw deviations
  | "fatigue"              // Eyes closing/closed for extended period
  | "drowsiness";          // Repeated eye closure patterns

export interface DistractionEvent {
  readonly category: DistractionCategory;
  readonly timestamp: number;
  readonly duration: number;
  readonly confidence: number;
  readonly details: string;
}

export interface DistractionClassifierHandle {
  process(gazeData: GazeData, attentionResult: AttentionResult): DistractionEvent | null;
  getHistory(): DistractionEvent[];
  getSummary(): DistractionSummary;
  reset(): void;
}

export function createDistractionClassifier(settings: DistractionSettings): DistractionClassifierHandle;
```

### `src/distraction/behavior-analyzer.ts` — Temporal Pattern Analysis

```typescript
export interface BehaviorAnalyzerHandle {
  addFrame(gazeData: GazeData): void;
  detectPhoneUsage(): boolean;      // pitch < -30° for > 2s
  detectSideGlances(): boolean;     // yaw oscillation > 3 times in 10s window
  detectFatigue(): boolean;         // avg openness < 0.15 for > 3s
  detectDrowsiness(): boolean;      // repeated blink-close patterns
  getPatternConfidence(): number;
}

// Uses a circular buffer of last N frames (configurable, default 60 = 5s at 12fps)
export function createBehaviorAnalyzer(windowSize: number): BehaviorAnalyzerHandle;
```

### Classification Thresholds (added to `constants.ts`)

```typescript
export const DISTRACTION_THRESHOLDS = {
  MICRO_MAX_DURATION: 3000,       // <3s = micro
  MAJOR_MAX_DURATION: 10000,      // 3-10s = major
  PHONE_PITCH_THRESHOLD: -30,     // degrees, looking down
  PHONE_MIN_DURATION: 2000,       // ms
  SIDE_GLANCE_YAW_THRESHOLD: 15,  // degrees
  SIDE_GLANCE_COUNT: 3,           // oscillations
  SIDE_GLANCE_WINDOW: 10000,      // ms
  FATIGUE_OPENNESS_THRESHOLD: 0.15,
  FATIGUE_MIN_DURATION: 3000,     // ms
  DROWSINESS_BLINK_RATE: 0.4,    // blinks per second threshold
} as const;
```

---

## 7. Feature 3 — Productivity Mode

### Purpose
Prevent passive watching by enforcing video pause when user is not actively engaged.

### Data Source (browser APIs — no gaze data needed)
- `document.visibilityState` — Page Visibility API
- `window.focus` / `window.blur` — Window focus
- `video.currentTime` + `seeking` event — Skip detection
- Gaze system state — already tracked

### `src/productivity/productivity-enforcer.ts`

```typescript
export interface ProductivityEnforcerHandle {
  start(videoController: VideoControllerHandle): void;
  stop(): void;
  isEnforcing(): boolean;
  getEvents(): ProductivityEvent[];
  getStats(): ProductivityStats;
}

export type ProductivityEventType =
  | "tab_hidden_pause"     // Paused because tab lost visibility
  | "window_blur_pause"    // Paused because window lost focus
  | "seek_blocked"         // Prevented skip-ahead (optional strict mode)
  | "forced_focus_active"  // Forced focus mode engaged
  | "auto_resumed";        // Resumed when focus returned

export interface ProductivityEvent {
  readonly type: ProductivityEventType;
  readonly timestamp: number;
  readonly duration: number;
}

export function createProductivityEnforcer(settings: ProductivitySettings): ProductivityEnforcerHandle;
```

### Implementation Details

```typescript
// Tab visibility — uses existing Page Visibility API
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && settings.pauseOnTabSwitch) {
    videoController.pause();
    logEvent("tab_hidden_pause");
  }
});

// Window focus
window.addEventListener("blur", () => {
  if (settings.pauseOnWindowBlur) {
    videoController.pause();
    logEvent("window_blur_pause");
  }
});

// Seek monitoring (optional)
video.addEventListener("seeking", (e) => {
  if (settings.preventSkipping && seekedForward(e)) {
    video.currentTime = lastAllowedTime;
    logEvent("seek_blocked");
  }
});
```

### No Extra Permissions Needed
All APIs used (Page Visibility, focus/blur, video events) are standard web APIs available to content scripts.

---

## 8. Feature 4 — Eye Health Mode

### Purpose
20-20-20 rule: Every 20 minutes of screen time, look at something 20 feet away for 20 seconds.

### `src/health/eye-health-timer.ts`

```typescript
export interface EyeHealthTimerHandle {
  start(): void;
  tick(): void;                              // Called each detection loop frame
  stop(): void;
  getStatus(): HealthStatus;
  getBreakHistory(): BreakEvent[];
  getComplianceScore(): number;
  acknowledgeBreak(): void;                  // User manually dismissed break
}

export interface HealthStatus {
  readonly continuousWatchTime: number;      // ms since last break
  readonly breakDue: boolean;                // true when 20min reached
  readonly breakActive: boolean;             // true when showing break overlay
  readonly breakTimeRemaining: number;       // ms left in current break (20s countdown)
  readonly totalBreaks: number;
  readonly breaksComplied: number;
  readonly complianceScore: number;          // 0-100
}

export interface BreakEvent {
  readonly timestamp: number;
  readonly type: "auto" | "manual" | "skipped";
  readonly duration: number;
}

export function createEyeHealthTimer(settings: HealthSettings): EyeHealthTimerHandle;
```

### `src/health/health-overlay.ts` — Break Reminder Overlay

Separate Shadow DOM host (does NOT modify existing overlay):

```typescript
export interface HealthOverlayHandle {
  showBreakReminder(timeRemaining: number): void;
  hideBreakReminder(): void;
  destroy(): void;
}

export function createHealthOverlay(): HealthOverlayHandle;
```

Design: Full-screen semi-transparent overlay with:
- "Time for an eye break!" message
- 20-second countdown
- "Look at something 20 feet away"
- Optional auto-pause of video during break

### Integration with Detection Loop

```typescript
// Inside processFrame() in content/index.ts:
if (premiumManager.isEnabled("eye_health")) {
  eyeHealthTimer.tick();

  if (eyeHealthTimer.getStatus().breakDue) {
    healthOverlay.showBreakReminder(20000);
    if (healthSettings.autoPauseForBreak) {
      videoController.pause();
    }
  }
}
```

---

## 9. Feature 5 — Session Reports

### Purpose
Transform raw session data into detailed, exportable attention reports.

### `src/reports/report-generator.ts` — Pure Functions

```typescript
export interface SessionReport {
  readonly session: SessionData;
  readonly focusPercentage: number;
  readonly distractionPercentage: number;
  readonly productivityScore: number;         // weighted 0-100
  readonly timeline: TimelineEntry[];
  readonly distractionBreakdown: Record<DistractionCategory, number>;
  readonly violationSummary?: ViolationSummary;  // if exam mode was active
  readonly healthCompliance?: number;            // if health mode was active
  readonly recommendations: string[];
  readonly exportedAt: number;
}

export function generateReport(
  session: SessionData,
  distractionHistory?: DistractionEvent[],
  violations?: ViolationEvent[],
  healthEvents?: BreakEvent[],
): SessionReport;

export function exportReportAsJSON(report: SessionReport): string;
export function exportReportAsCSV(report: SessionReport): string;
```

### `src/reports/attention-scorer.ts` — Weighted Scoring

```typescript
export function calculateProductivityScore(
  focusPercentage: number,
  distractionRate: number,
  completionRate: number,
  violationScore?: number,
): number;
// Weights: focus 40%, distraction rate 25%, completion 20%, violations 15%
```

### `src/reports/timeline-builder.ts`

```typescript
export interface TimelineEntry {
  readonly timestamp: number;
  readonly endTime: number;
  readonly type: "focused" | "distracted" | "absent" | "break" | "violation";
  readonly details?: string;
}

export function buildTimeline(
  attentionEvents: DistractionEvent[],
  violations?: ViolationEvent[],
  breaks?: BreakEvent[],
): TimelineEntry[];
```

---

## 10. Popup UI Additions

### New Tabs

Current: `home | analytics | settings`
New:     `home | analytics | premium | settings`

The "premium" tab shows a sub-navigation:
- **Exam** — ExamDashboard (violations, integrity score)
- **Focus AI** — DistractionView (categories, patterns)
- **Productivity** — ProductivityView (enforcement stats)
- **Health** — HealthView (20-20-20 timer, compliance)
- **Reports** — ReportsView (full reports, export)

### Feature Lock UI

```tsx
// PremiumBadge.tsx
<PremiumBadge feature="exam_mode">
  <ExamDashboard />
</PremiumBadge>
// If not premium: shows lock icon + "Upgrade to Pro" prompt
// If premium: renders children normally
```

### Zustand Store Additions (append to existing store)

```typescript
// New state slices — appended, not replacing existing
interface GazeStore {
  // ... existing fields unchanged ...

  // Premium
  premiumState: PremiumState;
  setPremiumState: (state: Partial<PremiumState>) => void;
  examSession: ExamSessionResult | null;
  setExamSession: (session: ExamSessionResult | null) => void;
  distractionSummary: DistractionSummary | null;
  setDistractionSummary: (summary: DistractionSummary | null) => void;
  healthStatus: HealthStatus | null;
  setHealthStatus: (status: HealthStatus | null) => void;
  premiumTab: PremiumSubTab;
  setPremiumTab: (tab: PremiumSubTab) => void;
}
```

---

## 11. Data & Storage Schema

### New Storage Keys (appended to `STORAGE_KEYS`)

```typescript
export const STORAGE_KEYS = {
  // ... existing keys unchanged ...
  PREMIUM_STATE: "gaze_premium_state",
  EXAM_SESSIONS: "gaze_exam_sessions",
  EXAM_VIOLATIONS: "gaze_exam_violations",
  DISTRACTION_HISTORY: "gaze_distraction_history",
  PRODUCTIVITY_EVENTS: "gaze_productivity_events",
  HEALTH_EVENTS: "gaze_health_events",
  HEALTH_STATUS: "gaze_health_status",
  REPORTS: "gaze_reports",
} as const;
```

### Storage Limits

| Data | Max Entries | Max Size Estimate |
|---|---|---|
| Exam sessions | 100 | ~200 KB |
| Violation events | 1000 per session | ~500 KB |
| Distraction history | 500 events | ~100 KB |
| Productivity events | 500 events | ~50 KB |
| Health events | 365 days | ~50 KB |
| Reports | 50 | ~500 KB |
| **Total premium storage** | | **~1.4 MB** |

Chrome local storage limit: 10 MB. Current free tier uses ~500 KB max. Premium adds ~1.4 MB. Well within limits.

### All Data Stays Local
- `chrome.storage.local` only — no sync, no cloud
- Zero network requests from premium modules
- PRIVACY.md already covers this; no policy changes needed

---

## 12. Message Types

### New Messages (appended to `MessageType` enum)

```typescript
// Content ↔ Background (premium)
GET_EXAM_STATUS = "GET_EXAM_STATUS",
START_EXAM_MODE = "START_EXAM_MODE",
STOP_EXAM_MODE = "STOP_EXAM_MODE",
GET_DISTRACTION_SUMMARY = "GET_DISTRACTION_SUMMARY",
GET_PRODUCTIVITY_STATS = "GET_PRODUCTIVITY_STATS",
GET_HEALTH_STATUS = "GET_HEALTH_STATUS",
ACKNOWLEDGE_BREAK = "ACKNOWLEDGE_BREAK",
GET_REPORT = "GET_REPORT",
EXPORT_REPORT = "EXPORT_REPORT",

// Premium management
GET_PREMIUM_STATE = "GET_PREMIUM_STATE",
SET_PREMIUM_PLAN = "SET_PREMIUM_PLAN",
TOGGLE_PREMIUM_FEATURE = "TOGGLE_PREMIUM_FEATURE",
```

---

## 13. Settings Additions

### New Fields (appended to `GazeSettings`)

```typescript
export interface GazeSettings {
  // ... existing fields unchanged ...

  // Exam Mode
  readonly examModeEnabled: boolean;
  readonly examStrictness: "low" | "medium" | "high";
  readonly examTabSwitchDetection: boolean;
  readonly examMultiFaceDetection: boolean;

  // Distraction AI
  readonly distractionAiEnabled: boolean;
  readonly phoneDetection: boolean;
  readonly fatigueDetection: boolean;
  readonly drowsinessDetection: boolean;

  // Productivity
  readonly productivityModeEnabled: boolean;
  readonly pauseOnTabSwitch: boolean;
  readonly pauseOnWindowBlur: boolean;
  readonly preventSkipping: boolean;
  readonly forcedFocusMode: boolean;

  // Eye Health
  readonly eyeHealthEnabled: boolean;
  readonly breakIntervalMinutes: number;     // default 20
  readonly breakDurationSeconds: number;      // default 20
  readonly autoPauseForBreak: boolean;
  readonly breakReminderStyle: "overlay" | "notification" | "both";
}
```

### Default Values (appended to `DEFAULT_SETTINGS`)

All premium features default to `false`/disabled so existing free-tier users see zero difference.

---

## 14. Performance Impact Analysis

### CPU Budget

Current baseline at 12 FPS:
- MediaPipe FaceLandmarker: ~8-12ms per frame
- Attention engine: ~0.1ms per frame
- Video controller: ~0ms (event-driven)
- Overlay update: ~0.1ms per frame
- **Total: ~10-13ms per frame → ~12-15% CPU**

Premium additions per frame:
| Module | Per-Frame Cost | Notes |
|---|---|---|
| Exam monitor | ~0.2ms | Threshold checks + violation logging |
| Multi-face detector | ~2-3ms | Second FaceLandmarker (only when exam active) |
| Distraction classifier | ~0.3ms | Sliding window analysis, category checks |
| Productivity enforcer | ~0ms | Event-driven (visibility/focus), not per-frame |
| Eye health timer | ~0.1ms | Simple timer tick |
| Report generator | ~0ms | On-demand only, not per-frame |
| **Premium total** | **~3ms (exam on) / ~0.6ms (exam off)** | |

### Projected Total

- Free tier: ~12-15% CPU (unchanged)
- Premium (no exam): ~13-16% CPU ✅ under 20%
- Premium (exam mode with multi-face): ~15-19% CPU ✅ under 20%

### Memory Impact

| Module | Estimated Memory |
|---|---|
| Exam monitor state | ~50 KB |
| Second FaceLandmarker (exam only) | ~15 MB (shares WASM) |
| Distraction classifier buffer (60 frames) | ~10 KB |
| Behavior analyzer sliding window | ~20 KB |
| Health timer state | ~5 KB |
| Report data | ~100 KB |
| **Premium total** | **~200 KB (no exam) / ~15 MB (exam)** |

### Optimization Strategies

1. **Lazy initialization** — Multi-face detector only instantiated when exam mode is activated
2. **Shared WASM** — Second FaceLandmarker reuses the already-loaded WASM runtime
3. **Circular buffers** — Distraction classifier uses fixed-size buffers, never grows
4. **Event-driven where possible** — Productivity mode uses event listeners, not polling
5. **Batch storage writes** — Premium data written to storage every 5s (same as existing analytics sync), not per-frame
6. **Cleanup on feature disable** — When a premium feature is toggled off, its state is cleared immediately

---

## 15. Testing Strategy

### Existing Tests (MUST remain green)

```
129 tests across 9 test files — zero modifications
```

### New Test Files

| File | Tests | Focus |
|---|---|---|
| `tests/unit/exam-monitor.test.ts` | ~15 | Violation detection, scoring, timeline |
| `tests/unit/exam-scorer.test.ts` | ~10 | Pure scoring formula |
| `tests/unit/distraction-classifier.test.ts` | ~15 | Category classification accuracy |
| `tests/unit/behavior-analyzer.test.ts` | ~12 | Temporal pattern detection |
| `tests/unit/productivity-enforcer.test.ts` | ~10 | Tab/focus/seek enforcement |
| `tests/unit/eye-health-timer.test.ts` | ~10 | Timer, break scheduling, compliance |
| `tests/unit/report-generator.test.ts` | ~12 | Report structure, scoring, export |
| `tests/unit/feature-gate.test.ts` | ~8 | Plan checks, feature access |
| `tests/unit/premium-manager.test.ts` | ~8 | State management, toggling |
| `tests/integration/premium-pipeline.test.ts` | ~10 | Full premium flow integration |
| **Total new** | **~110** | |
| **Grand total** | **~239** | 129 existing + ~110 new |

### Accuracy Testing

For distraction detection AI, test with synthetic GazeData sequences:

```typescript
// Phone usage detection
test("detects phone usage from sustained downward pitch", () => {
  const frames = generateFrames({ pitch: -35, duration: 3000, fps: 12 });
  const result = classifier.processFrames(frames);
  expect(result.category).toBe("phone_usage");
});

// Fatigue detection
test("detects fatigue from low eye openness", () => {
  const frames = generateFrames({ openness: 0.1, duration: 4000, fps: 12 });
  const result = classifier.processFrames(frames);
  expect(result.category).toBe("fatigue");
});

// Side glance detection
test("detects repeated side glances", () => {
  const frames = generateOscillatingYaw({ amplitude: 20, frequency: 4, window: 10000 });
  const result = classifier.processFrames(frames);
  expect(result.category).toBe("side_glance");
});
```

---

## 16. Development Phases

### Phase A — Premium Gate System (Est. ~1 hour)
1. Create `src/premium/feature-gate.ts` — pure functions
2. Create `src/premium/premium-manager.ts` — runtime state
3. Add `PremiumBadge.tsx` component
4. Add premium state to Zustand store
5. Tests: `feature-gate.test.ts`, `premium-manager.test.ts`
6. **Verify: 129 + 16 = 145 tests pass, 0 TS errors**

### Phase B — Distraction Detection AI (Est. ~2 hours)
1. Create `src/distraction/distraction-types.ts`
2. Create `src/distraction/behavior-analyzer.ts` — circular buffer + pattern detection
3. Create `src/distraction/distraction-classifier.ts` — category engine
4. Hook into `content/index.ts` processFrame (gated)
5. Add `DistractionView.tsx` popup component
6. Tests: `distraction-classifier.test.ts`, `behavior-analyzer.test.ts`
7. **Verify: 145 + 27 = 172 tests pass, 0 TS errors**

### Phase C — Eye Health Mode (Est. ~1.5 hours)
1. Create `src/health/health-types.ts`
2. Create `src/health/eye-health-timer.ts`
3. Create `src/health/health-overlay.ts` — Shadow DOM break screen
4. Hook into `content/index.ts` processFrame (gated)
5. Add `HealthView.tsx` popup component
6. Tests: `eye-health-timer.test.ts`
7. **Verify: 172 + 10 = 182 tests pass, 0 TS errors**

### Phase D — Productivity Mode (Est. ~1.5 hours)
1. Create `src/productivity/productivity-types.ts`
2. Create `src/productivity/productivity-enforcer.ts`
3. Hook into `content/index.ts` start/stop (gated)
4. Add `ProductivityView.tsx` popup component
5. Tests: `productivity-enforcer.test.ts`
6. **Verify: 182 + 10 = 192 tests pass, 0 TS errors**

### Phase E — Exam Mode (Est. ~2 hours)
1. Create `src/exam/exam-types.ts`
2. Create `src/exam/exam-scorer.ts` — pure scoring
3. Create `src/exam/exam-monitor.ts` — violation engine + multi-face detector
4. Hook into `content/index.ts` processFrame (gated)
5. Add `ExamDashboard.tsx` popup component
6. Tests: `exam-monitor.test.ts`, `exam-scorer.test.ts`
7. **Verify: 192 + 25 = 217 tests pass, 0 TS errors**

### Phase F — Session Reports (Est. ~1.5 hours)
1. Create `src/reports/report-types.ts`
2. Create `src/reports/attention-scorer.ts` — pure scoring
3. Create `src/reports/timeline-builder.ts` — pure timeline
4. Create `src/reports/report-generator.ts` — orchestrator
5. Add `ReportsView.tsx` popup component with export buttons
6. Tests: `report-generator.test.ts`
7. **Verify: 217 + 12 = 229 tests pass, 0 TS errors**

### Phase G — Integration & Polish (Est. ~1 hour)
1. Wire up premium tab in `App.tsx` + `TabBar.tsx`
2. Add premium message handlers to `service-worker.ts`
3. Add premium storage functions to `storage.ts`
4. Add premium Zod schemas to `schemas.ts`
5. Add premium settings defaults to `constants.ts`
6. Full integration test: `premium-pipeline.test.ts`
7. Final build, verify 0 TS errors, ~239 tests passing
8. **Verify: Existing 129 tests still pass unchanged**

---

## 17. Risk Analysis

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Premium modules break existing free-tier | Low | **Critical** | Feature gate wraps all premium code; tests enforce 129 passing |
| Multi-face FaceLandmarker doubles WASM memory | Medium | Medium | Lazy init — only load when exam mode activated; shared WASM runtime |
| CPU exceeds 20% with all premium features | Low | Medium | Exam multi-face is the only expensive addition; budget analysis shows ~19% max |
| Chrome storage limit hit | Very Low | Low | Premium adds ~1.4 MB; limit is 10 MB; enforce per-category caps |
| Page Visibility API blocked by site | Very Low | Low | Graceful fallback — log "detection unavailable" |
| Break overlay conflicts with page CSS | Low | Low | Separate Shadow DOM host, different ID from existing overlay |
| Second FaceLandmarker init fails | Low | Medium | Catch error, disable multi-face detection, fall back to single-face |
| Large test suite slows CI | Low | Low | Tests are unit tests (~0.5ms each); ~239 tests still run in <10s |

---

## Summary

| Metric | Current | After Premium |
|---|---|---|
| Source files | 26 | ~45 (+19 new) |
| Test files | 9 | ~19 (+10 new) |
| Tests | 129 | ~239 (+110 new) |
| CPU at 12 FPS | ≤15% | ≤19% (exam on) / ≤16% (exam off) |
| Storage usage | ~500 KB | ~1.9 MB max |
| Bundle size | ~51 MB | ~51 MB (no new WASM/models) |
| Existing code changes | — | Orchestrator hooks only; all module internals frozen |

**Awaiting approval to begin Phase A.**
