/**
 * Gaze AI 2.0 — Attention Engine
 * Pure-function state machine for determining user attention.
 *
 * States: FOCUSED → DISTRACTED → ABSENT
 *
 * Transitions:
 *   FOCUSED → DISTRACTED:    gaze deviates beyond threshold (4 frames)
 *   DISTRACTED → FOCUSED:    gaze returns within threshold (3 frames)
 *   DISTRACTED → ABSENT:     face not detected for absenceTimeout
 *   ABSENT → FOCUSED:        face re-detected + gaze on screen (3 frames)
 *   Any → CALIBRATING:       during calibration
 *   Any → ERROR:             on failure
 *
 * All functions are pure: they take state + input and return new state.
 */

import type {
  GazeData,
  GazeSettings,
  AttentionResult,
  AttentionEngineState,
  DistractionEvent,
  DistractionType,
} from "@/shared/types";
import { AttentionState } from "@/shared/types";
import {
  createInitialAttentionState,
  FOCUS_FRAMES_REQUIRED,
  EYE_OPENNESS_THRESHOLD,
} from "@/shared/constants";

// ─── Public API ───

/**
 * Create a fresh attention engine state.
 */
export function createAttentionEngine(): AttentionEngineState {
  return createInitialAttentionState();
}

/**
 * Process a single gaze frame. Returns updated state and an attention result.
 * This is a pure function — no side effects.
 */
export function processAttention(
  state: AttentionEngineState,
  gazeData: GazeData,
  settings: GazeSettings,
): { state: AttentionEngineState; result: AttentionResult } {
  const now = Date.now();
  const newState = { ...state };
  newState.previousState = state.state;

  const lastUpdate = newState.lastUpdateTime || now;
  const deltaMs = Math.max(0, now - lastUpdate);
  newState.lastUpdateTime = now;

  const avgOpenness =
    (gazeData.eyeDirection.leftEye.openness + gazeData.eyeDirection.rightEye.openness) / 2;
  const isBlinking = avgOpenness < EYE_OPENNESS_THRESHOLD;
  const hasFace = gazeData.faceDetected && gazeData.confidence >= settings.confidenceThreshold;

  const isLookingAtScreen = hasFace && !isBlinking && isUserFocused(gazeData, settings);
  const gazeLost = !isLookingAtScreen;

  if (gazeLost) {
    newState.gazeLostMs += deltaMs;
    newState.consecutiveFocusFrames = 0;
    newState.consecutiveDistractionFrames = 0;

    if (newState.gazeLostMs < 400) {
      return { state: newState, result: buildResult(newState, now) };
    }

    if (newState.gazeLostMs >= 1100 && newState.state === AttentionState.FOCUSED) {
      const type = hasFace ? "look_away" : "face_absent";
      applyTransition(newState, AttentionState.DISTRACTED, now, type);
    }

    if (!hasFace && newState.state === AttentionState.DISTRACTED) {
      const elapsed = now - newState.distractionStartTime;
      if (elapsed >= settings.absenceTimeout) {
        applyTransition(newState, AttentionState.ABSENT, now, "face_absent");
      }
    }

    return { state: newState, result: buildResult(newState, now) };
  }

  newState.gazeLostMs = 0;
  newState.consecutiveDistractionFrames = 0;
  newState.lastFaceDetectedTime = now;

  if (isLookingAtScreen) {
    newState.consecutiveFocusFrames++;
    if (
      newState.state !== AttentionState.FOCUSED &&
      newState.consecutiveFocusFrames >= FOCUS_FRAMES_REQUIRED
    ) {
      applyTransition(newState, AttentionState.FOCUSED, now);
    }
  } else {
    newState.consecutiveFocusFrames = 0;
  }

  return { state: newState, result: buildResult(newState, now) };
}

/**
 * Reset the attention engine to initial state.
 */
export function resetAttention(): AttentionEngineState {
  return createInitialAttentionState();
}

// ─── Getters (compute from state) ───

export function getTotalFocusTime(state: AttentionEngineState): number {
  if (state.state === AttentionState.FOCUSED && state.focusStartTime > 0) {
    return state.totalFocusTime + (Date.now() - state.focusStartTime);
  }
  return state.totalFocusTime;
}

export function getDistractionCount(state: AttentionEngineState): number {
  return state.distractionHistory.length;
}

export function getFocusScore(state: AttentionEngineState): number {
  const totalFocus = getTotalFocusTime(state);
  const totalTime = totalFocus + state.totalDistractionTime;
  if (totalTime === 0) return 100;
  return Math.round((totalFocus / totalTime) * 100);
}

export function getDistractionHistory(state: AttentionEngineState): readonly DistractionEvent[] {
  return state.distractionHistory;
}

// ─── Internal Functions ───

/**
 * Core attention check: Is the user looking at the screen?
 */
export function isUserFocused(gazeData: GazeData, settings: GazeSettings): boolean {
  const { headPose, eyeDirection } = gazeData;

  // Head pose check
  const headTurnedAway =
    Math.abs(headPose.yaw) > settings.headYawThreshold ||
    Math.abs(headPose.pitch) > settings.headPitchThreshold;

  if (headTurnedAway) return false;

  // Eye direction check
  const eyeDeviation = Math.sqrt(eyeDirection.averageX ** 2 + eyeDirection.averageY ** 2);
  const eyesLookingAway = eyeDeviation > settings.eyeDeviationThreshold;

  if (eyesLookingAway) return false;

  return true;
}

/**
 * Apply a state transition, updating timing and distraction events.
 */
function applyTransition(
  state: AttentionEngineState,
  newState: AttentionState,
  now: number,
  distractionType?: DistractionType,
): void {
  const oldState = state.state;

  // Leaving FOCUSED → record focus duration
  if (oldState === AttentionState.FOCUSED && state.focusStartTime > 0) {
    state.totalFocusTime += now - state.focusStartTime;
  }

  // Entering DISTRACTED/ABSENT from FOCUSED → start distraction event
  if (
    (newState === AttentionState.DISTRACTED || newState === AttentionState.ABSENT) &&
    oldState === AttentionState.FOCUSED
  ) {
    state.distractionStartTime = now;
    state.currentDistraction = {
      timestamp: now,
      duration: 0,
      type: distractionType ?? "look_away",
    };
  }

  // Leaving DISTRACTED/ABSENT → FOCUSED: finalize distraction event
  if (
    (oldState === AttentionState.DISTRACTED || oldState === AttentionState.ABSENT) &&
    newState === AttentionState.FOCUSED
  ) {
    if (state.currentDistraction) {
      state.currentDistraction.duration = now - state.distractionStartTime;
      state.distractionHistory = [...state.distractionHistory, { ...state.currentDistraction }];
      state.totalDistractionTime += state.currentDistraction.duration;
      state.currentDistraction = null;
    }
  }

  // Entering FOCUSED → start focus timer
  if (newState === AttentionState.FOCUSED) {
    state.focusStartTime = now;
  }

  state.state = newState;
  state.lastStateChangeTime = now;
}

/**
 * Build an AttentionResult from the current engine state.
 */
function buildResult(state: AttentionEngineState, now: number): AttentionResult {
  const stateChanged = state.state !== state.previousState;

  // Update running distraction duration
  if (state.currentDistraction && state.distractionStartTime > 0) {
    state.currentDistraction.duration = now - state.distractionStartTime;
  }

  const currentFocusDuration =
    state.state === AttentionState.FOCUSED && state.focusStartTime > 0
      ? now - state.focusStartTime
      : 0;

  const currentDistractionDuration =
    state.state !== AttentionState.FOCUSED && state.distractionStartTime > 0
      ? now - state.distractionStartTime
      : 0;

  return {
    state: state.state,
    previousState: state.previousState,
    stateChanged,
    shouldPause:
      stateChanged &&
      (state.state === AttentionState.DISTRACTED || state.state === AttentionState.ABSENT),
    shouldPlay:
      stateChanged &&
      state.state === AttentionState.FOCUSED &&
      (state.previousState === AttentionState.DISTRACTED ||
        state.previousState === AttentionState.ABSENT),
    focusDuration: state.totalFocusTime + currentFocusDuration,
    distractionDuration: state.totalDistractionTime + currentDistractionDuration,
    currentEvent: state.currentDistraction ? { ...state.currentDistraction } : null,
  };
}
