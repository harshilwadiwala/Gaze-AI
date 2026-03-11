import React from "react";
import { useStore } from "@/store/use-store";
import { MessageType } from "@/shared/types";
import type { GazeSettings, OverlayPosition } from "@/shared/types";

function updateSetting(key: keyof GazeSettings, value: unknown) {
  const { setSettings } = useStore.getState();
  setSettings({ [key]: value } as Partial<GazeSettings>);
  chrome.runtime.sendMessage({
    type: MessageType.UPDATE_SETTINGS,
    payload: { [key]: value },
  });
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  settingKey: keyof GazeSettings;
}

const Slider: React.FC<SliderProps> = ({ label, value, min, max, step, unit, settingKey }) => (
  <div className="flex items-center justify-between py-2">
    <div className="flex-1">
      <div className="text-xs text-white">{label}</div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => updateSetting(settingKey, Number(e.target.value))}
        className="w-full h-1 mt-1 bg-slate-600 rounded-lg appearance-none cursor-pointer accent-emerald-500"
      />
    </div>
    <span className="text-xs text-slate-400 ml-3 w-12 text-right">
      {value}{unit}
    </span>
  </div>
);

interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  settingKey: keyof GazeSettings;
}

const Toggle: React.FC<ToggleProps> = ({ label, description, checked, settingKey }) => (
  <div className="flex items-center justify-between py-2">
    <div>
      <div className="text-xs text-white">{label}</div>
      {description && <div className="text-[10px] text-slate-500">{description}</div>}
    </div>
    <button
      onClick={() => updateSetting(settingKey, !checked)}
      className={`relative w-9 h-5 rounded-full transition-colors ${
        checked ? "bg-emerald-500" : "bg-slate-600"
      }`}
    >
      <div
        className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  </div>
);

export const SettingsView: React.FC = () => {
  const { settings } = useStore();

  return (
    <div className="space-y-4">
      {/* Core */}
      <div className="bg-slate-800 rounded-xl p-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          Core
        </h3>
        <Toggle label="Enabled" description="Master switch" checked={settings.enabled} settingKey="enabled" />
        <Toggle label="Auto-Start" description="Begin tracking when video detected" checked={settings.autoStart} settingKey="autoStart" />
      </div>

      {/* Sensitivity */}
      <div className="bg-slate-800 rounded-xl p-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          Sensitivity
        </h3>
        <Slider label="Head Yaw Threshold" value={settings.headYawThreshold} min={10} max={45} step={1} unit="°" settingKey="headYawThreshold" />
        <Slider label="Head Pitch Threshold" value={settings.headPitchThreshold} min={10} max={45} step={1} unit="°" settingKey="headPitchThreshold" />
        <Slider label="Eye Deviation" value={settings.eyeDeviationThreshold} min={0.15} max={0.8} step={0.05} unit="" settingKey="eyeDeviationThreshold" />
        <Slider label="Resume Delay" value={settings.resumeDelay} min={0} max={3000} step={100} unit="ms" settingKey="resumeDelay" />
      </div>

      {/* Detection */}
      <div className="bg-slate-800 rounded-xl p-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          Detection
        </h3>
        <Slider label="Detection FPS" value={settings.detectionFps} min={5} max={24} step={1} unit=" fps" settingKey="detectionFps" />
        <Slider label="Smoothing Frames" value={settings.smoothingFrames} min={1} max={15} step={1} unit="" settingKey="smoothingFrames" />
      </div>

      {/* UI */}
      <div className="bg-slate-800 rounded-xl p-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          Display
        </h3>
        <Toggle label="Show Overlay" description="Floating status indicator" checked={settings.showOverlay} settingKey="showOverlay" />
        <Toggle label="Show Notifications" description="Toast when pausing/resuming" checked={settings.showNotifications} settingKey="showNotifications" />

        <div className="flex items-center justify-between py-2">
          <div className="text-xs text-white">Overlay Position</div>
          <select
            value={settings.overlayPosition}
            onChange={(e) => updateSetting("overlayPosition", e.target.value as OverlayPosition)}
            className="bg-slate-700 text-xs text-white rounded px-2 py-1 border border-slate-600"
          >
            <option value="top-left">Top Left</option>
            <option value="top-right">Top Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="bottom-right">Bottom Right</option>
          </select>
        </div>
      </div>
    </div>
  );
};
