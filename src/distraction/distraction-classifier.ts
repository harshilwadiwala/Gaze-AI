/**
 * Gaze AI 2.0 — Distraction Classifier
 * Classifies GazeData into distraction categories using behavior analysis.
 * Consumes GazeData from the existing pipeline — never modifies it.
 */

import type { GazeData, AttentionResult } from "@/shared/types";
import { AttentionState } from "@/shared/types";
import { createBehaviorAnalyzer } from "./behavior-analyzer";
import type { BehaviorAnalyzerHandle } from "./behavior-analyzer";
import type {
  DistractionCategory,
  PremiumDistractionEvent,
  DistractionSummary,
  DistractionSettings,
} from "./distraction-types";
import { DEFAULT_DISTRACTION_SETTINGS } from "./distraction-types";

// ─── Thresholds ───

export const DISTRACTION_THRESHOLDS = {
  MICRO_MAX_DURATION: 3000,
  MAJOR_MAX_DURATION: 10000,
  PHONE_PITCH_THRESHOLD: -30,
  PHONE_MIN_DURATION: 2000,
  SIDE_GLANCE_YAW_THRESHOLD: 15,
  SIDE_GLANCE_COUNT: 3,
  SIDE_GLANCE_WINDOW: 10000,
  FATIGUE_OPENNESS_THRESHOLD: 0.15,
  FATIGUE_MIN_DURATION: 3000,
  DROWSINESS_OPENNESS_THRESHOLD: 0.15,
  DROWSINESS_CLOSURE_COUNT: 4,
  DROWSINESS_WINDOW: 15000,
} as const;

// ─── Handle Interface ───

export interface DistractionClassifierHandle {
  /** Process a frame + attention result. Returns a distraction event if detected, or null. */
  process(gazeData: GazeData, attentionResult: AttentionResult): PremiumDistractionEvent | null;
  /** Get all recorded distraction events. */
  getHistory(): PremiumDistractionEvent[];
  /** Get summary statistics. */
  getSummary(): DistractionSummary;
  /** Reset all state. */
  reset(): void;
}

// ─── Factory ───

export function createDistractionClassifier(
  settings: DistractionSettings = DEFAULT_DISTRACTION_SETTINGS,
  bufferSize: number = 60,
): DistractionClassifierHandle {
  const analyzer: BehaviorAnalyzerHandle = createBehaviorAnalyzer(bufferSize);
  const history: PremiumDistractionEvent[] = [];
  let startTime = Date.now();
  let eventCounter = 0;

  // Track ongoing distraction to avoid duplicate events
  let currentDistractionStart: number | null = null;
  let lastCategory: DistractionCategory | null = null;

  function generateId(): string {
    return `dist_${++eventCounter}_${Date.now()}`;
  }

  function classifyDistraction(
    gazeData: GazeData,
    attentionResult: AttentionResult,
  ): { category: DistractionCategory; confidence: number; details: string } | null {
    const now = gazeData.timestamp;

    // Priority 1: Phone usage (most specific)
    if (
      settings.phoneDetection &&
      analyzer.detectPhoneUsage(
        DISTRACTION_THRESHOLDS.PHONE_PITCH_THRESHOLD,
        DISTRACTION_THRESHOLDS.PHONE_MIN_DURATION,
      )
    ) {
      return {
        category: "phone_usage",
        confidence: 0.8,
        details: `Head pitch ${gazeData.headPose.pitch.toFixed(1)}° (threshold: ${DISTRACTION_THRESHOLDS.PHONE_PITCH_THRESHOLD}°)`,
      };
    }

    // Priority 2: Drowsiness (repeated eye closures)
    if (
      settings.drowsinessDetection &&
      analyzer.detectDrowsiness(
        DISTRACTION_THRESHOLDS.DROWSINESS_OPENNESS_THRESHOLD,
        DISTRACTION_THRESHOLDS.DROWSINESS_CLOSURE_COUNT,
        DISTRACTION_THRESHOLDS.DROWSINESS_WINDOW,
      )
    ) {
      return {
        category: "drowsiness",
        confidence: 0.75,
        details: "Repeated eye closure pattern detected",
      };
    }

    // Priority 3: Fatigue (sustained low openness)
    if (
      settings.fatigueDetection &&
      analyzer.detectFatigue(
        DISTRACTION_THRESHOLDS.FATIGUE_OPENNESS_THRESHOLD,
        DISTRACTION_THRESHOLDS.FATIGUE_MIN_DURATION,
      )
    ) {
      return {
        category: "fatigue",
        confidence: 0.7,
        details: "Sustained low eye openness detected",
      };
    }

    // Priority 4: Side glances
    if (
      settings.sideGlanceDetection &&
      analyzer.detectSideGlances(
        DISTRACTION_THRESHOLDS.SIDE_GLANCE_YAW_THRESHOLD,
        DISTRACTION_THRESHOLDS.SIDE_GLANCE_COUNT,
        DISTRACTION_THRESHOLDS.SIDE_GLANCE_WINDOW,
      )
    ) {
      return {
        category: "side_glance",
        confidence: 0.65,
        details: `Repeated yaw oscillations beyond ±${DISTRACTION_THRESHOLDS.SIDE_GLANCE_YAW_THRESHOLD}°`,
      };
    }

    // Priority 5: Duration-based classification from attention state
    if (attentionResult.state === AttentionState.ABSENT) {
      return {
        category: "absence",
        confidence: 0.9,
        details: "Face not detected",
      };
    }

    if (attentionResult.state === AttentionState.DISTRACTED) {
      const duration = attentionResult.distractionDuration;
      if (duration >= DISTRACTION_THRESHOLDS.MAJOR_MAX_DURATION) {
        return {
          category: "absence",
          confidence: 0.85,
          details: `Distracted for ${(duration / 1000).toFixed(1)}s`,
        };
      }
      if (duration >= DISTRACTION_THRESHOLDS.MICRO_MAX_DURATION) {
        return {
          category: "major_distraction",
          confidence: 0.8,
          details: `Extended distraction: ${(duration / 1000).toFixed(1)}s`,
        };
      }
      if (duration > 0) {
        return {
          category: "micro_distraction",
          confidence: 0.6,
          details: `Brief distraction: ${(duration / 1000).toFixed(1)}s`,
        };
      }
    }

    return null;
  }

  function createEmptyCategoryCount(): Record<DistractionCategory, number> {
    return {
      micro_distraction: 0,
      major_distraction: 0,
      absence: 0,
      phone_usage: 0,
      side_glance: 0,
      fatigue: 0,
      drowsiness: 0,
    };
  }

  return {
    process(gazeData: GazeData, attentionResult: AttentionResult): PremiumDistractionEvent | null {
      // Always feed the behavior analyzer
      analyzer.addFrame(gazeData);

      const classification = classifyDistraction(gazeData, attentionResult);

      // User refocused — close current distraction event
      if (attentionResult.state === AttentionState.FOCUSED) {
        if (currentDistractionStart !== null) {
          currentDistractionStart = null;
          lastCategory = null;
        }
        return null;
      }

      if (!classification) return null;

      // Same category ongoing — don't create duplicate event
      if (classification.category === lastCategory && currentDistractionStart !== null) {
        return null;
      }

      // New distraction event
      currentDistractionStart = gazeData.timestamp;
      lastCategory = classification.category;

      const event: PremiumDistractionEvent = {
        id: generateId(),
        category: classification.category,
        timestamp: gazeData.timestamp,
        duration: attentionResult.distractionDuration,
        confidence: classification.confidence,
        details: classification.details,
      };

      history.push(event);
      return event;
    },

    getHistory(): PremiumDistractionEvent[] {
      return [...history];
    },

    getSummary(): DistractionSummary {
      const byCategory = createEmptyCategoryCount();
      let totalDistractionTime = 0;

      for (const event of history) {
        byCategory[event.category]++;
        totalDistractionTime += event.duration;
      }

      const sessionDuration = Date.now() - startTime;
      const sessionMinutes = sessionDuration / 60000;

      // Find most frequent
      let mostFrequent: DistractionCategory | null = null;
      let maxCount = 0;
      for (const [cat, count] of Object.entries(byCategory)) {
        if (count > maxCount) {
          maxCount = count;
          mostFrequent = cat as DistractionCategory;
        }
      }

      return {
        totalEvents: history.length,
        byCategory,
        totalDistractionTime,
        averageDuration: history.length > 0 ? totalDistractionTime / history.length : 0,
        mostFrequent,
        sessionDuration,
        distractionRate: sessionMinutes > 0 ? history.length / sessionMinutes : 0,
      };
    },

    reset(): void {
      analyzer.reset();
      history.length = 0;
      eventCounter = 0;
      currentDistractionStart = null;
      lastCategory = null;
      startTime = Date.now();
    },
  };
}
