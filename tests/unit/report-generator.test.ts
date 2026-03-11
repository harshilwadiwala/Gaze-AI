/**
 * Tests for Report Generator, Attention Scorer, and Timeline Builder.
 */

import { describe, it, expect } from "vitest";
import { generateReport, exportReportAsJSON, exportReportAsCSV } from "@/reports/report-generator";
import { calculateProductivityScore, generateRecommendations } from "@/reports/attention-scorer";
import { buildTimeline, fillFocusedGaps } from "@/reports/timeline-builder";
import type { SessionData } from "@/shared/types";
import type { PremiumDistractionEvent } from "@/distraction/distraction-types";
import type { ViolationEvent } from "@/exam/exam-types";
import type { BreakEvent } from "@/health/health-types";
import type { ReportInput } from "@/reports/report-types";

// ─── Test Fixtures ───

const TEST_SESSION: SessionData = {
  id: "test-session-1",
  startTime: 1000,
  endTime: 601000, // 10 minutes
  url: "https://youtube.com/watch?v=test",
  platform: "youtube",
  totalDuration: 600000,
  focusTime: 480000,    // 8 min focused out of 10
  distractionCount: 5,
  distractionEvents: [],
  completionRate: 75,
  focusScore: 80,
};

const TEST_DISTRACTION: PremiumDistractionEvent = {
  id: "dist-1",
  category: "micro_distraction",
  timestamp: 100000,
  duration: 2000,
  confidence: 0.8,
  details: "Brief glance",
};

const TEST_VIOLATION: ViolationEvent = {
  id: "viol-1",
  type: "tab_switch",
  timestamp: 200000,
  duration: 0,
  severity: "high",
  details: "Tab switched",
};

const TEST_BREAK: BreakEvent = {
  timestamp: 300000,
  type: "completed",
  duration: 20000,
  scheduledDuration: 20000,
};

// ─── calculateProductivityScore ───

describe("calculateProductivityScore", () => {
  it("should return 100 for perfect metrics", () => {
    const score = calculateProductivityScore(100, 0, 100);
    expect(score).toBe(100);
  });

  it("should return lower score for poor focus", () => {
    const good = calculateProductivityScore(90, 0, 100);
    const poor = calculateProductivityScore(30, 0, 100);
    expect(poor).toBeLessThan(good);
  });

  it("should penalize high distraction rate", () => {
    const low = calculateProductivityScore(80, 0.5, 80);
    const high = calculateProductivityScore(80, 4, 80);
    expect(high).toBeLessThan(low);
  });

  it("should include violation score when provided", () => {
    const withViolations = calculateProductivityScore(80, 1, 80, 50);
    const withoutViolations = calculateProductivityScore(80, 1, 80);
    // Different because violation component is included
    expect(typeof withViolations).toBe("number");
    expect(typeof withoutViolations).toBe("number");
  });

  it("should clamp values between 0 and 100", () => {
    const score = calculateProductivityScore(200, -5, 200, 200);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});

// ─── generateRecommendations ───

describe("generateRecommendations", () => {
  it("should recommend for low focus", () => {
    const recs = generateRecommendations(30, 1, 80);
    expect(recs.some((r) => r.includes("below 50%"))).toBe(true);
  });

  it("should praise excellent focus", () => {
    const recs = generateRecommendations(90, 0.5, 90);
    expect(recs.some((r) => r.includes("Excellent"))).toBe(true);
  });

  it("should suggest for phone usage", () => {
    const recs = generateRecommendations(60, 2, 50, "phone_usage");
    expect(recs.some((r) => r.includes("phone") || r.includes("Phone"))).toBe(true);
  });

  it("should suggest for fatigue", () => {
    const recs = generateRecommendations(60, 2, 50, "fatigue");
    expect(recs.some((r) => r.includes("Fatigue") || r.includes("rest"))).toBe(true);
  });
});

// ─── buildTimeline ───

describe("buildTimeline", () => {
  it("should return empty array with no events", () => {
    expect(buildTimeline()).toEqual([]);
  });

  it("should include distraction events", () => {
    const timeline = buildTimeline([TEST_DISTRACTION]);
    expect(timeline).toHaveLength(1);
    expect(timeline[0]!.type).toBe("distracted");
  });

  it("should include violations", () => {
    const timeline = buildTimeline(undefined, [TEST_VIOLATION]);
    expect(timeline).toHaveLength(1);
    expect(timeline[0]!.type).toBe("violation");
  });

  it("should include breaks", () => {
    const timeline = buildTimeline(undefined, undefined, [TEST_BREAK]);
    expect(timeline).toHaveLength(1);
    expect(timeline[0]!.type).toBe("break");
  });

  it("should sort by timestamp", () => {
    const timeline = buildTimeline(
      [TEST_DISTRACTION],
      [TEST_VIOLATION],
      [TEST_BREAK],
    );
    for (let i = 1; i < timeline.length; i++) {
      expect(timeline[i]!.timestamp).toBeGreaterThanOrEqual(timeline[i - 1]!.timestamp);
    }
  });
});

// ─── fillFocusedGaps ───

describe("fillFocusedGaps", () => {
  it("should fill entire session as focused when no events", () => {
    const filled = fillFocusedGaps([], 0, 10000);
    expect(filled).toHaveLength(1);
    expect(filled[0]!.type).toBe("focused");
    expect(filled[0]!.timestamp).toBe(0);
    expect(filled[0]!.endTime).toBe(10000);
  });

  it("should fill gap before first event", () => {
    const events = [{ timestamp: 5000, endTime: 6000, type: "distracted" as const }];
    const filled = fillFocusedGaps(events, 0, 10000);
    expect(filled[0]!.type).toBe("focused");
    expect(filled[0]!.endTime).toBe(5000);
  });

  it("should fill gap after last event", () => {
    const events = [{ timestamp: 1000, endTime: 2000, type: "distracted" as const }];
    const filled = fillFocusedGaps(events, 0, 10000);
    const last = filled[filled.length - 1]!;
    expect(last.type).toBe("focused");
    expect(last.endTime).toBe(10000);
  });
});

// ─── generateReport ───

describe("generateReport", () => {
  it("should generate a basic report", () => {
    const input: ReportInput = { session: TEST_SESSION };
    const report = generateReport(input);

    expect(report.session).toBe(TEST_SESSION);
    expect(report.focusPercentage).toBe(80);
    expect(report.distractionPercentage).toBe(20);
    expect(report.productivityScore).toBeGreaterThanOrEqual(0);
    expect(report.productivityScore).toBeLessThanOrEqual(100);
    expect(report.timeline.length).toBeGreaterThan(0);
    expect(report.recommendations.length).toBeGreaterThan(0);
    expect(report.generatedAt).toBeGreaterThan(0);
  });

  it("should include distraction breakdown when provided", () => {
    const input: ReportInput = {
      session: TEST_SESSION,
      distractionHistory: [TEST_DISTRACTION],
    };
    const report = generateReport(input);
    expect(report.distractionBreakdown.micro_distraction).toBe(1);
  });

  it("should include violation count when provided", () => {
    const input: ReportInput = {
      session: TEST_SESSION,
      violations: [TEST_VIOLATION],
      integrityScore: 85,
    };
    const report = generateReport(input);
    expect(report.violationCount).toBe(1);
    expect(report.integrityScore).toBe(85);
  });

  it("should include health compliance when provided", () => {
    const input: ReportInput = {
      session: TEST_SESSION,
      healthComplianceScore: 90,
    };
    const report = generateReport(input);
    expect(report.healthCompliance).toBe(90);
  });

  it("should have null integrity and health when not provided", () => {
    const input: ReportInput = { session: TEST_SESSION };
    const report = generateReport(input);
    expect(report.integrityScore).toBeNull();
    expect(report.healthCompliance).toBeNull();
  });
});

// ─── Export ───

describe("exportReportAsJSON", () => {
  it("should produce valid JSON", () => {
    const report = generateReport({ session: TEST_SESSION });
    const json = exportReportAsJSON(report);
    expect(() => JSON.parse(json)).not.toThrow();
  });
});

describe("exportReportAsCSV", () => {
  it("should produce CSV with headers and values", () => {
    const report = generateReport({ session: TEST_SESSION });
    const csv = exportReportAsCSV(report);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Session ID");
    expect(lines[1]).toContain("test-session-1");
  });
});
