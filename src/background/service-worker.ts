/**
 * Gaze AI 2.0 — Background Service Worker
 * Manages extension lifecycle, tab state, badge updates,
 * and acts as message router between popup ↔ content scripts.
 */

import type { GazeSettings, TrackingStatusPayload } from "@/shared/types";
import { MessageType } from "@/shared/types";
import { DEFAULT_SETTINGS, STORAGE_KEYS } from "@/shared/constants";

// ─── Tab State Tracking ───

interface TabState {
  isRunning: boolean;
  hasVideo: boolean;
  platform: string;
}

const tabStates = new Map<number, TabState>();

// ─── Installation ───

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.storage.local.set({
      [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS,
      [STORAGE_KEYS.INSTALL_DATE]: Date.now(),
    });

    chrome.tabs.create({
      url: chrome.runtime.getURL("src/options/options.html?welcome=true"),
    });
  }
});

// ─── Message Router ───

chrome.runtime.onMessage.addListener(
  (
    message: { type: string; payload?: unknown },
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => {
    const tabId = sender.tab?.id;

    switch (message.type) {
      // From content script: tracking status update
      case MessageType.TRACKING_STATUS: {
        if (tabId) {
          const payload = message.payload as TrackingStatusPayload;
          tabStates.set(tabId, {
            isRunning: payload?.isRunning ?? false,
            hasVideo: payload?.hasVideo ?? false,
            platform: payload?.platform ?? "unknown",
          });
          updateBadge(tabId, payload?.isRunning ?? false);
          // Keep service worker alive during active sessions
          if (payload?.isRunning) {
            ensureKeepAlive();
          }
        }
        sendResponse({ ok: true });
        break;
      }

      // From popup: get current tab status
      case MessageType.GET_STATUS:
        forwardToActiveTab(message, sendResponse);
        return true;

      // From popup: toggle tracking
      case MessageType.TOGGLE_TRACKING:
        forwardToActiveTab(message, sendResponse);
        return true;

      // From popup: start tracking
      case MessageType.INIT_TRACKING:
        forwardToActiveTab(message, sendResponse);
        return true;

      // From popup: stop tracking
      case MessageType.STOP_TRACKING:
        forwardToActiveTab(message, sendResponse);
        return true;

      // From popup: update settings
      case MessageType.UPDATE_SETTINGS: {
        const settingsPayload = message.payload as Partial<GazeSettings>;
        chrome.storage.local.get(STORAGE_KEYS.SETTINGS, (result: Record<string, unknown>) => {
          const current = (result[STORAGE_KEYS.SETTINGS] as GazeSettings) ?? DEFAULT_SETTINGS;
          const updated = { ...current, ...settingsPayload };
          chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: updated });
        });
        forwardToActiveTab(message, sendResponse);
        return true;
      }

      // From popup: get settings
      case MessageType.GET_SETTINGS:
        chrome.storage.local.get(STORAGE_KEYS.SETTINGS, (result: Record<string, unknown>) => {
          sendResponse(result[STORAGE_KEYS.SETTINGS] ?? DEFAULT_SETTINGS);
        });
        return true;

      // From popup: get analytics
      case MessageType.GET_ANALYTICS:
        chrome.storage.local.get(
          [STORAGE_KEYS.SESSIONS, STORAGE_KEYS.DAILY_STATS],
          (result: Record<string, unknown>) => {
            sendResponse({
              sessions: result[STORAGE_KEYS.SESSIONS] ?? [],
              dailyStats: result[STORAGE_KEYS.DAILY_STATS] ?? [],
            });
          },
        );
        return true;

      // From popup: get current session
      case MessageType.GET_SESSION:
        forwardToActiveTab(message, sendResponse);
        return true;

      // From content script: inject WASM loader into isolated world
      case MessageType.INJECT_WASM_LOADER: {
        const wasmPayload = message.payload as { variant: string };
        const senderTabId = sender.tab?.id;
        if (senderTabId && wasmPayload?.variant) {
          chrome.scripting
            .executeScript({
              target: { tabId: senderTabId },
              files: [`wasm/${wasmPayload.variant}.js`],
              world: "ISOLATED" as chrome.scripting.ExecutionWorld,
            })
            .then(() => sendResponse({ ok: true }))
            .catch((err: Error) => sendResponse({ error: err.message }));
        } else {
          sendResponse({ error: "No tab ID or variant" });
        }
        return true; // async response
      }

      // ─── Premium Messages ───
      // Forward premium messages to active tab (content script handles them)
      case MessageType.GET_PREMIUM_STATE:
        chrome.storage.local.get(STORAGE_KEYS.PREMIUM_STATE, (result: Record<string, unknown>) => {
          sendResponse(result[STORAGE_KEYS.PREMIUM_STATE] ?? {
            plan: "free",
            enabledFeatures: [],
            activatedAt: null,
          });
        });
        return true;

      case MessageType.SET_PREMIUM_PLAN: {
        const planPayload = message.payload as { plan: string };
        chrome.storage.local.get(STORAGE_KEYS.PREMIUM_STATE, (result: Record<string, unknown>) => {
          const current = (result[STORAGE_KEYS.PREMIUM_STATE] ?? {
            plan: "free",
            enabledFeatures: [],
            activatedAt: null,
          }) as Record<string, unknown>;
          const updated = { ...current, plan: planPayload.plan };
          chrome.storage.local.set({ [STORAGE_KEYS.PREMIUM_STATE]: updated });
          sendResponse({ ok: true });
        });
        return true;
      }

      case MessageType.GET_EXAM_STATUS:
      case MessageType.START_EXAM_MODE:
      case MessageType.STOP_EXAM_MODE:
      case MessageType.GET_DISTRACTION_SUMMARY:
      case MessageType.GET_PRODUCTIVITY_STATS:
      case MessageType.START_PRODUCTIVITY_MODE:
      case MessageType.STOP_PRODUCTIVITY_MODE:
      case MessageType.GET_HEALTH_STATUS:
      case MessageType.ACKNOWLEDGE_BREAK:
      case MessageType.SKIP_BREAK:
      case MessageType.GET_REPORT:
      case MessageType.EXPORT_REPORT:
      case MessageType.TOGGLE_PREMIUM_FEATURE:
        forwardToActiveTab(message, sendResponse);
        return true;
    }

    return undefined;
  },
);

// ─── Forward messages to active tab ───

async function forwardToActiveTab(
  message: { type: string; payload?: unknown },
  sendResponse: (response?: unknown) => void,
): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, message, (response: unknown) => {
        if (chrome.runtime.lastError) {
          sendResponse({
            error: "Content script not available",
            isRunning: false,
            hasVideo: false,
          });
        } else {
          sendResponse(response);
        }
      });
    } else {
      sendResponse({ error: "No active tab" });
    }
  } catch {
    sendResponse({ error: "Failed to communicate with tab" });
  }
}

// ─── Badge Updates ───

function updateBadge(tabId: number, isRunning: boolean): void {
  if (isRunning) {
    chrome.action.setBadgeText({ text: "ON", tabId });
    chrome.action.setBadgeBackgroundColor({ color: "#10b981", tabId });
  } else {
    chrome.action.setBadgeText({ text: "", tabId });
  }
}

// ─── Tab Cleanup ───

chrome.tabs.onRemoved.addListener((tabId: number) => {
  tabStates.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
  if (changeInfo.status === "loading") {
    tabStates.delete(tabId);
    updateBadge(tabId, false);
  }
});

// ─── Keep-alive for Manifest V3 ───
// Only create alarm when a tracking session is actually active

function ensureKeepAlive(): void {
  chrome.alarms.get("keepAlive", (alarm) => {
    if (!alarm) {
      chrome.alarms.create("keepAlive", { periodInMinutes: 0.5 });
    }
  });
}

chrome.alarms.onAlarm.addListener((alarm: chrome.alarms.Alarm) => {
  if (alarm.name === "keepAlive") {
    const hasActiveSessions = Array.from(tabStates.values()).some((s) => s.isRunning);
    if (!hasActiveSessions) {
      chrome.alarms.clear("keepAlive");
    }
  }
});
