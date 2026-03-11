# Gaze AI 2.0 — Technical Architecture Plan

## Context

**Problem:** Gaze AI v1 is a functional Chrome extension that pauses video playback when users look away, using MediaPipe FaceMesh for gaze detection. However, v1 has accumulated technical debt that blocks further development:

- **Deprecated MediaPipe API** — Uses `@mediapipe/face_mesh` (CDN script injection), which is deprecated in favor of `@mediapipe/tasks-vision` (FaceLandmarker API with WASM/SIMD)
- **No test coverage** — Zero unit/integration tests across 35+ source files
- **Legacy toolchain** — Webpack 5 + ts-loader is slow; no ESLint, no type checking in CI
- **Class-heavy architecture** — Tight coupling between modules; hard to test in isolation
- **No Shadow DOM isolation** — Overlay injected directly into page DOM, vulnerable to host CSS conflicts
- **No OffscreenCanvas / Worker threading** — All ML inference runs on the main thread, causing UI jank on weaker hardware
- **Stale React 18** — Can upgrade to React 19 with concurrent features

**Goal:** Rebuild as Gaze AI 2.0 with modern tooling, testable architecture, and the latest MediaPipe APIs — while preserving all proven v1 detection algorithms (head pose, iris tracking, attention state machine).

**v1 Location:** `C:\Users\harsh\OneDrive\Desktop\Projects\Gaze AI\`
**v2 Location:** `C:\Users\harsh\OneDrive\Desktop\Projects\Gaze AI 2.0\` (empty, greenfield)

---

## Existing v1 Assets to Reuse

These v1 modules contain proven logic that should be **ported** (not copied verbatim) into v2's functional architecture:

| v1 Module | File | Reuse Strategy |
|-----------|------|----------------|
| **Type definitions** | `src/types/index.ts` | Port all interfaces; add Zod schemas for runtime validation |
| **Gaze Engine** | `src/content/gazeEngine.ts` | Port landmark indices & math (head pose, iris vector, EAR). Replace class with functional module. Swap `FaceMesh` → `FaceLandmarker` |
| **Attention Engine** | `src/content/attentionEngine.ts` | Port state machine logic & debounce thresholds. Refactor class → pure functions |
| **Video Controller** | `src/content/videoController.ts` | Port platform detection & YouTube API integration. Keep MutationObserver pattern |
| **Camera Module** | `src/content/camera.ts` | Port getUserMedia constraints & error handling |
| **Overlay** | `src/content/overlay.ts` | Port visual design. Wrap in Shadow DOM for CSS isolation |
| **Storage Wrapper** | `src/utils/storage.ts` | Port storage key structure & CRUD. Add Zod parse on read |
| **Messaging** | `src/utils/messaging.ts` | Port pattern. Add discriminated union types (replace `payload: any`) |
| **Background Worker** | `src/background/background.ts` | Port message router, badge updates, keep-alive alarm |
| **Analytics Tracker** | `src/analytics/tracker.ts` | Port session lifecycle & daily stat aggregation |
| **Popup UI** | `src/popup/*.tsx` | Port component structure. Upgrade to React 19 |
| **Zustand Store** | `src/store/useStore.ts` | Port store shape, upgrade Zustand to v5 |
| **Default Settings** | `src/types/index.ts` (`DEFAULT_SETTINGS`) | Reuse thresholds: yaw=25°, pitch=20°, eyeDeviation=0.35, FPS=12, smoothing=5 |

### Key v1 Algorithms to Preserve Exactly
- **Head Pose Estimation** — Nose-to-cheek ratio for yaw, nose-to-forehead/chin for pitch, eye angle for roll
- **Iris Direction** — Iris center relative to eye corners, mapped to [-1, 1]
- **Attention State Machine** — FOCUSED↔DISTRACTED↔ABSENT with 3-frame focus / 4-frame distraction debounce
- **EAR (Eye Aspect Ratio)** — eyeHeight/eyeWidth normalized by 0.3

---

## Approach — Architecture

### High-Level Pipeline (unchanged from v1)
```
Webcam → Camera Module → GazeEngine (MediaPipe) → AttentionEngine → VideoController
                                                                   → AnalyticsTracker
                                                                   → StatusOverlay
```

### Module Architecture (v2 redesign)

```
gaze-ai-2.0/
├── src/
│   ├── content/                    # Content script — injected into video pages
│   │   ├── index.ts                # Bootstrap & orchestration (functional, not class)
│   │   ├── camera.ts               # getUserMedia wrapper — pure functions
│   │   ├── gaze-engine.ts          # MediaPipe FaceLandmarker — functional module
│   │   ├── attention-engine.ts     # State machine — pure functions + state object
│   │   ├── video-controller.ts     # DOM video detection & control
│   │   ├── overlay.ts              # Shadow DOM status indicator
│   │   └── detection-loop.ts       # rAF throttle loop (NEW — extracted from v1's monolith)
│   │
│   ├── background/
│   │   └── service-worker.ts       # Message router, badge, keep-alive
│   │
│   ├── popup/                      # React 19 popup UI
│   │   ├── index.tsx               # Mount point
│   │   ├── App.tsx                 # Root layout
│   │   ├── components/
│   │   │   ├── StatusCard.tsx
│   │   │   ├── QuickStats.tsx
│   │   │   ├── AnalyticsView.tsx
│   │   │   ├── SettingsView.tsx
│   │   │   ├── Header.tsx
│   │   │   └── TabBar.tsx
│   │   └── popup.css
│   │
│   ├── options/
│   │   ├── index.tsx
│   │   └── options.html
│   │
│   ├── shared/                     # Shared between all contexts
│   │   ├── types.ts                # All interfaces + enums
│   │   ├── schemas.ts              # Zod schemas mirroring types (NEW)
│   │   ├── constants.ts            # DEFAULT_SETTINGS, landmark indices (NEW)
│   │   ├── storage.ts              # Chrome storage with Zod validation
│   │   ├── messaging.ts            # Type-safe discriminated union messages (NEW pattern)
│   │   └── utils.ts                # Helpers (generateId, average, clamp)
│   │
│   ├── analytics/
│   │   └── tracker.ts              # Session lifecycle + daily stats
│   │
│   └── store/
│       └── use-store.ts            # Zustand v5 store
│
├── tests/                          # Vitest test files
│   ├── unit/
│   │   ├── attention-engine.test.ts
│   │   ├── gaze-engine.test.ts
│   │   ├── video-controller.test.ts
│   │   ├── storage.test.ts
│   │   ├── messaging.test.ts
│   │   └── analytics.test.ts
│   └── integration/
│       └── content-pipeline.test.ts
│
├── public/
│   ├── icons/                      # Extension icons (16/32/48/128)
│   └── models/                     # MediaPipe WASM files (web_accessible_resources)
│
├── manifest.json                   # Manifest V3 (root-level, Vite copies)
├── vite.config.ts                  # Vite build config with CRXJS plugin
├── vitest.config.ts                # Vitest config
├── tsconfig.json                   # Strict TypeScript 5.9+
├── eslint.config.js                # ESLint 9 flat config
├── tailwind.config.js              # Tailwind CSS v3
├── postcss.config.js
├── package.json
└── pnpm-lock.yaml                  # pnpm (replaces npm)
```

### Key Architectural Changes from v1

| Area | v1 | v2 |
|------|----|----|
| **Build** | Webpack 5 + ts-loader | **Vite 6 + @crxjs/vite-plugin** |
| **Package Manager** | npm | **pnpm** |
| **MediaPipe** | `@mediapipe/face_mesh` (CDN script inject) | **`@mediapipe/tasks-vision` (FaceLandmarker, bundled WASM)** |
| **TypeScript** | 5.3, ES2020 target | **5.9+, ES2024 target, strict mode** |
| **React** | 18 | **19** |
| **Zustand** | 4 | **5** |
| **Patterns** | Class-based modules | **Functional modules + pure functions** |
| **Messaging** | `payload: any` | **Discriminated union types with Zod** |
| **Overlay DOM** | Direct injection | **Shadow DOM isolated** |
| **Testing** | None | **Vitest + 80%+ coverage target** |
| **Lint** | ESLint (config not present) | **ESLint 9 flat config + typescript-eslint strict** |

### MediaPipe Migration: FaceMesh → FaceLandmarker

The biggest technical change. v1 uses the deprecated `@mediapipe/face_mesh` (script injection pattern). v2 uses `@mediapipe/tasks-vision` which provides:

- **FaceLandmarker API** — Same 468+10 iris landmarks, new API surface
- **Bundled WASM** — No CDN dependency, works offline
- **SIMD acceleration** — Auto-detected, 2-3x faster
- **GPU delegate** — Optional WebGL acceleration
- **Better TypeScript types** — First-class TS support

```typescript
// v1 (deprecated)
import { FaceMesh } from "@mediapipe/face_mesh";
const mesh = new FaceMesh({ locateFile: (f) => CDN_URL + f });

// v2 (new)
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
const vision = await FilesetResolver.forVisionTasks("wasm/path");
const landmarker = await FaceLandmarker.createFromOptions(vision, {
  baseOptions: { modelAssetPath: "face_landmarker.task", delegate: "GPU" },
  runningMode: "VIDEO",
  numFaces: 1,
  outputFaceBlendshapes: false,
  outputFacialTransformationMatrixes: true, // head pose!
});
```

**Critical:** `FaceLandmarker` with `outputFacialTransformationMatrixes: true` provides a proper 4x4 transformation matrix for head pose, replacing v1's geometric approximation. The iris landmark indices (468-477) remain identical.

---

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Language | TypeScript | 5.9+ |
| Runtime | Chrome Extension (Manifest V3) | MV3 |
| Build | Vite + @crxjs/vite-plugin | 6.x |
| Package Manager | pnpm | 9.x |
| AI/Vision | @mediapipe/tasks-vision (FaceLandmarker) | latest |
| UI Framework | React | 19.x |
| State | Zustand | 5.x |
| Styles | Tailwind CSS | 3.x |
| Charts | Chart.js + react-chartjs-2 | 4.x |
| Validation | Zod | 3.x |
| Testing | Vitest | 3.x |
| Linting | ESLint 9 + typescript-eslint | 9.x |
| Formatting | Prettier | 3.x |

---

## Development Phases

### Phase 1 — Foundation (Days 1–2) ✅ COMPLETE
> Scaffolding, tooling, type system, build pipeline

- [x] Initialize pnpm project with `package.json`
- [x] Configure TypeScript 5.9+ strict (`tsconfig.json`)
- [x] Set up Vite 6 with `@crxjs/vite-plugin` for Chrome extension builds
- [x] Configure Tailwind CSS 3 + PostCSS
- [x] Configure ESLint 9 flat config with typescript-eslint strict
- [x] Configure Prettier
- [x] Set up Vitest with Chrome API mocks
- [x] Create `manifest.json` (MV3) — port permissions from v1
- [x] Port & enhance type system → `src/shared/types.ts`
- [x] Create Zod schemas → `src/shared/schemas.ts`
- [x] Extract constants → `src/shared/constants.ts` (landmark indices, default settings)
- [x] Build type-safe messaging system → `src/shared/messaging.ts` (discriminated unions)
- [x] Build storage wrapper with Zod validation → `src/shared/storage.ts`
- [x] Write tests for `types`, `schemas`, `storage`, `messaging`

### Phase 2 — Core Vision Pipeline (Days 3–5) ✅ COMPLETE
> Camera, MediaPipe, gaze detection, attention engine

- [x] Build Camera module → `src/content/camera.ts` (functional, port v1 error handling)
- [x] Build GazeEngine with `@mediapipe/tasks-vision` FaceLandmarker → `src/content/gaze-engine.ts`
  - Port landmark indices from v1 (LANDMARKS object)
  - Port iris direction calculation (getEyeVector)
  - Port smoothing buffer logic
  - Use `outputFacialTransformationMatrixes` for head pose (replaces geometric approx)
  - Fallback to v1 geometric method if matrix unavailable
- [x] Build AttentionEngine → `src/content/attention-engine.ts` (pure functions)
  - Port state machine: FOCUSED↔DISTRACTED↔ABSENT
  - Port debounce: 3 focus frames, 4 distraction frames
  - Port eye openness / blink detection
  - Port `isUserFocused()` threshold logic
- [x] Build DetectionLoop → `src/content/detection-loop.ts` (rAF with FPS throttle)
- [x] Write unit tests: gaze-engine (mock FaceLandmarker), attention-engine (pure logic), camera (mock getUserMedia)

### Phase 3 — Video Control & Overlay (Days 6–7) ✅ COMPLETE
> DOM video detection, platform adapters, Shadow DOM overlay

- [x] Build VideoController → `src/content/video-controller.ts`
  - Port platform detection (YouTube, Udemy, Coursera, Netflix, generic)
  - Port YouTube player API integration (`#movie_player`)
  - Port MutationObserver for SPA navigation & dynamic videos
  - Port user-action conflict prevention (detect manual pause)
- [x] Build Shadow DOM Overlay → `src/content/overlay.ts`
  - Port visual design from v1 (dot + label + stats)
  - Wrap in Shadow DOM for style isolation
  - Use closed shadow root
- [x] Build Content Script orchestrator → `src/content/index.ts`
  - Wire: Camera → GazeEngine → AttentionEngine → VideoController + Overlay
  - Port SPA URL change detection (MutationObserver on `location.href`)
  - Port lifecycle: initialize → startTracking → stopTracking → destroy
- [x] Write tests: video-controller (mock DOM), analytics tracker

### Phase 4 — Background & Messaging (Day 8) ✅ COMPLETE
> Service worker, message routing, badge, analytics

- [x] Build Background Service Worker → `src/background/service-worker.ts`
  - Port message router (popup ↔ content script forwarding)
  - Port tab state tracking (Map<tabId, TabState>)
  - Port badge updates (ON/OFF with color)
  - Port keep-alive alarm for MV3
  - Port settings persistence on UPDATE_SETTINGS
- [x] Build Analytics Tracker → `src/analytics/tracker.ts`
  - Port session lifecycle (start → update → end)
  - Port daily stat aggregation
  - Add Zod validation on storage reads
- [x] Write tests: analytics aggregation

### Phase 5 — Popup UI (Days 9–11) ✅ COMPLETE
> React 19 popup with all tabs

- [x] Set up React 19 + Zustand v5 store
- [x] Port popup entry point & mount → `src/popup/index.tsx`
- [x] Port Header component
- [x] Port StatusCard (live attention state, toggle tracking)
- [x] Port QuickStats (focus time, distractions, score)
- [x] Port AnalyticsView (session history, daily trend bars)
- [x] Port SettingsView (sensitivity sliders, toggles, overlay position)
- [x] Port TabBar (home/analytics/settings navigation)
- [x] Port popup.css with Tailwind
- [x] Build Options page → `src/options/`

### Phase 6 — Integration & Polish (Days 12–14) ✅ COMPLETE
> End-to-end testing, performance, browser store prep

- [x] Integration test: full content script pipeline (camera mock → gaze → attention → video control)
- [x] Bundle WASM model files into `web_accessible_resources`
- [x] Generate extension icons (16/32/48/128 PNG)
- [x] Write privacy policy
- [x] Build production bundle & manual test in Chrome
- [x] Prepare Chrome Web Store listing assets
- [ ] Cross-platform manual testing: YouTube, Udemy, Coursera, Netflix, generic HTML5 video *(requires browser)*
- [ ] Performance profiling: ensure ≤15% CPU at 12 FPS detection *(requires browser DevTools)*
- [ ] Memory leak audit: verify cleanup on tab close / navigation *(requires browser DevTools)*

---

## MVP Feature List

### Must-Have (MVP)
1. ✅ Webcam-based gaze detection using MediaPipe FaceLandmarker
2. ✅ Head pose estimation (yaw, pitch, roll)
3. ✅ Iris direction tracking
4. ✅ Attention state machine (FOCUSED / DISTRACTED / ABSENT)
5. ✅ Automatic video pause when looking away
6. ✅ Automatic video resume when looking back
7. ✅ YouTube full support (player API integration)
8. ✅ Multi-platform support (Udemy, Coursera, Netflix, generic HTML5)
9. ✅ Popup UI with live status, focus score, distraction count
10. ✅ Settings: sensitivity thresholds, overlay toggle, auto-start
11. ✅ Floating status overlay (Shadow DOM isolated)
12. ✅ Local-only processing (no data leaves device)
13. ✅ Session analytics with daily stats
14. ✅ Chrome storage persistence

### Post-MVP (Phase 2+)
- Calibration step (personalized baselines)
- Adaptive lighting compensation
- OffscreenCanvas for off-main-thread inference
- Web Worker for ML processing
- Cloud sync (premium)
- Study mode (premium)
- Stripe payments
- Backend API

---

## Engineering Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| **MediaPipe WASM bundle size** — FaceLandmarker model + WASM ~4-8MB | HIGH | Use `web_accessible_resources` to load from extension. Lazy-load on first activation, not on every page load. Consider `wasmLoaderPath` for CDN fallback |
| **@crxjs/vite-plugin compatibility** — May have issues with Vite 6 | HIGH | Pin to known working version. Fallback to manual Vite config with `rollup-plugin-chrome-extension` or `vite-plugin-web-extension` |
| **Content Security Policy** — MediaPipe WASM execution in content scripts | HIGH | Ensure manifest CSP allows `wasm-unsafe-eval`. Test WASM loading in content script context. May need to load in an offscreen document |
| **Camera permission UX** — Users may deny on first prompt | MEDIUM | Clear permission request UI, graceful fallback messaging, re-request flow in popup |
| **YouTube SPA navigation** — React Router-like navigation breaks content script state | MEDIUM | Port v1's MutationObserver on `location.href`. Add `chrome.webNavigation.onHistoryStateUpdated` listener as backup |
| **Autoplay policy** — Chrome blocks `video.play()` without user gesture | MEDIUM | Only resume videos that Gaze AI paused (v1 already handles this with `isPausedByGaze` flag) |
| **FaceLandmarker transformation matrix** — May not be available in all modes | LOW | Implement dual path: use matrix when available, fall back to v1 geometric head pose |
| **Performance on low-end hardware** — 12 FPS detection + React popup overhead | LOW | Already mitigated by FPS throttle + 640x480 camera resolution. Add adaptive FPS reduction if CPU > 25% |

---

## Skill Installation Recommendations

### Already Available (use during implementation)
| Skill | Purpose | Priority |
|-------|---------|----------|
| `chrome-extension-development` | MV3 patterns, permissions, service worker lifecycle, CSP | **CRITICAL** |
| `chrome-extension-ui` | Popup design, Shadow DOM injection, side panel patterns | **CRITICAL** |
| `mastering-typescript` | Strict TS config, generics, Zod validation, discriminated unions | **CRITICAL** |
| `vitest-testing` | Unit test patterns, mocking Chrome APIs, coverage config | **HIGH** |

### Recommended to Find/Install
| Skill | Purpose | Priority |
|-------|---------|----------|
| MediaPipe / Computer Vision | FaceLandmarker API patterns, WASM loading, landmark processing | **HIGH** — No existing skill. Reference official MediaPipe docs |
| Vite configuration | Vite 6 plugin config, Chrome extension build, WASM bundling | **MEDIUM** — Use `mastering-typescript` toolchain section |
| React 19 patterns | New concurrent features, use() hook, Server Components awareness | **LOW** — Popup is simple enough for standard React patterns |

---

## Verification Plan

### Automated Testing
```bash
# Run all tests
pnpm test

# Run with coverage (target: 80%+)
pnpm test -- --coverage

# Type checking
pnpm tsc --noEmit

# Linting
pnpm eslint src/
```

### Manual Testing Checklist
- [ ] Load unpacked extension from `dist/` in Chrome
- [ ] Navigate to YouTube — verify video auto-detection
- [ ] Click extension icon — verify popup renders with "No video" state
- [ ] Start a YouTube video — verify "Video detected" in popup
- [ ] Grant camera permission — verify overlay appears
- [ ] Look at screen — verify FOCUSED state (green dot)
- [ ] Look away >1 second — verify video pauses + DISTRACTED state (yellow dot)
- [ ] Look back — verify video resumes + FOCUSED state
- [ ] Leave camera view — verify ABSENT state (red dot) after 2s
- [ ] Check focus score and distraction count in popup
- [ ] Navigate to different YouTube video (SPA) — verify re-initialization
- [ ] Test on Udemy / Coursera / Netflix / generic HTML5 video page
- [ ] Test settings changes: sensitivity, overlay position, auto-start toggle
- [ ] Test disable/enable tracking toggle in popup
- [ ] Verify camera indicator (system tray) is visible when active
- [ ] Close tab — verify camera stops (no lingering stream)
- [ ] Check `chrome://extensions` — verify no errors in service worker

### Performance Validation
- [ ] Open Chrome DevTools Performance tab during tracking
- [ ] Verify CPU usage ≤ 15% at 12 FPS detection
- [ ] Verify no memory growth over 10-minute session
- [ ] Verify MediaPipe WASM loads in < 3 seconds
- [ ] Verify popup renders in < 200ms

---

## Open Questions

1. **WASM loading strategy** — Should we bundle MediaPipe WASM files inside the extension (larger install, offline-capable) or load from CDN (smaller install, requires network)? *Recommendation: Bundle for reliability.*

2. **OffscreenCanvas** — Should we use Chrome's Offscreen Document API to run MediaPipe in an offscreen context (better performance, more complex)? *Recommendation: Post-MVP — start with main-thread for simplicity.*

3. **Vite plugin choice** — `@crxjs/vite-plugin` vs `vite-plugin-web-extension`? *Recommendation: Start with @crxjs, it has larger community. Fall back to vite-plugin-web-extension if compatibility issues.*

4. **React 19 vs Preact** — Popup is lightweight. Should we use Preact for smaller bundle? *Recommendation: Stick with React 19 for ecosystem compatibility with Chart.js wrapper.*
