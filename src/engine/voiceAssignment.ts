import type { CharacterSpec, LockedCharacterVoice, LockedVoiceProvider, VoiceName } from '../types/drama';

export interface VoicePoolEntry {
  id: string;
  label: string;
  gender?: 'female' | 'male' | 'neutral';
}

type ComedyArchetype = 'kevin' | 'max' | 'leo';

const FEMALE_VOICES = new Set<VoiceName>(['Aoede', 'Kore', 'Zephyr']);
const FEMALE_VOICES_LOWER = new Set<string>(['aoede', 'kore', 'zephyr']);

export const DEFAULT_ELEVENLABS_POOL: VoicePoolEntry[] = [
  { id: 'FGY2WhTYpPnrIDTdsKH5', label: 'Laura (ElevenLabs)', gender: 'female' },
  { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Sarah (ElevenLabs)', gender: 'female' },
  { id: 'cgSgspJ2msm6clMCkdW9', label: 'Jessica (ElevenLabs)', gender: 'female' },
  { id: 'IKne3meq5aSn9XLyUdCD', label: 'Charlie (ElevenLabs)', gender: 'male' },
  { id: 'TX3LPaxmHKxFdv7VOQHJ', label: 'Liam (ElevenLabs)', gender: 'male' },
  { id: 'nPczCjzI2devNBz1zQrb', label: 'Brian (ElevenLabs)', gender: 'male' },
];

export const DEFAULT_OPENAI_VOICE_POOL: VoicePoolEntry[] = [
  { id: 'nova', label: 'Nova (OpenAI)', gender: 'female' },
  { id: 'shimmer', label: 'Shimmer (OpenAI)', gender: 'female' },
  { id: 'coral', label: 'Coral (OpenAI)', gender: 'female' },
  { id: 'echo', label: 'Echo (OpenAI)', gender: 'male' },
  { id: 'onyx', label: 'Onyx (OpenAI)', gender: 'male' },
  { id: 'fable', label: 'Fable (OpenAI)', gender: 'neutral' },
];

export const DEFAULT_GEMINI_VOICE_POOL: VoicePoolEntry[] = [
  { id: 'Aoede', label: 'Aoede (Gemini Lite)', gender: 'female' },
  { id: 'Kore', label: 'Kore (Gemini Lite)', gender: 'female' },
  { id: 'Zephyr', label: 'Zephyr (Gemini Lite)', gender: 'female' },
  { id: 'Puck', label: 'Puck (Gemini Lite)', gender: 'male' },
  { id: 'Fenrir', label: 'Fenrir (Gemini Lite)', gender: 'male' },
  { id: 'Charon', label: 'Charon (Gemini Lite)', gender: 'male' },
];

function getDesiredGender(voiceName: VoiceName | string | undefined): 'female' | 'male' {
  if (typeof voiceName === 'string') {
    if (FEMALE_VOICES.has(voiceName as VoiceName)) return 'female';
    if (FEMALE_VOICES_LOWER.has(voiceName.trim().toLowerCase())) return 'female';
  }
  return 'male';
}

function hasShortToken(haystack: string, token: string): boolean {
  return new RegExp(`(?:^|[^a-z])${token}(?:[^a-z]|$)`).test(haystack);
}

function detectArchetypeInText(raw: string | undefined): ComedyArchetype | null {
  const haystack = (raw ?? '').toLowerCase();
  if (!haystack) return null;

  if (
    haystack.includes('kevin') ||
    haystack.includes('dimwit') ||
    haystack.includes('gremlin') ||
    haystack.includes('goofy') ||
    haystack.includes('clueless') ||
    haystack.includes('chaos')
  ) {
    return 'kevin';
  }

  if (
    hasShortToken(haystack, 'max') ||
    hasShortToken(haystack, 'bro') ||
    haystack.includes('wingman') ||
    haystack.includes('overconfident') ||
    haystack.includes('confident') ||
    haystack.includes('hype')
  ) {
    return 'max';
  }

  if (
    hasShortToken(haystack, 'leo') ||
    haystack.includes('narrator') ||
    haystack.includes('straight_man') ||
    haystack.includes('straight-man') ||
    haystack.includes('straight man') ||
    haystack.includes('storyteller')
  ) {
    return 'leo';
  }

  return null;
}

function detectArchetype(char: Pick<CharacterSpec, 'id' | 'name'>): ComedyArchetype | null {
  return detectArchetypeInText(char.id) ?? detectArchetypeInText(char.name);
}

function matchesVoiceToken(voiceHaystack: string, token: string): boolean {
  if (token.length <= 5) {
    return hasShortToken(voiceHaystack, token);
  }
  return voiceHaystack.includes(token);
}

const ARCHETYPE_VOICE_HINTS: Record<
  'male' | 'female',
  Record<ComedyArchetype, { primary: Array<{ token: string; score: number }>; secondary: string[] }>
> = {
  male: {
    kevin: {
      primary: [
        { token: 'ikne3meq5asn9xlyudcd', score: 120 },
        { token: 'charlie', score: 120 },
        { token: 'echo', score: 115 },
        { token: 'puck', score: 110 },
      ],
      secondary: [
        'fin',
        'ethan',
        'harry',
        'patrick',
        'josh',
        'sam',
        'playful',
        'bright',
        'energetic',
        'upbeat',
        'youthful',
        'young',
        'animated',
        'quirky',
        'cheerful',
        'goofy',
      ],
    },
    max: {
      primary: [
        { token: 'tx3lpaxmhkxfdv7voqhj', score: 120 },
        { token: 'liam', score: 120 },
        { token: 'onyx', score: 115 },
        { token: 'fenrir', score: 110 },
      ],
      secondary: [
        'adam',
        'antoni',
        'arnold',
        'clyde',
        'callum',
        'marcus',
        'drew',
        'thomas',
        'confident',
        'bold',
        'deep',
        'strong',
        'assertive',
        'charismatic',
        'intense',
        'swagger',
      ],
    },
    leo: {
      primary: [
        { token: 'npczcjzi2devnbz1zqrb', score: 120 },
        { token: 'brian', score: 120 },
        { token: 'fable', score: 115 },
        { token: 'puck', score: 110 },
      ],
      secondary: [
        'daniel',
        'george',
        'bill',
        'will',
        'matthew',
        'michael',
        'james',
        'chris',
        'charon',
        'articulate',
        'crisp',
        'narrator',
        'narration',
        'storyteller',
        'clear',
        'calm',
        'grounded',
        'conversational',
      ],
    },
  },
  female: {
    kevin: {
      primary: [
        { token: 'cgsgspj2msm6clmckdw9', score: 120 },
        { token: 'jessica', score: 120 },
        { token: 'shimmer', score: 115 },
        { token: 'zephyr', score: 110 },
      ],
      secondary: [
        'gigi',
        'mimi',
        'jessie',
        'elli',
        'freya',
        'playful',
        'bright',
        'energetic',
        'cheerful',
        'upbeat',
        'bubbly',
      ],
    },
    max: {
      primary: [
        { token: 'fgy2whtyppnridtdskh5', score: 120 },
        { token: 'laura', score: 120 },
        { token: 'coral', score: 115 },
        { token: 'kore', score: 110 },
      ],
      secondary: [
        'rachel',
        'domi',
        'serena',
        'charlotte',
        'confident',
        'bold',
        'sassy',
        'strong',
        'assertive',
      ],
    },
    leo: {
      primary: [
        { token: 'exavitqu4vr4xnsdxmal', score: 120 },
        { token: 'sarah', score: 120 },
        { token: 'nova', score: 115 },
        { token: 'aoede', score: 110 },
      ],
      secondary: [
        'matilda',
        'alice',
        'emily',
        'lily',
        'dorothy',
        'articulate',
        'crisp',
        'narrator',
        'narration',
        'storyteller',
        'clear',
        'calm',
        'grounded',
      ],
    },
  },
};

function scoreArchetypeCandidate(
  entry: VoicePoolEntry,
  archetype: ComedyArchetype,
  desiredGender: 'female' | 'male',
): number {
  const voiceHaystack = `${entry.id} ${entry.label}`.toLowerCase();
  const hints = ARCHETYPE_VOICE_HINTS[desiredGender][archetype];

  for (const item of hints.primary) {
    if (matchesVoiceToken(voiceHaystack, item.token)) {
      return item.score;
    }
  }

  for (const token of hints.secondary) {
    if (matchesVoiceToken(voiceHaystack, token)) {
      return 50;
    }
  }

  return 0;
}

function getCompatiblePoolCandidates(
  effectivePool: VoicePoolEntry[],
  usedIds: Set<string>,
  desiredGender: 'female' | 'male',
): VoicePoolEntry[] {
  const unused = effectivePool.filter((v) => !usedIds.has(v.id));
  const exactGender = unused.filter((v) => v.gender === desiredGender);
  const neutralGender = unused.filter((v) => v.gender === 'neutral' || !v.gender);

  if (desiredGender === 'female') {
    return exactGender.length > 0 ? exactGender : neutralGender;
  }

  return [...exactGender, ...neutralGender];
}

function pickBestArchetypeMatch(
  candidates: VoicePoolEntry[],
  archetype: ComedyArchetype,
  desiredGender: 'female' | 'male',
  minScore: number,
): VoicePoolEntry | undefined {
  let bestEntry: VoicePoolEntry | undefined;
  let bestCompositeScore = -1;

  for (const candidate of candidates) {
    const archetypeScore = scoreArchetypeCandidate(candidate, archetype, desiredGender);
    if (archetypeScore < minScore) continue;
    const genderBias = candidate.gender === desiredGender ? 2 : 1;
    const composite = archetypeScore * 10 + genderBias;
    if (composite > bestCompositeScore) {
      bestCompositeScore = composite;
      bestEntry = candidate;
    }
  }

  return bestEntry;
}

/**
 * Deterministically locks a 1-to-1 unique voice for each character so voices
 * never randomly collide or switch between characters across beats.
 */
export function assignCastVoices(
  characters: Pick<CharacterSpec, 'id' | 'name' | 'voiceName'>[],
  provider: LockedVoiceProvider,
  pool: VoicePoolEntry[],
): Record<string, LockedCharacterVoice> {
  const sanitizedPool = Array.isArray(pool)
    ? pool.filter((v) => Boolean(v && typeof v.id === 'string' && v.id.trim().length > 0))
    : [];

  const effectivePool =
    sanitizedPool.length > 0
      ? sanitizedPool
      : provider === 'elevenlabs'
        ? DEFAULT_ELEVENLABS_POOL
        : provider === 'openai'
          ? DEFAULT_OPENAI_VOICE_POOL
          : DEFAULT_GEMINI_VOICE_POOL;

  const usedIds = new Set<string>();
  const assignments: Array<VoicePoolEntry | undefined> = new Array(characters.length);

  // Pass 1: Honor exact char.voiceName match FIRST (e.g. Gemini Leo->Puck, Max->Fenrir, Kevin->Charon)
  for (let i = 0; i < characters.length; i++) {
    const rawVoiceName = typeof characters[i].voiceName === 'string' ? characters[i].voiceName.trim() : '';
    if (!rawVoiceName) continue;
    const exact =
      effectivePool.find((v) => v.id === rawVoiceName && !usedIds.has(v.id)) ??
      effectivePool.find(
        (v) => v.id.toLowerCase() === rawVoiceName.toLowerCase() && !usedIds.has(v.id),
      );
    if (exact) {
      usedIds.add(exact.id);
      assignments[i] = exact;
    }
  }

  // Pass 2: Primary archetype-aware match within compatible gender pool
  for (let i = 0; i < characters.length; i++) {
    if (assignments[i]) continue;
    const char = characters[i];
    const archetype = detectArchetype(char);
    if (!archetype) continue;

    const desiredGender = getDesiredGender(char.voiceName);
    const candidates = getCompatiblePoolCandidates(effectivePool, usedIds, desiredGender);
    const chosen = pickBestArchetypeMatch(candidates, archetype, desiredGender, 100);
    if (chosen) {
      usedIds.add(chosen.id);
      assignments[i] = chosen;
    }
  }

  // Pass 3: Secondary archetype/trait match for custom pools
  for (let i = 0; i < characters.length; i++) {
    if (assignments[i]) continue;
    const char = characters[i];
    const archetype = detectArchetype(char);
    if (!archetype) continue;

    const desiredGender = getDesiredGender(char.voiceName);
    const candidates = getCompatiblePoolCandidates(effectivePool, usedIds, desiredGender);
    const chosen = pickBestArchetypeMatch(candidates, archetype, desiredGender, 1);
    if (chosen) {
      usedIds.add(chosen.id);
      assignments[i] = chosen;
    }
  }

  // Pass 4: Remaining unassigned characters (gender match -> neutral -> any unused -> modulo fallback)
  for (let i = 0; i < characters.length; i++) {
    if (assignments[i]) continue;
    const desiredGender = getDesiredGender(characters[i].voiceName);

    let chosen = effectivePool.find(
      (v) => v.gender === desiredGender && !usedIds.has(v.id),
    );
    if (!chosen) {
      chosen = effectivePool.find(
        (v) => (v.gender === 'neutral' || !v.gender) && !usedIds.has(v.id),
      );
    }
    if (!chosen) {
      chosen = effectivePool.find((v) => !usedIds.has(v.id));
    }
    if (!chosen) {
      chosen = effectivePool[i % effectivePool.length];
    }

    usedIds.add(chosen.id);
    assignments[i] = chosen;
  }

  const result: Record<string, LockedCharacterVoice> = {};
  for (let i = 0; i < characters.length; i++) {
    const char = characters[i];
    const chosen = assignments[i] ?? effectivePool[i % effectivePool.length];
    result[char.id] = {
      provider,
      voiceId: chosen.id,
      voiceLabel: chosen.label,
    };
  }

  return result;
}

