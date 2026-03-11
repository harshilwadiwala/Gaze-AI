/**
 * Gaze AI 2.0 — Video Controller
 * Detects and controls HTML5 video elements across platforms.
 * Functional module returning a VideoControllerHandle.
 *
 * Platform-specific handling:
 *   • YouTube: Uses its player API
 *   • Udemy / Coursera: Standard HTML5
 *   • Netflix: Shadow DOM access
 *   • Generic: Largest visible video
 */

import type { VideoPlatform } from "@/shared/types";

export interface VideoControllerHandle {
  hasVideo(): boolean;
  isPlaying(): boolean;
  isPaused(): boolean;
  wasPausedByGaze(): boolean;
  pause(): boolean;
  play(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  getProgress(): number;
  getPlatform(): VideoPlatform;
  attachUserActionListeners(): void;
  cleanup(): void;
}

/**
 * Create a video controller that watches for video elements on the page.
 *
 * @param onVideoFound - Called when a video element is detected
 * @param onVideoLost - Called when the video element is removed
 */
export function createVideoController(
  onVideoFound?: (video: HTMLVideoElement) => void,
  onVideoLost?: () => void,
): VideoControllerHandle {
  let videoElement: HTMLVideoElement | null = null;
  let isPausedByGaze = false;
  let wasPlayingBeforePause = false;
  let observer: MutationObserver | null = null;
  let userPauseListener: (() => void) | null = null;
  let userPlayListener: (() => void) | null = null;

  const platform = detectPlatform();

  // Try to find video immediately
  findVideo();

  // Watch for dynamically added videos (SPA navigation, lazy loading)
  observer = new MutationObserver(() => {
    if (!videoElement || !document.contains(videoElement)) {
      videoElement = null;
      findVideo();
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  // ─── Video Finding ───

  function findVideo(): void {
    let video: HTMLVideoElement | null = null;

    switch (platform) {
      case "youtube":
        video = findYouTubeVideo();
        break;
      case "udemy":
        video = findUdemyVideo();
        break;
      case "coursera":
        video = findCourseraVideo();
        break;
      case "netflix":
        video = findNetflixVideo();
        break;
      default:
        video = findGenericVideo();
    }

    if (video && video !== videoElement) {
      videoElement = video;
      onVideoFound?.(video);
    } else if (!video && videoElement) {
      videoElement = null;
      onVideoLost?.();
    }
  }

  function findYouTubeVideo(): HTMLVideoElement | null {
    return (
      document.querySelector<HTMLVideoElement>("video.html5-main-video") ??
      document.querySelector<HTMLVideoElement>("#movie_player video") ??
      document.querySelector<HTMLVideoElement>("video")
    );
  }

  function findUdemyVideo(): HTMLVideoElement | null {
    return (
      document.querySelector<HTMLVideoElement>("[data-purpose='video-player'] video") ??
      document.querySelector<HTMLVideoElement>(".vjs-tech") ??
      document.querySelector<HTMLVideoElement>("video")
    );
  }

  function findCourseraVideo(): HTMLVideoElement | null {
    return (
      document.querySelector<HTMLVideoElement>(".vjs-tech") ??
      document.querySelector<HTMLVideoElement>("[data-test='video-player'] video") ??
      document.querySelector<HTMLVideoElement>("video")
    );
  }

  function findNetflixVideo(): HTMLVideoElement | null {
    return (
      document.querySelector<HTMLVideoElement>(".VideoContainer video") ??
      document.querySelector<HTMLVideoElement>("video")
    );
  }

  function findGenericVideo(): HTMLVideoElement | null {
    const videos = Array.from(document.querySelectorAll<HTMLVideoElement>("video"));
    if (videos.length === 0) return null;
    if (videos.length === 1) return videos[0]!;

    // Pick the largest visible video
    return videos.reduce((best, current) => {
      const bestArea = best.clientWidth * best.clientHeight;
      const currentArea = current.clientWidth * current.clientHeight;
      return currentArea > bestArea ? current : best;
    });
  }

  // ─── YouTube Player API ───

  function youTubeAction(method: string): void {
    try {
      const player = document.querySelector("#movie_player") as HTMLElement & Record<string, unknown>;
      if (player && typeof player[method] === "function") {
        (player[method] as () => void)();
      } else {
        fallbackAction(method);
      }
    } catch {
      fallbackAction(method);
    }
  }

  function fallbackAction(method: string): void {
    if (!videoElement) return;
    if (method === "pauseVideo") {
      videoElement.pause();
    } else {
      videoElement.play().catch(() => {
        // Autoplay policy — may need user interaction
      });
    }
  }

  // ─── Build Handle ───

  const handle: VideoControllerHandle = {
    hasVideo(): boolean {
      return videoElement !== null && document.contains(videoElement);
    },

    isPlaying(): boolean {
      return videoElement ? !videoElement.paused && !videoElement.ended : false;
    },

    isPaused(): boolean {
      return videoElement ? videoElement.paused : true;
    },

    wasPausedByGaze(): boolean {
      return isPausedByGaze;
    },

    pause(): boolean {
      if (!videoElement) return false;
      if (videoElement.paused) return false;

      wasPlayingBeforePause = true;
      isPausedByGaze = true;

      if (platform === "youtube") {
        youTubeAction("pauseVideo");
      } else {
        videoElement.pause();
      }

      return true;
    },

    play(): boolean {
      if (!videoElement) return false;

      // Only resume if WE paused it (not user-initiated pause)
      if (!isPausedByGaze || !wasPlayingBeforePause) return false;

      isPausedByGaze = false;
      wasPlayingBeforePause = false;

      if (platform === "youtube") {
        youTubeAction("playVideo");
      } else {
        videoElement.play().catch(() => {
          // Autoplay policy block
        });
      }

      return true;
    },

    getCurrentTime(): number {
      return videoElement?.currentTime ?? 0;
    },

    getDuration(): number {
      return videoElement?.duration ?? 0;
    },

    getProgress(): number {
      if (!videoElement || !videoElement.duration) return 0;
      return videoElement.currentTime / videoElement.duration;
    },

    getPlatform(): VideoPlatform {
      return platform;
    },

    attachUserActionListeners(): void {
      if (!videoElement) return;

      // Remove old listeners
      if (userPauseListener && userPlayListener) {
        videoElement.removeEventListener("pause", userPauseListener);
        videoElement.removeEventListener("play", userPlayListener);
      }

      // If user manually pauses, don't auto-resume
      userPauseListener = () => {
        if (!isPausedByGaze) {
          wasPlayingBeforePause = false;
        }
      };

      // If user manually plays, clear our pause state
      userPlayListener = () => {
        if (isPausedByGaze) {
          isPausedByGaze = false;
          wasPlayingBeforePause = false;
        }
      };

      videoElement.addEventListener("pause", userPauseListener);
      videoElement.addEventListener("play", userPlayListener);
    },

    cleanup(): void {
      // Resume if we paused
      if (isPausedByGaze && videoElement) {
        handle.play();
      }

      // Disconnect observer
      if (observer) {
        observer.disconnect();
        observer = null;
      }

      // Remove event listeners
      if (videoElement && userPauseListener && userPlayListener) {
        videoElement.removeEventListener("pause", userPauseListener);
        videoElement.removeEventListener("play", userPlayListener);
      }

      videoElement = null;
      isPausedByGaze = false;
      wasPlayingBeforePause = false;
    },
  };

  return handle;
}

// ─── Platform Detection ───

function detectPlatform(): VideoPlatform {
  const hostname = window.location.hostname.toLowerCase();

  if (hostname.includes("youtube.com")) return "youtube";
  if (hostname.includes("udemy.com")) return "udemy";
  if (hostname.includes("coursera.org")) return "coursera";
  if (hostname.includes("netflix.com")) return "netflix";

  return "html5";
}
