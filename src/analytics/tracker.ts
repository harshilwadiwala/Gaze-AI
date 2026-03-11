/**
 * Gaze AI 2.0 — Analytics Tracker
 * Collects and aggregates focus/attention metrics per session.
 * Functional module.
 */

import type { SessionData, VideoPlatform, AttentionEngineState } from "@/shared/types";
import {
  saveSession,
  updateDailyStats,
  setCurrentSession,
  generateSessionId,
} from "@/shared/storage";
import {
  getTotalFocusTime,
  getDistractionCount,
  getDistractionHistory,
  getFocusScore,
} from "@/content/attention-engine";

export interface AnalyticsTrackerHandle {
  startSession(url: string, platform: VideoPlatform): SessionData;
  updateFromState(state: AttentionEngineState, videoProgress: number): SessionData | null;
  endSession(state: AttentionEngineState, videoProgress: number): Promise<SessionData | null>;
  getCurrentSession(): SessionData | null;
  isActive(): boolean;
}

/**
 * Create an analytics tracker for a single content script lifecycle.
 */
export function createAnalyticsTracker(): AnalyticsTrackerHandle {
  let session: SessionData | null = null;
  let isTracking = false;

  const handle: AnalyticsTrackerHandle = {
    startSession(url: string, platform: VideoPlatform): SessionData {
      session = {
        id: generateSessionId(),
        startTime: Date.now(),
        endTime: null,
        url,
        platform,
        totalDuration: 0,
        focusTime: 0,
        distractionCount: 0,
        distractionEvents: [],
        completionRate: 0,
        focusScore: 0,
      };

      isTracking = true;
      void setCurrentSession(session);

      return { ...session };
    },

    updateFromState(state: AttentionEngineState, videoProgress: number): SessionData | null {
      if (!session || !isTracking) return null;

      const now = Date.now();
      session.totalDuration = now - session.startTime;
      session.focusTime = getTotalFocusTime(state);
      session.distractionCount = getDistractionCount(state);
      session.distractionEvents = [...getDistractionHistory(state)];
      session.completionRate = Math.round(videoProgress * 100);
      session.focusScore = getFocusScore(state);

      void setCurrentSession(session);
      return { ...session };
    },

    async endSession(
      state: AttentionEngineState,
      videoProgress: number,
    ): Promise<SessionData | null> {
      if (!session) return null;

      handle.updateFromState(state, videoProgress);
      session.endTime = Date.now();
      session.totalDuration = session.endTime - session.startTime;

      const finalSession = { ...session };

      try {
        await saveSession(finalSession);
        await updateDailyStats(finalSession);
        await setCurrentSession(null);
      } catch {
        // Swallow storage errors
      }

      session = null;
      isTracking = false;

      return finalSession;
    },

    getCurrentSession(): SessionData | null {
      return session ? { ...session } : null;
    },

    isActive(): boolean {
      return isTracking;
    },
  };

  return handle;
}
