/**
 * Gaze AI 2.0 — Timeline Builder
 * Pure function to merge events from all modules into a unified timeline.
 */

import type { TimelineEntry } from "./report-types";
import type { PremiumDistractionEvent } from "@/distraction/distraction-types";
import type { ViolationEvent } from "@/exam/exam-types";
import type { BreakEvent } from "@/health/health-types";

/**
 * Build a merged, sorted timeline from all event sources.
 */
export function buildTimeline(
  distractions?: readonly PremiumDistractionEvent[],
  violations?: readonly ViolationEvent[],
  breaks?: readonly BreakEvent[],
): TimelineEntry[] {
  const entries: TimelineEntry[] = [];

  // Distraction events
  if (distractions) {
    for (const d of distractions) {
      let type: TimelineEntry["type"] = "distracted";
      if (d.category === "absence") type = "absent";

      entries.push({
        timestamp: d.timestamp,
        endTime: d.timestamp + d.duration,
        type,
        details: `${d.category}: ${d.details}`,
      });
    }
  }

  // Violations
  if (violations) {
    for (const v of violations) {
      entries.push({
        timestamp: v.timestamp,
        endTime: v.timestamp + v.duration,
        type: "violation",
        details: `${v.type}: ${v.details}`,
      });
    }
  }

  // Breaks
  if (breaks) {
    for (const b of breaks) {
      entries.push({
        timestamp: b.timestamp,
        endTime: b.timestamp + b.duration,
        type: "break",
        details: `Eye break (${b.type})`,
      });
    }
  }

  // Sort by timestamp
  entries.sort((a, b) => a.timestamp - b.timestamp);

  return entries;
}

/**
 * Fill gaps between events with "focused" entries.
 */
export function fillFocusedGaps(
  timeline: readonly TimelineEntry[],
  sessionStart: number,
  sessionEnd: number,
): TimelineEntry[] {
  if (timeline.length === 0) {
    return [{
      timestamp: sessionStart,
      endTime: sessionEnd,
      type: "focused",
      details: "Continuous focus",
    }];
  }

  const filled: TimelineEntry[] = [];
  let lastEnd = sessionStart;

  for (const entry of timeline) {
    if (entry.timestamp > lastEnd) {
      filled.push({
        timestamp: lastEnd,
        endTime: entry.timestamp,
        type: "focused",
        details: "Focused",
      });
    }
    filled.push(entry);
    lastEnd = Math.max(lastEnd, entry.endTime);
  }

  // Fill trailing gap
  if (lastEnd < sessionEnd) {
    filled.push({
      timestamp: lastEnd,
      endTime: sessionEnd,
      type: "focused",
      details: "Focused",
    });
  }

  return filled;
}
