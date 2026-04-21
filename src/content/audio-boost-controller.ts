/**
 * Gaze AI 2.0 — Auto Audio Clarity Boost
 * Lightweight, client-side Web Audio chain for real-time clarity enhancement.
 * Uses safe bypass when disabled to avoid breaking playback.
 */

type PipelineState = {
  readonly video: HTMLVideoElement;
  readonly source: MediaElementAudioSourceNode;
  readonly analyser: AnalyserNode;
  readonly analyserData: Uint8Array<ArrayBuffer>;
  readonly highPass: BiquadFilterNode;
  readonly presence: BiquadFilterNode;
  readonly compressor: DynamicsCompressorNode;
  readonly gain: GainNode;
  analysisTimer: number | null;
  lastLogTime: number;
  lastContentType: "speech-heavy" | "mixed" | "unknown";
};

export interface AudioBoostControllerHandle {
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  setActiveVideo(video: HTMLVideoElement): void;
  clearActiveVideo(): void;
}

const BASE_PARAMS = {
  highPassHz: 180,
  presenceHz: 2800,
  presenceQ: 1.2,
  compressorAttack: 0.003,
  compressorRelease: 0.2,
} as const;

const SPEECH_PARAMS = {
  presenceGainDb: 7,
  compressorThreshold: -35,
  compressorRatio: 4,
  gain: 1.28,
} as const;

const MIXED_PARAMS = {
  presenceGainDb: 4.5,
  compressorThreshold: -28,
  compressorRatio: 2.6,
  gain: 1.15,
} as const;

const BYPASS_PARAMS = {
  highPassHz: 20,
  presenceHz: 2800,
  presenceQ: 1.2,
  presenceGainDb: 0,
  compressorThreshold: 0,
  compressorRatio: 1,
  compressorAttack: 0.003,
  compressorRelease: 0.2,
  gain: 1,
} as const;

const ANALYSIS_INTERVAL_MS = 500;
const SMOOTH_TIME_CONSTANT = 0.25;
const LOG_INTERVAL_MS = 5000;

let singleton: AudioBoostControllerHandle | null = null;

export function getAudioBoostController(): AudioBoostControllerHandle {
  if (singleton) return singleton;

  let audioContext: AudioContext | null = null;
  let activeVideo: HTMLVideoElement | null = null;
  let enabled = false;

  const pipelines = new Map<HTMLVideoElement, PipelineState>();
  const failedVideos = new WeakSet<HTMLVideoElement>();
  const processedVideos = new WeakSet<HTMLVideoElement>();
  const pendingAttach = new WeakSet<HTMLVideoElement>();

  function getContext(): AudioContext | null {
    if (audioContext && audioContext.state !== "closed") return audioContext;
    try {
      audioContext = new AudioContext({ latencyHint: "interactive" });
      return audioContext;
    } catch (error) {
      console.warn("[Gaze AI] Audio boost: failed to create AudioContext", error);
      audioContext = null;
      return null;
    }
  }

  async function ensureContextRunning(context: AudioContext): Promise<boolean> {
    const state = context.state;
    if (state === "closed") return false;
    if (state !== "suspended" && state !== "interrupted") return true;

    try {
      await context.resume();
      return context.state !== "closed";
    } catch {
      return false;
    }
  }

  function rampParam(param: AudioParam, value: number, context: AudioContext): void {
    param.setTargetAtTime(value, context.currentTime, SMOOTH_TIME_CONSTANT);
  }

  function applyBypass(pipeline: PipelineState): void {
    const context = audioContext;
    if (!context) return;

    rampParam(pipeline.highPass.frequency, BYPASS_PARAMS.highPassHz, context);
    rampParam(pipeline.presence.frequency, BYPASS_PARAMS.presenceHz, context);
    rampParam(pipeline.presence.Q, BYPASS_PARAMS.presenceQ, context);
    rampParam(pipeline.presence.gain, BYPASS_PARAMS.presenceGainDb, context);
    rampParam(pipeline.compressor.threshold, BYPASS_PARAMS.compressorThreshold, context);
    rampParam(pipeline.compressor.ratio, BYPASS_PARAMS.compressorRatio, context);
    rampParam(pipeline.compressor.attack, BYPASS_PARAMS.compressorAttack, context);
    rampParam(pipeline.compressor.release, BYPASS_PARAMS.compressorRelease, context);
    rampParam(pipeline.gain.gain, BYPASS_PARAMS.gain, context);

    console.log("[Gaze AI Audio] Settings", {
      highpass: BYPASS_PARAMS.highPassHz,
      presenceGain: BYPASS_PARAMS.presenceGainDb,
      compressorThreshold: BYPASS_PARAMS.compressorThreshold,
      finalGain: BYPASS_PARAMS.gain,
    });
  }

  function applyBaseEnabled(pipeline: PipelineState): void {
    const context = audioContext;
    if (!context) return;

    rampParam(pipeline.highPass.frequency, BASE_PARAMS.highPassHz, context);
    rampParam(pipeline.presence.frequency, BASE_PARAMS.presenceHz, context);
    rampParam(pipeline.presence.Q, BASE_PARAMS.presenceQ, context);
    rampParam(pipeline.compressor.attack, BASE_PARAMS.compressorAttack, context);
    rampParam(pipeline.compressor.release, BASE_PARAMS.compressorRelease, context);
  }

  function interpolate(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  }

  function computeBandEnergy(
    data: Uint8Array,
    sampleRate: number,
    lowHz: number,
    highHz: number,
  ): number {
    const nyquist = sampleRate / 2;
    const binCount = data.length;
    const start = Math.floor((lowHz / nyquist) * binCount);
    const end = Math.min(binCount - 1, Math.ceil((highHz / nyquist) * binCount));
    let sum = 0;
    for (let i = start; i <= end; i += 1) {
      sum += data[i] ?? 0;
    }
    return sum / Math.max(1, end - start + 1);
  }

  function analyzeAndAdapt(pipeline: PipelineState): void {
    if (!enabled) return;
    const context = audioContext;
    if (!context) return;

    pipeline.analyser.getByteFrequencyData(pipeline.analyserData);

    const low = computeBandEnergy(pipeline.analyserData, context.sampleRate, 20, 250);
    const mid = computeBandEnergy(pipeline.analyserData, context.sampleRate, 300, 3400);
    const high = computeBandEnergy(pipeline.analyserData, context.sampleRate, 4000, 12000);

    const total = low + mid + high + 1;
    const midRatio = mid / total;
    const midDominant = mid > low * 1.2 && mid > high * 1.2;
    const speechWeight = Math.min(1, Math.max(0, (midRatio - 0.32) / 0.22));
    const contentType = midDominant || speechWeight > 0.6 ? "speech-heavy" : "mixed";

    const presenceGain = interpolate(MIXED_PARAMS.presenceGainDb, SPEECH_PARAMS.presenceGainDb, speechWeight);
    const threshold = interpolate(MIXED_PARAMS.compressorThreshold, SPEECH_PARAMS.compressorThreshold, speechWeight);
    const ratio = interpolate(MIXED_PARAMS.compressorRatio, SPEECH_PARAMS.compressorRatio, speechWeight);
    const gain = interpolate(MIXED_PARAMS.gain, SPEECH_PARAMS.gain, speechWeight);

    rampParam(pipeline.presence.gain, presenceGain, context);
    rampParam(pipeline.compressor.threshold, threshold, context);
    rampParam(pipeline.compressor.ratio, ratio, context);
    rampParam(pipeline.gain.gain, gain, context);

    const now = Date.now();
    if (now - pipeline.lastLogTime > LOG_INTERVAL_MS || pipeline.lastContentType !== contentType) {
      pipeline.lastLogTime = now;
      pipeline.lastContentType = contentType;
      console.log(`[Gaze AI Audio] Content type: ${contentType}`);
      console.log("[Gaze AI Audio] Adaptive settings", {
        presenceGain: Number(presenceGain.toFixed(2)),
        threshold: Number(threshold.toFixed(1)),
        ratio: Number(ratio.toFixed(2)),
        gain: Number(gain.toFixed(2)),
      });
    }
  }

  function prunePipelines(): void {
    for (const [video, pipeline] of pipelines) {
      if (!document.contains(video)) {
        if (pipeline.analysisTimer !== null) {
          clearInterval(pipeline.analysisTimer);
        }
        pipelines.delete(video);
      }
    }
  }

  function createPipeline(context: AudioContext, video: HTMLVideoElement): PipelineState {
    const source = context.createMediaElementSource(video);

    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.7;

    const highPass = context.createBiquadFilter();
    highPass.type = "highpass";

    const presence = context.createBiquadFilter();
    presence.type = "peaking";

    const compressor = context.createDynamicsCompressor();

    const gain = context.createGain();

    source.connect(highPass);
    source.connect(analyser);
    highPass.connect(presence);
    presence.connect(compressor);
    compressor.connect(gain);
    gain.connect(context.destination);

    const pipeline: PipelineState = {
      video,
      source,
      analyser,
      analyserData: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      highPass,
      presence,
      compressor,
      gain,
      analysisTimer: null,
      lastLogTime: 0,
      lastContentType: "unknown",
    };

    pipeline.analysisTimer = window.setInterval(() => analyzeAndAdapt(pipeline), ANALYSIS_INTERVAL_MS);

    if (enabled) {
      applyBaseEnabled(pipeline);
      analyzeAndAdapt(pipeline);
    } else {
      applyBypass(pipeline);
    }

    console.log("[Gaze AI Audio] Pipeline attached", video);

    return pipeline;
  }

  async function ensurePipeline(video: HTMLVideoElement, allowResume: boolean): Promise<void> {
    if (pipelines.has(video) || failedVideos.has(video) || processedVideos.has(video)) return;

    const context = getContext();
    if (!context) return;

    const state = context.state;
    const canRun = state === "closed"
      ? false
      : state !== "suspended" && state !== "interrupted"
        ? true
        : allowResume && await ensureContextRunning(context);
    if (!canRun) {
      if (!pendingAttach.has(video)) {
        pendingAttach.add(video);
        video.addEventListener(
          "play",
          () => {
            pendingAttach.delete(video);
            void ensurePipeline(video, allowResume);
          },
          { once: true },
        );
      }
      return;
    }

    try {
      const pipeline = createPipeline(context, video);
      pipelines.set(video, pipeline);
      processedVideos.add(video);
    } catch (error) {
      failedVideos.add(video);
      console.warn("[Gaze AI] Audio boost: cannot attach to video", error);
    }
  }

  singleton = {
    setEnabled(isEnabled: boolean): void {
      enabled = isEnabled;
      console.log(`[Gaze AI Audio] Boost ${enabled ? "enabled" : "disabled"}`);

      prunePipelines();
      for (const pipeline of pipelines.values()) {
        if (enabled) {
          applyBaseEnabled(pipeline);
          analyzeAndAdapt(pipeline);
        } else {
          applyBypass(pipeline);
        }
      }

      if (activeVideo) {
        void ensurePipeline(activeVideo, enabled);
      }
    },

    isEnabled(): boolean {
      return enabled;
    },

    setActiveVideo(video: HTMLVideoElement): void {
      activeVideo = video;
      prunePipelines();
      void ensurePipeline(video, enabled);
    },

    clearActiveVideo(): void {
      activeVideo = null;
      prunePipelines();
    },
  };

  return singleton;
}
