import type { BeatSpec } from '../types/drama';

const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46]; // "RIFF"

export function hasRiffHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  return (
    bytes[0] === RIFF_MAGIC[0] &&
    bytes[1] === RIFF_MAGIC[1] &&
    bytes[2] === RIFF_MAGIC[2] &&
    bytes[3] === RIFF_MAGIC[3]
  );
}

export function hasMp3Header(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 3) return false;
  // "ID3" tag
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return true;
  }
  // MPEG frame sync (11 set bits: 0xFF followed by 0xE0+)
  return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}

/**
 * Prepends a 44-byte PCM WAV header (24000 Hz, 1 channel, 16-bit LE)
 * whenever raw PCM bytes do not begin with "RIFF".
 */
export function ensureWavBuffer(bytes: Uint8Array): Uint8Array {
  if (hasRiffHeader(bytes)) {
    return bytes;
  }

  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = bytes.byteLength;
  const headerSize = 44;

  const out = new Uint8Array(headerSize + dataSize);
  const view = new DataView(out.buffer);

  // "RIFF"
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, 36 + dataSize, true);
  // "WAVE"
  out.set([0x57, 0x41, 0x56, 0x45], 8);
  // "fmt "
  out.set([0x66, 0x6d, 0x74, 0x20], 12);
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  out.set([0x64, 0x61, 0x74, 0x61], 36);
  view.setUint32(40, dataSize, true);

  out.set(bytes, headerSize);
  return out;
}

/**
 * Leaves MP3/RIFF buffers intact for Web Audio decodeAudioData,
 * and wraps raw headerless PCM bytes in a valid 44-byte RIFF WAV container.
 */
export function ensurePlayableAudioBytes(bytes: Uint8Array, mimeType?: string): Uint8Array {
  if (
    (mimeType && /mpeg|mp3|ogg|webm|aac|flac/i.test(mimeType)) ||
    hasMp3Header(bytes) ||
    hasRiffHeader(bytes)
  ) {
    return bytes;
  }
  return ensureWavBuffer(bytes);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function computeFallbackDuration(transcript: string): number {
  return Math.max(1.8, Number((transcript.length * 0.065).toFixed(3)));
}

export const DRAMATIC_PAUSE_SECONDS = 0.35;
export const FAST_CUT_PAUSE_SECONDS = 0.12;

const INTERRUPT_OPENERS_RE = /^(?:wait|no|stop|bro|bruh|hold\s+on|what|whoa|hey|don't|dont)\b/i;

/**
 * Computes a punchier inter-beat transition gap for comedic interrupts,
 * dramatic reaction cuts, and narrator punch-ins without changing
 * `lockBeatTimings` existing contract.
 */
export function computeTargetGapSeconds(
  beat: BeatSpec | undefined,
  nextBeat: BeatSpec | undefined,
  defaultPause: number = DRAMATIC_PAUSE_SECONDS,
): number {
  const basePause =
    Number.isFinite(defaultPause) && defaultPause >= 0
      ? defaultPause
      : DRAMATIC_PAUSE_SECONDS;
  if (basePause === 0) return 0;
  if (!beat || !nextBeat) return Number(basePause.toFixed(3));

  const nextTranscript = nextBeat.transcript.trim();
  const isHighEnergyInterrupt =
    nextBeat.camera?.shotType === 'dramatic_zoom' ||
    nextBeat.expression === 'shocked' ||
    nextBeat.expression === 'mindblown' ||
    nextBeat.expression === 'angry' ||
    nextBeat.sfxCue === 'vine_boom' ||
    nextBeat.sfxCue === 'record_scratch' ||
    (nextBeat.speakerId !== beat.speakerId && INTERRUPT_OPENERS_RE.test(nextTranscript));

  if (isHighEnergyInterrupt) {
    const interruptGap = Math.min(basePause, Math.max(0.06, basePause * 0.55));
    return Number(interruptGap.toFixed(3));
  }

  const isNarratorCut =
    Boolean(nextBeat.narratorTag) !== Boolean(beat.narratorTag) ||
    Boolean(nextBeat.narratorTag);
  if (isNarratorCut) {
    const narratorGap = Math.min(basePause, Math.max(0.08, basePause * 0.75));
    return Number(narratorGap.toFixed(3));
  }

  const isDeadpanBreath =
    beat.expression === 'deadpan' ||
    beat.expression === 'dumb' ||
    nextBeat.expression === 'deadpan';
  if (isDeadpanBreath) {
    const deadpanGap = Math.min(0.45, Math.max(basePause, basePause * 1.15 + 0.02));
    return Number(deadpanGap.toFixed(3));
  }

  return Number(basePause.toFixed(3));
}

/**
 * Recalculates startTime, endTime, and duration sequentially for every beat,
 * locking the 3D timeline to exact voiceover durations plus a 0.35s pause.
 */
export function lockBeatTimings(
  beats: BeatSpec[],
  durations: number[],
  pauseSeconds = DRAMATIC_PAUSE_SECONDS,
): { beats: BeatSpec[]; totalDuration: number } {
  let cursor = 0;
  const updated = beats.map((beat, index) => {
    const rawDuration = durations[index];
    const duration =
      Number.isFinite(rawDuration) && rawDuration > 0.2
        ? rawDuration
        : computeFallbackDuration(beat.transcript);
    const startTime = Number(cursor.toFixed(3));
    const endTime = Number((cursor + duration).toFixed(3));
    cursor = endTime + (index < beats.length - 1 ? pauseSeconds : 0.25);
    return {
      ...beat,
      startTime,
      endTime,
      duration: Number(duration.toFixed(3)),
    };
  });

  return {
    beats: updated,
    totalDuration: Number(cursor.toFixed(3)),
  };
}
