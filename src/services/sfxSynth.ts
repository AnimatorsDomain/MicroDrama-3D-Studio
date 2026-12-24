import type { BeatSpec, EndingEffectSpec, SfxCueType } from '../types/drama';

export interface SfxTimelineEvent {
  id: string;
  cue: SfxCueType;
  time: number;
  gain: number;
}

const VALID_SFX_CUES: ReadonlySet<string> = new Set<SfxCueType>([
  'vine_boom',
  'record_scratch',
  'pop',
  'whoosh',
  'boing',
  'ding',
  'bruh_buzz',
]);

const EXPLICIT_CUE_GAINS: Record<SfxCueType, number> = {
  vine_boom: 0.62,
  record_scratch: 0.6,
  pop: 0.5,
  whoosh: 0.48,
  boing: 0.54,
  ding: 0.5,
  bruh_buzz: 0.54,
};

const CUE_SEEDS: Record<SfxCueType, number> = {
  vine_boom: 0x13579bdf,
  record_scratch: 0x2468ace1,
  pop: 0x31415927,
  whoosh: 0x27182819,
  boing: 0x517cc1b7,
  ding: 0x6a09e667,
  bruh_buzz: 0xbb67ae85,
};

const MAX_CUE_PEAK = 0.92;
const LIMITER_THRESHOLD = 0.72;
const LIMITER_CEILING = 0.975;
const SYNC_FIRE_WINDOW_SEC = 0.25;
const MAX_PCM_CACHE_ENTRIES = 28;

const pcmCache = new Map<string, Float32Array>();

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeSampleRate(sampleRate: number): number {
  if (!Number.isFinite(sampleRate) || sampleRate < 8000) return 48000;
  return Math.round(clamp(sampleRate, 8000, 192000));
}

function isValidSfxCue(cue: unknown): cue is SfxCueType {
  return typeof cue === 'string' && VALID_SFX_CUES.has(cue);
}

/** Deterministic Mulberry32 PRNG returning values in [0, 1). */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function signedNoise(rng: () => number): number {
  return rng() * 2 - 1;
}

/** Direct Form I biquad bandpass/lowpass filter supporting per-sample cutoff sweeps. */
class BiquadFilter {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  public process(
    input: number,
    type: 'bandpass' | 'lowpass',
    freqHz: number,
    q: number,
    sampleRate: number,
  ): number {
    const fc = clamp(freqHz, 40, sampleRate * 0.42);
    const safeQ = clamp(q, 0.5, 8.0);
    const omega = (2 * Math.PI * fc) / sampleRate;
    const sinW = Math.sin(omega);
    const cosW = Math.cos(omega);
    const alpha = sinW / (2 * safeQ);

    let b0: number;
    let b1: number;
    let b2: number;
    if (type === 'bandpass') {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    } else {
      b0 = (1 - cosW) * 0.5;
      b1 = 1 - cosW;
      b2 = (1 - cosW) * 0.5;
    }

    const a0 = 1 + alpha;
    const a1 = -2 * cosW;
    const a2 = 1 - alpha;

    const out =
      (b0 * input + b1 * this.x1 + b2 * this.x2 - a1 * this.y1 - a2 * this.y2) / a0;
    const safeOut = Number.isFinite(out) ? out : 0;

    this.x2 = this.x1;
    this.x1 = input;
    this.y2 = this.y1;
    this.y1 = safeOut;
    return safeOut;
  }
}

function finalizePcm(
  raw: Float32Array,
  sampleRate: number,
  fadeInSec: number,
  fadeOutSec: number,
  targetPeak: number,
): Float32Array {
  const n = raw.length;
  const fadeInSamples = Math.max(1, Math.min(Math.floor(fadeInSec * sampleRate), Math.floor(n * 0.25)));
  const fadeOutSamples = Math.max(
    1,
    Math.min(Math.floor(fadeOutSec * sampleRate), Math.floor(n * 0.35)),
  );

  let peak = 0;
  for (let i = 0; i < n; i++) {
    let s = Number.isFinite(raw[i]) ? raw[i] : 0;
    if (i < fadeInSamples) {
      const u = i / fadeInSamples;
      s *= 0.5 * (1 - Math.cos(Math.PI * u));
    }
    const fromEnd = n - 1 - i;
    if (fromEnd < fadeOutSamples) {
      const u = fromEnd / fadeOutSamples;
      s *= 0.5 * (1 - Math.cos(Math.PI * u));
    }
    raw[i] = s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
  }

  const desiredPeak = clamp(targetPeak, 0.05, MAX_CUE_PEAK);
  if (peak > 1e-6) {
    const scale = desiredPeak / peak;
    for (let i = 0; i < n; i++) {
      raw[i] = clamp(raw[i] * scale, -MAX_CUE_PEAK, MAX_CUE_PEAK);
    }
  }
  return raw;
}

function synthVineBoom(sr: number): Float32Array {
  const duration = 1.15;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);
  const rng = createSeededRng(CUE_SEEDS.vine_boom);
  const clickFilter = new BiquadFilter();

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    // Fast initial punch sweep from 135Hz down to ~36Hz sub body.
    const fastDrop = Math.exp(-t * 22);
    const tailDrop = Math.exp(-t * 3.1);
    const freq = 36 + 74 * fastDrop + 25 * tailDrop;
    phase += (2 * Math.PI * freq) / sr;

    const sub = Math.sin(phase);
    const harm2 = Math.sin(phase * 2) * 0.24 * Math.exp(-t * 4.5);
    const harm3 = Math.sin(phase * 3) * 0.12 * Math.exp(-t * 7.5);
    const driven = Math.tanh((sub + harm2 + harm3) * (1.75 - 0.55 * Math.min(1, t * 2)));

    // Subtle lowpassed transient click so the boom cuts through small phone speakers.
    const clickEnv = Math.exp(-t * 155);
    const rawClick = signedNoise(rng) * clickEnv;
    const click = clickFilter.process(rawClick, 'lowpass', 420 + 600 * clickEnv, 0.9, sr) * 0.42;

    const bodyEnv = t < 0.014 ? t / 0.014 : Math.exp(-(t - 0.014) * 3.35);
    out[i] = driven * bodyEnv + click;
  }

  return finalizePcm(out, sr, 0.002, 0.045, 0.9);
}

function synthRecordScratch(sr: number): Float32Array {
  const duration = 0.32;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);
  const rng = createSeededRng(CUE_SEEDS.record_scratch);
  const bp = new BiquadFilter();

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const u = t / duration;

    // Rapid turntable back-and-forth speed contour: zip up, pull back hard, flick forward, brake.
    let speedNorm: number;
    if (u < 0.24) {
      speedNorm = Math.sin((u / 0.24) * Math.PI);
    } else if (u < 0.56) {
      speedNorm = -1.15 * Math.sin(((u - 0.24) / 0.32) * Math.PI);
    } else if (u < 0.82) {
      speedNorm = 0.92 * Math.sin(((u - 0.56) / 0.26) * Math.PI);
    } else {
      const w = (u - 0.82) / 0.18;
      speedNorm = -0.65 * Math.sin(w * Math.PI) * (1 - w * 0.6);
    }

    const absSpeed = Math.abs(speedNorm);
    const freq = 155 + absSpeed * 690 + (speedNorm < 0 ? 110 : 0);
    phase += (2 * Math.PI * freq) / sr;

    // Gritty band-limited-ish sawtooth + vinyl needle friction.
    const wrapped = (phase / (2 * Math.PI)) % 1;
    const saw = 2 * wrapped - 1;
    const pulse = Math.sin(phase * 2.02) > 0 ? 0.35 : -0.35;
    const friction = signedNoise(rng) * (0.42 + 0.35 * absSpeed);

    const raw = (saw * 0.58 + pulse * 0.24 + friction) * (0.25 + 0.75 * absSpeed);
    const filterFreq = 680 + absSpeed * 2450 + (speedNorm < 0 ? 280 : 0);
    const filtered = bp.process(raw, 'bandpass', filterFreq, 3.2, sr);

    const env = u > 0.88 ? Math.max(0, (1 - u) / 0.12) : 1;
    out[i] = Math.tanh(filtered * 1.45) * env;
  }

  return finalizePcm(out, sr, 0.003, 0.018, 0.86);
}

function synthPop(sr: number): Float32Array {
  const duration = 0.11;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);
  const rng = createSeededRng(CUE_SEEDS.pop);

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const rise = 1 - Math.exp(-t * 58);
    const settle = Math.exp(-t * 14);
    const freq = 240 + 680 * rise * (0.86 + 0.14 * settle);
    phase += (2 * Math.PI * freq) / sr;

    const tone = Math.sin(phase) + 0.22 * Math.sin(phase * 2);
    const snap = signedNoise(rng) * Math.exp(-t * 420) * 0.38;
    const env = Math.exp(-t * 36);
    out[i] = (tone * 0.92 + snap) * env;
  }

  return finalizePcm(out, sr, 0.0015, 0.009, 0.85);
}

function synthWhoosh(sr: number): Float32Array {
  const duration = 0.24;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);
  const rngMain = createSeededRng(CUE_SEEDS.whoosh);
  const rngBody = createSeededRng(CUE_SEEDS.whoosh ^ 0x9e3779b9);
  const airFilter = new BiquadFilter();
  const bodyFilter = new BiquadFilter();

  for (let i = 0; i < n; i++) {
    const u = i / n;
    // Skewed bell peaking slightly before midpoint for a snappy whip-pan feel.
    const apex = Math.pow(u, 0.82);
    const sweep = Math.sin(Math.PI * apex);
    const env = Math.pow(Math.max(0, sweep), 1.35);

    const airFreq = 320 + 2080 * sweep;
    const bodyFreq = 165 + 520 * sweep;

    const air = airFilter.process(signedNoise(rngMain), 'bandpass', airFreq, 1.8, sr);
    const body = bodyFilter.process(signedNoise(rngBody), 'bandpass', bodyFreq, 1.2, sr);
    out[i] = (air * 0.82 + body * 0.56) * env;
  }

  return finalizePcm(out, sr, 0.006, 0.02, 0.82);
}

function synthBoing(sr: number): Float32Array {
  const duration = 0.42;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const u = t / duration;
    const baseFreq = 180 + 130 * (1 - Math.exp(-t * 9.5));
    const wobbleDepth = 88 * Math.exp(-t * 4.4);
    const wobbleRate = 13.5 + 3.5 * Math.exp(-t * 5);
    const freq = Math.max(85, baseFreq + wobbleDepth * Math.sin(2 * Math.PI * wobbleRate * t));

    phase += (2 * Math.PI * freq) / sr;
    const modIndex = 0.65 * Math.exp(-t * 3.8);
    const spring =
      0.74 * Math.sin(phase + modIndex * Math.sin(phase * 1.98)) +
      0.26 * Math.sin(phase * 2.01);
    const env = Math.exp(-t * 4.2) * (1 - 0.15 * u);
    out[i] = spring * env;
  }

  return finalizePcm(out, sr, 0.002, 0.024, 0.86);
}

function synthDing(sr: number): Float32Array {
  const duration = 0.45;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);
  const rng = createSeededRng(CUE_SEEDS.ding);

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const p1 = Math.sin(2 * Math.PI * 1175 * t) * Math.exp(-t * 5.2);
    const p2 = Math.sin(2 * Math.PI * 2350 * t) * 0.46 * Math.exp(-t * 8.4);
    const p3 = Math.sin(2 * Math.PI * 3525 * t) * 0.18 * Math.exp(-t * 14.5);
    const shimmer = Math.sin(2 * Math.PI * 4280 * t) * 0.08 * Math.exp(-t * 18.0);
    const strike = signedNoise(rng) * Math.exp(-t * 320) * 0.16;
    out[i] = p1 + p2 + p3 + shimmer + strike;
  }

  return finalizePcm(out, sr, 0.0015, 0.028, 0.84);
}

function synthBruhBuzz(sr: number): Float32Array {
  const duration = 0.28;
  const n = Math.max(1, Math.floor(duration * sr));
  const out = new Float32Array(n);
  const lp = new BiquadFilter();

  let p1 = 0;
  let p2 = 0;
  let subPhase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const droop = 1 - 0.065 * Math.min(1, t / duration);
    const f1 = 110 * droop;
    const f2 = 113 * droop;
    p1 = (p1 + f1 / sr) % 1;
    p2 = (p2 + f2 / sr) % 1;
    subPhase += (2 * Math.PI * 55 * droop) / sr;

    const saw1 = 2 * p1 - 1;
    const saw2 = 2 * p2 - 1;
    const raw = saw1 * 0.46 + saw2 * 0.46 + Math.sin(subPhase) * 0.28;

    const cutoff = 760 - 380 * (t / duration);
    const filtered = lp.process(raw, 'lowpass', cutoff, 1.5, sr);
    const env = t < 0.18 ? 1 : Math.exp(-(t - 0.18) * 18);
    out[i] = Math.tanh(filtered * 1.55) * env;
  }

  return finalizePcm(out, sr, 0.004, 0.028, 0.86);
}

function getCachedSfxPcm(cue: SfxCueType, sampleRate: number): Float32Array {
  const sr = normalizeSampleRate(sampleRate);
  const key = `${cue}@${sr}`;
  const cached = pcmCache.get(key);
  if (cached) return cached;

  let pcm: Float32Array;
  switch (cue) {
    case 'vine_boom':
      pcm = synthVineBoom(sr);
      break;
    case 'record_scratch':
      pcm = synthRecordScratch(sr);
      break;
    case 'pop':
      pcm = synthPop(sr);
      break;
    case 'whoosh':
      pcm = synthWhoosh(sr);
      break;
    case 'boing':
      pcm = synthBoing(sr);
      break;
    case 'ding':
      pcm = synthDing(sr);
      break;
    case 'bruh_buzz':
      pcm = synthBruhBuzz(sr);
      break;
    default: {
      const _exhaustive: never = cue;
      throw new Error(`Unsupported SFX cue: ${String(_exhaustive)}`);
    }
  }

  if (pcmCache.size >= MAX_PCM_CACHE_ENTRIES) {
    const oldestKey = pcmCache.keys().next().value;
    if (oldestKey !== undefined) {
      pcmCache.delete(oldestKey);
    }
  }
  pcmCache.set(key, pcm);
  return pcm;
}

/**
 * Deterministically synthesizes a mono Float32Array comedy SFX sample buffer
 * with zero external fetches, peak <= 0.92, no NaN/Inf, and click-free fades.
 */
export function synthesizeSfxPcm(cue: SfxCueType, sampleRate = 48000): Float32Array {
  // Return a defensive copy so callers cannot corrupt the internal PCM cache.
  return new Float32Array(getCachedSfxPcm(cue, sampleRate));
}

/**
 * C1-smooth soft-knee limiter leaving normal levels untouched below 0.72
 * and clamping extreme peaks strictly below 0.98.
 */
export function softLimitSample(sample: number): number {
  if (!Number.isFinite(sample)) return 0;
  const abs = Math.abs(sample);
  if (abs <= LIMITER_THRESHOLD) return sample;
  const headroom = LIMITER_CEILING - LIMITER_THRESHOLD;
  const compressed = LIMITER_THRESHOLD + headroom * Math.tanh((abs - LIMITER_THRESHOLD) / headroom);
  return sample < 0 ? -compressed : compressed;
}

function resolveEndingTriggerIndex(beats: BeatSpec[], endingEffect?: EndingEffectSpec | null): number {
  if (!endingEffect || beats.length === 0) return -1;
  const rawIdx = Number.isFinite(endingEffect.triggerBeatIndex)
    ? Math.round(endingEffect.triggerBeatIndex)
    : beats.length - 1;
  return clamp(rawIdx, 0, beats.length - 1);
}

/**
 * Builds a chronologically sorted comedy SFX event timeline from explicit beat cues,
 * smart expression/camera auto-cues, and grayscale shock-collage ending triggers.
 */
export function buildSfxTimeline(
  beats: BeatSpec[],
  endingEffect?: EndingEffectSpec | null,
): SfxTimelineEvent[] {
  const events: SfxTimelineEvent[] = [];
  if (!Array.isArray(beats) || beats.length === 0) return events;

  const endingIdx = resolveEndingTriggerIndex(beats, endingEffect);

  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    if (!beat) continue;

    const beatTime = clamp(beat.startTime, 0, Number.MAX_SAFE_INTEGER);
    const isEndingTriggerBeat = i === endingIdx;
    const prevShot = i > 0 ? beats[i - 1]?.camera?.shotType : undefined;
    const currShot = beat.camera?.shotType;

    let cue: SfxCueType | null = null;
    let gain = 0;

    if (isValidSfxCue(beat.sfxCue)) {
      cue = beat.sfxCue;
      gain = EXPLICIT_CUE_GAINS[cue];
    } else if (currShot === 'dramatic_zoom') {
      cue = 'vine_boom';
      gain = 0.5;
    } else if (beat.expression === 'shocked' || beat.expression === 'mindblown') {
      cue = 'vine_boom';
      gain = 0.42;
    } else if (beat.expression === 'dumb') {
      cue = 'boing';
      gain = 0.34;
    } else if (beat.expression === 'angry') {
      cue = 'bruh_buzz';
      gain = 0.32;
    } else if (beat.expression === 'wink' || beat.expression === 'smug') {
      cue = 'ding';
      gain = 0.28;
    } else if (!isEndingTriggerBeat && prevShot && currShot && prevShot !== currShot) {
      cue = 'whoosh';
      gain = 0.18;
    }

    // Avoid double-stacking vine_boom / record_scratch on the exact ending trigger beat.
    if (isEndingTriggerBeat && (cue === 'vine_boom' || cue === 'record_scratch')) {
      continue;
    }

    if (cue && gain > 0) {
      events.push({
        id: `beat-${i}-${beat.beatIndex}-${cue}`,
        cue,
        time: beatTime,
        gain: clamp(gain, 0, 1),
      });
    }
  }

  if (endingEffect && endingIdx >= 0) {
    const triggerTime = clamp(beats[endingIdx].startTime, 0, Number.MAX_SAFE_INTEGER);

    events.push({
      id: `ending-record-scratch-${endingIdx}`,
      cue: 'record_scratch',
      time: triggerTime,
      gain: 0.62,
    });
    events.push({
      id: `ending-vine-boom-${endingIdx}`,
      cue: 'vine_boom',
      time: triggerTime + 0.06,
      gain: 0.68,
    });

    const cards = Array.isArray(endingEffect.reactionCards) ? endingEffect.reactionCards : [];
    for (let cardIdx = 0; cardIdx < cards.length; cardIdx++) {
      const card = cards[cardIdx];
      const offset =
        card && Number.isFinite(card.appearOffsetSec) ? Math.max(0, card.appearOffsetSec) : 0;
      events.push({
        id: `ending-pop-${endingIdx}-${cardIdx}`,
        cue: 'pop',
        time: clamp(triggerTime + offset, 0, Number.MAX_SAFE_INTEGER),
        gain: 0.45,
      });
    }
  }

  events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  return events;
}

/**
 * Pure JS mixer (no Web Audio globals required) that adds synthesized SFX events into
 * stereo Float32Array channels and soft-limits output so peaks stay strictly <= 0.98.
 */
export function mixSfxIntoStereoChannels(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  events: SfxTimelineEvent[],
  masterGain = 0.85,
): void {
  const len = Math.min(left.length, right.length);
  if (len === 0 || !Array.isArray(events) || events.length === 0) return;

  const sr = normalizeSampleRate(sampleRate);
  const safeMasterGain = clamp(masterGain, 0, 1.5);

  for (const event of events) {
    if (!event || !isValidSfxCue(event.cue)) continue;
    const eventGain = clamp(event.gain, 0, 1);
    if (eventGain <= 0 || !Number.isFinite(event.time) || event.time < 0) continue;

    const startSample = Math.round(event.time * sr);
    if (startSample >= len) continue;

    const pcm = getCachedSfxPcm(event.cue, sr);
    const scale = eventGain * safeMasterGain;
    const copyLen = Math.min(pcm.length, len - startSample);
    for (let i = 0; i < copyLen; i++) {
      const sample = pcm[i] * scale;
      const idx = startSample + i;
      left[idx] += sample;
      right[idx] += sample;
    }
  }

  for (let i = 0; i < len; i++) {
    left[i] = softLimitSample(left[i]);
    right[i] = softLimitSample(right[i]);
  }
}

const BGM_BPM = 128;
const BGM_EIGHTH_SEC = 60 / BGM_BPM / 2; // 0.234375s
const BGM_STEPS = 16; // 2 bars of 4/4 = 3.75s exact integer at 44.1kHz and 48kHz
const BGM_LOOP_SEC = BGM_STEPS * BGM_EIGHTH_SEC;
const BGM_MAX_PEAK = 0.135; // Strictly <= 0.14 so dialogue cuts straight through
const BGM_CUTOFF_FADE_SEC = 0.012;
const BGM_LOOP_SEED = 0x736e6561;

interface BgmNote {
  step: number;
  midi: number;
  gain: number;
  decay: number;
  swing?: boolean;
}

const BGM_BASS_PATTERN: readonly BgmNote[] = [
  { step: 0, midi: 45, gain: 0.95, decay: 10.5 }, // A2
  { step: 2, midi: 48, gain: 0.82, decay: 11.5 }, // C3
  { step: 4, midi: 52, gain: 0.92, decay: 10.5 }, // E3
  { step: 6, midi: 51, gain: 0.88, decay: 11.0 }, // Eb3 sneaky chromatic step
  { step: 8, midi: 50, gain: 0.95, decay: 10.5 }, // D3
  { step: 10, midi: 53, gain: 0.84, decay: 11.5 }, // F3
  { step: 12, midi: 52, gain: 0.94, decay: 10.5 }, // E3
  { step: 14, midi: 47, gain: 0.86, decay: 11.0 }, // B2
  { step: 15, midi: 44, gain: 0.62, decay: 15.0, swing: true }, // G#2 pickup into A2
];

const BGM_MARIMBA_PATTERN: readonly BgmNote[] = [
  { step: 0, midi: 76, gain: 0.64, decay: 14.0 }, // E5
  { step: 1, midi: 72, gain: 0.52, decay: 16.5, swing: true }, // C5
  { step: 2, midi: 69, gain: 0.72, decay: 13.0 }, // A4
  { step: 4, midi: 72, gain: 0.62, decay: 14.5 }, // C5
  { step: 5, midi: 71, gain: 0.48, decay: 17.0, swing: true }, // B4
  { step: 6, midi: 70, gain: 0.58, decay: 14.5 }, // Bb4
  { step: 7, midi: 69, gain: 0.48, decay: 17.0, swing: true }, // A4
  { step: 8, midi: 77, gain: 0.68, decay: 13.5 }, // F5
  { step: 9, midi: 74, gain: 0.54, decay: 16.5, swing: true }, // D5
  { step: 10, midi: 71, gain: 0.62, decay: 14.0 }, // B4
  { step: 12, midi: 80, gain: 0.64, decay: 12.5 }, // G#5 cheeky "uh-oh!" jump
  { step: 14, midi: 76, gain: 0.58, decay: 14.5 }, // E5
  { step: 15, midi: 72, gain: 0.44, decay: 18.0, swing: true }, // C5
];

const bgmLoopCache = new Map<number, Float32Array>();

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function writeWrapped(buf: Float32Array, index: number, value: number): void {
  const n = buf.length;
  const wrapped = ((index % n) + n) % n;
  buf[wrapped] += value;
}

/**
 * Generates one seamless, normalized 2-bar sneaky comedy pizzicato/marimba loop
 * (peak = BGM_MAX_PEAK <= 0.14) with zero clicks across the loop boundary.
 */
function getCachedComedyBgmLoop(sampleRate: number): Float32Array {
  const sr = normalizeSampleRate(sampleRate);
  const cached = bgmLoopCache.get(sr);
  if (cached) return cached;

  const loopSamples = Math.max(1, Math.round(BGM_LOOP_SEC * sr));
  const loop = new Float32Array(loopSamples);
  const rng = createSeededRng(BGM_LOOP_SEED);

  // Upright pizzicato bass notes with subtle woody 2nd/3rd harmonics.
  for (const note of BGM_BASS_PATTERN) {
    const startSec = note.step * BGM_EIGHTH_SEC + (note.swing ? 0.016 : 0);
    const startIdx = Math.round(startSec * sr);
    const freq = midiToHz(note.midi);
    const noteLen = Math.min(loopSamples, Math.round(0.42 * sr));
    const attackSamples = Math.max(1, Math.round(0.004 * sr));
    for (let i = 0; i < noteLen; i++) {
      const t = i / sr;
      const att = i < attackSamples ? i / attackSamples : 1;
      const env = att * Math.exp(-t * note.decay);
      const tone =
        0.78 * Math.sin(2 * Math.PI * freq * t) +
        0.22 * Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 16) +
        0.09 * Math.sin(2 * Math.PI * freq * 3 * t) * Math.exp(-t * 28);
      writeWrapped(loop, startIdx + i, tone * env * note.gain);
    }
  }

  // Playful staccato marimba / xylophone pings with fast woody overtone.
  for (const note of BGM_MARIMBA_PATTERN) {
    const startSec = note.step * BGM_EIGHTH_SEC + (note.swing ? 0.016 : 0);
    const startIdx = Math.round(startSec * sr);
    const freq = midiToHz(note.midi);
    const noteLen = Math.min(loopSamples, Math.round(0.32 * sr));
    const attackSamples = Math.max(1, Math.round(0.002 * sr));
    for (let i = 0; i < noteLen; i++) {
      const t = i / sr;
      const att = i < attackSamples ? i / attackSamples : 1;
      const env = att * Math.exp(-t * note.decay);
      const overtone = Math.sin(2 * Math.PI * freq * 3.98 * t) * 0.18 * Math.exp(-t * 42);
      const body = Math.sin(2 * Math.PI * freq * t) + overtone;
      writeWrapped(loop, startIdx + i, body * env * note.gain * 0.7);
    }
  }

  // Tiny tiptoe brushed tick on off-beats for comic bounce.
  const tickFilter = new BiquadFilter();
  for (let step = 1; step < BGM_STEPS; step += 2) {
    const startSec = step * BGM_EIGHTH_SEC + 0.016;
    const startIdx = Math.round(startSec * sr);
    const tickLen = Math.min(loopSamples, Math.round(0.032 * sr));
    for (let i = 0; i < tickLen; i++) {
      const t = i / sr;
      const nVal = signedNoise(rng) * Math.exp(-t * 175);
      const tick = tickFilter.process(nVal, 'bandpass', 2450, 2.2, sr);
      writeWrapped(loop, startIdx + i, tick * 0.22);
    }
  }

  let peak = 0;
  for (let i = 0; i < loopSamples; i++) {
    const s = Number.isFinite(loop[i]) ? loop[i] : 0;
    loop[i] = s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
  }

  if (peak > 1e-6) {
    const scale = BGM_MAX_PEAK / peak;
    for (let i = 0; i < loopSamples; i++) {
      loop[i] = clamp(loop[i] * scale, -BGM_MAX_PEAK, BGM_MAX_PEAK);
    }
  }

  if (bgmLoopCache.size >= 6) {
    const oldest = bgmLoopCache.keys().next().value;
    if (oldest !== undefined) bgmLoopCache.delete(oldest);
  }
  bgmLoopCache.set(sr, loop);
  return loop;
}

/**
 * Deterministically synthesizes a playful, sneaky @JakessWorld comedy backing loop
 * (low gain peak <= 0.14 so dialogue stays crystal clear) that cuts cleanly silent
 * with a 12ms anti-click taper at `cutOffAtTime` when provided.
 */
export function synthesizeComedyBgmPcm(
  durationSec: number,
  cutOffAtTime?: number | null,
  sampleRate = 48000,
): Float32Array {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return new Float32Array(0);
  }

  const sr = normalizeSampleRate(sampleRate);
  const totalSamples = Math.max(1, Math.ceil(durationSec * sr));
  const out = new Float32Array(totalSamples);
  const loop = getCachedComedyBgmLoop(sr);
  const loopLen = loop.length;

  const hasCutoff =
    cutOffAtTime !== undefined && cutOffAtTime !== null && Number.isFinite(cutOffAtTime);
  const cutSample = hasCutoff
    ? Math.max(0, Math.min(totalSamples, Math.round(Math.max(0, cutOffAtTime) * sr)))
    : totalSamples;

  for (let i = 0; i < cutSample; i++) {
    out[i] = loop[i % loopLen];
  }

  // Smooth 20ms fade-in at playback start.
  const fadeInSamples = Math.max(1, Math.min(Math.round(0.02 * sr), cutSample));
  for (let i = 0; i < fadeInSamples; i++) {
    const u = i / fadeInSamples;
    out[i] *= 0.5 * (1 - Math.cos(Math.PI * u));
  }

  // 12ms anti-click taper at record-scratch cutoff, or 25ms tail fade at natural end.
  const fadeOutSec = hasCutoff ? BGM_CUTOFF_FADE_SEC : 0.025;
  const fadeOutSamples = Math.max(1, Math.min(Math.round(fadeOutSec * sr), cutSample));
  const fadeStart = cutSample - fadeOutSamples;
  for (let i = fadeStart; i < cutSample; i++) {
    const u = (cutSample - 1 - i) / fadeOutSamples;
    out[i] *= 0.5 * (1 - Math.cos(Math.PI * u));
  }

  // Guarantee exact digital silence strictly after the cutoff sample.
  if (hasCutoff && cutSample < totalSamples) {
    out.fill(0, cutSample);
  }

  return out;
}

/**
 * Lightweight Web Audio live preview player for procedural comedy SFX cues
 * and sneaky background music loop (with automatic freeze-frame cutoff).
 */
export class LiveSfxPlayer {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<SfxCueType, AudioBuffer>();
  private activeSources = new Set<AudioBufferSourceNode>();
  private playedIds = new Set<string>();
  private lastTime = 0;
  private muted = false;

  private bgmEnabled = true;
  private bgmBuffer: AudioBuffer | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGainNode: GainNode | null = null;
  private bgmScheduledCutTime: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore autoplay policy rejection until user interacts.
      });
    }
    return this.ctx;
  }

  private getBuffer(ctx: AudioContext, cue: SfxCueType): AudioBuffer {
    const cached = this.bufferCache.get(cue);
    if (cached && cached.sampleRate === ctx.sampleRate) {
      return cached;
    }
    const pcm = getCachedSfxPcm(cue, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    buffer.getChannelData(0).set(pcm);
    this.bufferCache.set(cue, buffer);
    return buffer;
  }

  private getBgmBuffer(ctx: AudioContext): AudioBuffer {
    if (this.bgmBuffer && this.bgmBuffer.sampleRate === ctx.sampleRate) {
      return this.bgmBuffer;
    }
    const pcm = getCachedComedyBgmLoop(ctx.sampleRate);
    const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    buffer.getChannelData(0).set(pcm);
    this.bgmBuffer = buffer;
    return buffer;
  }

  private stopActiveSources(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeSources.clear();
  }

  private stopBgm(): void {
    const src = this.bgmSource;
    const gainNode = this.bgmGainNode;
    this.bgmSource = null;
    this.bgmGainNode = null;
    this.bgmScheduledCutTime = null;
    if (src) {
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    if (gainNode) {
      try {
        gainNode.disconnect();
      } catch {
        // Ignore disconnect errors on torn-down context.
      }
    }
  }

  private startBgmFrom(currentTime: number, validCut: number | null): void {
    this.stopBgm();
    if (!this.bgmEnabled || this.muted) return;
    if (validCut !== null && validCut - currentTime <= 0.015) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const buffer = this.getBgmBuffer(ctx);
    const src = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;

    const now = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    const targetGain = 0.95;
    if (
      typeof gainNode.gain.setValueAtTime === 'function' &&
      typeof gainNode.gain.linearRampToValueAtTime === 'function'
    ) {
      gainNode.gain.setValueAtTime(0, now);
      gainNode.gain.linearRampToValueAtTime(targetGain, now + 0.025);
    } else {
      gainNode.gain.value = targetGain;
    }

    src.connect(gainNode);
    gainNode.connect(ctx.destination);

    const loopOffset = ((currentTime % BGM_LOOP_SEC) + BGM_LOOP_SEC) % BGM_LOOP_SEC;
    this.bgmSource = src;
    this.bgmGainNode = gainNode;
    this.bgmScheduledCutTime = validCut;

    src.onended = () => {
      if (this.bgmSource === src) {
        this.bgmSource = null;
        this.bgmGainNode = null;
        this.bgmScheduledCutTime = null;
      }
      try {
        src.disconnect();
        gainNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
    };

    try {
      src.start(now, loopOffset);
      if (validCut !== null) {
        const remaining = Math.max(0.015, validCut - currentTime);
        const fadeStart = now + Math.max(0, remaining - BGM_CUTOFF_FADE_SEC);
        if (
          typeof gainNode.gain.setValueAtTime === 'function' &&
          typeof gainNode.gain.linearRampToValueAtTime === 'function'
        ) {
          gainNode.gain.setValueAtTime(targetGain, fadeStart);
          gainNode.gain.linearRampToValueAtTime(0, now + remaining);
        }
        src.stop(now + remaining + 0.005);
      }
    } catch {
      if (this.bgmSource === src) {
        this.stopBgm();
      }
    }
  }

  public playCue(cue: SfxCueType, gain = 0.55): void {
    if (this.muted || !isValidSfxCue(cue)) return;
    const safeGain = clamp(gain, 0, 1);
    if (safeGain <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const buffer = this.getBuffer(ctx, cue);
    const src = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    src.buffer = buffer;
    gainNode.gain.value = safeGain * 0.85;

    src.connect(gainNode);
    gainNode.connect(ctx.destination);
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      try {
        src.disconnect();
        gainNode.disconnect();
      } catch {
        // Ignore disconnect errors on torn-down context.
      }
    };
    try {
      src.start();
    } catch {
      this.activeSources.delete(src);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopActiveSources();
      this.stopBgm();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = Boolean(enabled);
    if (!this.bgmEnabled) {
      this.stopBgm();
    }
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public resetPlayed(): void {
    this.playedIds.clear();
    this.lastTime = 0;
  }

  public syncTimeline(
    currentTime: number,
    isPlaying: boolean,
    events: SfxTimelineEvent[],
    bgmCutTime?: number | null,
  ): void {
    if (!isPlaying) {
      this.resetPlayed();
      this.stopBgm();
      return;
    }
    if (!Number.isFinite(currentTime)) {
      return;
    }

    if (currentTime < this.lastTime - 0.08) {
      this.playedIds.clear();
    }

    if (Array.isArray(events) && events.length > 0) {
      for (const event of events) {
        if (!event || !isValidSfxCue(event.cue) || this.playedIds.has(event.id)) continue;
        if (currentTime >= event.time && currentTime <= event.time + SYNC_FIRE_WINDOW_SEC) {
          this.playedIds.add(event.id);
          if (!this.muted) {
            this.playCue(event.cue, event.gain);
          }
        }
      }
    }

    const validCut =
      bgmCutTime !== undefined && bgmCutTime !== null && Number.isFinite(bgmCutTime)
        ? Math.max(0, bgmCutTime)
        : null;
    const pastCut = validCut !== null && currentTime >= validCut;
    if (!this.bgmEnabled || this.muted || pastCut) {
      this.stopBgm();
    } else {
      const cutChanged =
        (validCut === null) !== (this.bgmScheduledCutTime === null) ||
        (validCut !== null &&
          this.bgmScheduledCutTime !== null &&
          Math.abs(validCut - this.bgmScheduledCutTime) > 0.01);
      const jumped = Math.abs(currentTime - this.lastTime) > 0.35;
      if (!this.bgmSource || cutChanged || jumped) {
        this.startBgmFrom(currentTime, validCut);
      }
    }

    this.lastTime = currentTime;
  }

  public dispose(): void {
    this.stopActiveSources();
    this.stopBgm();
    this.bufferCache.clear();
    this.bgmBuffer = null;
    this.playedIds.clear();
    this.lastTime = 0;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {
        // Ignore close errors.
      });
    }
    this.ctx = null;
  }
}
