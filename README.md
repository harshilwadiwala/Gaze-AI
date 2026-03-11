# Gaze AI 2.0

> Automatically pause videos when you look away. Resume when you look back. Powered by on-device AI.

[![Chrome Web Store](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald)]()
[![Tests](https://img.shields.io/badge/Tests-129%20passing-brightgreen)]()

## What is Gaze AI?

Gaze AI is a Chrome extension that uses your webcam and MediaPipe's face landmark detection to determine if you're looking at the screen. When you look away, your video pauses. When you look back, it resumes automatically.

**All processing happens locally on your device.** No data is ever sent anywhere.

## Features

- 🎯 **Real-time gaze detection** — MediaPipe FaceLandmarker with iris tracking
- ▶️ **Auto pause/play** — Videos pause when you look away, resume when you return
- 🌐 **Multi-platform** — YouTube, Udemy, Coursera, Netflix, and any HTML5 video
- 📊 **Focus analytics** — Track your attention score, focus time, and distraction patterns
- ⚡ **Lightweight** — ~12 FPS detection at <15% CPU usage
- 🔒 **100% private** — No data leaves your device. Ever.
- 🎨 **Customizable** — Sensitivity sliders, overlay position, notification preferences
- 🧩 **Shadow DOM overlay** — Non-intrusive status indicator isolated from page styles

## Quick Start

1. Install from Chrome Web Store (or load unpacked from `dist/`)
2. Navigate to a video page (YouTube, etc.)
3. Click the Gaze AI icon → **Start**
4. Allow camera access
5. Watch your video — it pauses when you look away!

## Development

### Prerequisites
- Node.js 20+
- pnpm 9+

### Setup
```bash
pnpm install
pnpm test          # 129 tests
pnpm type-check    # TypeScript strict
pnpm build         # Production build → dist/
```

### Load Extension
1. `pnpm build`
2. Open `chrome://extensions`
3. Enable "Developer mode"
4. Click "Load unpacked" → select `dist/` folder

### Tech Stack
- **TypeScript 5.9+** — strict mode, `noUncheckedIndexedAccess`
- **Vite 6** + `@crxjs/vite-plugin` — Chrome extension builds with HMR
- **React 19** + **Zustand 5** — Popup UI
- **@mediapipe/tasks-vision** — FaceLandmarker (WASM, GPU-accelerated)
- **Zod** — Runtime schema validation at storage boundaries
- **Tailwind CSS 3** — Popup and overlay styling
- **Vitest** — 129 unit + integration tests
- **Shadow DOM** — Overlay style isolation

## Architecture

```
src/
├── shared/           # Types, schemas, messaging, storage, utils
├── content/          # Content script (camera, gaze, attention, video control, overlay)
├── background/       # Service worker (message router, badge, keep-alive)
├── popup/            # React popup (status, analytics, settings)
│   └── components/   # Header, StatusCard, QuickStats, AnalyticsView, SettingsView, TabBar
├── options/          # Options/welcome page
├── analytics/        # Session tracking and daily stats
└── store/            # Zustand state management
```

### Pipeline
```
Webcam → Camera → GazeEngine (MediaPipe) → AttentionEngine (state machine) → VideoController
                                                                            → Overlay (Shadow DOM)
                                                                            → AnalyticsTracker
```

## Supported Platforms

| Platform | Detection Method |
|----------|-----------------|
| YouTube | `#movie_player` API + `<video>` |
| Udemy | `.video-player video` |
| Coursera | `.video-container video` |
| Netflix | `.watch-video video` |
| Generic | Any `<video>` element |

## Privacy

All processing happens locally using WebAssembly. No camera frames are recorded or transmitted. See [PRIVACY.md](PRIVACY.md) for details.

## License

MIT
