/**
 * Gaze AI 2.0 — Camera Module
 * Handles webcam access, stream management, and frame capture.
 * All processing is LOCAL — no frames leave the device.
 *
 * Functional module: returns a CameraHandle for lifecycle management.
 */

import { CAMERA_CONSTRAINTS } from "@/shared/constants";

export interface CameraHandle {
  readonly videoElement: HTMLVideoElement;
  readonly stream: MediaStream;
  getStreamInfo(): CameraStreamInfo;
  cleanup(): void;
}

export interface CameraStreamInfo {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
}

export class CameraError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CameraError";
  }
}

/**
 * Initialize the webcam and return a CameraHandle.
 * Creates a hidden video element for ML processing.
 * Throws CameraError on failure.
 */
export async function initializeCamera(): Promise<CameraHandle> {
  let stream: MediaStream;

  try {
    stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (error) {
    throw new CameraError(getCameraErrorMessage(error));
  }

  // Create hidden video element for processing
  const videoElement = document.createElement("video");
  videoElement.srcObject = stream;
  videoElement.setAttribute("playsinline", "true");
  videoElement.setAttribute("autoplay", "true");
  videoElement.muted = true;
  videoElement.style.cssText = `
    position: fixed;
    top: -9999px;
    left: -9999px;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  `;
  document.body.appendChild(videoElement);

  try {
    await videoElement.play();
  } catch (error) {
    // Cleanup on play failure
    stream.getTracks().forEach((track) => track.stop());
    videoElement.srcObject = null;
    videoElement.remove();
    throw new CameraError(`Failed to start camera playback: ${String(error)}`);
  }

  // Build the handle
  const handle: CameraHandle = {
    videoElement,
    stream,

    getStreamInfo(): CameraStreamInfo {
      const track = stream.getVideoTracks()[0];
      if (!track) return { width: 640, height: 480, fps: 15 };
      const settings = track.getSettings();
      return {
        width: settings.width ?? 640,
        height: settings.height ?? 480,
        fps: settings.frameRate ?? 15,
      };
    },

    cleanup(): void {
      stream.getTracks().forEach((track) => track.stop());
      videoElement.srcObject = null;
      videoElement.remove();
    },
  };

  return handle;
}

/**
 * Map DOMException names to user-friendly error messages.
 */
function getCameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
        return "Camera permission denied. Please allow camera access for Gaze AI.";
      case "NotFoundError":
        return "No camera found. Please connect a webcam.";
      case "NotReadableError":
        return "Camera is in use by another application.";
      case "OverconstrainedError":
        return "Camera does not meet requirements.";
      default:
        return `Camera error: ${error.message}`;
    }
  }
  return `Unknown camera error: ${String(error)}`;
}
