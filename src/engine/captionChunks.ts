import type { BeatSpec } from '../types/drama';

/**
 * Strips inline TTS delivery tags (<laugh>, <gasp>, <sigh>), ellipses,
 * standalone dash separators, and accidental speaker label prefixes so only
 * clean spoken dialogue words remain.
 */
export function stripCaptionTags(transcript: string): string {
  if (!transcript) return '';
  return transcript
    .replace(/<[^>]+>/g, ' ')
    .replace(/(\S)(?:\.{2,}|…)(\S)/g, '$1 $2')
    .replace(/(?:\.{2,}|…)(?=\s|$)/g, ' ')
    .replace(/\.{2,}|…/g, '')
    .replace(/[—–]|--+/g, ' ')
    .trim()
    .replace(/^[A-Za-z0-9_ ]{1,24}:\s+/, '')
    .replace(/^[,;:\-]+|[,;:\-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const SENTENCE_END_TOKEN_RE = /[.!?]["'\u201d\u2019)\]]*$/;
const PUNCT_ONLY_TOKEN_RE = /^[,;:\-–—.]+$/;

/**
 * Splits dialogue into crisp 2-to-3-word phrases for viral short-form captions.
 * Avoids dangling 1-word tails when >= 4 words exist and never truncates with "...".
 */
export function chunkCaptionWords(text: string): string[] {
  const clean = stripCaptionTags(text);
  if (!clean) return [];

  const words = clean
    .split(/\s+/)
    .filter((w) => Boolean(w) && !PUNCT_ONLY_TOKEN_RE.test(w));
  if (words.length === 0) return [];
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
    if (remaining <= 3) {
      chunks.push(words.slice(i).join(' '));
      break;
    }
    if (remaining >= 5 && SENTENCE_END_TOKEN_RE.test(words[i + 1])) {
      chunks.push(words.slice(i, i + 2).join(' '));
      i += 2;
      continue;
    }
    chunks.push(words.slice(i, i + 3).join(' '));
    i += 3;
  }

  return chunks;
}

function selectActiveChunkTiming(
  chunks: string[],
  span: number,
  progress: number,
): { chunkIndex: number; chunkStartRatio: number; chunkEndRatio: number } {
  if (chunks.length <= 1) {
    return { chunkIndex: 0, chunkStartRatio: 0, chunkEndRatio: 1 };
  }

  const weights = chunks.map((c) => Math.max(4, c.replace(/\s+/g, '').length + 2));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    const start = acc;
    const end = start + weights[i] / totalWeight;
    if (progress < end || i === chunks.length - 1) {
      return {
        chunkIndex: i,
        chunkStartRatio: start,
        chunkEndRatio: end,
      };
    }
    acc = end;
  }

  // Unreachable because i === chunks.length - 1 returns above, kept for type safety
  return {
    chunkIndex: chunks.length - 1,
    chunkStartRatio: Math.max(0, 1 - 1 / Math.max(1, span)),
    chunkEndRatio: 1,
  };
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
  const { chunkIndex } = selectActiveChunkTiming(chunks, span, progress);
  return chunks[chunkIndex];
}

export type CaptionHighlightKind = 'normal' | 'emphasis' | 'panic' | 'money';

export interface CaptionWordSpec {
  text: string;
  highlight: CaptionHighlightKind;
}

export interface ActiveCaptionChunkState {
  text: string;
  words: CaptionWordSpec[];
  activeWordIndex: number;
  chunkProgress: number;
  chunkAgeSec: number;
  chunkIndex: number;
  totalChunks: number;
}

const MONEY_WORDS = new Set([
  'money',
  'cash',
  'grand',
  'ten',
  'hundred',
  'hundreds',
  'thousand',
  'thousands',
  'million',
  'millions',
  'billion',
  'billions',
  'zero',
  '100',
  '1000',
  '49',
  'free',
  'vault',
  'rich',
  'paid',
  'win',
  'won',
  'prize',
  'prizes',
  'robux',
  'buck',
  'bucks',
  'dollar',
  'dollars',
  'coin',
  'coins',
  'gold',
  'loot',
  'jackpot',
  'bet',
  'owe',
]);

const HIGH_NUMBER_WORD_RE = /\b(?:ten|hundred|thousand|million|billion|zero|100|1000)\b/i;
const DOLLAR_AMOUNT_RE = /\$\d[\d,.kKmMbB]*/;

const PANIC_WORDS = new Set([
  "don't",
  'dont',
  'wait',
  'stop',
  'no',
  'never',
  'alarm',
  'alarms',
  'button',
  'buttons',
  'touch',
  'touched',
  'touches',
  'red',
  'fire',
  'boom',
  'dead',
  'run',
  'panic',
  'wrong',
  'trap',
  'caught',
  'soaked',
  'principal',
  'security',
  'vance',
  'busted',
  'fail',
  'failed',
  'ruined',
  'oops',
  'help',
  'scream',
  'broken',
  'explode',
  'explodes',
  'exploded',
  'exploding',
  'scam',
  'scams',
  'scammed',
  'sprinkler',
  'sprinklers',
  'siren',
  'sirens',
  'banned',
  'grounded',
  'fired',
  'expelled',
  'cooked',
  'doomed',
  'crash',
  'emergency',
  'forbidden',
  'danger',
  'alert',
  'override',
  'glitch',
  'disaster',
  'locked',
  'lost',
]);

const EMPHASIS_WORDS = new Set([
  'easy',
  'genius',
  'iq',
  'plan',
  'secret',
  'rule',
  'rules',
  'silent',
  'real',
  'literally',
  'technically',
  'actually',
  'obviously',
  'instant',
  'blinked',
  'green',
  'shower',
  'press',
  'pressed',
  'slam',
  'slammed',
  'handle',
  'door',
  'bro',
  'dude',
  'nah',
  'bruh',
  'kevin',
  'max',
  'leo',
  'huh',
  'who',
  'what',
  'why',
  'how',
  'really',
  'seriously',
  'definitely',
  'totally',
  'worst',
  'best',
  'huge',
  'giant',
  'tiny',
  'twist',
  'two',
  'sixty',
  'seconds',
  'loud',
  'breath',
  'sweet',
  'nope',
  'yep',
  'deal',
  'dare',
  'proof',
]);

function classifyCaptionWord(rawWord: string): CaptionHighlightKind {
  const trimmed = rawWord.trim();
  const core = trimmed.replace(/^[^a-zA-Z0-9$]+|[^a-zA-Z0-9$%]+$/g, '');
  const normalizedCore = core.replace(/[\u2018\u2019]/g, "'");
  const lower = normalizedCore.toLowerCase();
  const baseLower = lower.endsWith("'s") ? lower.slice(0, -2) : lower;

  if (
    DOLLAR_AMOUNT_RE.test(normalizedCore) ||
    /^\d[\d,.]*[kmb]$/i.test(normalizedCore) ||
    /^(?:100|1,?000+|49)$/.test(normalizedCore) ||
    HIGH_NUMBER_WORD_RE.test(lower) ||
    MONEY_WORDS.has(lower) ||
    MONEY_WORDS.has(baseLower)
  ) {
    return 'money';
  }

  const lettersOnly = normalizedCore.replace(/[^a-zA-Z]/g, '');
  const isAllCaps = lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase();
  const hasShoutPunct =
    /[!?]["'\u201d\u2019)\]]*$/.test(trimmed) ||
    /[!?]{2,}|[,;:]{2,}/.test(trimmed);
  const isWhatPanic =
    baseLower === 'what' &&
    (/[!?]{2,}/.test(trimmed) || (trimmed.includes('?') && trimmed.includes('!')));

  if (PANIC_WORDS.has(lower) || PANIC_WORDS.has(baseLower) || isWhatPanic) {
    return 'panic';
  }

  if (
    EMPHASIS_WORDS.has(lower) ||
    EMPHASIS_WORDS.has(baseLower) ||
    isAllCaps ||
    hasShoutPunct ||
    /^\d+(?:\.\d+)?%?$/.test(normalizedCore)
  ) {
    return 'emphasis';
  }

  return 'normal';
}

/**
 * Returns rich per-chunk & per-word timing + semantic highlight metadata
 * for spring-pop animated short-form captions.
 * Chunk selection mirrors `getActiveCaptionChunk` exactly.
 */
export function getActiveCaptionChunkState(
  beat: BeatSpec | null,
  currentTime: number,
  isInPause: boolean,
): ActiveCaptionChunkState | null {
  if (!beat || isInPause) return null;
  const chunks = chunkCaptionWords(beat.transcript);
  if (chunks.length === 0) return null;

  const span = Math.max(beat.endTime - beat.startTime, 0.2);
  const progress = Math.max(0, Math.min(0.9999, (currentTime - beat.startTime) / span));
  const { chunkIndex, chunkStartRatio, chunkEndRatio } = selectActiveChunkTiming(
    chunks,
    span,
    progress,
  );

  const text = chunks[chunkIndex];
  const chunkStartTime = beat.startTime + chunkStartRatio * span;
  const chunkSpan = Math.max((chunkEndRatio - chunkStartRatio) * span, 0.05);
  const chunkAgeSec = Math.max(0, currentTime - chunkStartTime);
  const chunkProgress = Math.max(0, Math.min(0.9999, (currentTime - chunkStartTime) / chunkSpan));

  const rawWords = text.split(/\s+/).filter(Boolean);
  const words: CaptionWordSpec[] = rawWords.map((word) => ({
    text: word,
    highlight: classifyCaptionWord(word),
  }));

  let activeWordIndex = 0;
  if (words.length > 1) {
    const wordWeights = words.map((w) => Math.max(2, w.text.replace(/[^a-zA-Z0-9]/g, '').length + 1));
    const totalWordWeight = wordWeights.reduce((sum, w) => sum + w, 0);
    let wAcc = 0;
    activeWordIndex = words.length - 1;
    for (let i = 0; i < words.length; i++) {
      wAcc += wordWeights[i] / totalWordWeight;
      if (chunkProgress < wAcc) {
        activeWordIndex = i;
        break;
      }
    }
  }

  return {
    text,
    words,
    activeWordIndex,
    chunkProgress,
    chunkAgeSec,
    chunkIndex,
    totalChunks: chunks.length,
  };
}
