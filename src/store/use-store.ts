/**
 * Gaze AI 2.0 — Zustand Store (v5)
 * Global state for the popup UI.
 */

import { create } from "zustand";
import type { GazeSettings, SessionData, DailyStat } from "@/shared/types";
import { AttentionState } from "@/shared/types";
import { DEFAULT_SETTINGS } from "@/shared/constants";

export interface TrackingStatus {
  isRunning: boolean;
  hasVideo: boolean;
  isPlaying: boolean;
  attentionState: AttentionState;
  focusScore: number;
  distractionCount: number;
  focusTime: number;
  platform: string;
  session: SessionData | null;
  cameraActive: boolean;
  error?: string;
}

interface GazeStore {
  // Status
  status: TrackingStatus;
  setStatus: (status: Partial<TrackingStatus>) => void;

  // Settings
  settings: GazeSettings;
  setSettings: (settings: Partial<GazeSettings>) => void;

  // Analytics
  sessions: SessionData[];
  setSessions: (sessions: SessionData[]) => void;
  dailyStats: DailyStat[];
  setDailyStats: (stats: DailyStat[]) => void;

  // UI
  activeTab: "home" | "analytics" | "settings";
  setActiveTab: (tab: "home" | "analytics" | "settings") => void;
  isLoading: boolean;
  setLoading: (loading: boolean) => void;
}

export const useStore = create<GazeStore>((set) => ({
  status: {
    isRunning: false,
    hasVideo: false,
    isPlaying: false,
    attentionState: AttentionState.INITIALIZING,
    focusScore: 0,
    distractionCount: 0,
    focusTime: 0,
    platform: "unknown",
    session: null,
    cameraActive: false,
  },
  setStatus: (updates) =>
    set((state) => ({
      status: { ...state.status, ...updates },
    })),

  settings: DEFAULT_SETTINGS,
  setSettings: (updates) =>
    set((state) => ({
      settings: { ...state.settings, ...updates },
    })),

  sessions: [],
  setSessions: (sessions) => set({ sessions }),
  dailyStats: [],
  setDailyStats: (dailyStats) => set({ dailyStats }),

  activeTab: "home",
  setActiveTab: (activeTab) => set({ activeTab }),
  isLoading: true,
  setLoading: (isLoading) => set({ isLoading }),
}));
