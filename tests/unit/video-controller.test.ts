/**
 * Tests for Video Controller module.
 * Uses happy-dom to simulate DOM video elements.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { createVideoController } from "@/content/video-controller";

// Mock location for platform detection
function setLocation(hostname: string): void {
  Object.defineProperty(window, "location", {
    value: { hostname, href: `https://${hostname}/` },
    writable: true,
    configurable: true,
  });
}

function createMockVideo(playing = false): HTMLVideoElement {
  const video = document.createElement("video");
  video.src = "https://example.com/video.mp4";

  // happy-dom doesn't fully implement HTMLMediaElement
  // We need to mock pause/play
  let paused = !playing;

  Object.defineProperty(video, "paused", {
    get: () => paused,
    configurable: true,
  });

  Object.defineProperty(video, "ended", {
    get: () => false,
    configurable: true,
  });

  Object.defineProperty(video, "currentTime", {
    get: () => 30,
    configurable: true,
  });

  Object.defineProperty(video, "duration", {
    get: () => 120,
    configurable: true,
  });

  const originalPause = video.pause.bind(video);
  video.pause = vi.fn(() => {
    paused = true;
    originalPause();
  });

  video.play = vi.fn(() => {
    paused = false;
    return Promise.resolve();
  });

  return video;
}

describe("createVideoController", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setLocation("example.com");
  });

  it("should detect a video element on the page", () => {
    const video = createMockVideo(true);
    document.body.appendChild(video);

    const onFound = vi.fn();
    const controller = createVideoController(onFound);

    expect(controller.hasVideo()).toBe(true);
    expect(onFound).toHaveBeenCalledWith(video);

    controller.cleanup();
  });

  it("should return html5 platform for generic sites", () => {
    const video = createMockVideo();
    document.body.appendChild(video);

    const controller = createVideoController();
    expect(controller.getPlatform()).toBe("html5");

    controller.cleanup();
  });

  it("should detect youtube platform", () => {
    setLocation("www.youtube.com");
    const video = createMockVideo();
    document.body.appendChild(video);

    const controller = createVideoController();
    expect(controller.getPlatform()).toBe("youtube");

    controller.cleanup();
  });

  it("should detect udemy platform", () => {
    setLocation("www.udemy.com");
    const video = createMockVideo();
    document.body.appendChild(video);

    const controller = createVideoController();
    expect(controller.getPlatform()).toBe("udemy");

    controller.cleanup();
  });

  it("should detect coursera platform", () => {
    setLocation("www.coursera.org");
    const video = createMockVideo();
    document.body.appendChild(video);

    const controller = createVideoController();
    expect(controller.getPlatform()).toBe("coursera");

    controller.cleanup();
  });

  it("should detect netflix platform", () => {
    setLocation("www.netflix.com");
    const video = createMockVideo();
    document.body.appendChild(video);

    const controller = createVideoController();
    expect(controller.getPlatform()).toBe("netflix");

    controller.cleanup();
  });

  it("should pause a playing video", () => {
    const video = createMockVideo(true);
    document.body.appendChild(video);

    const controller = createVideoController();
    const paused = controller.pause();

    expect(paused).toBe(true);
    expect(video.pause).toHaveBeenCalled();
    expect(controller.wasPausedByGaze()).toBe(true);

    controller.cleanup();
  });

  it("should not pause an already paused video", () => {
    const video = createMockVideo(false); // Already paused
    document.body.appendChild(video);

    const controller = createVideoController();
    const paused = controller.pause();

    expect(paused).toBe(false);

    controller.cleanup();
  });

  it("should resume a video paused by gaze", () => {
    const video = createMockVideo(true);
    document.body.appendChild(video);

    const controller = createVideoController();
    controller.pause();
    const played = controller.play();

    expect(played).toBe(true);
    expect(video.play).toHaveBeenCalled();
    expect(controller.wasPausedByGaze()).toBe(false);

    controller.cleanup();
  });

  it("should NOT resume a video paused by user", () => {
    const video = createMockVideo(false);
    document.body.appendChild(video);

    const controller = createVideoController();
    // Don't call pause() — user paused it
    const played = controller.play();

    expect(played).toBe(false);

    controller.cleanup();
  });

  it("should return video progress", () => {
    const video = createMockVideo(true);
    document.body.appendChild(video);

    const controller = createVideoController();
    expect(controller.getProgress()).toBeCloseTo(0.25); // 30/120

    controller.cleanup();
  });

  it("should report no video when page is empty", () => {
    const controller = createVideoController();
    expect(controller.hasVideo()).toBe(false);
    expect(controller.isPlaying()).toBe(false);
    expect(controller.getProgress()).toBe(0);

    controller.cleanup();
  });

  it("should cleanup properly", () => {
    const video = createMockVideo(true);
    document.body.appendChild(video);

    const controller = createVideoController();
    controller.pause(); // Gaze-paused

    controller.cleanup();

    // After cleanup, should have attempted to resume
    expect(video.play).toHaveBeenCalled();
    expect(controller.hasVideo()).toBe(false);
  });
});
