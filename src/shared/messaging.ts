/**
 * Gaze AI 2.0 — Type-Safe Messaging
 * Discriminated union message passing between extension components.
 */

import type { ExtensionMessage, GazeSettings, TrackingStatusPayload } from "./types";
import { MessageType } from "./types";

// ─── Message Factories ───

export function createInitTrackingMessage(): ExtensionMessage {
  return { type: MessageType.INIT_TRACKING };
}

export function createStopTrackingMessage(): ExtensionMessage {
  return { type: MessageType.STOP_TRACKING };
}

export function createToggleTrackingMessage(): ExtensionMessage {
  return { type: MessageType.TOGGLE_TRACKING };
}

export function createGetStatusMessage(): ExtensionMessage {
  return { type: MessageType.GET_STATUS };
}

export function createGetSettingsMessage(): ExtensionMessage {
  return { type: MessageType.GET_SETTINGS };
}

export function createGetAnalyticsMessage(): ExtensionMessage {
  return { type: MessageType.GET_ANALYTICS };
}

export function createGetSessionMessage(): ExtensionMessage {
  return { type: MessageType.GET_SESSION };
}

export function createUpdateSettingsMessage(payload: Partial<GazeSettings>): ExtensionMessage {
  return { type: MessageType.UPDATE_SETTINGS, payload };
}

export function createTrackingStatusMessage(payload: TrackingStatusPayload): ExtensionMessage {
  return { type: MessageType.TRACKING_STATUS, payload };
}

export function createInjectWasmLoaderMessage(variant: string): ExtensionMessage {
  return { type: MessageType.INJECT_WASM_LOADER, payload: { variant } };
}

// ─── Send to Background ───

export function sendToBackground<T = unknown>(message: ExtensionMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response: T) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// ─── Send to Tab ───

export function sendToTab<T = unknown>(tabId: number, message: ExtensionMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response: T) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// ─── Send to Active Tab ───

export async function sendToActiveTab<T = unknown>(message: ExtensionMessage): Promise<T> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error("No active tab found");
  }
  return sendToTab<T>(tab.id, message);
}

// ─── Message Listener ───

export type MessageHandler = (
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | void;

export function onMessage(handler: MessageHandler): void {
  chrome.runtime.onMessage.addListener(
    handler as (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void,
    ) => boolean | void,
  );
}

export function offMessage(handler: MessageHandler): void {
  chrome.runtime.onMessage.removeListener(
    handler as (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void,
    ) => boolean | void,
  );
}
