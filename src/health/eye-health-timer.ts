/**
 * Gaze AI 2.0 — Eye Health Timer
 * Implements the 20-20-20 rule: Every 20 minutes, look 20 feet away for 20 seconds.
 * Pure timer logic — no DOM or Chrome APIs.
 */

import type { HealthStatus, BreakEvent, HealthSettings } from "./health-types";
import { DEFAULT_HEALTH_SETTINGS } from "./health-types";

// ─── Handle Interface ───

export interface EyeHealthTimerHandle {
  /** Start the timer. */
  start(now?: number): void;
  /** Called every detection loop frame. Advances timer. */
  tick(now?: number): void;
  /** Stop the timer. */
  stop(): void;
  /** Get current health status snapshot. */
  getStatus(): HealthStatus;
  /** Get all break events. */
  getBreakHistory(): readonly BreakEvent[];
  /** Get compliance score (0-100). */
  getComplianceScore(): number;
  /** User completed or acknowledged the break. */
  completeBreak(now?: number): void;
  /** User skipped the break. */
  skipBreak(now?: number): void;
  /** Check if timer is running. */
  isRunning(): boolean;
  /** Reset all state. */
  reset(): void;
}

// ─── Factory ───

export function createEyeHealthTimer(
  settings: HealthSettings = DEFAULT_HEALTH_SETTINGS,
): EyeHealthTimerHandle {
  let running = false;
  let watchStartTime = 0;
  let lastTickTime = 0;
  let continuousWatchTime = 0;
  let breakActive = false;
  let breakStartTime = 0;
  const breakHistory: BreakEvent[] = [];

  function getComplianceScore(): number {
    const total = breakHistory.length;
    if (total === 0) return 100; // No breaks due yet = perfect
    const completed = breakHistory.filter((b) => b.type === "completed" || b.type === "auto").length;
    return Math.round((completed / total) * 100);
  }

  function getStatus(now: number = Date.now()): HealthStatus {
    const breakTimeRemaining = breakActive
      ? Math.max(0, settings.breakDurationMs - (now - breakStartTime))
      : 0;

    return {
      continuousWatchTime,
      breakDue: continuousWatchTime >= settings.breakIntervalMs && !breakActive,
      breakActive,
      breakTimeRemaining,
      totalBreaks: breakHistory.length,
      breaksComplied: breakHistory.filter((b) => b.type === "completed" || b.type === "auto").length,
      breaksSkipped: breakHistory.filter((b) => b.type === "skipped").length,
      complianceScore: getComplianceScore(),
    };
  }

  return {
    start(now: number = Date.now()): void {
      if (running) return;
      running = true;
      watchStartTime = now;
      lastTickTime = now;
      continuousWatchTime = 0;
      breakActive = false;
    },

    tick(now: number = Date.now()): void {
      if (!running) return;

      if (breakActive) {
        // Check if break auto-completed
        const elapsed = now - breakStartTime;
        if (elapsed >= settings.breakDurationMs) {
          breakHistory.push({
            timestamp: breakStartTime,
            type: "auto",
            duration: elapsed,
            scheduledDuration: settings.breakDurationMs,
          });
          breakActive = false;
          continuousWatchTime = 0;
          watchStartTime = now;
        }
        lastTickTime = now;
        return;
      }

      // Accumulate watch time
      const delta = now - lastTickTime;
      continuousWatchTime += delta;
      lastTickTime = now;

      // Check if break is due
      if (continuousWatchTime >= settings.breakIntervalMs && !breakActive) {
        breakActive = true;
        breakStartTime = now;
      }
    },

    stop(): void {
      running = false;
    },

    getStatus(): HealthStatus {
      return getStatus();
    },

    getBreakHistory(): readonly BreakEvent[] {
      return [...breakHistory];
    },

    getComplianceScore(): number {
      return getComplianceScore();
    },

    completeBreak(now: number = Date.now()): void {
      if (!breakActive) return;
      breakHistory.push({
        timestamp: breakStartTime,
        type: "completed",
        duration: now - breakStartTime,
        scheduledDuration: settings.breakDurationMs,
      });
      breakActive = false;
      continuousWatchTime = 0;
      watchStartTime = now;
      lastTickTime = now;
    },

    skipBreak(now: number = Date.now()): void {
      if (!breakActive) return;
      breakHistory.push({
        timestamp: breakStartTime,
        type: "skipped",
        duration: now - breakStartTime,
        scheduledDuration: settings.breakDurationMs,
      });
      breakActive = false;
      continuousWatchTime = 0;
      watchStartTime = now;
      lastTickTime = now;
    },

    isRunning(): boolean {
      return running;
    },

    reset(): void {
      running = false;
      watchStartTime = 0;
      lastTickTime = 0;
      continuousWatchTime = 0;
      breakActive = false;
      breakStartTime = 0;
      breakHistory.length = 0;
    },
  };
}
