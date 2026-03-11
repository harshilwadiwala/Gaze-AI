/**
 * Gaze AI 2.0 — Exam Scorer
 * Pure functions for scoring exam session integrity.
 */

import type { ViolationEvent, ViolationType } from "./exam-types";

// ─── Severity Weights ───

const VIOLATION_WEIGHTS: Record<ViolationType, number> = {
  face_absent: 15,
  looking_away: 10,
  multiple_faces: 20,
  tab_switch: 25,
  extended_distraction: 12,
  suspicious_movement: 8,
} as const;

// ─── Scoring Functions ───

/**
 * Calculate total penalty points for a set of violations.
 * Each violation contributes: weight * (1 + duration_seconds * 0.1)
 */
export function calculatePenaltyPoints(violations: readonly ViolationEvent[]): number {
  let total = 0;
  for (const v of violations) {
    const weight = VIOLATION_WEIGHTS[v.type];
    const durationFactor = 1 + (v.duration / 1000) * 0.1;
    total += weight * durationFactor;
  }
  return total;
}

/**
 * Calculate integrity score (0-100).
 * 100 = perfect (no violations), 0 = completely compromised.
 *
 * Uses absolute penalty scaling — once you lose points, they DON'T come back
 * just because more time passes while focused. This prevents the misleading
 * "score drifting up" artifact.
 */
export function calculateIntegrityScore(
  violations: readonly ViolationEvent[],
  sessionDurationMs: number,
): number {
  if (violations.length === 0) return 100;
  if (sessionDurationMs <= 0) return 100;

  const penalty = calculatePenaltyPoints(violations);

  // Absolute cap: 150 penalty points = score of 0.
  // Each look-away = ~10 pts, so ~15 violations to reach 0.
  // Each look-away = ~3.3% drop — clearly visible in the UI.
  const maxPenalty = 150;
  const score = Math.max(0, Math.round(100 * (1 - penalty / maxPenalty)));
  return Math.min(100, score);
}

/**
 * Count violations by type.
 */
export function countByType(
  violations: readonly ViolationEvent[],
): Record<ViolationType, number> {
  const counts: Record<ViolationType, number> = {
    face_absent: 0,
    looking_away: 0,
    multiple_faces: 0,
    tab_switch: 0,
    extended_distraction: 0,
    suspicious_movement: 0,
  };

  for (const v of violations) {
    counts[v.type]++;
  }
  return counts;
}

/**
 * Calculate total violation time in ms.
 */
export function totalViolationTime(violations: readonly ViolationEvent[]): number {
  return violations.reduce((sum, v) => sum + v.duration, 0);
}

/**
 * Get the most severe violation type in a set.
 */
export function mostSevereType(violations: readonly ViolationEvent[]): ViolationType | null {
  if (violations.length === 0) return null;

  let maxWeight = 0;
  let maxType: ViolationType | null = null;

  for (const v of violations) {
    if (VIOLATION_WEIGHTS[v.type] > maxWeight) {
      maxWeight = VIOLATION_WEIGHTS[v.type];
      maxType = v.type;
    }
  }

  return maxType;
}
