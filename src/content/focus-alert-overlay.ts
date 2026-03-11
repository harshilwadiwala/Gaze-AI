/**
 * Gaze AI 2.0 — Focus Alert Overlay
 * Shadow DOM overlay that warns when user is distracted too frequently.
 *
 * Two tiers:
 *   - WARN (5 distractions in 3 min): Small toast, no pause
 *   - BREAK (7 distractions in 3 min): Full overlay, video paused, 5-second countdown
 */

export interface FocusAlertOverlayHandle {
  /** Show a small warning toast (no pause). */
  showWarning(count: number, windowMin: number): void;
  /** Show full break overlay with countdown. Calls onComplete when done. */
  showBreakOverlay(count: number, windowMin: number, onComplete: () => void): void;
  /** Hide everything. */
  hide(): void;
  /** Whether any overlay is currently visible. */
  isVisible(): boolean;
  /** Destroy the overlay completely. */
  destroy(): void;
}

const HOST_ID = "gaze-ai-focus-alert-host";

export function createFocusAlertOverlay(): FocusAlertOverlayHandle {
  let host: HTMLDivElement | null = null;
  let shadow: ShadowRoot | null = null;
  let container: HTMLDivElement | null = null;
  let visible = false;
  let countdownTimer: ReturnType<typeof setInterval> | null = null;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  function ensureHost(): void {
    if (host && document.contains(host)) return;

    // Clean up stale
    document.getElementById(HOST_ID)?.remove();

    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;";
    document.body.appendChild(host);
    shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

      /* ─── Warning Toast ─── */
      .focus-toast {
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%) translateY(-120%);
        background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
        border: 1px solid rgba(251, 191, 36, 0.4);
        border-radius: 14px;
        padding: 12px 20px;
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: Inter, system-ui, -apple-system, sans-serif;
        color: #e2e8f0;
        pointer-events: auto;
        opacity: 0;
        transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease;
        box-shadow: 0 8px 32px rgba(0,0,0,0.4);
        max-width: 400px;
      }
      .focus-toast.show {
        transform: translateX(-50%) translateY(0);
        opacity: 1;
      }
      .toast-icon { font-size: 22px; flex-shrink: 0; }
      .toast-text { font-size: 13px; font-weight: 600; color: #fbbf24; }
      .toast-sub { font-size: 11px; color: #94a3b8; margin-top: 2px; }

      /* ─── Full Break Overlay ─── */
      .break-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(12px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: Inter, system-ui, -apple-system, sans-serif;
        color: #e2e8f0;
        pointer-events: auto;
        opacity: 0;
        transition: opacity 0.5s ease;
        z-index: 2147483647;
      }
      .break-overlay.show { opacity: 1; }

      .break-emoji { font-size: 56px; margin-bottom: 16px; }
      .break-title {
        font-size: 22px;
        font-weight: 700;
        color: #fbbf24;
        margin-bottom: 6px;
        text-align: center;
      }
      .break-msg {
        font-size: 14px;
        color: #94a3b8;
        text-align: center;
        max-width: 340px;
        line-height: 1.5;
        margin-bottom: 28px;
      }
      .break-countdown {
        font-size: 64px;
        font-weight: 800;
        color: #fbbf24;
        font-variant-numeric: tabular-nums;
        margin-bottom: 8px;
      }
      .break-countdown-label {
        font-size: 12px;
        color: #64748b;
        margin-bottom: 28px;
      }
      .break-btn {
        background: rgba(251, 191, 36, 0.15);
        border: 1px solid rgba(251, 191, 36, 0.4);
        color: #fbbf24;
        padding: 10px 28px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.2s ease;
        pointer-events: auto;
      }
      .break-btn:hover { background: rgba(251, 191, 36, 0.25); }
    `;

    container = document.createElement("div");
    shadow.appendChild(style);
    shadow.appendChild(container);
  }

  function clearTimers(): void {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  }

  return {
    showWarning(count: number, windowMin: number): void {
      if (visible) return; // don't interrupt a break overlay
      ensureHost();
      if (!container) return;
      clearTimers();

      container.innerHTML = `
        <div class="focus-toast" id="toast">
          <span class="toast-icon">⚠️</span>
          <div>
            <div class="toast-text">You lost focus ${count} times in ${windowMin} min</div>
            <div class="toast-sub">Try to stay focused — take a break if needed</div>
          </div>
        </div>
      `;

      const toast = container.querySelector("#toast") as HTMLElement;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => toast?.classList.add("show"));
      });

      // Auto-hide after 4 seconds
      toastTimer = setTimeout(() => {
        toast?.classList.remove("show");
        setTimeout(() => { if (container) container.innerHTML = ""; }, 500);
      }, 4000);
    },

    showBreakOverlay(count: number, windowMin: number, onComplete: () => void): void {
      ensureHost();
      if (!container) return;
      clearTimers();
      visible = true;

      let remaining = 5;

      container.innerHTML = `
        <div class="break-overlay" id="break">
          <div class="break-emoji">😮‍💨</div>
          <div class="break-title">You lost focus ${count} times in ${windowMin} min</div>
          <div class="break-msg">Take a 2-minute break — stretch, look away from screen, and relax your eyes.</div>
          <div class="break-countdown" id="cd">${remaining}</div>
          <div class="break-countdown-label">resuming in</div>
          <button class="break-btn" id="resume-btn">Resume Now</button>
        </div>
      `;

      const overlay = container.querySelector("#break") as HTMLElement;
      const cdEl = container.querySelector("#cd") as HTMLElement;
      const btn = container.querySelector("#resume-btn") as HTMLElement;

      requestAnimationFrame(() => {
        requestAnimationFrame(() => overlay?.classList.add("show"));
      });

      const finish = () => {
        clearTimers();
        overlay?.classList.remove("show");
        visible = false;
        setTimeout(() => { if (container) container.innerHTML = ""; }, 500);
        onComplete();
      };

      btn?.addEventListener("click", finish);

      countdownTimer = setInterval(() => {
        remaining--;
        if (cdEl) cdEl.textContent = String(Math.max(0, remaining));
        if (remaining <= 0) finish();
      }, 1000);
    },

    hide(): void {
      clearTimers();
      visible = false;
      if (container) container.innerHTML = "";
    },

    isVisible(): boolean {
      return visible;
    },

    destroy(): void {
      clearTimers();
      host?.remove();
      host = null;
      shadow = null;
      container = null;
      visible = false;
    },
  };
}
