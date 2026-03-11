/**
 * Gaze AI 2.0 — Health Overlay
 * Separate Shadow DOM overlay for break reminders.
 * Does NOT touch the existing status overlay — uses its own host element.
 */

// ─── Handle Interface ───

export interface HealthOverlayHandle {
  /** Show the break reminder with countdown. */
  showBreakReminder(timeRemainingMs: number): void;
  /** Update the countdown timer. */
  updateCountdown(timeRemainingMs: number): void;
  /** Hide the break reminder. */
  hideBreakReminder(): void;
  /** Check if overlay is currently visible. */
  isVisible(): boolean;
  /** Destroy the overlay completely. */
  destroy(): void;
}

// ─── Factory ───

export function createHealthOverlay(): HealthOverlayHandle {
  let host: HTMLDivElement | null = null;
  let shadow: ShadowRoot | null = null;
  let container: HTMLDivElement | null = null;
  let countdownEl: HTMLSpanElement | null = null;
  let visible = false;

  function ensureHost(): void {
    if (host) return;

    host = document.createElement("div");
    host.id = "gaze-ai-health-overlay";
    host.style.cssText = "position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483646; pointer-events: none;";
    document.body.appendChild(host);

    shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      .health-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100vw;
        height: 100vh;
        background: rgba(15, 23, 42, 0.85);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: Inter, system-ui, -apple-system, sans-serif;
        color: #e2e8f0;
        z-index: 2147483646;
        pointer-events: auto;
        opacity: 0;
        transition: opacity 0.4s ease;
        backdrop-filter: blur(8px);
      }
      .health-overlay.visible {
        opacity: 1;
      }
      .health-icon {
        font-size: 48px;
        margin-bottom: 16px;
      }
      .health-title {
        font-size: 24px;
        font-weight: 700;
        margin-bottom: 8px;
        color: #34d399;
      }
      .health-subtitle {
        font-size: 16px;
        color: #94a3b8;
        margin-bottom: 24px;
      }
      .health-countdown {
        font-size: 48px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #34d399;
        margin-bottom: 24px;
      }
      .health-tip {
        font-size: 14px;
        color: #64748b;
        max-width: 300px;
        text-align: center;
        line-height: 1.5;
      }
    `;

    container = document.createElement("div");
    container.className = "health-overlay";
    container.innerHTML = `
      <div class="health-icon">👁️</div>
      <div class="health-title">Time for an Eye Break!</div>
      <div class="health-subtitle">Look at something 20 feet away</div>
      <div class="health-countdown"><span id="countdown">20</span>s</div>
      <div class="health-tip">The 20-20-20 rule helps prevent digital eye strain. Every 20 minutes, take a 20-second break to look at something 20 feet away.</div>
    `;

    shadow.appendChild(style);
    shadow.appendChild(container);

    countdownEl = container.querySelector("#countdown");
  }

  return {
    showBreakReminder(timeRemainingMs: number): void {
      ensureHost();
      if (container) {
        container.classList.add("visible");
        visible = true;
      }
      if (countdownEl) {
        countdownEl.textContent = String(Math.ceil(timeRemainingMs / 1000));
      }
    },

    updateCountdown(timeRemainingMs: number): void {
      if (countdownEl) {
        countdownEl.textContent = String(Math.max(0, Math.ceil(timeRemainingMs / 1000)));
      }
    },

    hideBreakReminder(): void {
      if (container) {
        container.classList.remove("visible");
        visible = false;
      }
    },

    isVisible(): boolean {
      return visible;
    },

    destroy(): void {
      host?.remove();
      host = null;
      shadow = null;
      container = null;
      countdownEl = null;
      visible = false;
    },
  };
}
