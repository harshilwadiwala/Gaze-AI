import React from "react";
import ReactDOM from "react-dom/client";

const OptionsPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-900 text-white p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center text-2xl">
            👁
          </div>
          <div>
            <h1 className="text-2xl font-bold">Gaze AI 2.0</h1>
            <p className="text-slate-400 text-sm">Attention-Aware Video Controller</p>
          </div>
        </div>

        <div className="bg-slate-800 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Getting Started</h2>
          <ol className="space-y-3 text-sm text-slate-300">
            <li>1. Navigate to a video page (YouTube, Udemy, Coursera, Netflix)</li>
            <li>2. Click the Gaze AI icon in your toolbar</li>
            <li>3. Click "Start" to enable attention tracking</li>
            <li>4. Allow camera access when prompted</li>
            <li>5. Watch your video — it pauses when you look away!</li>
          </ol>
        </div>

        <div className="bg-slate-800 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Privacy</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>✅ All processing happens locally on your device</li>
            <li>✅ Camera feed is never recorded or transmitted</li>
            <li>✅ Only aggregated statistics are stored</li>
            <li>❌ No telemetry, tracking, or data sharing</li>
          </ul>
        </div>

        <div className="bg-slate-800 rounded-xl p-6">
          <h2 className="text-lg font-semibold mb-4">About</h2>
          <p className="text-sm text-slate-400">
            Gaze AI uses MediaPipe FaceLandmarker to detect face landmarks and iris position
            in real-time. When you look away from the screen, the video automatically pauses.
            Look back and it resumes. Built for focus, learning retention, and productivity.
          </p>
          <p className="text-xs text-slate-500 mt-4">Version 1.0.0 · MIT License</p>
        </div>
      </div>
    </div>
  );
};

const root = document.getElementById("root");
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <OptionsPage />
    </React.StrictMode>,
  );
}
