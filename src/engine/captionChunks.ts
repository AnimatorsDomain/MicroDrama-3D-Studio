import type { BeatSpec } from '../types/drama';

/**
 * Strips inline TTS delivery tags (<laugh>, <gasp>, <sigh>) and any accidental
 * speaker label prefixes so only clean spoken dialogue words remain.
 */
export function stripCaptionTags(transcript: string): string {
  return transcript
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[A-Za-z0-9_ ]{1,24}:\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits dialogue into crisp 2-to-3-word phrases for viral short-form captions.
 * Avoids dangling 1-word tails when >= 4 words exist and never truncates with "...".
 */
export function chunkCaptionWords(text: string): string[] {
  const clean = stripCaptionTags(text);
  if (!clean) return [];

  const words = clean.split(' ').filter(Boolean);
  if (words.length <= 3) {
    return [words.join(' ')];
  }

  const chunks: string[] = [];
  let i = 0;
  while (i < words.length) {
    const remaining = words.length - i;
    if (remaining === 4) {
      chunks.push(words.slice(i, i + 2).join(' '));
      chunks.push(words.slice(i + 2, i + 4).join(' '));
      break;
    }
    if (remaining === 2 || remaining === 3 || remaining === 1) {
      chunks.push(words.slice(i).join(' '));
      break;
    }
    chunks.push(words.slice(i, i + 3).join(' '));
    i += 3;
  }

  return chunks;
}

/**
 * Computes the active 2-3 word caption chunk for the current timeline timestamp,
 * weighted by character count so longer words stay visible proportionally.
 */
export function getActiveCaptionChunk(
  beat: BeatSpec | null,
  currentTime: number,
  isInPause: boolean,
): string {
  if (!beat || isInPause) return '';
  const chunks = chunkCaptionWords(beat.transcript);
  if (chunks.length === 0) return '';
  if (chunks.length === 1) return chunks[0];

  const span = Math.max(beat.endTime - beat.startTime, 0.2);
  const progress = Math.max(0, Math.min(0.9999, (currentTime - beat.startTime) / span));

  const weights = chunks.map((c) => Math.max(4, c.replace(/\s+/g, '').length + 2));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    acc += weights[i] / totalWeight;
    if (progress < acc) {
      return chunks[i];
    }
  }
  return chunks[chunks.length - 1];
}
