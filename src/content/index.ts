/**
 * Gaze AI 2.0 — Content Script (Main Entry)
 *
 * Injected into video pages. Orchestrates:
 *   Camera → GazeEngine → AttentionEngine → VideoController
 *                                          → AnalyticsTracker
 *                                          → StatusOverlay
 */

import { initializeCamera } from "./camera";
import type { CameraHandle } from "./camera";
import { initializeGazeEngine } from "./gaze-engine";
import type { GazeEngineHandle } from "./gaze-engine";
import {
  createAttentionEngine,
  processAttention,
  resetAttention,
  getTotalFocusTime,
  getDistractionCount,
  getFocusScore,
} from "./attention-engine";
import type { AttentionEngineState } from "@/shared/types";
import { createVideoController } from "./video-controller";
import type { VideoControllerHandle } from "./video-controller";
import { createOverlay } from "./overlay";
import type { OverlayHandle } from "./overlay";
import { createDetectionLoop } from "./detection-loop";
import type { DetectionLoopHandle } from "./detection-loop";
import { createAnalyticsTracker } from "@/analytics/tracker";
import type { AnalyticsTrackerHandle } from "@/analytics/tracker";
import { getSettings } from "@/shared/storage";
import {
  onMessage,
  sendToBackground,
  createTrackingStatusMessage,
} from "@/shared/messaging";
import type { GazeSettings, ContentScriptStatus } from "@/shared/types";
import { AttentionState, MessageType } from "@/shared/types";
import { DEFAULT_SETTINGS, ANALYTICS_SYNC_INTERVAL_MS } from "@/shared/constants";

// ─── Module State ───

let settings: GazeSettings = DEFAULT_SETTINGS;
let camera: CameraHandle | null = null;
let gazeEngine: GazeEngineHandle | null = null;
let attentionState: AttentionEngineState = createAttentionEngine();
let videoController: VideoControllerHandle | null = null;
let overlay: OverlayHandle | null = null;
let detectionLoop: DetectionLoopHandle | null = null;
let tracker: AnalyticsTrackerHandle | null = null;
let analyticsInterval: number | null = null;
let isRunning = false;
let lastError: string | null = null;

// ─── Initialize ───

async function initialize(): Promise<void> {
  console.log("[Gaze AI] Initializing content script...");

  try {
    settings = await getSettings();
  } catch (e) {
    console.warn("[Gaze AI] Failed to load settings, using defaults:", e);
    settings = DEFAULT_SETTINGS;
  }

  if (!settings.enabled) {
    console.log("[Gaze AI] Extension disabled in settings");
    // Still set up message listeners so popup can toggle enabled
    setupMessageListeners();
    return;
  }

  // Watch for video elements
  videoController = createVideoController(
    () => {
      // Video found — notify background so popup shows "Video detected"
      // Don't auto-start: camera needs user gesture / explicit permission
      console.log("[Gaze AI] Video detected on", videoController?.getPlatform());
      notifyBackground();
    },
    () => {
      stopTracking();
    },
  );

  setupMessageListeners();
  console.log("[Gaze AI] Content script initialized");
}

// ─── Start Tracking ───

async function startTracking(): Promise<void> {
  if (isRunning) return;
  if (!videoController?.hasVideo()) {
    lastError = "No video element found";
    console.warn("[Gaze AI] Cannot start: no video found");
    return;
  }

  lastError = null;
  console.log("[Gaze AI] Starting tracking...");

  try {
    // 1. Camera
    console.log("[Gaze AI] Requesting camera access...");
    camera = await initializeCamera();
    console.log("[Gaze AI] Camera ready:", camera.getStreamInfo());

    // 2. Gaze engine (loads MediaPipe WASM + model)
    console.log("[Gaze AI] Loading MediaPipe FaceLandmarker...");
    gazeEngine = await initializeGazeEngine(settings);
    console.log("[Gaze AI] Gaze engine ready");

    // 3. Attention engine (fresh state)
    attentionState = createAttentionEngine();

    // 4. Overlay
    if (settings.showOverlay) {
      overlay = createOverlay(settings.overlayPosition);
    }

    // 5. Analytics
    tracker = createAnalyticsTracker();
    tracker.startSession(
      window.location.href,
      videoController.getPlatform(),
    );

    // 6. User action listeners
    videoController.attachUserActionListeners();

    // 7. Detection loop
    isRunning = true;
    detectionLoop = createDetectionLoop(() => processFrame(), settings.detectionFps);
    detectionLoop.start();

    // 8. Analytics sync
    analyticsInterval = window.setInterval(() => {
      if (isRunning && tracker) {
        tracker.updateFromState(
          attentionState,
          videoController?.getProgress() ?? 0,
        );
      }
    }, ANALYTICS_SYNC_INTERVAL_MS);

    console.log("[Gaze AI] Tracking started successfully");
    notifyBackground();
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    console.error("[Gaze AI] Failed to start tracking:", lastError);
    cleanup();
    // Don't re-throw — caller needs the error in lastError
  }
}

// ─── Stop Tracking ───

function stopTracking(): void {
  if (!isRunning) return;
  isRunning = false;

  // Stop detection loop
  detectionLoop?.stop();
  detectionLoop = null;

  // Stop analytics sync
  if (analyticsInterval !== null) {
    clearInterval(analyticsInterval);
    analyticsInterval = null;
  }

  // End session
  if (tracker) {
    void tracker.endSession(
      attentionState,
      videoController?.getProgress() ?? 0,
    );
  }

  // Resume video if we paused it
  if (videoController?.wasPausedByGaze()) {
    videoController.play();
  }

  cleanup();
  notifyBackground();
}

// ─── Process Single Frame ───

function processFrame(): void {
  if (!camera || !gazeEngine) return;

  // 1. Get gaze data from MediaPipe
  const gazeData = gazeEngine.processFrame(camera.videoElement);

  // 2. Determine attention
  const { state: newState, result } = processAttention(attentionState, gazeData, settings);
  attentionState = newState;

  // 3. Control video
  if (result.shouldPause && videoController) {
    const paused = videoController.pause();
    if (paused && settings.showNotifications) {
      showToast("Video paused — look back to resume");
    }
  } else if (result.shouldPlay && videoController) {
    setTimeout(() => {
      if (isRunning && attentionState.state === AttentionState.FOCUSED) {
        videoController?.play();
      }
    }, settings.resumeDelay);
  }

  // 4. Update overlay
  overlay?.update(
    result.state,
    getFocusScore(attentionState),
    getDistractionCount(attentionState),
  );
}

// ─── Cleanup ───

function cleanup(): void {
  camera?.cleanup();
  camera = null;

  gazeEngine?.cleanup();
  gazeEngine = null;

  attentionState = resetAttention();

  overlay?.destroy();
  overlay = null;

  tracker = null;
}

// ─── Toast Notification ───

function showToast(message: string): void {
  const toast = document.createElement("div");
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    bottom: 80px;
    left: 50%;
    transform: translateX(-50%) translateY(20px);
    padding: 10px 20px;
    background: rgba(15, 23, 42, 0.92);
    color: #e2e8f0;
    border-radius: 8px;
    font-family: Inter, system-ui, sans-serif;
    font-size: 13px;
    z-index: 2147483647;
    opacity: 0;
    transition: all 0.3s ease;
    backdrop-filter: blur(8px);
    border: 1px solid rgba(255,255,255,0.06);
  `;

  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";
  });

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(-50%) translateY(20px)";
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ─── Message Handling ───

function setupMessageListeners(): void {
  onMessage((message, _sender, sendResponse) => {
    switch (message.type) {
      case MessageType.GET_STATUS: {
        const status: ContentScriptStatus = {
          isRunning,
          hasVideo: videoController?.hasVideo() ?? false,
          isPlaying: videoController?.isPlaying() ?? false,
          attentionState: attentionState.state,
          focusScore: getFocusScore(attentionState),
          distractionCount: getDistractionCount(attentionState),
          focusTime: getTotalFocusTime(attentionState),
          platform: videoController?.getPlatform() ?? "unknown",
          session: tracker?.getCurrentSession() ?? null,
          cameraActive: camera !== null,
          error: lastError ?? undefined,
        };
        sendResponse(status);
        return true;
      }

      case MessageType.TOGGLE_TRACKING: {
        if (isRunning) {
          stopTracking();
          sendResponse({ isRunning, error: lastError });
        } else {
          // MUST await startTracking so isRunning is set before responding
          startTracking().then(() => {
            sendResponse({ isRunning, error: lastError });
          }).catch((err: unknown) => {
            sendResponse({ isRunning: false, error: String(err) });
          });
        }
        return true; // Keep message channel open for async response
      }

      case MessageType.INIT_TRACKING: {
        startTracking().then(() => {
          sendResponse({ ok: true, isRunning, error: lastError });
        }).catch((err: unknown) => {
          sendResponse({ ok: false, error: String(err) });
        });
        return true;
      }

      case MessageType.STOP_TRACKING:
        stopTracking();
        sendResponse({ ok: true });
        return true;

      case MessageType.UPDATE_SETTINGS:
        settings = { ...settings, ...message.payload };
        gazeEngine?.updateSettings(settings);
        detectionLoop?.setFps(settings.detectionFps);
        sendResponse({ ok: true });
        return true;

      default:
        return;
    }
  });
}

function notifyBackground(): void {
  try {
    void sendToBackground(
      createTrackingStatusMessage({
        isRunning,
        hasVideo: videoController?.hasVideo() ?? false,
        platform: videoController?.getPlatform() ?? "unknown",
      }),
    );
  } catch {
    // Background might not be ready
  }
}

// ─── Destroy ───

function destroy(): void {
  stopTracking();
  videoController?.cleanup();
  videoController = null;
}

// ─── Bootstrap ───

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => void initialize());
} else {
  void initialize();
}

// Cleanup on page unload
window.addEventListener("beforeunload", () => destroy());

// Handle SPA navigation (YouTube, etc.)
let lastUrl = location.href;
const urlObserver = new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    destroy();
    setTimeout(() => void initialize(), 1000);
  }
});
urlObserver.observe(document.body, { childList: true, subtree: true });
