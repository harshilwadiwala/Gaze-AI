/**
 * Vitest setup — Chrome API mocks
 * Provides global chrome.* API stubs for unit tests.
 */

import { vi } from "vitest";

// Mock chrome.storage.local
const storageData: Record<string, unknown> = {};

const mockStorageLocal = {
  get: vi.fn((keys: string | string[] | Record<string, unknown>, callback?: (result: Record<string, unknown>) => void) => {
    const keysArray = typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
    const result: Record<string, unknown> = {};
    for (const key of keysArray) {
      if (key in storageData) {
        result[key] = storageData[key];
      }
    }
    if (callback) callback(result);
    return Promise.resolve(result);
  }),
  set: vi.fn((items: Record<string, unknown>, callback?: () => void) => {
    Object.assign(storageData, items);
    if (callback) callback();
    return Promise.resolve();
  }),
  remove: vi.fn((keys: string | string[], callback?: () => void) => {
    const keysArray = typeof keys === "string" ? [keys] : keys;
    for (const key of keysArray) {
      delete storageData[key];
    }
    if (callback) callback();
    return Promise.resolve();
  }),
  clear: vi.fn((callback?: () => void) => {
    for (const key of Object.keys(storageData)) {
      delete storageData[key];
    }
    if (callback) callback();
    return Promise.resolve();
  }),
  getBytesInUse: vi.fn((_keys: unknown, callback?: (bytes: number) => void) => {
    const bytes = JSON.stringify(storageData).length;
    if (callback) callback(bytes);
    return Promise.resolve(bytes);
  }),
};

// Mock chrome.runtime
const messageListeners: Array<(message: unknown, sender: unknown, sendResponse: (response?: unknown) => void) => boolean | void> = [];

const mockRuntime = {
  sendMessage: vi.fn((message: unknown, callback?: (response?: unknown) => void) => {
    if (callback) callback(undefined);
    return Promise.resolve(undefined);
  }),
  onMessage: {
    addListener: vi.fn((listener: typeof messageListeners[0]) => {
      messageListeners.push(listener);
    }),
    removeListener: vi.fn((listener: typeof messageListeners[0]) => {
      const idx = messageListeners.indexOf(listener);
      if (idx >= 0) messageListeners.splice(idx, 1);
    }),
  },
  lastError: null as chrome.runtime.LastError | null,
  getURL: vi.fn((path: string) => `chrome-extension://mock-id/${path}`),
  getManifest: vi.fn(() => ({
    name: "Gaze AI",
    version: "2.0.0",
    manifest_version: 3,
  })),
};

// Mock chrome.tabs
const mockTabs = {
  query: vi.fn(() => Promise.resolve([{ id: 1, url: "https://youtube.com" }])),
  sendMessage: vi.fn((_tabId: number, _message: unknown, callback?: (response?: unknown) => void) => {
    if (callback) callback(undefined);
    return Promise.resolve(undefined);
  }),
  onRemoved: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
  onUpdated: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
};

// Mock chrome.action
const mockAction = {
  setBadgeText: vi.fn(),
  setBadgeBackgroundColor: vi.fn(),
};

// Mock chrome.alarms
const mockAlarms = {
  create: vi.fn(),
  clear: vi.fn(),
  onAlarm: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
};

// Assemble the mock chrome object
const mockChrome = {
  storage: {
    local: mockStorageLocal,
    sync: mockStorageLocal,
  },
  runtime: mockRuntime,
  tabs: mockTabs,
  action: mockAction,
  alarms: mockAlarms,
};

// Assign to global
Object.defineProperty(globalThis, "chrome", {
  value: mockChrome,
  writable: true,
  configurable: true,
});

// Helper to clear storage between tests
export function clearMockStorage(): void {
  for (const key of Object.keys(storageData)) {
    delete storageData[key];
  }
}

// Helper to set mock storage data
export function setMockStorage(data: Record<string, unknown>): void {
  Object.assign(storageData, data);
}

// Helper to get current mock storage
export function getMockStorage(): Record<string, unknown> {
  return { ...storageData };
}

// Helper to clear message listeners
export function clearMessageListeners(): void {
  messageListeners.length = 0;
}

// Reset all mocks before each test
beforeEach(() => {
  vi.clearAllMocks();
  clearMockStorage();
  clearMessageListeners();
});
