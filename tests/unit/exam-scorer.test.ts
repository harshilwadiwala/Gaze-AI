/**
 * Tests for Exam Scorer — pure scoring functions.
 */

import { describe, it, expect } from "vitest";
import {
  calculatePenaltyPoints,
  calculateIntegrityScore,
  countByType,
  totalViolationTime,
  mostSevereType,
} from "@/exam/exam-scorer";
import type { ViolationEvent } from "@/exam/exam-types";

function makeViolation(
  type: ViolationEvent["type"],
  duration: number = 0,
): ViolationEvent {
  return {
    id: `test_${Date.now()}`,
    type,
    timestamp: Date.now(),
    duration,
    severity: "medium",
    details: "test",
  };
}

describe("calculatePenaltyPoints", () => {
  it("should return 0 for no violations", () => {
    expect(calculatePenaltyPoints([])).toBe(0);
  });

  it("should calculate points for single violation", () => {
    const violations = [makeViolation("looking_away", 0)];
    // weight=10, durationFactor=1 → 10
    expect(calculatePenaltyPoints(violations)).toBe(10);
  });

  it("should increase points with duration", () => {
    const short = [makeViolation("looking_away", 1000)]; // 3 * (1 + 0.1) = 3.3
    const long = [makeViolation("looking_away", 5000)];  // 3 * (1 + 0.5) = 4.5
    expect(calculatePenaltyPoints(long)).toBeGreaterThan(calculatePenaltyPoints(short));
  });

  it("should weight tab_switch higher than looking_away", () => {
    const tabSwitch = [makeViolation("tab_switch", 0)];     // 20
    const lookAway = [makeViolation("looking_away", 0)];     // 3
    expect(calculatePenaltyPoints(tabSwitch)).toBeGreaterThan(calculatePenaltyPoints(lookAway));
  });

  it("should sum points for multiple violations", () => {
    const violations = [
      makeViolation("looking_away", 0),  // 10
      makeViolation("tab_switch", 0),     // 25
    ];
    expect(calculatePenaltyPoints(violations)).toBe(35);
  });
});

describe("calculateIntegrityScore", () => {
  it("should return 100 for no violations", () => {
    expect(calculateIntegrityScore([], 60000)).toBe(100);
  });

  it("should return 100 for zero duration", () => {
    expect(calculateIntegrityScore([], 0)).toBe(100);
  });

  it("should decrease with violations", () => {
    const violations = [
      makeViolation("tab_switch", 0),
      makeViolation("tab_switch", 0),
      makeViolation("tab_switch", 0),
    ];
    const score = calculateIntegrityScore(violations, 60000);
    expect(score).toBeLessThan(100);
    expect(score).toBeGreaterThanOrEqual(0);
  });

  it("should return lower score for more violations", () => {
    const few = [makeViolation("tab_switch", 0)];
    const many = Array.from({ length: 10 }, () => makeViolation("tab_switch", 0));

    expect(calculateIntegrityScore(many, 60000)).toBeLessThan(
      calculateIntegrityScore(few, 60000),
    );
  });

  it("should never go below 0", () => {
    const extreme = Array.from({ length: 100 }, () => makeViolation("tab_switch", 10000));
    expect(calculateIntegrityScore(extreme, 60000)).toBeGreaterThanOrEqual(0);
  });
});

describe("countByType", () => {
  it("should return zeros for no violations", () => {
    const counts = countByType([]);
    expect(counts.face_absent).toBe(0);
    expect(counts.tab_switch).toBe(0);
  });

  it("should count by type", () => {
    const violations = [
      makeViolation("tab_switch"),
      makeViolation("tab_switch"),
      makeViolation("looking_away"),
    ];
    const counts = countByType(violations);
    expect(counts.tab_switch).toBe(2);
    expect(counts.looking_away).toBe(1);
    expect(counts.face_absent).toBe(0);
  });
});

describe("totalViolationTime", () => {
  it("should return 0 for empty array", () => {
    expect(totalViolationTime([])).toBe(0);
  });

  it("should sum durations", () => {
    const violations = [
      makeViolation("face_absent", 3000),
      makeViolation("looking_away", 2000),
    ];
    expect(totalViolationTime(violations)).toBe(5000);
  });
});

describe("mostSevereType", () => {
  it("should return null for empty array", () => {
    expect(mostSevereType([])).toBeNull();
  });

  it("should return tab_switch as most severe", () => {
    const violations = [
      makeViolation("looking_away"),
      makeViolation("tab_switch"),
      makeViolation("face_absent"),
    ];
    expect(mostSevereType(violations)).toBe("tab_switch");
  });

  it("should return multiple_faces over face_absent", () => {
    const violations = [
      makeViolation("face_absent"),
      makeViolation("multiple_faces"),
    ];
    expect(mostSevereType(violations)).toBe("multiple_faces");
  });
});
