/**
 * Gaze AI 2.0 — Gaze Engine
 * Uses MediaPipe FaceLandmarker (tasks-vision) for:
 *   • Face detection (468 landmarks)
 *   • Iris tracking (landmarks 468-477)
 *   • Head pose estimation (transformation matrix or geometric fallback)
 *   • Eye openness (EAR — Eye Aspect Ratio)
 *
 * All inference runs locally at ~10-15 FPS.
 * Functional module: state managed via GazeEngineHandle.
 */

import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import type { FaceLandmarkerResult, NormalizedLandmark } from "@mediapipe/tasks-vision";
import type {
  GazeData,
  HeadPose,
  EyeDirection,
  EyeVector,
  GazeSettings,
  SmoothingBuffer,
} from "@/shared/types";
import {
  LANDMARKS,
  createEmptyGazeData,
  createEmptySmoothingBuffer,
  EAR_NORMALIZATION,
} from "@/shared/constants";
import { average, clamp } from "@/shared/utils";
import { sendToBackground, createInjectWasmLoaderMessage } from "@/shared/messaging";

// ─── GazeEngine Handle ───

export interface GazeEngineHandle {
  processFrame(videoElement: HTMLVideoElement): GazeData;
  updateSettings(settings: GazeSettings): void;
  cleanup(): void;
}

/**
 * Initialize the gaze engine with MediaPipe FaceLandmarker.
 * Loads WASM runtime and face landmark model.
 *
 * In Chrome extension content scripts, MediaPipe's default WASM loading
 * injects <script> tags that execute in the page's MAIN world, while the
 * content script runs in the ISOLATED world. This causes "ModuleFactory not set"
 * errors. We fix this by pre-loading the WASM factory via import() which
 * executes in the content script's isolated world, then bypassing MediaPipe's
 * broken <script> tag loading.
 *
 * @param settings - Current gaze settings for thresholds and smoothing
 * @param wasmPath - Path to MediaPipe WASM files (defaults to local bundle)
 * @param modelPath - Path to face_landmarker.task model
 */
export async function initializeGazeEngine(
  settings: GazeSettings,
  wasmPath?: string,
  modelPath?: string,
): Promise<GazeEngineHandle> {
  // ─── Resolve Paths ───

  const isExtension = typeof chrome !== "undefined" && !!chrome.runtime?.getURL;

  // Model path — use CDN by default to avoid missing local asset errors
  const resolvedModelPath =
    modelPath ??
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

  // ─── Load WASM & Create Landmarker ───

  let fileset: { wasmLoaderPath: string; wasmBinaryPath: string };

  if (isExtension && !wasmPath) {
    // Chrome extension content script: inject WASM factory via background.
    //
    // MediaPipe's internal loader injects <script> tags that run in the page's
    // MAIN world, but our content script runs in the ISOLATED world. And ES
    // module import() has strict-mode issues with Emscripten-generated code.
    //
    // Solution: ask the background service worker to use chrome.scripting.executeScript
    // to inject the WASM loader JS as a classic script into the ISOLATED world.
    // This properly sets self.ModuleFactory in the content script's global scope.
    const simd = await detectSimd();
    const variant = simd ? "vision_wasm_internal" : "vision_wasm_nosimd_internal";

    const result = await sendToBackground<{ ok?: boolean; error?: string }>(
      createInjectWasmLoaderMessage(variant),
    );

    if (result?.error) {
      throw new Error(`Failed to inject WASM loader: ${result.error}`);
    }

    // After injection, self.ModuleFactory is set in the isolated world.
    // Provide the WASM binary path and set wasmLoaderPath to empty string
    // so MediaPipe skips its broken <script> tag loading.
    fileset = {
      wasmLoaderPath: "",
      wasmBinaryPath: chrome.runtime.getURL(`wasm/${variant}.wasm`),
    };
  } else {
    // Non-extension context (tests, standalone) — use FilesetResolver normally
    const resolvedWasmPath =
      wasmPath ?? "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
    fileset = (await FilesetResolver.forVisionTasks(resolvedWasmPath)) as {
      wasmLoaderPath: string;
      wasmBinaryPath: string;
    };
  }

  // Create FaceLandmarker
  const landmarker = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: resolvedModelPath,
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numFaces: 1,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: true,
  });

  // Mutable state
  let currentSettings = { ...settings };
  let smoothingBuffer: SmoothingBuffer = createEmptySmoothingBuffer();
  let lastTimestamp = 0;

  const handle: GazeEngineHandle = {
    processFrame(videoElement: HTMLVideoElement): GazeData {
      // FaceLandmarker requires monotonically increasing timestamps
      const timestamp = performance.now();
      if (timestamp <= lastTimestamp) {
        return createEmptyGazeData();
      }
      lastTimestamp = timestamp;

      let results: FaceLandmarkerResult;
      try {
        results = landmarker.detectForVideo(videoElement, timestamp);
      } catch {
        return createEmptyGazeData();
      }

      return analyzeResults(results, currentSettings, smoothingBuffer);
    },

    updateSettings(newSettings: GazeSettings): void {
      currentSettings = { ...newSettings };
    },

    cleanup(): void {
      landmarker.close();
      smoothingBuffer = createEmptySmoothingBuffer();
    },
  };

  return handle;
}

// ─── Analysis ───

function analyzeResults(
  results: FaceLandmarkerResult,
  settings: GazeSettings,
  buffer: SmoothingBuffer,
): GazeData {
  if (!results.faceLandmarks || results.faceLandmarks.length === 0) {
    clearSmoothingBuffer(buffer);
    return createEmptyGazeData();
  }

  const landmarks = results.faceLandmarks[0]!;

  // Try to use transformation matrix for head pose (more accurate)
  let headPose: HeadPose;
  if (
    results.facialTransformationMatrixes &&
    results.facialTransformationMatrixes.length > 0
  ) {
    headPose = extractHeadPoseFromMatrix(results.facialTransformationMatrixes[0]!);
  } else {
    // Fallback to geometric estimation (v1 algorithm)
    headPose = estimateHeadPoseGeometric(landmarks);
  }

  const eyeDirection = estimateEyeDirection(landmarks);
  const confidence = calculateConfidence(landmarks);
  const faceScale = calculateFaceScale(landmarks);
  const faceCenter = calculateFaceCenter(landmarks);

  // Apply smoothing
  const smoothedHeadPose = smoothHeadPose(headPose, buffer, settings.smoothingFrames);
  const smoothedEyeDirection = smoothEyeDirection(eyeDirection, buffer, settings.smoothingFrames);

  return {
    faceDetected: true,
    headPose: smoothedHeadPose,
    eyeDirection: smoothedEyeDirection,
    faceScale,
    faceCenter,
    confidence,
    timestamp: Date.now(),
    rawHeadPose: headPose,   // unsmoothed — for exam monitor instant response
  };
}

// ─── Head Pose from Transformation Matrix ───

interface TransformationMatrix {
  rows: number;
  columns: number;
  data: number[];
}

function extractHeadPoseFromMatrix(matrix: TransformationMatrix): HeadPose {
  // 4x4 matrix, column-major stored in flat array
  const d = matrix.data;
  if (!d || d.length < 16) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }

  // Extract rotation matrix components (first 3x3)
  const r00 = d[0] ?? 0;
  const r01 = d[1] ?? 0;
  const r02 = d[2] ?? 0;
  const r10 = d[4] ?? 0;
  const r11 = d[5] ?? 0;
  const r20 = d[8] ?? 0;
  const r21 = d[9] ?? 0;
  const r22 = d[10] ?? 0;

  // Convert rotation matrix to Euler angles (ZYX convention)
  const sy = Math.sqrt(r00 * r00 + r10 * r10);
  const singular = sy < 1e-6;

  let yaw: number, pitch: number, roll: number;

  if (!singular) {
    pitch = Math.atan2(-r20, sy);
    yaw = Math.atan2(r10, r00);
    roll = Math.atan2(r21, r22);
  } else {
    pitch = Math.atan2(-r20, sy);
    yaw = Math.atan2(-r01 * Math.sign(r02), r11 * Math.sign(r02));
    roll = 0;
  }

  // Convert to degrees
  return {
    yaw: yaw * (180 / Math.PI),
    pitch: pitch * (180 / Math.PI),
    roll: roll * (180 / Math.PI),
  };
}

// ─── Head Pose Geometric Fallback (v1 algorithm) ───

function estimateHeadPoseGeometric(landmarks: NormalizedLandmark[]): HeadPose {
  const noseTip = landmarks[LANDMARKS.NOSE_TIP]!;
  const chin = landmarks[LANDMARKS.CHIN]!;
  const forehead = landmarks[LANDMARKS.FOREHEAD]!;
  const leftCheek = landmarks[LANDMARKS.LEFT_CHEEK]!;
  const rightCheek = landmarks[LANDMARKS.RIGHT_CHEEK]!;

  // Yaw: nose-to-cheek ratio
  const noseToLeft = Math.abs(noseTip.x - leftCheek.x);
  const noseToRight = Math.abs(noseTip.x - rightCheek.x);
  const cheekSpan = Math.abs(leftCheek.x - rightCheek.x);

  let yaw = 0;
  if (cheekSpan > 0.01) {
    const ratio = (noseToLeft - noseToRight) / cheekSpan;
    yaw = ratio * 90;
  }

  // Pitch: nose-to-forehead vs nose-to-chin ratio
  const noseToForehead = noseTip.y - forehead.y;
  const noseToChin = chin.y - noseTip.y;
  const faceHeight = chin.y - forehead.y;

  let pitch = 0;
  if (faceHeight > 0.01) {
    const ratio = (noseToForehead - noseToChin) / faceHeight;
    pitch = ratio * 90;
  }

  // Roll: angle of eye line
  const leftEye = landmarks[LANDMARKS.LEFT_EYE_OUTER]!;
  const rightEye = landmarks[LANDMARKS.RIGHT_EYE_OUTER]!;
  const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);

  return { yaw, pitch, roll };
}

// ─── Eye/Iris Direction ───

function estimateEyeDirection(landmarks: NormalizedLandmark[]): EyeDirection {
  const leftEye = getEyeVector(
    landmarks,
    LANDMARKS.LEFT_EYE_INNER,
    LANDMARKS.LEFT_EYE_OUTER,
    LANDMARKS.LEFT_EYE_TOP,
    LANDMARKS.LEFT_EYE_BOTTOM,
    LANDMARKS.LEFT_IRIS_CENTER,
  );

  const rightEye = getEyeVector(
    landmarks,
    LANDMARKS.RIGHT_EYE_INNER,
    LANDMARKS.RIGHT_EYE_OUTER,
    LANDMARKS.RIGHT_EYE_TOP,
    LANDMARKS.RIGHT_EYE_BOTTOM,
    LANDMARKS.RIGHT_IRIS_CENTER,
  );

  return {
    leftEye,
    rightEye,
    averageX: (leftEye.irisX + rightEye.irisX) / 2,
    averageY: (leftEye.irisY + rightEye.irisY) / 2,
  };
}

function getEyeVector(
  landmarks: NormalizedLandmark[],
  innerIdx: number,
  outerIdx: number,
  topIdx: number,
  bottomIdx: number,
  irisIdx: number,
): EyeVector {
  const inner = landmarks[innerIdx]!;
  const outer = landmarks[outerIdx]!;
  const top = landmarks[topIdx]!;
  const bottom = landmarks[bottomIdx]!;

  // Iris landmark (may not exist if refineLandmarks is unavailable)
  const iris = landmarks[irisIdx] ?? {
    x: (inner.x + outer.x) / 2,
    y: (inner.y + outer.y) / 2,
  };

  // Iris X: -1 (looking left) to 1 (looking right)
  const eyeWidth = Math.abs(outer.x - inner.x);
  const eyeCenterX = (inner.x + outer.x) / 2;
  const irisX = eyeWidth > 0.001 ? (iris.x - eyeCenterX) / (eyeWidth / 2) : 0;

  // Iris Y: -1 (looking down) to 1 (looking up)
  const eyeHeight = Math.abs(bottom.y - top.y);
  const eyeCenterY = (top.y + bottom.y) / 2;
  const irisY = eyeHeight > 0.001 ? -(iris.y - eyeCenterY) / (eyeHeight / 2) : 0;

  // Eye openness (EAR — Eye Aspect Ratio)
  const openness = eyeWidth > 0.001 ? eyeHeight / eyeWidth : 0;
  const normalizedOpenness = clamp(openness / EAR_NORMALIZATION, 0, 1);

  return {
    irisX: clamp(irisX, -1, 1),
    irisY: clamp(irisY, -1, 1),
    openness: normalizedOpenness,
  };
}

// ─── Confidence ───

function calculateConfidence(landmarks: NormalizedLandmark[]): number {
  const keyPoints = [
    landmarks[LANDMARKS.NOSE_TIP],
    landmarks[LANDMARKS.LEFT_EYE_OUTER],
    landmarks[LANDMARKS.RIGHT_EYE_OUTER],
    landmarks[LANDMARKS.CHIN],
    landmarks[LANDMARKS.FOREHEAD],
  ];

  let visibleCount = 0;
  for (const point of keyPoints) {
    if (point && point.x > 0.05 && point.x < 0.95 && point.y > 0.05 && point.y < 0.95) {
      visibleCount++;
    }
  }

  return visibleCount / keyPoints.length;
}

function calculateFaceScale(landmarks: NormalizedLandmark[]): number {
  const leftEye = landmarks[LANDMARKS.LEFT_EYE_OUTER];
  const rightEye = landmarks[LANDMARKS.RIGHT_EYE_OUTER];
  if (!leftEye || !rightEye) return 0;
  return Math.hypot(leftEye.x - rightEye.x, leftEye.y - rightEye.y);
}

function calculateFaceCenter(landmarks: NormalizedLandmark[]): { x: number; y: number } {
  const nose = landmarks[LANDMARKS.NOSE_TIP];
  if (!nose) return { x: 0, y: 0 };
  return { x: clamp(nose.x, 0, 1), y: clamp(nose.y, 0, 1) };
}

// ─── Smoothing ───

function smoothHeadPose(pose: HeadPose, buffer: SmoothingBuffer, frames: number): HeadPose {
  buffer.headYaw.push(pose.yaw);
  buffer.headPitch.push(pose.pitch);
  buffer.headRoll.push(pose.roll);

  if (buffer.headYaw.length > frames) {
    buffer.headYaw.shift();
    buffer.headPitch.shift();
    buffer.headRoll.shift();
  }

  return {
    yaw: average(buffer.headYaw),
    pitch: average(buffer.headPitch),
    roll: average(buffer.headRoll),
  };
}

function smoothEyeDirection(
  dir: EyeDirection,
  buffer: SmoothingBuffer,
  frames: number,
): EyeDirection {
  buffer.eyeX.push(dir.averageX);
  buffer.eyeY.push(dir.averageY);

  if (buffer.eyeX.length > frames) {
    buffer.eyeX.shift();
    buffer.eyeY.shift();
  }

  return {
    ...dir,
    averageX: average(buffer.eyeX),
    averageY: average(buffer.eyeY),
  };
}

function clearSmoothingBuffer(buffer: SmoothingBuffer): void {
  buffer.headYaw.length = 0;
  buffer.headPitch.length = 0;
  buffer.headRoll.length = 0;
  buffer.eyeX.length = 0;
  buffer.eyeY.length = 0;
}

// ─── SIMD Detection ───

/**
 * Detect WebAssembly SIMD support (same test as MediaPipe uses internally).
 */
async function detectSimd(): Promise<boolean> {
  try {
    // Minimal WASM module that uses a SIMD instruction (v128.const + i8x16.splat)
    await WebAssembly.instantiate(
      new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0,
        253, 15, 253, 98, 11,
      ]),
    );
    return true;
  } catch {
    return false;
  }
}

// ─── Exported for testing ───

export const _testing = {
  estimateHeadPoseGeometric,
  estimateEyeDirection,
  getEyeVector,
  calculateConfidence,
  smoothHeadPose,
  smoothEyeDirection,
  clearSmoothingBuffer,
  extractHeadPoseFromMatrix,
};
