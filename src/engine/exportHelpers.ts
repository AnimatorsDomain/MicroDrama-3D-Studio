import type { BeatSpec } from '../types/drama';

export function buildExportFileName(
  rawName: string,
  extension: 'mp4' | 'webm' = 'mp4',
): string {
  const cleanName =
    rawName
      .trim()
      .replace(/\.(mp4|webm)$/i, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || 'microdrama-3d';
  return `${cleanName}.${extension}`;
}

export function getBeatStateAtTime(
  beats: BeatSpec[],
  time: number,
): { activeBeatIndex: number; activeBeat: BeatSpec | null; isInPause: boolean } {
  if (beats.length === 0) {
    return { activeBeatIndex: 0, activeBeat: null, isInPause: false };
  }
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (time >= b.startTime && time <= b.endTime) {
      return { activeBeatIndex: i, activeBeat: b, isInPause: false };
    }
    if (i < beats.length - 1 && time > b.endTime && time < beats[i + 1].startTime) {
      return { activeBeatIndex: i, activeBeat: b, isInPause: true };
    }
    if (time < b.startTime) {
      return { activeBeatIndex: i, activeBeat: b, isInPause: false };
    }
  }
  return {
    activeBeatIndex: beats.length - 1,
    activeBeat: beats[beats.length - 1],
    isInPause: false,
  };
}

/**
 * Computes deterministic per-frame lip-sync open state directly from mixed PCM audio samples.
 */
export function computeMouthOpenAtFrame(
  samples: Float32Array,
  sampleRate: number,
  frameIndex: number,
  fps: number,
  threshold = 0.015,
): boolean {
  if (samples.length === 0 || sampleRate <= 0 || fps <= 0) return false;
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));
  const start = Math.max(0, frameIndex * samplesPerFrame);
  const end = Math.min(samples.length, start + samplesPerFrame);
  if (end <= start) return false;

  let sumSq = 0;
  for (let i = start; i < end; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / (end - start));
  return rms > threshold;
}
