/**
 * Gaze AI 2.0 — Status Overlay
 * Floating indicator using Shadow DOM for CSS isolation.
 */

import type { OverlayPosition } from "@/shared/types";
import { AttentionState } from "@/shared/types";

export interface OverlayHandle {
  update(state: AttentionState, focusScore: number, distractions: number): void;
  show(): void;
  hide(): void;
  destroy(): void;
}

const OVERLAY_HOST_ID = "gaze-ai-overlay-host";

/**
 * Create a Shadow DOM overlay at the specified position.
 */
export function createOverlay(position: OverlayPosition): OverlayHandle {
  // Remove any existing overlay
  const existing = document.getElementById(OVERLAY_HOST_ID);
  if (existing) existing.remove();

  // Create Shadow DOM host
  const host = document.createElement("div");
  host.id = OVERLAY_HOST_ID;
  host.style.cssText = `
    position: fixed;
    ${getPositionCSS(position)}
    z-index: 2147483647;
    pointer-events: none;
  `;

  const shadow = host.attachShadow({ mode: "closed" });

  // Inject styles into shadow
  const styles = document.createElement("style");
  styles.textContent = getOverlayStyles();
  shadow.appendChild(styles);

  // Build overlay DOM
  const container = document.createElement("div");
  container.className = "gaze-overlay";

  const dot = document.createElement("div");
  dot.className = "gaze-dot";

  const label = document.createElement("span");
  label.className = "gaze-label";
  label.textContent = "Gaze AI";

  const stats = document.createElement("span");
  stats.className = "gaze-stats";

  container.appendChild(dot);
  container.appendChild(label);
  container.appendChild(stats);
  shadow.appendChild(container);

  document.body.appendChild(host);

  // Animate in
  requestAnimationFrame(() => {
    container.classList.add("visible");
  });

  // Add hover interactivity
  host.style.pointerEvents = "auto";
  container.addEventListener("mouseenter", () => {
    container.classList.add("hover");
  });
  container.addEventListener("mouseleave", () => {
    container.classList.remove("hover");
  });

  // ─── Handle ───

  const handle: OverlayHandle = {
    update(state: AttentionState, focusScore: number, distractions: number): void {
      const config = getStateConfig(state);
      dot.style.background = config.color;
      dot.style.boxShadow = `0 0 6px ${config.glow}`;
      label.textContent = config.label;
      label.style.color = config.color;
      stats.textContent = `${focusScore}% · ${distractions} breaks`;
    },

    show(): void {
      host.style.display = "block";
    },

    hide(): void {
      host.style.display = "none";
    },

    destroy(): void {
      container.classList.remove("visible");
      setTimeout(() => host.remove(), 300);
    },
  };

  return handle;
}

// ─── Config per state ───

interface StateConfig {
  color: string;
  glow: string;
  label: string;
}

function getStateConfig(state: AttentionState): StateConfig {
  switch (state) {
    case AttentionState.FOCUSED:
      return { color: "#10b981", glow: "rgba(16,185,129,0.5)", label: "Focused" };
    case AttentionState.DISTRACTED:
      return { color: "#f59e0b", glow: "rgba(245,158,11,0.5)", label: "Distracted" };
    case AttentionState.ABSENT:
      return { color: "#ef4444", glow: "rgba(239,68,68,0.5)", label: "Away" };
    case AttentionState.CALIBRATING:
      return { color: "#8b5cf6", glow: "rgba(139,92,246,0.5)", label: "Calibrating..." };
    default:
      return { color: "#64748b", glow: "none", label: "Gaze AI" };
  }
}

function getPositionCSS(position: OverlayPosition): string {
  switch (position) {
    case "top-left":
      return "top: 16px; left: 16px;";
    case "top-right":
      return "top: 16px; right: 16px;";
    case "bottom-left":
      return "bottom: 16px; left: 16px;";
    case "bottom-right":
      return "bottom: 16px; right: 16px;";
  }
}

function getOverlayStyles(): string {
  return `
    .gaze-overlay {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      background: rgba(15, 23, 42, 0.88);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      font-size: 12px;
      color: #e2e8f0;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
      cursor: default;
      user-select: none;
      opacity: 0;
      transform: translateY(-8px);
      transition: all 0.3s ease;
    }

    .gaze-overlay.visible {
      opacity: 1;
      transform: translateY(0);
    }

    .gaze-overlay.hover {
      background: rgba(15, 23, 42, 0.95);
    }

    .gaze-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 6px rgba(16, 185, 129, 0.5);
      transition: all 0.3s ease;
      flex-shrink: 0;
    }

    .gaze-label {
      font-weight: 500;
      letter-spacing: 0.02em;
      white-space: nowrap;
      transition: color 0.3s ease;
    }

    .gaze-stats {
      color: #94a3b8;
      font-size: 11px;
      margin-left: 4px;
      white-space: nowrap;
    }
  `;
}
