/**
 * Tests for shared utility functions.
 */

import { describe, it, expect, vi } from "vitest";
import { average, clamp, generateId, formatDuration, debounce } from "@/shared/utils";

describe("average", () => {
  it("should return 0 for empty array", () => {
    expect(average([])).toBe(0);
  });

  it("should return the value for single-element array", () => {
    expect(average([42])).toBe(42);
  });

  it("should compute arithmetic mean", () => {
    expect(average([10, 20, 30])).toBe(20);
  });

  it("should handle negative numbers", () => {
    expect(average([-10, 10])).toBe(0);
  });

  it("should handle decimals", () => {
    expect(average([0.1, 0.2, 0.3])).toBeCloseTo(0.2);
  });
});

describe("clamp", () => {
  it("should return value when within range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it("should clamp to min", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
  });

  it("should clamp to max", () => {
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it("should handle equal min and max", () => {
    expect(clamp(5, 3, 3)).toBe(3);
  });
});

describe("generateId", () => {
  it("should generate unique IDs", () => {
    const id1 = generateId();
    const id2 = generateId();
    expect(id1).not.toBe(id2);
  });

  it("should use custom prefix", () => {
    const id = generateId("test");
    expect(id).toMatch(/^test_\d+_\w+$/);
  });

  it("should use default prefix", () => {
    const id = generateId();
    expect(id).toMatch(/^id_\d+_\w+$/);
  });
});

describe("formatDuration", () => {
  it("should format seconds only", () => {
    expect(formatDuration(5000)).toBe("5s");
  });

  it("should format minutes and seconds", () => {
    expect(formatDuration(65000)).toBe("1m 5s");
  });

  it("should handle zero", () => {
    expect(formatDuration(0)).toBe("0s");
  });

  it("should handle large durations", () => {
    expect(formatDuration(3600000)).toBe("60m 0s");
  });
});

describe("debounce", () => {
  it("should delay function execution", async () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debouncedFn = debounce(fn, 100);

    debouncedFn();
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledOnce();

    vi.useRealTimers();
  });

  it("should reset timer on subsequent calls", async () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debouncedFn = debounce(fn, 100);

    debouncedFn();
    vi.advanceTimersByTime(50);
    debouncedFn(); // Reset timer
    vi.advanceTimersByTime(50);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledOnce();

    vi.useRealTimers();
  });
});
