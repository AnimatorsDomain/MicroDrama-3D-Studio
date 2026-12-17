import type { BeatSpec } from '../types/drama';
import {
  base64ToUint8Array,
  computeFallbackDuration,
  ensurePlayableAudioBytes,
} from '../engine/wavUtils';

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));

  private beatBuffers = new Map<number, AudioBuffer>();
  private activeSources: AudioBufferSourceNode[] = [];
  private playbackStartAudioTime = 0;
  private playbackStartTimelineOffset = 0;

  public async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1.0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.mediaDest = this.ctx.createMediaStreamDestination();

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.masterGain.connect(this.mediaDest);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  public getCurrentAudioContextTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public hasAllBeatBuffers(beats: BeatSpec[]): boolean {
    if (beats.length === 0) return false;
    return beats.every((b) => this.beatBuffers.has(b.beatIndex));
  }

  public async decodeBeatAudio(
    beatIndex: number,
    base64Audio: string,
    transcript: string,
    mimeType?: string,
  ): Promise<{ duration: number; isFallback: boolean }> {
    const ctx = await this.ensureContext();
    try {
      const rawBytes = base64ToUint8Array(base64Audio);
      const playableBytes = ensurePlayableAudioBytes(rawBytes, mimeType);
      // Copy into fresh ArrayBuffer so decodeAudioData never sees a detached/shared slice
      const copyBuffer = playableBytes.slice().buffer;
      const decoded = await ctx.decodeAudioData(copyBuffer);
      this.beatBuffers.set(beatIndex, decoded);
      return { duration: decoded.duration, isFallback: false };
    } catch (err) {
      console.warn(
        `[Stage 2 Audio Guard] Failed to decode beat ${beatIndex}, substituting silent buffer.`,
        err,
      );
      return this.createSilentFallback(beatIndex, transcript);
    }
  }

  public async createSilentFallback(
    beatIndex: number,
    transcript: string,
  ): Promise<{ duration: number; isFallback: boolean }> {
    const ctx = await this.ensureContext();
    const duration = computeFallbackDuration(transcript);
    const frameCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const silent = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    this.beatBuffers.set(beatIndex, silent);
    return { duration, isFallback: true };
  }

  public clearBuffers(): void {
    this.stopAll();
    this.beatBuffers.clear();
  }

  public stopAll(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped source
      }
    }
    this.activeSources = [];
  }

  public startPlaybackFrom(offsetSeconds: number, beats: BeatSpec[]): void {
    if (!this.ctx || !this.masterGain) return;
    this.stopAll();

    const now = this.ctx.currentTime + 0.04;
    this.playbackStartAudioTime = now;
    this.playbackStartTimelineOffset = offsetSeconds;

    for (const beat of beats) {
      const buffer = this.beatBuffers.get(beat.beatIndex);
      if (!buffer) continue;
      if (beat.endTime <= offsetSeconds) continue;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.masterGain);

      if (offsetSeconds <= beat.startTime) {
        const delay = beat.startTime - offsetSeconds;
        src.start(now + delay, 0);
      } else {
        const skip = offsetSeconds - beat.startTime;
        if (skip < buffer.duration) {
          src.start(now, skip);
        }
      }
      this.activeSources.push(src);
    }
  }

  /**
   * Returns synchronized timeline clock position driven by AudioContext.currentTime.
   */
  public getSynchronizedTimelineTime(): number | null {
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return Math.max(
      0,
      this.playbackStartTimelineOffset + (this.ctx.currentTime - this.playbackStartAudioTime),
    );
  }

  /**
   * Reads real-time Web Audio AnalyserNode volume to drive mouthOpen boolean for lip-sync.
   */
  public isMouthOpen(): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sumSq = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const norm = (this.analyserData[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / this.analyserData.length);
    return rms > 0.015;
  }

  public getMediaStreamAudioTrack(): MediaStreamTrack | null {
    if (!this.mediaDest) return null;
    return this.mediaDest.stream.getAudioTracks()[0] ?? null;
  }

  /**
   * Mixes all synthesized beat AudioBuffers offline into a single stereo AudioBuffer
   * in milliseconds for sample-accurate, zero-lag MP4 audio encoding.
   */
  public async renderOfflineMix(
    beats: BeatSpec[],
    totalDuration: number,
    sampleRate = 48000,
  ): Promise<AudioBuffer> {
    const safeDuration = Math.max(0.5, totalDuration);
    const frameCount = Math.max(1, Math.ceil(safeDuration * sampleRate));
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    const offline = new OfflineCtx(2, frameCount, sampleRate);

    for (const beat of beats) {
      const buffer = this.beatBuffers.get(beat.beatIndex);
      if (!buffer) continue;
      const src = offline.createBufferSource();
      src.buffer = buffer;
      src.connect(offline.destination);
      src.start(Math.max(0, beat.startTime));
    }

    return offline.startRendering();
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}

export function selectSupportedExportMimeType(): {
  mimeType: string;
  extension: 'mp4' | 'webm';
} | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=avc1,opus',
    'video/mp4;codecs=vp9,opus',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  for (const mime of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, extension: 'mp4' };
    }
  }
  const fallbackCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of fallbackCandidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, extension: 'webm' };
    }
  }
  return null;
}
