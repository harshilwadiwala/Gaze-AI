/**
 * Tests for type-safe messaging module.
 */

import { describe, it, expect, vi } from "vitest";
import {
  createInitTrackingMessage,
  createStopTrackingMessage,
  createToggleTrackingMessage,
  createGetStatusMessage,
  createGetSettingsMessage,
  createUpdateSettingsMessage,
  createTrackingStatusMessage,
  sendToBackground,
  sendToTab,
  sendToActiveTab,
  onMessage,
} from "@/shared/messaging";
import { MessageType } from "@/shared/types";

describe("Message Factories", () => {
  it("should create INIT_TRACKING message", () => {
    const msg = createInitTrackingMessage();
    expect(msg.type).toBe(MessageType.INIT_TRACKING);
  });

  it("should create STOP_TRACKING message", () => {
    const msg = createStopTrackingMessage();
    expect(msg.type).toBe(MessageType.STOP_TRACKING);
  });

  it("should create TOGGLE_TRACKING message", () => {
    const msg = createToggleTrackingMessage();
    expect(msg.type).toBe(MessageType.TOGGLE_TRACKING);
  });

  it("should create GET_STATUS message", () => {
    const msg = createGetStatusMessage();
    expect(msg.type).toBe(MessageType.GET_STATUS);
  });

  it("should create GET_SETTINGS message", () => {
    const msg = createGetSettingsMessage();
    expect(msg.type).toBe(MessageType.GET_SETTINGS);
  });

  it("should create UPDATE_SETTINGS message with payload", () => {
    const msg = createUpdateSettingsMessage({ headYawThreshold: 30, enabled: false });
    expect(msg.type).toBe(MessageType.UPDATE_SETTINGS);
    if (msg.type === MessageType.UPDATE_SETTINGS) {
      expect(msg.payload.headYawThreshold).toBe(30);
      expect(msg.payload.enabled).toBe(false);
    }
  });

  it("should create TRACKING_STATUS message with payload", () => {
    const msg = createTrackingStatusMessage({
      isRunning: true,
      hasVideo: true,
      platform: "youtube",
    });
    expect(msg.type).toBe(MessageType.TRACKING_STATUS);
    if (msg.type === MessageType.TRACKING_STATUS) {
      expect(msg.payload.isRunning).toBe(true);
      expect(msg.payload.platform).toBe("youtube");
    }
  });
});

describe("sendToBackground", () => {
  it("should call chrome.runtime.sendMessage", async () => {
    const mockSendMessage = chrome.runtime.sendMessage as ReturnType<typeof vi.fn>;
    mockSendMessage.mockImplementation((_msg: unknown, callback?: (response?: unknown) => void) => {
      if (callback) callback({ ok: true });
    });

    const result = await sendToBackground(createGetStatusMessage());
    expect(mockSendMessage).toHaveBeenCalledWith(
      { type: MessageType.GET_STATUS },
      expect.any(Function),
    );
    expect(result).toEqual({ ok: true });
  });

  it("should reject on chrome.runtime.lastError", async () => {
    const mockSendMessage = chrome.runtime.sendMessage as ReturnType<typeof vi.fn>;
    mockSendMessage.mockImplementation((_msg: unknown, callback?: (response?: unknown) => void) => {
      // Simulate lastError
      Object.defineProperty(chrome.runtime, "lastError", {
        value: { message: "Extension context invalidated" },
        configurable: true,
      });
      if (callback) callback(undefined);
    });

    await expect(sendToBackground(createGetStatusMessage())).rejects.toThrow(
      "Extension context invalidated",
    );

    // Reset lastError
    Object.defineProperty(chrome.runtime, "lastError", {
      value: null,
      configurable: true,
    });
  });
});

describe("sendToTab", () => {
  it("should call chrome.tabs.sendMessage with tabId", async () => {
    const mockSendMessage = chrome.tabs.sendMessage as ReturnType<typeof vi.fn>;
    mockSendMessage.mockImplementation(
      (_tabId: number, _msg: unknown, callback?: (response?: unknown) => void) => {
        if (callback) callback({ isRunning: true });
      },
    );

    const result = await sendToTab(42, createGetStatusMessage());
    expect(mockSendMessage).toHaveBeenCalledWith(42, { type: MessageType.GET_STATUS }, expect.any(Function));
    expect(result).toEqual({ isRunning: true });
  });
});

describe("sendToActiveTab", () => {
  it("should query for active tab and send message", async () => {
    const mockQuery = chrome.tabs.query as ReturnType<typeof vi.fn>;
    mockQuery.mockResolvedValue([{ id: 7 }]);

    const mockSendMessage = chrome.tabs.sendMessage as ReturnType<typeof vi.fn>;
    mockSendMessage.mockImplementation(
      (_tabId: number, _msg: unknown, callback?: (response?: unknown) => void) => {
        if (callback) callback({ ok: true });
      },
    );

    const result = await sendToActiveTab(createGetStatusMessage());
    expect(mockQuery).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(mockSendMessage).toHaveBeenCalledWith(7, expect.any(Object), expect.any(Function));
    expect(result).toEqual({ ok: true });
  });

  it("should throw when no active tab", async () => {
    const mockQuery = chrome.tabs.query as ReturnType<typeof vi.fn>;
    mockQuery.mockResolvedValue([]);

    await expect(sendToActiveTab(createGetStatusMessage())).rejects.toThrow("No active tab found");
  });
});

describe("onMessage", () => {
  it("should register a message listener", () => {
    const handler = vi.fn();
    onMessage(handler);
    expect(chrome.runtime.onMessage.addListener).toHaveBeenCalled();
  });
});
