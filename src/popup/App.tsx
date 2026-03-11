/**
 * Gaze AI 2.0 — Main Popup App
 */

import React, { useEffect, useCallback } from "react";
import { useStore } from "@/store/use-store";
import { MessageType } from "@/shared/types";
import { Header } from "./components/Header";
import { StatusCard } from "./components/StatusCard";
import { QuickStats } from "./components/QuickStats";
import { AnalyticsView } from "./components/AnalyticsView";
import { SettingsView } from "./components/SettingsView";
import { TabBar } from "./components/TabBar";

function sendMessage(message: { type: string; payload?: unknown }): Promise<unknown> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response: unknown) => {
      if (chrome.runtime.lastError) {
        resolve({ error: chrome.runtime.lastError.message });
      } else {
        resolve(response);
      }
    });
  });
}

const App: React.FC = () => {
  const { activeTab, setStatus, setSettings, setLoading, setSessions, setDailyStats } = useStore();

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const statusResponse = (await sendMessage({ type: MessageType.GET_STATUS })) as Record<
        string,
        unknown
      >;
      if (statusResponse && !statusResponse.error) {
        setStatus(statusResponse as Parameters<typeof setStatus>[0]);
      }

      const settingsResponse = await sendMessage({ type: MessageType.GET_SETTINGS });
      if (settingsResponse) {
        setSettings(settingsResponse as Parameters<typeof setSettings>[0]);
      }

      const analyticsResponse = (await sendMessage({ type: MessageType.GET_ANALYTICS })) as {
        sessions?: unknown[];
        dailyStats?: unknown[];
      };
      if (analyticsResponse) {
        setSessions((analyticsResponse.sessions ?? []) as Parameters<typeof setSessions>[0]);
        setDailyStats((analyticsResponse.dailyStats ?? []) as Parameters<typeof setDailyStats>[0]);
      }
    } catch {
      // Swallow errors on data load
    }

    setLoading(false);
  }, [setStatus, setSettings, setLoading, setSessions, setDailyStats]);

  useEffect(() => {
    void loadData();

    const interval = setInterval(async () => {
      if (useStore.getState().activeTab === "home") {
        try {
          const status = (await sendMessage({ type: MessageType.GET_STATUS })) as Record<
            string,
            unknown
          >;
          if (status && !status.error) {
            setStatus(status as Parameters<typeof setStatus>[0]);
          }
        } catch {
          // Swallow polling errors
        }
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [loadData, setStatus]);

  return (
    <div className="flex flex-col h-full min-h-[500px] bg-slate-900">
      <Header />

      <main className="flex-1 overflow-y-auto px-4 pb-4">
        {activeTab === "home" && (
          <div className="space-y-3 animate-fade-in">
            <StatusCard />
            <QuickStats />
          </div>
        )}

        {activeTab === "analytics" && (
          <div className="animate-fade-in">
            <AnalyticsView />
          </div>
        )}

        {activeTab === "settings" && (
          <div className="animate-fade-in">
            <SettingsView />
          </div>
        )}
      </main>

      <TabBar />
    </div>
  );
};

export default App;
