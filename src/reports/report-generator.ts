/**
 * Gaze AI 2.0 — Report Generator
 * Orchestrates all report modules to produce a structured SessionReport.
 * Pure function — no side effects.
 */

import type { SessionReport, ReportInput } from "./report-types";
import type { DistractionCategory } from "@/distraction/distraction-types";
import { calculateProductivityScore, generateRecommendations } from "./attention-scorer";
import { buildTimeline, fillFocusedGaps } from "./timeline-builder";

/**
 * Generate a full session report from all available data.
 */
export function generateReport(input: ReportInput): SessionReport {
  const { session } = input;

  // Focus/distraction percentages
  const totalDuration = session.totalDuration || 1;
  const focusPercentage = Math.min(100, (session.focusTime / totalDuration) * 100);
  const distractionPercentage = Math.min(100, 100 - focusPercentage);

  // Distraction rate (per minute)
  const sessionMinutes = totalDuration / 60000;
  const distractionRate = sessionMinutes > 0 ? session.distractionCount / sessionMinutes : 0;

  // Distraction breakdown
  const distractionBreakdown = createEmptyBreakdown();
  if (input.distractionHistory) {
    for (const event of input.distractionHistory) {
      distractionBreakdown[event.category]++;
    }
  }

  // Top distraction
  let topDistraction: string | undefined;
  if (input.distractionSummary?.mostFrequent) {
    topDistraction = input.distractionSummary.mostFrequent;
  }

  // Productivity score
  const productivityScore = calculateProductivityScore(
    focusPercentage,
    distractionRate,
    session.completionRate,
    input.integrityScore,
  );

  // Timeline
  const rawTimeline = buildTimeline(
    input.distractionHistory,
    input.violations,
    input.healthEvents,
  );
  const timeline = fillFocusedGaps(
    rawTimeline,
    session.startTime,
    session.endTime ?? Date.now(),
  );

  // Recommendations
  const recommendations = generateRecommendations(
    focusPercentage,
    distractionRate,
    session.completionRate,
    topDistraction,
  );

  return {
    session,
    focusPercentage: Math.round(focusPercentage * 10) / 10,
    distractionPercentage: Math.round(distractionPercentage * 10) / 10,
    productivityScore,
    timeline,
    distractionBreakdown,
    violationCount: input.violations?.length ?? 0,
    integrityScore: input.integrityScore ?? null,
    healthCompliance: input.healthComplianceScore ?? null,
    recommendations,
    generatedAt: Date.now(),
  };
}

/**
 * Export report as JSON string.
 */
export function exportReportAsJSON(report: SessionReport): string {
  return JSON.stringify(report, null, 2);
}

/**
 * Export report as CSV string (summary row).
 */
export function exportReportAsCSV(report: SessionReport): string {
  const headers = [
    "Session ID",
    "Start Time",
    "Duration (min)",
    "Focus %",
    "Distraction %",
    "Productivity Score",
    "Violation Count",
    "Integrity Score",
    "Health Compliance",
    "Completion Rate",
  ];

  const values = [
    report.session.id,
    new Date(report.session.startTime).toISOString(),
    (report.session.totalDuration / 60000).toFixed(1),
    report.focusPercentage.toFixed(1),
    report.distractionPercentage.toFixed(1),
    String(report.productivityScore),
    String(report.violationCount),
    report.integrityScore !== null ? String(report.integrityScore) : "N/A",
    report.healthCompliance !== null ? String(report.healthCompliance) : "N/A",
    report.session.completionRate.toFixed(1),
  ];

  return headers.join(",") + "\n" + values.join(",");
}

// ─── Helpers ───

function createEmptyBreakdown(): Record<DistractionCategory, number> {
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
