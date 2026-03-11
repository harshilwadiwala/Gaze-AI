# Privacy Policy — Gaze AI 2.0

**Last updated:** March 11, 2026

## Summary

Gaze AI is a browser extension that uses your webcam to detect where you're looking, so it can automatically pause and resume videos. **All processing happens locally on your device.** We do not collect, store, transmit, or share any personal data, camera footage, or browsing activity.

---

## 1. What Data We Access

### Camera
- Gaze AI requests webcam access to detect your face and eye position using MediaPipe FaceLandmarker.
- The camera feed is processed **entirely on your device** using WebAssembly (WASM). No video frames are ever recorded, stored, or sent anywhere.
- Camera access is only active while tracking is running. When you stop tracking or close the tab, the camera stream is immediately terminated.

### Browsing Activity
- Gaze AI detects whether the current page contains a video element. It does **not** read page content, form data, passwords, or any other page information.
- The URL of pages where you use Gaze AI is stored **locally** in your browser's extension storage for analytics (session history). This data never leaves your device.

### Extension Storage
- Your settings (sensitivity thresholds, UI preferences) are stored in `chrome.storage.local`.
- Session statistics (focus time, distraction count, focus score) are stored locally for your personal analytics dashboard.
- All stored data can be cleared at any time via Chrome's extension settings.

---

## 2. What We Do NOT Do

- ❌ **No camera recording** — Video frames are processed in real-time and immediately discarded.
- ❌ **No data transmission** — No data is sent to any server, API, or third party.
- ❌ **No tracking** — No analytics, telemetry, crash reporting, or usage tracking.
- ❌ **No cookies** — We do not use cookies or any tracking mechanisms.
- ❌ **No account required** — Gaze AI works entirely offline with no sign-up.
- ❌ **No third-party scripts** — No ads, analytics SDKs, or external services.

---

## 3. Permissions Explained

| Permission | Why |
|---|---|
| `activeTab` | To detect video elements on the current page and control playback |
| `storage` | To save your settings and session history locally |
| `host_permissions` (YouTube, Udemy, Coursera, Netflix) | To inject the content script that detects and controls videos on these platforms |

---

## 4. Data Retention

- All data is stored in `chrome.storage.local` on your device.
- Session history is capped at 500 sessions and 90 days of daily statistics.
- You can delete all data at any time via Chrome → Extensions → Gaze AI → Details → Clear data.

---

## 5. Children's Privacy

Gaze AI does not knowingly collect any information from children under 13. The extension processes no personal data of any kind.

---

## 6. Open Source

Gaze AI 2.0 is open-source software. You can audit the complete source code to verify these privacy claims.

---

## 7. Changes to This Policy

If we make changes to this privacy policy, we will update the "Last updated" date above. Significant changes will be communicated via the extension's options page.

---

## 8. Contact

If you have questions about this privacy policy, please open an issue on the project's GitHub repository.
