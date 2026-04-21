/**
 * Gaze AI 2.0 — Eye Health Engine (Distance Enforcement)
 * Uses face scale from the existing landmark pipeline.
 */

import type { GazeData } from "@/shared/types";
import type {
  EyeHealthStatus,
  EyeHealthUpdate,
  DistanceState,
  EyeHealthAlertLevel,
  EyeHealthColor,
} from "./health-types";

// ─── Tunable Defaults (Phase 1) ───

const CALIBRATION_WINDOW_MS = 5000; // 5–10s baseline capture
const MIN_CALIBRATION_SAMPLES = 8;
const SMOOTHING_WINDOW_MS = 800; // faster response

const WARNING_MS = 1500;
const STRONG_MS = 5000;
const ENFORCE_MS = 10000;
const POSTURE_WARNING_MS = 8000;
const POSTURE_STRONG_MS = 10000;

const EMA_ALPHA = 0.22;
const STABILITY_WINDOW = 30;
const STABILITY_THRESHOLD = 0.7;

const NEAR_ENTER_RATIO = 1.15; // faceScale / baseline
const NEAR_EXIT_RATIO = 1.08;
const FAR_ENTER_RATIO = 0.85;
const FAR_EXIT_RATIO = 0.9;
const POSTURE_ENTER = 0.6;
const POSTURE_EXIT = 0.4;

const CALIBRATION_MIN_SCALE = 0.05;
const CALIBRATION_MAX_SCALE = 0.12;
const CENTER_X_DELTA = 0.08;
const CENTER_Y_DELTA = 0.08;
const TILT_ROLL_DEG = 12;

interface Sample {
  t: number;
  value: number;
}

export interface EyeHealthEngineHandle {
  update(gazeData: GazeData, now?: number): EyeHealthUpdate;
  getStatus(): EyeHealthStatus;
  reset(): void;
}

export function createEyeHealthEngine(): EyeHealthEngineHandle {
  let calibrationStart: number | null = null;
  const calibrationSamples: Sample[] = [];
  let baselineScale: number | null = null;
  let baselineCenter: { x: number; y: number } | null = null;

  const smoothingSamples: Sample[] = [];
  let nearStart: number | null = null;
  let postureStart: number | null = null;
  let distanceEnforcementActive = false;
  let postureEnforcementActive = false;
  let emaScale: number | null = null;
  let emaPosture: number | null = null;
  let lastDistanceState: DistanceState = "unknown";
  let lastPostureState: EyeHealthStatus["postureState"] = "unknown";
  const postureBuffer: boolean[] = [];
  let lastLogAt = 0;
  let lastStatus = buildStatus({
    calibrated: false,
    distanceState: "unknown",
    postureState: "unknown",
    alertLevel: "none",
    healthColor: "gray",
    message: null,
    enforcementActive: false,
    cooldownRemainingMs: 0,
  });

  function addSample(samples: Sample[], value: number, now: number, windowMs: number): void {
    samples.push({ t: now, value });
    while (samples.length > 0 && samples[0]!.t < now - windowMs) {
      samples.shift();
    }
  }

  function average(samples: Sample[]): number {
    if (samples.length === 0) return 0;
    const total = samples.reduce((sum, sample) => sum + sample.value, 0);
    return total / samples.length;
  }

  function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  function buildStatus(partial: EyeHealthStatus): EyeHealthStatus {
    return { ...partial };
  }

  function isEnforcing(): boolean {
    return distanceEnforcementActive || postureEnforcementActive;
  }

  function updateEma(previous: number | null, value: number): number {
    if (previous === null) return value;
    return EMA_ALPHA * value + (1 - EMA_ALPHA) * previous;
  }

  function updateBuffer(buffer: boolean[], value: boolean): void {
    buffer.push(value);
    if (buffer.length > STABILITY_WINDOW) buffer.shift();
  }

  function isStableBad(buffer: boolean[]): boolean {
    if (buffer.length === 0) return false;
    const badCount = buffer.filter(Boolean).length;
    return badCount / buffer.length >= STABILITY_THRESHOLD;
  }

  function updateCalibration(
    now: number,
    faceScale: number,
    faceCenter: { x: number; y: number },
  ): EyeHealthStatus {
    if (calibrationStart === null) calibrationStart = now;
    addSample(calibrationSamples, faceScale, now, CALIBRATION_WINDOW_MS);

    const elapsed = now - calibrationStart;
    if (elapsed >= CALIBRATION_WINDOW_MS && calibrationSamples.length >= MIN_CALIBRATION_SAMPLES) {
      const filtered = calibrationSamples.filter(
        (sample) => sample.value >= CALIBRATION_MIN_SCALE && sample.value <= CALIBRATION_MAX_SCALE,
      );
      const source = filtered.length >= MIN_CALIBRATION_SAMPLES ? filtered : calibrationSamples;
      baselineScale = clamp(average(source), CALIBRATION_MIN_SCALE, CALIBRATION_MAX_SCALE);
      baselineCenter = { x: faceCenter.x, y: faceCenter.y };
      calibrationSamples.length = 0;
      calibrationStart = null;

      return buildStatus({
        calibrated: true,
        distanceState: "normal",
        postureState: "ok",
        alertLevel: "none",
        healthColor: "green",
        message: null,
        enforcementActive: isEnforcing(),
        cooldownRemainingMs: 0,
      });
    }

    return buildStatus({
      calibrated: false,
      distanceState: "unknown",
      postureState: "unknown",
      alertLevel: "calibrating",
      healthColor: "yellow",
      message: "Calibrating eye health…",
      enforcementActive: isEnforcing(),
      cooldownRemainingMs: 0,
    });
  }

  function isPostureBad(
    headRoll: number,
    faceCenter: { x: number; y: number },
  ): boolean {
    if (!baselineCenter) return false;
    const xDrift = Math.abs(faceCenter.x - baselineCenter.x);
    const yDrift = Math.abs(faceCenter.y - baselineCenter.y);
    const tilt = Math.abs(headRoll) > TILT_ROLL_DEG;
    return tilt || xDrift > CENTER_X_DELTA || yDrift > CENTER_Y_DELTA;
  }

  function updateDistance(
    now: number,
    faceScale: number,
    faceCenter: { x: number; y: number },
    headRoll: number,
  ): EyeHealthUpdate {
    addSample(smoothingSamples, faceScale, now, SMOOTHING_WINDOW_MS);
    const smoothedScale = average(smoothingSamples);

    if (!baselineScale) {
      const status = updateCalibration(now, smoothedScale, faceCenter);
      return { status, action: "none" };
    }

    emaScale = updateEma(emaScale, smoothedScale);
    const ratio = emaScale / baselineScale;

    let distanceState: DistanceState = lastDistanceState;
    if (distanceState === "near") {
      if (ratio < NEAR_EXIT_RATIO) distanceState = "normal";
    } else if (distanceState === "far") {
      if (ratio > FAR_EXIT_RATIO) distanceState = "normal";
    } else {
      if (ratio > NEAR_ENTER_RATIO) distanceState = "near";
      else if (ratio < FAR_ENTER_RATIO) distanceState = "far";
      else distanceState = "normal";
    }
    lastDistanceState = distanceState;

    if (distanceState !== "near" && ratio < NEAR_EXIT_RATIO) {
      nearStart = null;
    }

    const postureBad = isPostureBad(headRoll, faceCenter);
    emaPosture = updateEma(emaPosture, postureBad ? 1 : 0);

    let postureState: EyeHealthStatus["postureState"] = lastPostureState;
    if (postureState === "bad") {
      if (emaPosture < POSTURE_EXIT) postureState = "ok";
    } else {
      if (emaPosture > POSTURE_ENTER) postureState = "bad";
    }
    lastPostureState = postureState;

    updateBuffer(postureBuffer, postureState === "bad");

    let stablePostureBad = isStableBad(postureBuffer);

    if (distanceState === "normal" && postureState === "ok") {
      postureBuffer.length = 0;
      postureStart = null;
      stablePostureBad = false;
    }

    const cooldownRemainingMs = 0;

    let alertLevel: EyeHealthAlertLevel = "none";
    let healthColor: EyeHealthColor = "green";
    let message: string | null = null;
    let action: EyeHealthUpdate["action"] = "none";

    if (distanceState === "near") {
      postureStart = null;
      if (nearStart === null) nearStart = now;
      const duration = now - nearStart;

      if (duration >= ENFORCE_MS) {
        alertLevel = "enforce";
        healthColor = "red";
        message = "You're too close. Move back.";
      } else if (duration >= STRONG_MS) {
        alertLevel = "strong";
        healthColor = "red";
        message = "You're getting too close";
      } else if (duration >= WARNING_MS) {
        alertLevel = "warning";
        healthColor = "yellow";
        message = "Move a little back";
      }

      if (duration >= ENFORCE_MS && !distanceEnforcementActive) {
        distanceEnforcementActive = true;
        action = "pause";
      }
    } else {
      nearStart = null;
      if (distanceEnforcementActive) {
        distanceEnforcementActive = false;
        if (!postureEnforcementActive) {
          action = "resume";
        }
      }
    }

    if (ratio <= NEAR_EXIT_RATIO) {
      if (stablePostureBad) {
        if (postureStart === null) postureStart = now;
        const postureDuration = now - postureStart;

        if (postureDuration >= POSTURE_STRONG_MS) {
          alertLevel = "strong";
          healthColor = "red";
          message = "Bad posture — sit up straight";
          if (!postureEnforcementActive) {
            postureEnforcementActive = true;
            if (!distanceEnforcementActive) {
              action = "pause";
            }
          }
        } else if (postureDuration >= POSTURE_WARNING_MS) {
          alertLevel = "warning";
          healthColor = "yellow";
          message = "Bad posture — sit straighter";
        }
      } else {
        postureStart = null;
        if (postureEnforcementActive) {
          postureEnforcementActive = false;
          if (!distanceEnforcementActive) {
            action = "resume";
          }
        }
      }
    }

    if (now - lastLogAt >= 1000) {
      lastLogAt = now;
      const nearTime = nearStart ? now - nearStart : 0;
      console.log("[Gaze AI] EyeHealth", {
        ratio: Number(ratio.toFixed(3)),
        baseline: Number(baselineScale.toFixed(4)),
        nearTime,
        distanceState,
        postureState,
      });
    }

    const status = buildStatus({
      calibrated: true,
      distanceState,
      postureState,
      alertLevel,
      healthColor,
      message,
      enforcementActive: isEnforcing(),
      cooldownRemainingMs,
    });

    return { status, action };
  }

  return {
    update(gazeData: GazeData, now: number = gazeData.timestamp ?? Date.now()): EyeHealthUpdate {
      if (!gazeData.faceDetected || gazeData.faceScale <= 0) {
        nearStart = null;
        postureStart = null;
        smoothingSamples.length = 0;
        emaScale = null;
        emaPosture = null;
        lastDistanceState = "unknown";
        lastPostureState = "unknown";
        postureBuffer.length = 0;

        const status = buildStatus({
          calibrated: baselineScale !== null,
          distanceState: "unknown",
          postureState: "unknown",
          alertLevel: "none",
          healthColor: "gray",
          message: null,
          enforcementActive: isEnforcing(),
          cooldownRemainingMs: 0,
        });
        lastStatus = status;
        return { status, action: "none" };
      }

      const update = updateDistance(
        now,
        gazeData.faceScale,
        gazeData.faceCenter,
        gazeData.headPose.roll,
      );
      lastStatus = update.status;
      return update;
    },

    getStatus(): EyeHealthStatus {
      return lastStatus;
    },

    reset(): void {
      calibrationStart = null;
      calibrationSamples.length = 0;
      smoothingSamples.length = 0;
      baselineScale = null;
      nearStart = null;
      distanceEnforcementActive = false;
      postureEnforcementActive = false;
      emaScale = null;
      emaPosture = null;
      lastDistanceState = "unknown";
      lastPostureState = "unknown";
      postureBuffer.length = 0;
      lastStatus = buildStatus({
        calibrated: false,
        distanceState: "unknown",
        postureState: "unknown",
        alertLevel: "none",
        healthColor: "gray",
        message: null,
        enforcementActive: false,
        cooldownRemainingMs: 0,
      });
    },
  };
}
