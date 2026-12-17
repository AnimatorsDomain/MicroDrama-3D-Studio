import type { CharacterSpec, LockedCharacterVoice, LockedVoiceProvider, VoiceName } from '../types/drama';

export interface VoicePoolEntry {
  id: string;
  label: string;
  gender?: 'female' | 'male' | 'neutral';
}

const FEMALE_VOICES = new Set<VoiceName>(['Aoede', 'Kore', 'Zephyr']);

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

/**
 * Deterministically locks a 1-to-1 unique voice for each character so voices
 * never randomly collide or switch between characters across beats.
 */
export function assignCastVoices(
  characters: Pick<CharacterSpec, 'id' | 'name' | 'voiceName'>[],
  provider: LockedVoiceProvider,
  pool: VoicePoolEntry[],
): Record<string, LockedCharacterVoice> {
  const effectivePool =
    pool.length > 0
      ? pool
      : provider === 'elevenlabs'
        ? DEFAULT_ELEVENLABS_POOL
        : provider === 'openai'
          ? DEFAULT_OPENAI_VOICE_POOL
          : DEFAULT_GEMINI_VOICE_POOL;

  const usedIds = new Set<string>();
  const result: Record<string, LockedCharacterVoice> = {};

  for (let i = 0; i < characters.length; i++) {
    const char = characters[i];
    const desiredGender = FEMALE_VOICES.has(char.voiceName) ? 'female' : 'male';

    // 1. Exact ID match (for Gemini voiceName or matching pool ID) if not already used
    let chosen = effectivePool.find(
      (v) => v.id === char.voiceName && !usedIds.has(v.id),
    );

    // 2. Unused voice matching gender preference
    if (!chosen) {
      chosen = effectivePool.find(
        (v) => v.gender === desiredGender && !usedIds.has(v.id),
      );
    }

    // 3. Any unused voice in pool
    if (!chosen) {
      chosen = effectivePool.find((v) => !usedIds.has(v.id));
    }

    // 4. Fallback modulo only if cast exceeds pool size
    if (!chosen) {
      chosen = effectivePool[i % effectivePool.length];
    }

    usedIds.add(chosen.id);
    result[char.id] = {
      provider,
      voiceId: chosen.id,
      voiceLabel: chosen.label,
    };
  }

  return result;
}
