/**
 * Gaze AI 2.0 — Behavior Analyzer
 * Temporal pattern analysis using a circular buffer of recent frames.
 * All detection functions are pure (operate on buffer snapshot).
 */

import type { GazeData } from "@/shared/types";
import type { BehaviorFrame } from "./distraction-types";

// ─── Handle Interface ───

export interface BehaviorAnalyzerHandle {
  /** Add a frame to the circular buffer. */
  addFrame(gazeData: GazeData): void;
  /** Detect sustained downward head pitch (phone usage). */
  detectPhoneUsage(pitchThreshold: number, minDurationMs: number): boolean;
  /** Detect repeated side-to-side yaw oscillations. */
  detectSideGlances(yawThreshold: number, minCount: number, windowMs: number): boolean;
  /** Detect low eye openness (fatigue). */
  detectFatigue(opennessThreshold: number, minDurationMs: number): boolean;
  /** Detect repeated eye closures (drowsiness). */
  detectDrowsiness(opennessThreshold: number, closureCountThreshold: number, windowMs: number): boolean;
  /** Get the current buffer snapshot (for testing). */
  getBuffer(): readonly BehaviorFrame[];
  /** Get buffer size. */
  getSize(): number;
  /** Clear all frames. */
  reset(): void;
}

// ─── Factory ───

export function createBehaviorAnalyzer(maxSize: number = 60): BehaviorAnalyzerHandle {
  const buffer: BehaviorFrame[] = [];
  let writeIndex = 0;
  let filled = false;

  function getFrames(): BehaviorFrame[] {
    if (!filled) return buffer.slice(0, writeIndex);
    // Return in chronological order
    return [...buffer.slice(writeIndex), ...buffer.slice(0, writeIndex)];
  }

  function getFramesInWindow(windowMs: number): BehaviorFrame[] {
    const frames = getFrames();
    if (frames.length === 0) return [];
    const cutoff = frames[frames.length - 1]!.timestamp - windowMs;
    return frames.filter((f) => f.timestamp >= cutoff);
  }

  return {
    addFrame(gazeData: GazeData): void {
      const frame: BehaviorFrame = {
        timestamp: gazeData.timestamp,
        yaw: gazeData.headPose.yaw,
        pitch: gazeData.headPose.pitch,
        leftOpenness: gazeData.eyeDirection.leftEye.openness,
        rightOpenness: gazeData.eyeDirection.rightEye.openness,
        faceDetected: gazeData.faceDetected,
        confidence: gazeData.confidence,
      };

      if (buffer.length < maxSize) {
        buffer.push(frame);
      } else {
        buffer[writeIndex] = frame;
      }
      writeIndex = (writeIndex + 1) % maxSize;
      if (writeIndex === 0 && buffer.length >= maxSize) filled = true;
    },

    detectPhoneUsage(pitchThreshold: number, minDurationMs: number): boolean {
      const frames = getFrames();
      if (frames.length < 2) return false;

      // Find the longest consecutive run of frames with pitch below threshold
      let runStart = -1;
      let maxDuration = 0;

      for (let i = 0; i < frames.length; i++) {
        const f = frames[i]!;
        if (f.faceDetected && f.pitch < pitchThreshold) {
          if (runStart === -1) runStart = i;
        } else {
          if (runStart !== -1) {
            const duration = frames[i - 1]!.timestamp - frames[runStart]!.timestamp;
            maxDuration = Math.max(maxDuration, duration);
            runStart = -1;
          }
        }
      }

      // Check trailing run
      if (runStart !== -1) {
        const duration = frames[frames.length - 1]!.timestamp - frames[runStart]!.timestamp;
        maxDuration = Math.max(maxDuration, duration);
      }

      return maxDuration >= minDurationMs;
    },

    detectSideGlances(yawThreshold: number, minCount: number, windowMs: number): boolean {
      const frames = getFramesInWindow(windowMs);
      if (frames.length < 3) return false;

      // Count direction changes (oscillations) beyond threshold
      let oscillations = 0;
      let lastDirection: "left" | "right" | "center" = "center";

      for (const frame of frames) {
        if (!frame.faceDetected) continue;

        let direction: "left" | "right" | "center" = "center";
        if (frame.yaw > yawThreshold) direction = "right";
        else if (frame.yaw < -yawThreshold) direction = "left";

        if (direction !== "center" && direction !== lastDirection && lastDirection !== "center") {
          oscillations++;
        }

        if (direction !== "center") lastDirection = direction;
      }

      return oscillations >= minCount;
    },

    detectFatigue(opennessThreshold: number, minDurationMs: number): boolean {
      const frames = getFrames();
      if (frames.length < 2) return false;

      let runStart = -1;
      let maxDuration = 0;

      for (let i = 0; i < frames.length; i++) {
        const f = frames[i]!;
        const avgOpenness = (f.leftOpenness + f.rightOpenness) / 2;

        if (f.faceDetected && avgOpenness < opennessThreshold) {
          if (runStart === -1) runStart = i;
        } else {
          if (runStart !== -1) {
            const duration = frames[i - 1]!.timestamp - frames[runStart]!.timestamp;
            maxDuration = Math.max(maxDuration, duration);
            runStart = -1;
          }
        }
      }

      if (runStart !== -1) {
        const duration = frames[frames.length - 1]!.timestamp - frames[runStart]!.timestamp;
        maxDuration = Math.max(maxDuration, duration);
      }

      return maxDuration >= minDurationMs;
    },

    detectDrowsiness(opennessThreshold: number, closureCountThreshold: number, windowMs: number): boolean {
      const frames = getFramesInWindow(windowMs);
      if (frames.length < 3) return false;

      // Count distinct eye closure events (transitions from open → closed)
      let closures = 0;
      let wasClosed = false;

      for (const frame of frames) {
        if (!frame.faceDetected) continue;
        const avgOpenness = (frame.leftOpenness + frame.rightOpenness) / 2;
        const isClosed = avgOpenness < opennessThreshold;

        if (isClosed && !wasClosed) {
          closures++;
        }
        wasClosed = isClosed;
      }

      return closures >= closureCountThreshold;
    },

    getBuffer(): readonly BehaviorFrame[] {
      return getFrames();
    },

    getSize(): number {
      return filled ? maxSize : writeIndex;
    },

    reset(): void {
      buffer.length = 0;
      writeIndex = 0;
      filled = false;
    },
  };
}
