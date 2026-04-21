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

// Premium imports (additive only — gated behind feature flags)
import { createPremiumManager } from "@/premium/premium-manager";
import type { PremiumManagerHandle } from "@/premium/premium-manager";
import { createEyeHealthEngine } from "@/health/eye-health-engine";
import type { EyeHealthEngineHandle } from "@/health/eye-health-engine";
import { createEyeHealthOverlay } from "@/health/eye-health-overlay";
import type { EyeHealthOverlayHandle } from "@/health/eye-health-overlay";
import { createProductivityEnforcer } from "@/productivity/productivity-enforcer";
import type { ProductivityEnforcerHandle } from "@/productivity/productivity-enforcer";
import { createFocusAlertOverlay } from "./focus-alert-overlay";
import type { FocusAlertOverlayHandle } from "./focus-alert-overlay";
import { getPremiumState, savePremiumState } from "@/shared/storage";
import { getAudioBoostController } from "./audio-boost-controller";
import type { AudioBoostControllerHandle } from "./audio-boost-controller";
import type { PremiumFeature } from "@/premium/feature-gate";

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

// Premium module handles (all optional — created only when premium is active)
let premiumManager: PremiumManagerHandle | null = null;
let eyeHealthEngine: EyeHealthEngineHandle | null = null;
let eyeHealthOverlay: EyeHealthOverlayHandle | null = null;
let isPausedByEyeHealth = false;
let productivityEnforcer: ProductivityEnforcerHandle | null = null;
let productivityPausedVideo = false;
let focusAlertOverlay: FocusAlertOverlayHandle | null = null;
let focusAlertPausedVideo = false;
let focusAlertWarnShown = false;   // true after the 5-distraction toast (reset after window clears)
let focusAlertBreakShown = false;  // true after the 7-distraction break (reset after window clears)
let audioBoostController: AudioBoostControllerHandle | null = null;

// ─── Initialize ───

async function initialize(): Promise<void> {
  console.log("[Gaze AI] Initializing content script...");

  try {
    settings = await getSettings();
  } catch (e) {
    console.warn("[Gaze AI] Failed to load settings, using defaults:", e);
    settings = DEFAULT_SETTINGS;
  }

  // Initialize premium manager (always — it's lightweight)
  try {
    const premiumState = await getPremiumState();
    premiumManager = createPremiumManager(premiumState);
  } catch {
    premiumManager = createPremiumManager();
  }

  if (!settings.enabled) {
    console.log("[Gaze AI] Extension disabled in settings");
    // Still set up message listeners so popup can toggle enabled
    setupMessageListeners();
    return;
  }

  // Initialize audio clarity boost controller (premium feature)
  audioBoostController = getAudioBoostController();
  audioBoostController.setEnabled(premiumManager?.isEnabled("audio_clarity_boost") ?? false);

  // Watch for video elements
  videoController = createVideoController(
    (video) => {
      // Video found — notify background so popup shows "Video detected"
      // Don't auto-start: camera needs user gesture / explicit permission
      console.log("[Gaze AI] Video detected on", videoController?.getPlatform());
      audioBoostController?.setActiveVideo(video);
      notifyBackground();
    },
    () => {
      audioBoostController?.clearActiveVideo();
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

    // 9. Premium modules (gated — only init if enabled)
    initPremiumModules();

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

  // Snapshot session BEFORE cleanup destroys everything
  if (tracker) {
    // Update one final time
    tracker.updateFromState(
      attentionState,
      videoController?.getProgress() ?? 0,
    );

    // End session (persists to storage)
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


  // If productivity mode paused the video (tab hidden), don't run gaze logic
  // that would override the pause. The detection loop may fire briefly before
  // rAF is fully suspended.
  if (productivityPausedVideo) return;


  // If focus alert paused the video, skip gaze processing to avoid resume
  if (focusAlertPausedVideo) return;

  // 1. Get gaze data from MediaPipe
  const gazeData = gazeEngine.processFrame(camera.videoElement);

  // 1.5 Eye Health Mode (distance enforcement)
  if (premiumManager?.isEnabled("eye_health") && eyeHealthEngine) {
    const { status, action } = eyeHealthEngine.update(gazeData);
    eyeHealthOverlay?.update(status);

    if (action === "pause" && videoController && !isPausedByEyeHealth && videoController.isPlaying()) {
      const paused = videoController.pause();
      if (paused) {
        isPausedByEyeHealth = true;
      }
    } else if (action === "resume" && isPausedByEyeHealth) {
      const resumed = videoController?.play() ?? false;
      if (resumed) {
        isPausedByEyeHealth = false;
      }
    }

    if (isPausedByEyeHealth) return;
  }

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

  // 5. Focus alert checks (non-premium safety feature)
  checkFocusAlert();
}

// ─── Premium Module Initialization ───

function initPremiumModules(): void {
  if (!premiumManager) return;

  // Eye Health (Premium-only)
  if (premiumManager.isEnabled("eye_health")) {
    eyeHealthEngine = createEyeHealthEngine();
    if (settings.showOverlay) {
      eyeHealthOverlay = createEyeHealthOverlay(settings.overlayPosition);
    }

    console.log("[Gaze AI] Eye Health mode enabled");
  }

  // Productivity Mode — NOT auto-started; user must activate from popup
  if (premiumManager.isEnabled("productivity_mode")) {
    productivityEnforcer = createProductivityEnforcer();
    console.log("[Gaze AI] Productivity enforcer ready (not started — activate from popup)");
  }
}

// ─── Productivity: Direct Tab-Switch Handling ───
// We handle this directly instead of through the enforcer because:
// 1. requestAnimationFrame is suspended when tab is hidden (detection loop stops)
// 2. The enforcer's pause conflicts with the main gaze pipeline's resume logic
// This listener is always attached but only acts when productivityPausedVideo-mode is on.

let productivityVisibilityHandler: (() => void) | null = null;

function attachProductivityListener(): void {
  if (productivityVisibilityHandler) return; // already attached

  productivityVisibilityHandler = () => {
    if (!productivityEnforcer?.isEnforcing()) return;

    if (document.visibilityState === "hidden") {
      // Tab hidden — pause video directly on the element (bypass videoController to avoid flag conflicts)
      const videoEl = document.querySelector("video");
      if (videoEl && !videoEl.paused) {
        videoEl.pause();
        productivityPausedVideo = true;
        console.log("[Gaze AI] Productivity: paused video (tab hidden)");
      }
    } else if (document.visibilityState === "visible" && productivityPausedVideo) {
      // Tab visible — resume
      const videoEl = document.querySelector("video");
      if (videoEl && videoEl.paused) {
        videoEl.play().catch(() => {});
        productivityPausedVideo = false;
        console.log("[Gaze AI] Productivity: resumed video (tab visible)");
      }
    }
  };

  document.addEventListener("visibilitychange", productivityVisibilityHandler);
  console.log("[Gaze AI] Productivity: visibilitychange listener attached");
}

function detachProductivityListener(): void {
  if (productivityVisibilityHandler) {
    document.removeEventListener("visibilitychange", productivityVisibilityHandler);
    productivityVisibilityHandler = null;
  }
}

// ─── Focus Alert: On-Screen Distraction Warnings ───

const FOCUS_ALERT_WINDOW_MS = 3 * 60 * 1000; // 3 minutes
const FOCUS_WARN_THRESHOLD = 5;   // toast at 5
const FOCUS_BREAK_THRESHOLD = 7;  // full pause at 7

function getRecentDistractionCount(): number {
  const now = Date.now();
  return attentionState.distractionHistory.filter(
    (e) => (now - e.timestamp) <= FOCUS_ALERT_WINDOW_MS
  ).length;
}

function checkFocusAlert(): void {
  if (focusAlertPausedVideo) return; // already showing break overlay
  if (!focusAlertOverlay) {
    focusAlertOverlay = createFocusAlertOverlay();
  }

  const recent = getRecentDistractionCount();
  const windowMin = Math.round(FOCUS_ALERT_WINDOW_MS / 60000);

  // Reset flags when distraction count drops below thresholds
  if (recent < FOCUS_WARN_THRESHOLD) {
    focusAlertWarnShown = false;
    focusAlertBreakShown = false;
  }

  // Tier 2: Full break overlay at 7+ distractions (pause video)
  if (recent >= FOCUS_BREAK_THRESHOLD && !focusAlertBreakShown) {
    focusAlertBreakShown = true;
    focusAlertWarnShown = true; // skip the warn since break is stronger
    focusAlertPausedVideo = true;

    // Pause the video
    videoController?.pause();

    focusAlertOverlay.showBreakOverlay(recent, windowMin, () => {
      // On complete (countdown finished or Resume Now clicked)
      focusAlertPausedVideo = false;
      videoController?.play();
    });
    return;
  }

  // Tier 1: Toast warning at 5+ distractions (no pause)
  if (recent >= FOCUS_WARN_THRESHOLD && !focusAlertWarnShown) {
    focusAlertWarnShown = true;
    focusAlertOverlay.showWarning(recent, windowMin);
  }
}

// ─── Premium Cleanup ───

function cleanupPremiumModules(): void {
  eyeHealthEngine?.reset();
  eyeHealthEngine = null;
  eyeHealthOverlay?.destroy();
  eyeHealthOverlay = null;
  isPausedByEyeHealth = false;


  productivityEnforcer?.stop();
  productivityEnforcer = null;
  detachProductivityListener();
  productivityPausedVideo = false;

  focusAlertOverlay?.destroy();
  focusAlertOverlay = null;
  focusAlertPausedVideo = false;
  focusAlertWarnShown = false;
  focusAlertBreakShown = false;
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

  // Premium cleanup
  cleanupPremiumModules();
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
        // Count distractions in the last 3 minutes from attention engine
        const FOCUS_ALERT_WINDOW_MS = 3 * 60 * 1000;
        const now = Date.now();

        const recentDistractions = attentionState.distractionHistory.filter(
          (e) => (now - e.timestamp) <= FOCUS_ALERT_WINDOW_MS
        ).length;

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
          recentDistractions,
          recentWindowMs: FOCUS_ALERT_WINDOW_MS,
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

      // ─── Premium Message Handlers ───

      case MessageType.GET_PREMIUM_STATE:
        sendResponse(premiumManager?.getState() ?? null);
        return true;

      case MessageType.TOGGLE_PREMIUM_FEATURE: {
        if (!premiumManager) {
          sendResponse({ ok: false, error: "Premium manager not ready" });
          return true;
        }

        const { feature, enabled } = message.payload as { feature: string; enabled: boolean };
        premiumManager.toggleFeature(feature as PremiumFeature, enabled);
        void savePremiumState(premiumManager.getState());

        if (feature === "audio_clarity_boost") {
          audioBoostController?.setEnabled(enabled);
        }

        sendResponse({ ok: true });
        return true;
      }


      case MessageType.GET_PRODUCTIVITY_STATS:
        sendResponse({
          isEnforcing: productivityEnforcer?.isEnforcing() ?? false,
          stats: productivityEnforcer?.getStats() ?? null,
        });
        return true;

      case MessageType.START_PRODUCTIVITY_MODE:
        if (productivityEnforcer && videoController && !productivityEnforcer.isEnforcing()) {
          productivityEnforcer.start({
            pause: () => { videoController?.pause(); },
            play: () => { videoController?.play(); },
            isPlaying: () => videoController?.isPlaying() ?? false,
            getCurrentTime: () => 0,
            setCurrentTime: () => {},
            getVideoElement: () => null,
          });
          // Attach our own direct listener (doesn't rely on rAF)
          attachProductivityListener();
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: "Not available or already enforcing" });
        }
        return true;

      case MessageType.STOP_PRODUCTIVITY_MODE:
        if (productivityEnforcer?.isEnforcing()) {
          productivityEnforcer.stop();
          detachProductivityListener();
          // Resume video if we had it paused
          if (productivityPausedVideo) {
            const videoEl = document.querySelector("video");
            if (videoEl && videoEl.paused) videoEl.play().catch(() => {});
            productivityPausedVideo = false;
          }
          sendResponse({ ok: true, stats: productivityEnforcer.getStats() });
        } else {
          sendResponse({ ok: false });
        }
        return true;

      case MessageType.GET_HEALTH_STATUS:
        sendResponse(eyeHealthEngine?.getStatus() ?? null);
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
  audioBoostController?.clearActiveVideo();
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
