/**
 * Gaze AI 2.0 — Report Types
 * Type definitions for session reports and analytics.
 */

import type { SessionData } from "@/shared/types";
import type { PremiumDistractionEvent, DistractionCategory, DistractionSummary } from "@/distraction/distraction-types";
import type { ViolationEvent } from "@/exam/exam-types";
import type { BreakEvent } from "@/health/health-types";

// ─── Timeline ───

export type TimelineEntryType = "focused" | "distracted" | "absent" | "break" | "violation";

export interface TimelineEntry {
  readonly timestamp: number;
  readonly endTime: number;
  readonly type: TimelineEntryType;
  readonly details?: string;
}

// ─── Session Report ───

export interface SessionReport {
  readonly session: SessionData;
  readonly focusPercentage: number;
  readonly distractionPercentage: number;
  readonly productivityScore: number;
  readonly timeline: TimelineEntry[];
  readonly distractionBreakdown: Readonly<Record<DistractionCategory, number>>;
  readonly violationCount: number;
  readonly integrityScore: number | null;    // null if exam mode was not active
  readonly healthCompliance: number | null;   // null if health mode was not active
  readonly recommendations: string[];
  readonly generatedAt: number;
}

// ─── Report Input (collected from all premium modules) ───

export interface ReportInput {
  readonly session: SessionData;
  readonly distractionHistory?: PremiumDistractionEvent[];
  readonly distractionSummary?: DistractionSummary;
  readonly violations?: ViolationEvent[];
  readonly healthEvents?: BreakEvent[];
  readonly integrityScore?: number;
  readonly healthComplianceScore?: number;
}
