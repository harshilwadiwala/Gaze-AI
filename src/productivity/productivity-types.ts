/**
 * Gaze AI 2.0 — Productivity Types
 * Type definitions for productivity enforcement.
 */

// ─── Event Types ───

export type ProductivityEventType =
  | "tab_hidden_pause"      // Paused because tab lost visibility
  | "window_blur_pause"     // Paused because window lost focus
  | "seek_blocked"          // Prevented skip-ahead
  | "auto_resumed"          // Resumed when focus returned
  | "forced_focus_active";  // Forced focus mode engaged

export interface ProductivityEvent {
  readonly type: ProductivityEventType;
  readonly timestamp: number;
  readonly duration: number;
  readonly details: string;
}

// ─── Stats ───

export interface ProductivityStats {
  readonly totalPauses: number;
  readonly tabSwitchPauses: number;
  readonly windowBlurPauses: number;
  readonly seekBlocks: number;
  readonly autoResumes: number;
  readonly totalPauseTime: number;
  readonly enforcementRate: number; // 0-100, percentage of time enforcement was active
}

// ─── Settings ───

export interface ProductivitySettings {
  readonly pauseOnTabSwitch: boolean;
  readonly pauseOnWindowBlur: boolean;
  readonly preventSkipping: boolean;
  readonly forcedFocusMode: boolean;
  readonly autoResumeOnReturn: boolean;
}

export const DEFAULT_PRODUCTIVITY_SETTINGS: ProductivitySettings = {
  pauseOnTabSwitch: true,
  pauseOnWindowBlur: false,
  preventSkipping: false,
  forcedFocusMode: false,
  autoResumeOnReturn: true,
} as const;
