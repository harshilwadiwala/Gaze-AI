/**
 * Gaze AI 2.0 — Eye Health Overlay
 * Minimal status pill with optional message.
 */

import type { OverlayPosition } from "@/shared/types";
import type { EyeHealthStatus } from "./health-types";

export interface EyeHealthOverlayHandle {
  update(status: EyeHealthStatus): void;
  destroy(): void;
}

const OVERLAY_HOST_ID = "gaze-ai-eye-health-overlay";

export function createEyeHealthOverlay(position: OverlayPosition): EyeHealthOverlayHandle {
  const existing = document.getElementById(OVERLAY_HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement("div");
  host.id = OVERLAY_HOST_ID;
  host.style.cssText = `
    position: fixed;
    ${getPositionCSS(position)}
    z-index: 2147483647;
    pointer-events: none;
  `;

  const shadow = host.attachShadow({ mode: "closed" });
  const styles = document.createElement("style");
  styles.textContent = getOverlayStyles();
  shadow.appendChild(styles);

  const container = document.createElement("div");
  container.className = "eye-health";

  const dot = document.createElement("div");
  dot.className = "eye-health-dot";

  const label = document.createElement("span");
  label.className = "eye-health-label";
  label.textContent = "Eye Health";

  const message = document.createElement("div");
  message.className = "eye-health-message";

  const alertBox = document.createElement("div");
  alertBox.className = "eye-health-alert";

  const alertTitle = document.createElement("div");
  alertTitle.className = "eye-health-alert-title";

  const alertText = document.createElement("div");
  alertText.className = "eye-health-alert-text";

  alertBox.appendChild(alertTitle);
  alertBox.appendChild(alertText);

  container.appendChild(dot);
  container.appendChild(label);
  container.appendChild(message);
  shadow.appendChild(container);
  shadow.appendChild(alertBox);
  document.body.appendChild(host);

  requestAnimationFrame(() => {
    container.classList.add("visible");
  });

  function setColor(color: EyeHealthStatus["healthColor"]): void {
    const palette = {
      green: "#10b981",
      yellow: "#f59e0b",
      red: "#ef4444",
      gray: "#64748b",
    };
    const selected = palette[color] ?? palette.gray;
    dot.style.background = selected;
    dot.style.boxShadow = color === "gray" ? "none" : `0 0 8px ${selected}`;
    label.style.color = selected;
  }

  return {
    update(status: EyeHealthStatus): void {
      const shouldHide =
        status.distanceState === "unknown" &&
        status.postureState === "unknown" &&
        status.alertLevel === "none";
      container.style.opacity = shouldHide ? "0" : "1";

      setColor(status.healthColor);

      if (status.alertLevel === "calibrating") {
        label.textContent = "Eye Health";
        message.textContent = status.message ?? "Calibrating…";
        message.style.display = "block";
        alertBox.classList.remove("visible");
        return;
      }

      label.textContent = "Eye Health";
      if (status.message) {
        message.textContent = status.message;
        message.style.display = "block";
      } else {
        message.textContent = "";
        message.style.display = "none";
      }

      if (status.alertLevel === "warning" || status.alertLevel === "strong" || status.alertLevel === "enforce") {
        const isPostureAlert = status.postureState === "bad" && status.distanceState !== "near";
        alertBox.classList.add("visible");
        if (isPostureAlert) {
          alertTitle.textContent = "Bad Posture";
          alertText.textContent = status.message ?? "Sit up straight";
        } else {
          alertTitle.textContent = status.alertLevel === "warning"
            ? "Warning"
            : status.alertLevel === "strong"
              ? "Too Close"
              : "Move Back";
          alertText.textContent = status.message ?? "Move a little back";
        }
        alertBox.setAttribute("data-level", status.alertLevel);
      } else {
        alertBox.classList.remove("visible");
        alertBox.removeAttribute("data-level");
      }
    },

    destroy(): void {
      container.classList.remove("visible");
      setTimeout(() => host.remove(), 200);
    },
  };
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
    .eye-health {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      font-family: Inter, system-ui, -apple-system, sans-serif;
      font-size: 11px;
      color: #e2e8f0;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      backdrop-filter: blur(10px);
      opacity: 0;
      transition: opacity 0.2s ease;
    }
    .eye-health.visible {
      opacity: 1;
    }
    .eye-health-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #10b981;
    }
    .eye-health-label {
      font-weight: 600;
      color: #10b981;
    }
    .eye-health-message {
      color: #cbd5f5;
      font-weight: 500;
    }
    .eye-health-alert {
      position: fixed;
      left: 50%;
      top: 22%;
      transform: translateX(-50%) scale(0.96);
      padding: 16px 22px;
      border-radius: 16px;
      font-family: Inter, system-ui, -apple-system, sans-serif;
      background: rgba(15, 23, 42, 0.95);
      border: 1px solid rgba(239, 68, 68, 0.4);
      color: #f8fafc;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
      text-align: center;
      min-width: 240px;
      z-index: 2147483647;
    }
    .eye-health-alert.visible {
      opacity: 1;
      transform: translateX(-50%) scale(1);
    }
    .eye-health-alert-title {
      font-size: 16px;
      font-weight: 700;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .eye-health-alert-text {
      font-size: 14px;
      font-weight: 600;
    }
    .eye-health-alert[data-level="warning"] {
      border-color: rgba(245, 158, 11, 0.5);
      color: #fef3c7;
    }
    .eye-health-alert[data-level="strong"] {
      border-color: rgba(239, 68, 68, 0.7);
      color: #fee2e2;
    }
    .eye-health-alert[data-level="enforce"] {
      border-color: rgba(239, 68, 68, 0.9);
      color: #fecaca;
      background: rgba(127, 29, 29, 0.9);
    }
  `;
}
