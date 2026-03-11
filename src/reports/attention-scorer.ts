/**
 * Gaze AI 2.0 — Attention Scorer
 * Pure functions for calculating weighted productivity scores.
 */

// ─── Score Weights ───

const WEIGHTS = {
  focus: 0.40,
  distractionRate: 0.25,
  completion: 0.20,
  violations: 0.15,
} as const;

// ─── Scoring Functions ───

/**
 * Calculate a weighted productivity score (0-100).
 *
 * @param focusPercentage - % of time user was focused (0-100)
 * @param distractionRate - distractions per minute (lower is better)
 * @param completionRate - video completion % (0-100)
 * @param violationScore - integrity score from exam mode (0-100, optional)
 */
export function calculateProductivityScore(
  focusPercentage: number,
  distractionRate: number,
  completionRate: number,
  violationScore?: number,
): number {
  // Normalize focus: already 0-100
  const focusComponent = Math.min(100, Math.max(0, focusPercentage));

  // Normalize distraction rate: 0 = perfect, >5/min = 0 score
  const maxRate = 5;
  const distractionComponent = Math.max(0, 100 * (1 - Math.min(distractionRate, maxRate) / maxRate));

  // Normalize completion: already 0-100
  const completionComponent = Math.min(100, Math.max(0, completionRate));

  if (violationScore !== undefined) {
    const violationComponent = Math.min(100, Math.max(0, violationScore));
    const raw = focusComponent * WEIGHTS.focus +
      distractionComponent * WEIGHTS.distractionRate +
      completionComponent * WEIGHTS.completion +
      violationComponent * WEIGHTS.violations;
    return Math.min(100, Math.max(0, Math.round(raw)));
  }

  // Without violations, redistribute weight
  const totalWeight = WEIGHTS.focus + WEIGHTS.distractionRate + WEIGHTS.completion;
  const raw = (focusComponent * WEIGHTS.focus +
     distractionComponent * WEIGHTS.distractionRate +
     completionComponent * WEIGHTS.completion) / totalWeight * 100 / 100;
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/**
 * Generate text recommendations based on session metrics.
 */
export function generateRecommendations(
  focusPercentage: number,
  distractionRate: number,
  completionRate: number,
  topDistraction?: string,
): string[] {
  const recommendations: string[] = [];

  if (focusPercentage < 50) {
    recommendations.push("Your focus was below 50%. Try finding a quieter environment or using full-screen mode.");
  } else if (focusPercentage < 75) {
    recommendations.push("Good focus, but there's room for improvement. Consider shorter study sessions.");
  } else {
    recommendations.push("Excellent focus! Keep up the great work.");
  }

  if (distractionRate > 3) {
    recommendations.push("You're getting distracted frequently. Try the Pomodoro technique (25 min focus, 5 min break).");
  }

  if (completionRate < 50) {
    recommendations.push("Try to complete more of the video. Break long videos into shorter segments.");
  }

  if (topDistraction === "phone_usage") {
    recommendations.push("Phone usage detected. Put your phone in another room or enable Do Not Disturb.");
  }

  if (topDistraction === "fatigue" || topDistraction === "drowsiness") {
    recommendations.push("Fatigue detected. Take regular breaks and ensure you're well-rested before studying.");
  }

  return recommendations;
}
