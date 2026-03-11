/**
 * Gaze AI 2.0 — Exam Monitor
 * Violation detection engine for exam/proctoring mode.
 * Consumes GazeData and AttentionResult — never modifies core pipeline.
 */

import type { GazeData, AttentionResult } from "@/shared/types";
import { AttentionState } from "@/shared/types";
import type {
  ViolationEvent,
  ViolationType,
  ViolationSeverity,
  ExamSessionResult,
  ExamSettings,
  StrictnessThresholds,
} from "./exam-types";
import { DEFAULT_EXAM_SETTINGS, STRICTNESS_PRESETS } from "./exam-types";
import { calculateIntegrityScore, totalViolationTime } from "./exam-scorer";

// ─── Handle Interface ───

export interface ExamMonitorHandle {
  /** Start monitoring with a session ID. */
  start(sessionId: string): void;
  /** Process a frame — called from detection loop. */
  process(gazeData: GazeData, result: AttentionResult): ViolationEvent | null;
  /** Stop monitoring and return final result. */
  stop(): ExamSessionResult;
  /** Get all violations so far. */
  getViolations(): ViolationEvent[];
  /** Get current integrity score. */
  getScore(): number;
  /** Check if monitoring is active. */
  isActive(): boolean;
  /** Reset all state. */
  reset(): void;
}

// ─── Factory ───

export function createExamMonitor(
  settings: ExamSettings = DEFAULT_EXAM_SETTINGS,
): ExamMonitorHandle {
  const thresholds: StrictnessThresholds = STRICTNESS_PRESETS[settings.strictness];
  const violations: ViolationEvent[] = [];
  let active = false;
  let sessionId = "";
  let startTime = 0;
  let eventCounter = 0;

  // Tracking state for ongoing violations
  let faceAbsentSince: number | null = null;
  let lookAwaySince: number | null = null;
  let lastFaceAbsentViolation: number = 0;
  let lastLookAwayViolation: number = 0;

  // Rapid movement detection
  let prevYaw = 0;
  let prevPitch = 0;
  const yawDeltas: number[] = [];

  // Tab visibility
  let visibilityHandler: (() => void) | null = null;

  function generateId(): string {
    return `exam_${++eventCounter}_${Date.now()}`;
  }

  function getSeverity(type: ViolationType): ViolationSeverity {
    switch (type) {
      case "tab_switch":
      case "multiple_faces":
        return "high";
      case "face_absent":
      case "suspicious_movement":
        return "medium";
      case "looking_away":
      case "extended_distraction":
        return "low";
    }
  }

  function logViolation(
    type: ViolationType,
    duration: number,
    details: string,
  ): ViolationEvent {
    const event: ViolationEvent = {
      id: generateId(),
      type,
      timestamp: Date.now(),
      duration,
      severity: getSeverity(type),
      details,
    };
    violations.push(event);
    return event;
  }

  function setupTabDetection(): void {
    if (!settings.tabSwitchDetection) return;

    visibilityHandler = () => {
      if (document.visibilityState === "hidden" && active) {
        logViolation("tab_switch", 0, "Tab switched away during exam");
      }
    };
    document.addEventListener("visibilitychange", visibilityHandler);
  }

  function teardownTabDetection(): void {
    if (visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
    }
  }

  return {
    start(id: string): void {
      if (active) return;
      active = true;
      sessionId = id;
      startTime = Date.now();
      eventCounter = 0;
      violations.length = 0;
      faceAbsentSince = null;
      lookAwaySince = null;
      lastFaceAbsentViolation = 0;
      lastLookAwayViolation = 0;
      prevYaw = 0;
      prevPitch = 0;
      yawDeltas.length = 0;
      setupTabDetection();
    },

    process(gazeData: GazeData, result: AttentionResult): ViolationEvent | null {
      if (!active) return null;
      const now = gazeData.timestamp;

      // Use raw (unsmoothed) head pose when available — reacts instantly
      // instead of waiting for the 5-frame smoothing buffer to catch up.
      const pose = gazeData.rawHeadPose ?? gazeData.headPose;

      // --- Face Absence Detection ---
      if (!gazeData.faceDetected) {
        if (faceAbsentSince === null) {
          faceAbsentSince = now;
        }
        const absentDuration = now - faceAbsentSince;
        if (absentDuration >= thresholds.faceAbsenceMs && now - lastFaceAbsentViolation > thresholds.faceAbsenceMs) {
          lastFaceAbsentViolation = now;
          return logViolation(
            "face_absent",
            absentDuration,
            `Face absent for ${(absentDuration / 1000).toFixed(1)}s`,
          );
        }
      } else {
        faceAbsentSince = null;
      }

      // --- Looking Away Detection (raw pose — immediate) ---
      // Uses raw head pose directly so there's no smoothing delay.
      // Violation fires after lookAwayMs of continuous raw deviation.
      if (
        gazeData.faceDetected &&
        (Math.abs(pose.yaw) > thresholds.yawThreshold ||
          Math.abs(pose.pitch) > thresholds.pitchThreshold)
      ) {
        if (lookAwaySince === null) {
          lookAwaySince = now;
        }
        const lookAwayDuration = now - lookAwaySince;
        // Fire violation after threshold ms, then every 1s of continuous looking away
        if (lookAwayDuration >= thresholds.lookAwayMs && now - lastLookAwayViolation >= 1000) {
          lastLookAwayViolation = now;
          return logViolation(
            "looking_away",
            lookAwayDuration,
            `Head turned: yaw=${pose.yaw.toFixed(1)}°, pitch=${pose.pitch.toFixed(1)}°`,
          );
        }
      } else {
        lookAwaySince = null;
      }

      // --- Suspicious Rapid Movement (raw pose) ---
      if (settings.suspiciousMovementDetection && gazeData.faceDetected) {
        const yawDelta = Math.abs(pose.yaw - prevYaw);
        yawDeltas.push(yawDelta);
        if (yawDeltas.length > thresholds.rapidTurnWindow) {
          yawDeltas.shift();
        }

        const avgDelta = yawDeltas.reduce((a, b) => a + b, 0) / yawDeltas.length;
        if (avgDelta > thresholds.rapidTurnThreshold && yawDeltas.length >= thresholds.rapidTurnWindow) {
          yawDeltas.length = 0;
          return logViolation(
            "suspicious_movement",
            0,
            `Rapid head movement: avg delta=${avgDelta.toFixed(1)}°/frame`,
          );
        }

        prevYaw = pose.yaw;
        prevPitch = pose.pitch;
      }

      // --- Extended Distraction (attention engine state — for long distractions) ---
      if (
        result.state === AttentionState.DISTRACTED &&
        lookAwaySince !== null &&
        (now - lookAwaySince) > thresholds.lookAwayMs * 3
      ) {
        const hasRecent = violations.some(
          (v) => v.type === "extended_distraction" && now - v.timestamp < thresholds.lookAwayMs * 3,
        );
        if (!hasRecent) {
          return logViolation(
            "extended_distraction",
            now - lookAwaySince,
            `Extended distraction: ${((now - lookAwaySince) / 1000).toFixed(1)}s`,
          );
        }
      }

      return null;
    },

    stop(): ExamSessionResult {
      active = false;
      teardownTabDetection();
      const endTime = Date.now();
      const duration = endTime - startTime;

      return {
        sessionId,
        startTime,
        endTime,
        totalDuration: duration,
        violations: [...violations],
        totalViolationTime: totalViolationTime(violations),
        integrityScore: calculateIntegrityScore(violations, duration),
      };
    },

    getViolations(): ViolationEvent[] {
      return [...violations];
    },

    getScore(): number {
      if (!active) return 100;
      return calculateIntegrityScore(violations, Date.now() - startTime);
    },

    isActive(): boolean {
      return active;
    },

    reset(): void {
      if (active) teardownTabDetection();
      active = false;
      sessionId = "";
      startTime = 0;
      violations.length = 0;
      faceAbsentSince = null;
      lookAwaySince = null;
      prevYaw = 0;
      prevPitch = 0;
      yawDeltas.length = 0;
    },
  };
}
