/**
 * Gaze AI 2.0 — Productivity Enforcer
 * Enforces video pause when user switches tabs, minimizes window, or skips ahead.
 * Uses standard browser APIs (Page Visibility, focus/blur, video seeking).
 * Does NOT modify existing video-controller — works alongside it.
 */

import type {
  ProductivityEvent,
  ProductivityStats,
  ProductivitySettings,
  ProductivityEventType,
} from "./productivity-types";
import { DEFAULT_PRODUCTIVITY_SETTINGS } from "./productivity-types";

// ─── Minimal video interface (matches what video-controller exposes) ───

export interface ProductivityVideoTarget {
  pause(): void;
  play(): void;
  isPlaying(): boolean;
  getCurrentTime(): number;
  setCurrentTime(time: number): void;
  getVideoElement(): HTMLVideoElement | null;
}

// ─── Handle Interface ───

export interface ProductivityEnforcerHandle {
  /** Start enforcement. Attaches event listeners. */
  start(video: ProductivityVideoTarget): void;
  /** Stop enforcement. Removes event listeners. */
  stop(): void;
  /** Check if currently enforcing. */
  isEnforcing(): boolean;
  /** Get all recorded events. */
  getEvents(): ProductivityEvent[];
  /** Get enforcement statistics. */
  getStats(): ProductivityStats;
  /** Reset all state. */
  reset(): void;
}

// ─── Factory ───

export function createProductivityEnforcer(
  settings: ProductivitySettings = DEFAULT_PRODUCTIVITY_SETTINGS,
): ProductivityEnforcerHandle {
  const events: ProductivityEvent[] = [];
  let enforcing = false;
  let video: ProductivityVideoTarget | null = null;
  let startTime = 0;
  let lastAllowedTime = 0;
  let pausedByEnforcer = false;
  let pauseStartTime = 0;
  let totalPauseTime = 0;

  // Event listener references for cleanup
  let visibilityHandler: (() => void) | null = null;
  let blurHandler: (() => void) | null = null;
  let focusHandler: (() => void) | null = null;
  let seekingHandler: (() => void) | null = null;
  let timeupdateHandler: (() => void) | null = null;

  function logEvent(type: ProductivityEventType, details: string): void {
    events.push({
      type,
      timestamp: Date.now(),
      duration: 0,
      details,
    });
  }

  function pauseVideo(type: ProductivityEventType, details: string): void {
    if (!video || !video.isPlaying()) return;
    video.pause();
    pausedByEnforcer = true;
    pauseStartTime = Date.now();
    logEvent(type, details);
  }

  function resumeVideo(): void {
    if (!video || !pausedByEnforcer) return;
    video.play();
    const duration = Date.now() - pauseStartTime;
    totalPauseTime += duration;
    pausedByEnforcer = false;
    logEvent("auto_resumed", `Resumed after ${(duration / 1000).toFixed(1)}s pause`);
  }

  function attachListeners(): void {
    if (!video) return;

    // Tab visibility
    if (settings.pauseOnTabSwitch) {
      visibilityHandler = () => {
        if (document.visibilityState === "hidden") {
          pauseVideo("tab_hidden_pause", "Tab lost visibility");
        } else if (document.visibilityState === "visible" && settings.autoResumeOnReturn) {
          resumeVideo();
        }
      };
      document.addEventListener("visibilitychange", visibilityHandler);
    }

    // Window focus/blur
    if (settings.pauseOnWindowBlur) {
      blurHandler = () => {
        pauseVideo("window_blur_pause", "Window lost focus");
      };
      focusHandler = () => {
        if (settings.autoResumeOnReturn) {
          resumeVideo();
        }
      };
      window.addEventListener("blur", blurHandler);
      window.addEventListener("focus", focusHandler);
    }

    // Seek prevention
    if (settings.preventSkipping) {
      const videoEl = video.getVideoElement();
      if (videoEl) {
        lastAllowedTime = videoEl.currentTime;

        timeupdateHandler = () => {
          if (videoEl) {
            lastAllowedTime = Math.max(lastAllowedTime, videoEl.currentTime);
          }
        };

        seekingHandler = () => {
          if (videoEl && videoEl.currentTime > lastAllowedTime + 2) {
            videoEl.currentTime = lastAllowedTime;
            logEvent("seek_blocked", `Blocked skip to ${videoEl.currentTime.toFixed(1)}s (max: ${lastAllowedTime.toFixed(1)}s)`);
          }
        };

        videoEl.addEventListener("timeupdate", timeupdateHandler);
        videoEl.addEventListener("seeking", seekingHandler);
      }
    }
  }

  function detachListeners(): void {
    if (visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
    }
    if (blurHandler) {
      window.removeEventListener("blur", blurHandler);
      blurHandler = null;
    }
    if (focusHandler) {
      window.removeEventListener("focus", focusHandler);
      focusHandler = null;
    }

    const videoEl = video?.getVideoElement();
    if (videoEl) {
      if (timeupdateHandler) {
        videoEl.removeEventListener("timeupdate", timeupdateHandler);
        timeupdateHandler = null;
      }
      if (seekingHandler) {
        videoEl.removeEventListener("seeking", seekingHandler);
        seekingHandler = null;
      }
    }
  }

  return {
    start(target: ProductivityVideoTarget): void {
      if (enforcing) return;
      video = target;
      enforcing = true;
      startTime = Date.now();
      attachListeners();
      logEvent("forced_focus_active", "Productivity enforcement started");
    },

    stop(): void {
      if (!enforcing) return;
      enforcing = false;
      detachListeners();
      if (pausedByEnforcer) {
        resumeVideo();
      }
      video = null;
    },

    isEnforcing(): boolean {
      return enforcing;
    },

    getEvents(): ProductivityEvent[] {
      return [...events];
    },

    getStats(): ProductivityStats {
      const tabSwitchPauses = events.filter((e) => e.type === "tab_hidden_pause").length;
      const windowBlurPauses = events.filter((e) => e.type === "window_blur_pause").length;
      const seekBlocks = events.filter((e) => e.type === "seek_blocked").length;
      const autoResumes = events.filter((e) => e.type === "auto_resumed").length;
      const totalPauses = tabSwitchPauses + windowBlurPauses;
      const sessionDuration = enforcing ? Date.now() - startTime : 0;
      const enforcementRate = sessionDuration > 0
        ? Math.round(((sessionDuration - totalPauseTime) / sessionDuration) * 100)
        : 100;

      return {
        totalPauses,
        tabSwitchPauses,
        windowBlurPauses,
        seekBlocks,
        autoResumes,
        totalPauseTime,
        enforcementRate,
      };
    },

    reset(): void {
      if (enforcing) {
        detachListeners();
      }
      events.length = 0;
      enforcing = false;
      video = null;
      startTime = 0;
      lastAllowedTime = 0;
      pausedByEnforcer = false;
      pauseStartTime = 0;
      totalPauseTime = 0;
    },
  };
}
