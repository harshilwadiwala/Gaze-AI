/**
 * Gaze AI 2.0 — Detection Loop
 * Extracted from the monolithic content script.
 * Manages the requestAnimationFrame loop with FPS throttling.
 */

export interface DetectionLoopHandle {
  start(): void;
  stop(): void;
  isRunning(): boolean;
  setFps(fps: number): void;
}

/**
 * Create a detection loop that calls `onFrame` at the specified FPS.
 * Uses requestAnimationFrame with time-based throttling.
 *
 * @param onFrame - Async callback to run each frame
 * @param fps - Target frames per second (default 12)
 */
export function createDetectionLoop(
  onFrame: () => void | Promise<void>,
  fps: number = 12,
): DetectionLoopHandle {
  let running = false;
  let animationFrameId: number | null = null;
  let interval = 1000 / fps;
  let lastFrameTime = 0;

  function loop(timestamp: number): void {
    if (!running) return;

    const elapsed = timestamp - lastFrameTime;

    if (elapsed >= interval) {
      lastFrameTime = timestamp;
      // Fire and forget — don't await to keep loop ticking
      void onFrame();
    }

    animationFrameId = requestAnimationFrame(loop);
  }

  const handle: DetectionLoopHandle = {
    start(): void {
      if (running) return;
      running = true;
      lastFrameTime = 0;
      animationFrameId = requestAnimationFrame(loop);
    },

    stop(): void {
      running = false;
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
    },

    isRunning(): boolean {
      return running;
    },

    setFps(newFps: number): void {
      fps = newFps;
      interval = 1000 / newFps;
    },
  };

  return handle;
}
