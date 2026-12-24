import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import {
  normalizeHookBanner,
  validateAndNormalizeBlueprint,
} from './src/engine/blueprintValidator.ts';
import { runStage4QaPass } from './src/engine/qaAutoHeal.ts';
import { listSkillSummaries, loadSkillsForTarget } from './src/engine/skillsLoader.ts';
import {
  assignCastVoices,
  DEFAULT_ELEVENLABS_POOL,
  DEFAULT_GEMINI_VOICE_POOL,
  DEFAULT_OPENAI_VOICE_POOL,
  type VoicePoolEntry,
} from './src/engine/voiceAssignment.ts';
import type {
  CharacterSpec,
  EndingEffectCardSpec,
  EndingEffectPosition,
  EndingEffectSpec,
  ExpressionType,
  LockedVoiceProvider,
  MicroDramaBlueprint,
} from './src/types/drama.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const COMMON_HEADERS = { 'User-Agent': 'aistudio-build' };

interface ResolvedRequestKeys {
  geminiKey: string | null;
  openaiKey: string | null;
  elevenLabsKey: string | null;
  llmProvider: 'auto' | 'gemini' | 'openai';
  geminiModel: 'gemini-4-hydrogen' | 'gemini-4-neon' | 'gemini-3-flash-preview';
  openaiModel: 'gpt-4o-mini' | 'gpt-4.1-mini' | 'gpt-4o';
  ttsProvider: 'auto' | 'elevenlabs' | 'openai' | 'gemini';
  elevenLabsModel: 'eleven_flash_v2_5' | 'eleven_multilingual_v2';
}

function cleanKey(raw: unknown, placeholder: string): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (!t || t === placeholder || t.startsWith('MY_')) return null;
  return t;
}

function headerStr(req: Request, name: string): string | undefined {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return typeof val === 'string' ? val : undefined;
}

function resolveRequestKeys(req: Request): ResolvedRequestKeys {
  const geminiKey =
    cleanKey(headerStr(req, 'x-gemini-key'), 'MY_GEMINI_API_KEY') ??
    cleanKey(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY');

  const openaiKey =
    cleanKey(headerStr(req, 'x-openai-key'), 'MY_OPENAI_API_KEY') ??
    cleanKey(process.env.OPENAI_API_KEY, 'MY_OPENAI_API_KEY');

  const elevenLabsKey =
    cleanKey(headerStr(req, 'x-elevenlabs-key'), 'MY_ELEVENLABS_API_KEY') ??
    cleanKey(
      process.env.ELEVENLABS_API_KEY ||
        process.env.ELEVEN_LABS_API_KEY ||
        process.env.XI_API_KEY,
      'MY_ELEVENLABS_API_KEY',
    );

  const rawLlm = headerStr(req, 'x-llm-provider');
  const llmProvider: ResolvedRequestKeys['llmProvider'] =
    rawLlm === 'gemini' || rawLlm === 'openai' ? rawLlm : 'auto';

  const rawGeminiModel = headerStr(req, 'x-gemini-model');
  const geminiModel: ResolvedRequestKeys['geminiModel'] =
    rawGeminiModel === 'gemini-4-neon' || rawGeminiModel === 'gemini-3-flash-preview'
      ? rawGeminiModel
      : 'gemini-4-hydrogen';

  const rawOpenaiModel = headerStr(req, 'x-openai-model');
  const openaiModel: ResolvedRequestKeys['openaiModel'] =
    rawOpenaiModel === 'gpt-4.1-mini' || rawOpenaiModel === 'gpt-4o'
      ? rawOpenaiModel
      : 'gpt-4o-mini';

  const rawTts = headerStr(req, 'x-tts-provider');
  const ttsProvider: ResolvedRequestKeys['ttsProvider'] =
    rawTts === 'elevenlabs' || rawTts === 'openai' || rawTts === 'gemini'
      ? rawTts
      : 'auto';

  const rawElevenModel = headerStr(req, 'x-elevenlabs-model');
  const elevenLabsModel: ResolvedRequestKeys['elevenLabsModel'] =
    rawElevenModel === 'eleven_multilingual_v2'
      ? 'eleven_multilingual_v2'
      : 'eleven_flash_v2_5';

  return {
    geminiKey,
    openaiKey,
    elevenLabsKey,
    llmProvider,
    geminiModel,
    openaiModel,
    ttsProvider,
    elevenLabsModel,
  };
}

function chooseLlmBackend(keys: ResolvedRequestKeys): 'gemini' | 'openai' {
  if (keys.llmProvider === 'openai') {
    if (!keys.openaiKey) {
      throw Object.assign(
        new Error('OpenAI API key is missing. Add it in the API Keys tab.'),
        { status: 400 },
      );
    }
    return 'openai';
  }
  if (keys.llmProvider === 'gemini') {
    if (!keys.geminiKey) {
      throw Object.assign(
        new Error('Google AI Studio API key is missing. Add it in the API Keys tab.'),
        { status: 400 },
      );
    }
    return 'gemini';
  }
  // Auto preference: prioritize whichever explicit BYOK header was supplied, or Gemini then OpenAI
  if (keys.openaiKey && !keys.geminiKey) return 'openai';
  if (keys.geminiKey) return 'gemini';
  if (keys.openaiKey) return 'openai';
  throw Object.assign(
    new Error(
      'No AI script key configured. Open the API Keys tab and drop in your Google AI Studio or OpenAI API key.',
    ),
    { status: 400 },
  );
}

function chooseTtsProvider(keys: ResolvedRequestKeys): LockedVoiceProvider {
  if (keys.ttsProvider === 'elevenlabs') {
    if (!keys.elevenLabsKey) {
      throw Object.assign(
        new Error('ElevenLabs API key is missing. Add it in the API Keys tab.'),
        { status: 400 },
      );
    }
    return 'elevenlabs';
  }
  if (keys.ttsProvider === 'openai') {
    if (!keys.openaiKey) {
      throw Object.assign(
        new Error('OpenAI API key is missing for OpenAI Voice. Add it in the API Keys tab.'),
        { status: 400 },
      );
    }
    return 'openai';
  }
  if (keys.ttsProvider === 'gemini') {
    if (!keys.geminiKey) {
      throw Object.assign(
        new Error('Google AI Studio API key is missing for Gemini Lite TTS.'),
        { status: 400 },
      );
    }
    return 'gemini';
  }

  if (keys.elevenLabsKey) return 'elevenlabs';
  if (keys.openaiKey) return 'openai';
  if (keys.geminiKey) return 'gemini';
  throw Object.assign(
    new Error(
      'No voice API key configured. Open the API Keys tab and add your ElevenLabs, OpenAI, or Google AI Studio key.',
    ),
    { status: 400 },
  );
}

function createGeminiClients(apiKey: string) {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: 30_000, headers: COMMON_HEADERS },
  });
  const audioAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { timeout: 30_000, headers: COMMON_HEADERS },
  });
  const decisionsAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { timeout: 22_000, headers: COMMON_HEADERS },
  });
  return { ai, audioAi, decisionsAi };
}

function getErrorStatus(err: unknown): number {
  if (!err || typeof err !== 'object') return 500;
  const e = err as Record<string, unknown>;
  if (typeof e.status === 'number') return e.status;
  if (typeof e.statusCode === 'number') return e.statusCode;
  const msg = String(e.message ?? '');
  if (/\b401\b|invalid_api_key|unauthorized/i.test(msg)) return 401;
  if (/\b402\b|paid_plan/i.test(msg)) return 402;
  if (/\b429\b|RESOURCE_EXHAUSTED|rate_limit/i.test(msg)) return 429;
  if (/\b404\b|NOT_FOUND/i.test(msg)) return 404;
  if (/\b403\b|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/\b400\b|INVALID_ARGUMENT|API_KEY_INVALID/i.test(msg)) return 400;
  if (/\b503\b|UNAVAILABLE/i.test(msg)) return 503;
  if (/\b504\b|DEADLINE_EXCEEDED|timed out|AbortError/i.test(msg)) return 504;
  return 500;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`) as Error & {
            status?: number;
          };
          err.status = 504;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withExponentialBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 700,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = getErrorStatus(err);
      const retryable = status === 429 || status === 500 || status === 503;
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 200);
      await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt) + jitter));
    }
  }
  throw lastError;
}

// Cache account voice lists per hashed API key (never raw key in memory map)
const elevenVoicesCache = new Map<string, { fetchedAt: number; voices: VoicePoolEntry[] }>();

function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

async function fetchElevenLabsVoicePool(apiKey: string): Promise<VoicePoolEntry[]> {
  const keyHash = hashKey(apiKey);
  const cached = elevenVoicesCache.get(keyHash);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60_000) {
    return cached.voices;
  }

  const res = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`ElevenLabs voices error (${res.status}): ${body.slice(0, 160)}`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }

  const json = (await res.json()) as {
    voices?: Array<{
      voice_id?: string;
      name?: string;
      category?: string;
      labels?: { gender?: string };
    }>;
  };

  // Prefer premade, cloned, and generated voices (skip paid-only professional voices on free plans)
  const rawVoices = (json.voices ?? []).filter((v) => Boolean(v.voice_id));
  rawVoices.sort((a, b) => {
    const rank = (c?: string) =>
      c === 'cloned' || c === 'generated' ? 0 : c === 'premade' ? 1 : 2;
    return rank(a.category) - rank(b.category);
  });

  const playable = rawVoices.filter((v) => v.category !== 'professional');
  const selected = playable.length >= 2 ? playable : rawVoices;

  const pool: VoicePoolEntry[] = selected.map((v) => {
    const g = v.labels?.gender?.toLowerCase();
    const gender: VoicePoolEntry['gender'] =
      g === 'female' ? 'female' : g === 'male' ? 'male' : 'neutral';
    return {
      id: v.voice_id!,
      label: `${v.name || 'Voice'} (ElevenLabs)`,
      gender,
    };
  });

  if (pool.length > 0) {
    elevenVoicesCache.set(keyHash, { fetchedAt: Date.now(), voices: pool });
    return pool;
  }
  return DEFAULT_ELEVENLABS_POOL;
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveElevenLabsVoiceSettings(style: string): {
  stability: number;
  similarity_boost: number;
  style: number;
  use_speaker_boost: boolean;
  speed: number;
} {
  const clampSpeed = (raw: number) => Math.min(1.2, Math.max(0.7, Number(raw.toFixed(2))));

  if (/panic|angry|shock|scream|hype|narrator|frantic|fast/i.test(style)) {
    return {
      stability: 0.34,
      similarity_boost: 0.78,
      style: 0.44,
      use_speaker_boost: true,
      speed: clampSpeed(1.07),
    };
  }
  if (/dumb|deadpan|confused|slow|whisper/i.test(style)) {
    return {
      stability: 0.48,
      similarity_boost: 0.78,
      style: 0.25,
      use_speaker_boost: true,
      speed: clampSpeed(0.96),
    };
  }
  return {
    stability: 0.5,
    similarity_boost: 0.78,
    style: 0.16,
    use_speaker_boost: true,
    speed: clampSpeed(1.0),
  };
}

async function synthesizeElevenLabsClip(params: {
  apiKey: string;
  modelId: string;
  voiceId: string;
  transcript: string;
  style: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const { apiKey, modelId, voiceId, transcript, style } = params;
  const cleanText = cleanTextForSpeech(transcript) || transcript;
  const voiceSettings = resolveElevenLabsVoiceSettings(style);

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: modelId,
        voice_settings: voiceSettings,
      }),
      signal: AbortSignal.timeout(18_000),
    },
  );

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const err = new Error(
      `ElevenLabs HTTP ${response.status}: ${errBody.slice(0, 180) || response.statusText}`,
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const arr = await response.arrayBuffer();
  return {
    audioBase64: Buffer.from(arr).toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

async function synthesizeOpenAiClip(params: {
  apiKey: string;
  voiceId: string;
  transcript: string;
  style: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const cleanText = cleanTextForSpeech(params.transcript) || params.transcript;
  const delivery = params.style.trim() || 'snappy expressive';
  const instructions = `Perform this like a fast-paced animated comedy YouTube Short with ${delivery} comedic delivery, sharp timing, and crisp contrast.`;
  const response = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini-tts',
      voice: params.voiceId,
      input: cleanText,
      instructions,
      response_format: 'mp3',
    }),
    signal: AbortSignal.timeout(18_000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const err = new Error(
      `OpenAI Voice HTTP ${response.status}: ${errBody.slice(0, 180) || response.statusText}`,
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const arr = await response.arrayBuffer();
  return {
    audioBase64: Buffer.from(arr).toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

async function callOpenAiJson(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userText: string;
}): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: params.model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: params.userText },
      ],
    }),
    signal: AbortSignal.timeout(28_000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const err = new Error(
      `OpenAI HTTP ${response.status}: ${errBody.slice(0, 200) || response.statusText}`,
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('OpenAI returned empty response content.');
  }
  return content;
}

const BLUEPRINT_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    hookBanner: { type: 'string' },
    logline: { type: 'string' },
    environment: {
      type: 'object',
      properties: {
        roomType: {
          type: 'string',
          enum: ['classroom', 'hallway', 'bedroom', 'cafe', 'street'],
        },
        wallColor: { type: 'string' },
        floorColor: { type: 'string' },
        lightingMood: {
          type: 'string',
          enum: ['bright_day', 'golden_hour', 'moody_night', 'neon_dusk', 'fluorescent'],
        },
        props: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: {
                type: 'string',
                enum: ['desk', 'locker', 'bed', 'chair', 'table', 'door', 'phone', 'plant'],
              },
              position: {
                type: 'object',
                properties: {
                  x: { type: 'number' },
                  y: { type: 'number' },
                  z: { type: 'number' },
                },
                required: ['x', 'y', 'z'],
              },
              rotationY: { type: 'number' },
              dimensions: {
                type: 'object',
                properties: {
                  width: { type: 'number' },
                  height: { type: 'number' },
                  depth: { type: 'number' },
                },
                required: ['width', 'height', 'depth'],
              },
            },
            required: ['id', 'type', 'position', 'rotationY', 'dimensions'],
          },
        },
      },
      required: ['roomType', 'wallColor', 'floorColor', 'lightingMood', 'props'],
    },
    characters: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          voiceName: {
            type: 'string',
            enum: ['Puck', 'Kore', 'Aoede', 'Fenrir', 'Charon', 'Zephyr'],
          },
          skinColor: { type: 'string' },
          shirtColor: { type: 'string' },
          pantsColor: { type: 'string' },
          hairColor: { type: 'string' },
          hairStyle: {
            type: 'string',
            enum: ['blocky_short', 'ponytail', 'spiky', 'bob'],
          },
          position: {
            type: 'object',
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              z: { type: 'number' },
            },
            required: ['x', 'y', 'z'],
          },
          rotationY: { type: 'number' },
        },
        required: [
          'id',
          'name',
          'voiceName',
          'skinColor',
          'shirtColor',
          'pantsColor',
          'hairColor',
          'hairStyle',
          'position',
          'rotationY',
        ],
      },
    },
    beats: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          beatIndex: { type: 'integer' },
          speakerId: { type: 'string' },
          transcript: { type: 'string' },
          deliveryStyle: { type: 'string' },
          expression: {
            type: 'string',
            enum: [
              'neutral',
              'shocked',
              'angry',
              'smug',
              'sad',
              'sweating',
              'dumb',
              'laugh',
              'deadpan',
              'mindblown',
              'cry',
              'wink',
            ],
          },
          pose: {
            type: 'string',
            enum: [
              'idle',
              'hands_on_head',
              'pointing',
              'holding_phone',
              'crossed_arms',
              'slumped',
              'wave',
              'shrug',
              'facepalm',
              'celebrate',
              'think',
            ],
          },
          lookAtCharacterId: { type: 'string' },
          camera: {
            type: 'object',
            properties: {
              shotType: {
                type: 'string',
                enum: ['wide', 'medium', 'closeup', 'over_the_shoulder', 'dramatic_zoom'],
              },
              startOffset: {
                type: 'object',
                properties: {
                  x: { type: 'number' },
                  y: { type: 'number' },
                  z: { type: 'number' },
                },
                required: ['x', 'y', 'z'],
              },
              endOffset: {
                type: 'object',
                properties: {
                  x: { type: 'number' },
                  y: { type: 'number' },
                  z: { type: 'number' },
                },
                required: ['x', 'y', 'z'],
              },
              targetCharacterId: { type: 'string' },
            },
            required: ['shotType', 'startOffset', 'endOffset', 'targetCharacterId'],
          },
          sfxCue: {
            type: 'string',
            enum: [
              'vine_boom',
              'record_scratch',
              'pop',
              'whoosh',
              'boing',
              'ding',
              'bruh_buzz',
            ],
          },
          dutchTiltDeg: { type: 'number' },
          narratorTag: { type: 'boolean' },
        },
        required: [
          'beatIndex',
          'speakerId',
          'transcript',
          'deliveryStyle',
          'expression',
          'pose',
          'lookAtCharacterId',
          'camera',
        ],
      },
    },
    endingEffect: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['grayscale_shock_collage'] },
        triggerBeatIndex: { type: 'integer' },
        contrast: { type: 'number' },
        vignette: { type: 'number' },
        shakePx: { type: 'number' },
        reactionCards: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              characterId: { type: 'string' },
              expression: {
                type: 'string',
                enum: [
                  'neutral',
                  'shocked',
                  'angry',
                  'smug',
                  'sad',
                  'sweating',
                  'dumb',
                  'laugh',
                  'deadpan',
                  'mindblown',
                  'cry',
                  'wink',
                ],
              },
              position: {
                type: 'string',
                enum: [
                  'top_left',
                  'top_right',
                  'bottom_left',
                  'bottom_right',
                  'mid_left',
                  'mid_right',
                ],
              },
              scale: { type: 'number' },
              tiltDeg: { type: 'number' },
              appearOffsetSec: { type: 'number' },
              caption: { type: 'string' },
            },
            required: [
              'characterId',
              'expression',
              'position',
              'scale',
              'tiltDeg',
              'appearOffsetSec',
            ],
          },
        },
      },
      required: ['type', 'triggerBeatIndex', 'reactionCards'],
    },
  },
  required: ['title', 'logline', 'environment', 'characters', 'beats'],
};

const HOOK_BANNER_STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'at',
  'by',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);

function buildFallbackHookBanner(title: string): string {
  const cleaned = title
    .replace(/["'“”‘’]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'WAIT FOR THE END';

  let words = cleaned.split(' ').filter(Boolean);
  if (
    words.length >= 4 &&
    (words[0].toLowerCase() === 'the' ||
      words[0].toLowerCase() === 'a' ||
      words[0].toLowerCase() === 'an')
  ) {
    words = words.slice(1);
  }

  if (words.length > 4) {
    const compacted = words.filter((w, idx) => {
      if (idx === 0) return true;
      const lower = w.toLowerCase();
      return lower !== 'the' && lower !== 'a' && lower !== 'an';
    });
    if (compacted.length >= 3) {
      words = compacted;
    }
  }

  words = words.slice(0, 4);
  if (words.length === 4 && HOOK_BANNER_STOPWORDS.has(words[3].toLowerCase())) {
    words = words.slice(0, 3);
  }

  while (words.length > 1 && words.join(' ').length > 36) {
    words.pop();
  }

  const candidate = words.join(' ').toUpperCase();
  return normalizeHookBanner(candidate) ?? 'WAIT FOR THE END';
}

function applyBlueprintAutoPolish(validated: MicroDramaBlueprint): MicroDramaBlueprint {
  const qaBlueprint = runStage4QaPass(validated, []).blueprint;
  const lastBeatIdx = Math.max(0, qaBlueprint.beats.length - 1);

  const fallbackPositions: EndingEffectPosition[] = ['top_left', 'top_right', 'bottom_left'];
  const fallbackExpressions: ExpressionType[] = ['shocked', 'mindblown', 'dumb'];
  const fallbackCaptions = ['NO WAY', 'BRO...', 'HUH?!'];
  const fallbackTilts = [-11, 9, -6];
  const fallbackScales = [0.96, 0.98, 0.94];
  const fallbackOffsets = [0.06, 0.22, 0.38];

  const synthesizeReactionCards = (): EndingEffectCardSpec[] =>
    qaBlueprint.characters.slice(0, 3).map((char, idx) => ({
      characterId: char.id,
      expression: fallbackExpressions[idx] ?? 'shocked',
      position: fallbackPositions[idx] ?? 'top_left',
      scale: fallbackScales[idx] ?? 0.96,
      tiltDeg: fallbackTilts[idx] ?? 0,
      appearOffsetSec: fallbackOffsets[idx] ?? Number((idx * 0.16).toFixed(2)),
      caption: fallbackCaptions[idx] ?? 'NO WAY',
    }));

  let endingEffect: EndingEffectSpec | undefined = qaBlueprint.endingEffect;
  if (!endingEffect) {
    endingEffect = {
      type: 'grayscale_shock_collage',
      triggerBeatIndex: lastBeatIdx,
      contrast: 1.38,
      vignette: 0.66,
      shakePx: 14,
      reactionCards: synthesizeReactionCards(),
    };
  } else if (endingEffect.reactionCards.length === 0) {
    endingEffect = {
      ...endingEffect,
      reactionCards: synthesizeReactionCards(),
    };
  }

  const hookBanner =
    normalizeHookBanner(qaBlueprint.hookBanner) ??
    normalizeHookBanner(buildFallbackHookBanner(qaBlueprint.title)) ??
    'WAIT FOR THE END';

  return {
    ...qaBlueprint,
    endingEffect,
    hookBanner,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32mb' }));

  const MANDATORY_SKILLS_HEADER =
    '# MANDATORY STUDIO SKILLS (CHECK & FOLLOW BEFORE DOING ANYTHING ELSE)\n' +
    'Before writing, analyzing, polishing, or evaluating anything, read and obey every rule in the active skills below. ' +
    'They define the studio style (@JakessWorld-inspired fast-paced vertical 3D comedy Shorts), permanent trio cast, expressions, poses, camera pacing, grayscale shock-collage ending, and captions.';

  const buildSkillFirstInstruction = (
    target: 'blueprint' | 'codirector' | 'evaluator',
    baseInstruction: string,
  ): string => {
    const skills = loadSkillsForTarget(target, __dirname);
    if (!skills) return baseInstruction;
    return `${MANDATORY_SKILLS_HEADER}\n\n${skills}\n\n---\n\n# TASK INSTRUCTIONS\n${baseInstruction}`;
  };

  // Read-only active skills manifest inspection
  app.get('/api/skills', (_req, res) => {
    const skills = listSkillSummaries(__dirname);
    res.json({
      skills,
      loadedCount: skills.filter((s) => s.loaded).length,
      targetChars: {
        blueprint: loadSkillsForTarget('blueprint', __dirname).length,
        codirector: loadSkillsForTarget('codirector', __dirname).length,
        evaluator: loadSkillsForTarget('evaluator', __dirname).length,
      },
    });
  });

  // BYOK Environment Availability (booleans only, never returns keys)
  app.get('/api/byok/status', (req, res) => {
    const keys = resolveRequestKeys({ headers: {} } as Request);
    res.json({
      serverKeys: {
        gemini: Boolean(keys.geminiKey),
        openai: Boolean(keys.openaiKey),
        elevenlabs: Boolean(keys.elevenLabsKey),
      },
    });
  });

  // BYOK Key Verification (runs configured providers in parallel)
  app.post('/api/byok/verify', async (req, res) => {
    const keys = resolveRequestKeys(req);
    const results: Record<string, unknown> = {};

    const tasks: Promise<void>[] = [];

    if (keys.geminiKey) {
      tasks.push(
        (async () => {
          try {
            const r = await fetch(
              'https://generativelanguage.googleapis.com/v1beta/models?pageSize=5',
              {
                headers: { 'x-goog-api-key': keys.geminiKey! },
                signal: AbortSignal.timeout(8_000),
              },
            );
            if (!r.ok) {
              const text = await r.text().catch(() => '');
              throw new Error(`HTTP ${r.status}: ${text.slice(0, 120)}`);
            }
            results.gemini = {
              ok: true,
              detail: `Connected (${keys.geminiModel} ready)`,
            };
          } catch (err) {
            results.gemini = {
              ok: false,
              detail:
                err instanceof Error ? err.message : 'Google AI Studio verification failed.',
            };
          }
        })(),
      );
    }

    if (keys.openaiKey) {
      tasks.push(
        (async () => {
          try {
            const r = await fetch('https://api.openai.com/v1/models', {
              headers: { Authorization: `Bearer ${keys.openaiKey}` },
              signal: AbortSignal.timeout(8_000),
            });
            if (!r.ok) {
              const text = await r.text().catch(() => '');
              throw new Error(`HTTP ${r.status}: ${text.slice(0, 120)}`);
            }
            results.openai = {
              ok: true,
              detail: `Connected (${keys.openaiModel} & OpenAI Voice ready)`,
            };
          } catch (err) {
            results.openai = {
              ok: false,
              detail: err instanceof Error ? err.message : 'OpenAI verification failed.',
            };
          }
        })(),
      );
    }

    if (keys.elevenLabsKey) {
      tasks.push(
        (async () => {
          try {
            const pool = await fetchElevenLabsVoicePool(keys.elevenLabsKey!);
            results.elevenlabs = {
              ok: true,
              voicesCount: pool.length,
              detail: `Connected (${pool.length} usable voices)`,
            };
          } catch (err) {
            results.elevenlabs = {
              ok: false,
              detail: err instanceof Error ? err.message : 'ElevenLabs verification failed.',
            };
          }
        })(),
      );
    }

    await Promise.all(tasks);
    res.json({ results });
  });

  // Stage 1: Director's Blueprint (Google AI Studio gemini-4-hydrogen / gemini-4-neon OR OpenAI)
  app.post('/api/blueprint', async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'Please enter a story prompt before generating.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const backend = chooseLlmBackend(keys);

      const baseSystemInstruction = `You are the showrunner for a fast-paced @JakessWorld-style stylized 3D vertical comedy Short (~25-45 seconds).
Honor whatever custom scenario, setting, or characters the user requests while channeling the crisp trio comedy rhythm:
- Open with an immediate high-stakes hook in beat 1 (absurd rule, dare, challenge, or instant betrayal).
- Create 10 to 12 ultra-snappy, escalating beats featuring a dynamic comedy trio when appropriate (normal straight man, overconfident slightly-dumb wingman, and chaotic dimwit—or the user's exact cast).
- Write REAL, natural spoken banter with contractions, sharp comebacks, comedic irony, and a twist punchline on the final beat that ties back to beat 1.
- Keep EVERY spoken "transcript" crisp and fast (6 to 14 words max) so subtitles pop cleanly at 2-3 words at a time.
- Every beat's "transcript" MUST contain ONLY verbatim spoken words (no speaker name prefix, no stage directions).
- Use the full expressive range of expressions (neutral, shocked, angry, smug, sad, sweating, dumb, laugh, deadpan, mindblown, cry, wink) and poses (idle, hands_on_head, pointing, holding_phone, crossed_arms, slumped, wave, shrug, facepalm, celebrate, think).
- Optionally include per-beat "sfxCue" (vine_boom|record_scratch|pop|whoosh|boing|ding|bruh_buzz), subtle "dutchTiltDeg" (-12..12), and "narratorTag": true on sarcastic 1st-person narrator punch-ins.
- Include top-level "hookBanner": a short 2-5 word ALL-CAPS Shorts hook banner (max 36 chars, e.g. "$100K SILENT HALLWAY", "$500 GOLDEN DONUT", "DON'T TOUCH THAT DOOR").
- ALWAYS include "endingEffect" with type "grayscale_shock_collage" triggered on the final beat (triggerBeatIndex = last beat index) with 2-3 tilted reactionCards using valid characterId values and punchy 1-2 word uppercase "caption" quips (e.g. "NO WAY", "BRO...", "HUH?!", "OH NO").
Staging & Camera Rules (CRITICAL):
- Characters stand at y=0 within x/z in [-2.6, 2.6] and at least 1.4 units apart, facing each other toward +Z camera (rotationY between -0.9 and +0.9 rad).
- Place 4 to 7 room props near walls/corners (z around -3.6 or x around +/-3.6) so center stage stays clear.
- Assign distinct voiceName values per character from: Puck, Kore, Aoede, Fenrir, Charon, Zephyr.
- Camera offsets are relative to targetCharacterId. Keep cameras back with breathing room so upper torso and hands stay visible (NEVER zoom tight into faces!):
  * wide: z around +4.8 to +5.4, y around 1.85
  * medium / over_the_shoulder: z around +2.9 to +3.5, y around 1.6
  * closeup / dramatic_zoom: z around +2.45 to +2.85, y around 1.54 (never z < 2.4!)`;

      const systemInstruction = buildSkillFirstInstruction('blueprint', baseSystemInstruction);

      let rawText = '';
      let usedModelLabel = '';

      if (backend === 'gemini') {
        const { ai, audioAi } = createGeminiClients(keys.geminiKey!);
        usedModelLabel = keys.geminiModel;
        const blueprintInput = `Follow ALL mandatory studio skills listed above first, then create a snappy 3D vertical comedy blueprint for this story prompt:\n\n${prompt}`;

        const runGenerateContentPreview = async (
          modelName: 'gemini-3-flash-preview' | 'gemini-2.5-flash' = 'gemini-3-flash-preview',
        ) => {
          usedModelLabel = modelName;
          const genRes = await withTimeout(
            audioAi.models.generateContent({
              model: modelName,
              contents: blueprintInput,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: BLUEPRINT_SCHEMA,
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
            28_000,
            `Stage 1 Blueprint (${modelName})`,
          );
          return (genRes.text || '').trim();
        };

        if (keys.geminiModel === 'gemini-3-flash-preview') {
          try {
            rawText = await runGenerateContentPreview('gemini-3-flash-preview');
          } catch (previewErr) {
            const s = getErrorStatus(previewErr);
            if (s === 503 || s === 504 || s === 429 || s === 404) {
              rawText = await runGenerateContentPreview('gemini-2.5-flash');
            } else {
              throw previewErr;
            }
          }
        } else {
          try {
            const interaction = await withTimeout(
              ai.interactions.create({
                model: keys.geminiModel,
                system_instruction: systemInstruction,
                input: blueprintInput,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: BLUEPRINT_SCHEMA,
                },
                generation_config: { thinking_level: 'low' },
                store: false,
              }),
              22_000,
              'Stage 1 Blueprint generation',
            );
            rawText = interaction.output_text?.trim() || '';
          } catch (primaryErr) {
            const errStatus = getErrorStatus(primaryErr);
            if (errStatus === 503 || errStatus === 504 || errStatus === 429 || errStatus === 404) {
              console.warn(
                `[Stage 1] ${keys.geminiModel} returned ${errStatus}; falling back to gemini-3-flash-preview`,
              );
              try {
                rawText = await runGenerateContentPreview('gemini-3-flash-preview');
              } catch (secondErr) {
                const secondStatus = getErrorStatus(secondErr);
                if (secondStatus === 503 || secondStatus === 504 || secondStatus === 429 || secondStatus === 404) {
                  rawText = await runGenerateContentPreview('gemini-2.5-flash');
                } else {
                  throw secondErr;
                }
              }
            } else {
              throw primaryErr;
            }
          }
        }
      } else {
        usedModelLabel = keys.openaiModel;
        const jsonPrompt = `${systemInstruction}

Return STRICT JSON matching this top-level shape (no markdown):
{
  "title": string,
  "hookBanner"?: string (short 2-5 word uppercase Shorts hook banner, max 36 chars, e.g. "$100K SILENT HALLWAY"),
  "logline": string,
  "environment": {
    "roomType": "classroom"|"hallway"|"bedroom"|"cafe"|"street",
    "wallColor": "#hex",
    "floorColor": "#hex",
    "lightingMood": "bright_day"|"golden_hour"|"moody_night"|"neon_dusk"|"fluorescent",
    "props": [{ "id": string, "type": "desk"|"locker"|"bed"|"chair"|"table"|"door"|"phone"|"plant", "position": {"x":number,"y":0,"z":number}, "rotationY": number, "dimensions": {"width":number,"height":number,"depth":number} }]
  },
  "characters": [{ "id": string, "name": string, "voiceName": "Puck"|"Kore"|"Aoede"|"Fenrir"|"Charon"|"Zephyr", "skinColor":"#hex","shirtColor":"#hex","pantsColor":"#hex","hairColor":"#hex","hairStyle":"blocky_short"|"ponytail"|"spiky"|"bob","position":{"x":number,"y":0,"z":number},"rotationY":number }],
  "beats": [{ "beatIndex": number, "speakerId": string, "transcript": string, "deliveryStyle": string, "expression": "neutral"|"shocked"|"angry"|"smug"|"sad"|"sweating"|"dumb"|"laugh"|"deadpan"|"mindblown"|"cry"|"wink", "pose": "idle"|"hands_on_head"|"pointing"|"holding_phone"|"crossed_arms"|"slumped"|"wave"|"shrug"|"facepalm"|"celebrate"|"think", "lookAtCharacterId": string, "sfxCue"?: "vine_boom"|"record_scratch"|"pop"|"whoosh"|"boing"|"ding"|"bruh_buzz", "dutchTiltDeg"?: number (-12..12), "narratorTag"?: boolean, "camera": { "shotType": "wide"|"medium"|"closeup"|"over_the_shoulder"|"dramatic_zoom", "startOffset":{"x":number,"y":number,"z":number}, "endOffset":{"x":number,"y":number,"z":number}, "targetCharacterId": string } }],
  "endingEffect": { "type": "grayscale_shock_collage", "triggerBeatIndex": number, "contrast": number, "vignette": number, "shakePx": number, "reactionCards": [{ "characterId": string, "expression": "neutral"|"shocked"|"angry"|"smug"|"sad"|"sweating"|"dumb"|"laugh"|"deadpan"|"mindblown"|"cry"|"wink", "position": "top_left"|"top_right"|"bottom_left"|"bottom_right"|"mid_left"|"mid_right", "scale": number, "tiltDeg": number, "appearOffsetSec": number, "caption"?: string (1-2 word uppercase quip, max 18 chars) }] } (optional)
}`;
        rawText = await withExponentialBackoff(() =>
          withTimeout(
            callOpenAiJson({
              apiKey: keys.openaiKey!,
              model: keys.openaiModel,
              systemInstruction: jsonPrompt,
              userText: `Create a snappy @JakessWorld-style 3D vertical comedy Short blueprint for:\n\n${prompt}`,
            }),
            28_000,
            'Stage 1 OpenAI Blueprint generation',
          ),
        );
      }

      if (!rawText) {
        throw new Error('Model returned empty blueprint JSON.');
      }

      const parsed = JSON.parse(rawText);
      const validated = validateAndNormalizeBlueprint(parsed);
      const blueprint = applyBlueprintAutoPolish(validated);
      res.json({ blueprint, provider: backend, model: usedModelLabel });
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'Blueprint generation failed.';
      res.status(status).json({ error: message });
    }
  });

  // Stage 2A: Deterministically lock a 1-to-1 unique voice for every character in the cast
  app.post('/api/tts/resolve-cast', async (req, res) => {
    try {
      const characters = Array.isArray(req.body?.characters)
        ? (req.body.characters as CharacterSpec[])
        : [];
      if (characters.length === 0) {
        res.status(400).json({ error: 'Cast character list is required.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const provider = chooseTtsProvider(keys);

      let pool: VoicePoolEntry[];
      if (provider === 'elevenlabs') {
        pool = await fetchElevenLabsVoicePool(keys.elevenLabsKey!);
      } else if (provider === 'openai') {
        pool = DEFAULT_OPENAI_VOICE_POOL;
      } else {
        pool = DEFAULT_GEMINI_VOICE_POOL;
      }

      const castVoices = assignCastVoices(characters, provider, pool);
      res.json({ provider, castVoices, availableVoices: pool });
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'Failed to lock cast voices.';
      res.status(status).json({ error: message });
    }
  });

  // Stage 2B: Synthesize one beat using that character's STRICTLY LOCKED voice & provider
  app.post('/api/tts', async (req, res) => {
    try {
      const transcript = String(req.body?.transcript || '').trim();
      const speaker = String(req.body?.speaker || 'Speaker').trim();
      const style = String(req.body?.style || 'expressive').trim();
      const voiceName = String(req.body?.voiceName || 'Puck').trim();
      const lockedProvider = req.body?.lockedProvider as LockedVoiceProvider | undefined;
      const lockedVoiceId =
        typeof req.body?.lockedVoiceId === 'string' && req.body.lockedVoiceId.trim()
          ? req.body.lockedVoiceId.trim()
          : undefined;

      if (!transcript) {
        res.status(400).json({ error: 'Transcript is required for TTS synthesis.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const provider = lockedProvider || chooseTtsProvider(keys);

      if (provider === 'elevenlabs') {
        if (!keys.elevenLabsKey) {
          throw Object.assign(new Error('ElevenLabs API key is required for ElevenLabs voices.'), {
            status: 400,
          });
        }
        const fallbackVoice =
          DEFAULT_ELEVENLABS_POOL[0].id;
        const voiceId = lockedVoiceId || fallbackVoice;

        const clip = await withExponentialBackoff(() =>
          synthesizeElevenLabsClip({
            apiKey: keys.elevenLabsKey!,
            modelId: keys.elevenLabsModel,
            voiceId,
            transcript,
            style,
          }),
        );

        res.json({
          audioBase64: clip.audioBase64,
          mimeType: clip.mimeType,
          provider: 'elevenlabs',
          voiceId,
        });
        return;
      }

      if (provider === 'openai') {
        if (!keys.openaiKey) {
          throw Object.assign(new Error('OpenAI API key is required for OpenAI Voice.'), {
            status: 400,
          });
        }
        const voiceId = lockedVoiceId || 'nova';
        const clip = await withExponentialBackoff(() =>
          synthesizeOpenAiClip({
            apiKey: keys.openaiKey!,
            voiceId,
            transcript,
            style,
          }),
        );
        res.json({
          audioBase64: clip.audioBase64,
          mimeType: clip.mimeType,
          provider: 'openai',
          voiceId,
        });
        return;
      }

      // Gemini Lite TTS fallback when only Google AI Studio key is configured
      if (!keys.geminiKey) {
        throw Object.assign(new Error('Google AI Studio API key is required for Gemini TTS.'), {
          status: 400,
        });
      }
      const { audioAi } = createGeminiClients(keys.geminiKey);
      const chosenVoice = lockedVoiceId || voiceName || 'Aoede';

      const interaction = await withExponentialBackoff(() =>
        withTimeout(
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: cleanTextForSpeech(transcript) || transcript,
                annotations: [
                  {
                    type: 'speech_metadata',
                    speaker,
                    style,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: 'en-US',
                  voice: chosenVoice,
                },
              ],
            },
            store: false,
          }),
          20_000,
          'Gemini Lite TTS',
        ),
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('TTS returned no audio data.');
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        provider: 'gemini',
        voiceId: chosenVoice,
      });
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'TTS synthesis failed.';
      res.status(status).json({ error: message });
    }
  });

  // Decisions / Rubric Scoring (Gemini Decisions API or OpenAI structured scoring)
  app.post('/api/decisions/evaluate', async (req, res) => {
    try {
      const blueprint = req.body?.blueprint;
      const promptText = String(req.body?.prompt || '').trim();
      if (!blueprint && !promptText) {
        res.status(400).json({ error: 'Provide a script blueprint or story prompt to evaluate.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const backend = chooseLlmBackend(keys);
      const evaluatorSystemBase =
        'Evaluate this micro-drama script using @JakessWorld-style vertical comedy criteria: reward immediate 0-2s hooks, trio escalation (straight man, overconfident wingman, chaotic dimwit), camera/pose/expression punch, and grayscale_shock_collage ending payoff.';
      const evaluatorSystemInstruction = buildSkillFirstInstruction('evaluator', evaluatorSystemBase);

      const payloadText = blueprint
        ? JSON.stringify({
            title: blueprint.title,
            hookBanner: blueprint.hookBanner,
            logline: blueprint.logline,
            roomType: blueprint.environment?.roomType,
            characters: blueprint.characters?.map((c: { name: string }) => c.name),
            endingEffect: blueprint.endingEffect
              ? {
                  type: blueprint.endingEffect.type,
                  triggerBeatIndex: blueprint.endingEffect.triggerBeatIndex,
                  reactionCardCount: blueprint.endingEffect.reactionCards?.length ?? 0,
                }
              : null,
            beats: blueprint.beats?.map(
              (b: {
                speakerId: string;
                transcript: string;
                expression: string;
                pose?: string;
                sfxCue?: string;
                dutchTiltDeg?: number;
                narratorTag?: boolean;
                camera?: { shotType: string };
              }) => ({
                speakerId: b.speakerId,
                transcript: b.transcript,
                expression: b.expression,
                pose: b.pose,
                sfxCue: b.sfxCue,
                dutchTiltDeg: b.dutchTiltDeg,
                narratorTag: b.narratorTag,
                shotType: b.camera?.shotType,
              }),
            ),
          })
        : promptText;

      if (backend === 'gemini') {
        const { decisionsAi } = createGeminiClients(keys.geminiKey!);
        const pacingCriteria = [
          'Flat: little conflict or tension across beats.',
          'Moderate: clear setup, but slow or repetitive pacing.',
          'Punchy: strong escalation, trio comedy dynamics, and snappy back-and-forth.',
          'Viral-grade: immediate @JakessWorld-style hook, escalating stupidity/irony, sharp turns, and a memorable twist or grayscale shock-collage payoff.',
        ];
        const stagingCriteria = [
          'Static: single camera angle and minimal pose/expression variety.',
          'Functional: basic shot variety with standard character poses.',
          'Cinematic: dynamic closeups, dramatic zooms, expressive comedy poses/faces, and grayscale ending shock-collage payoff.',
        ];

        const result = await withTimeout(
          decisionsAi.decisions.create({
            model: 'gemini-decision-1',
            input: [{ type: 'text', text: payloadText }],
            questions: {
              is_dramatic_hook: {
                type: 'noul',
                instructions: `${evaluatorSystemInstruction}\n\nQuestion: Does the opening establish an immediate high-stakes @JakessWorld-style hook within the first two beats?`,
                criteria: {
                  true_description: 'Opens directly in conflict, absurd rule/dare, challenge, or instant betrayal.',
                  false_description: 'Opens with slow small talk or lacks an immediate hook.',
                },
              },
              genre_tone: {
                type: 'choice',
                instructions: 'Which micro-drama sub-genre best describes this story?',
                criteria: {
                  comedy: 'Playful, absurd, or lighthearted situational drama.',
                  mystery: 'Secrets, clues, accusations, or twists.',
                  romance: 'Crushes, confessions, or relationship tension.',
                  thriller: 'Urgent danger, betrayal, or high-stakes confrontation.',
                  other: 'Any other genre.',
                },
              },
              pacing_rubric: {
                type: 'score',
                instructions:
                  'How strong is the @JakessWorld-style trio escalation, snappy banter pacing, and twist/grayscale ending payoff?',
                criteria: pacingCriteria,
              },
              staging_rubric: {
                type: 'score',
                instructions:
                  'How expressive and varied are the camera shots, reaction poses/expressions, and grayscale ending shock collage?',
                criteria: stagingCriteria,
              },
            },
          }),
          18_000,
          'Script evaluation',
        );

        if (!result.answers) {
          res.status(400).json({ error: 'Decision evaluation returned no answers.' });
          return;
        }

        const hookAns = result.answers.is_dramatic_hook;
        const genreAns = result.answers.genre_tone;
        const pacingAns = result.answers.pacing_rubric;
        const stagingAns = result.answers.staging_rubric;

        const topPacingKey =
          pacingAns?.type === 'score'
            ? Object.entries(pacingAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0]
            : undefined;
        const topStagingKey =
          stagingAns?.type === 'score'
            ? Object.entries(stagingAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0]
            : undefined;

        res.json({
          evaluation: {
            isDramaticHook:
              hookAns?.type === 'noul'
                ? { probability: hookAns.noul, confidence: hookAns.confidence }
                : { probability: 0, confidence: 0 },
            genreTone:
              genreAns?.type === 'choice'
                ? {
                    choice: genreAns.choice,
                    confidence: genreAns.confidence,
                    probabilities: genreAns.probabilities,
                  }
                : { choice: 'other', confidence: 0, probabilities: {} },
            pacingScore:
              pacingAns?.type === 'score'
                ? {
                    score: pacingAns.score,
                    normalized: pacingAns.score / (pacingCriteria.length - 1),
                    topLabel: topPacingKey ? pacingAns.legend[topPacingKey] : '',
                    confidence: pacingAns.confidence,
                  }
                : { score: 0, normalized: 0, topLabel: '', confidence: 0 },
            stagingScore:
              stagingAns?.type === 'score'
                ? {
                    score: stagingAns.score,
                    normalized: stagingAns.score / (stagingCriteria.length - 1),
                    topLabel: topStagingKey ? stagingAns.legend[topStagingKey] : '',
                    confidence: stagingAns.confidence,
                  }
                : { score: 0, normalized: 0, topLabel: '', confidence: 0 },
          },
        });
        return;
      }

      // OpenAI structured rubric evaluation
      const rawEval = await callOpenAiJson({
        apiKey: keys.openaiKey!,
        model: keys.openaiModel,
        systemInstruction: `${evaluatorSystemInstruction}
Return strict JSON:
{
  "isDramaticHook": { "probability": 0..1, "confidence": 0..1 },
  "genreTone": { "choice": "comedy"|"mystery"|"romance"|"thriller"|"other", "confidence": 0..1 },
  "pacingScore": { "normalized": 0..1, "topLabel": "Short critique", "confidence": 0..1 },
  "stagingScore": { "normalized": 0..1, "topLabel": "Short staging note", "confidence": 0..1 }
}`,
        userText: payloadText,
      });
      const parsed = JSON.parse(rawEval);
      res.json({
        evaluation: {
          isDramaticHook: {
            probability: Number(parsed.isDramaticHook?.probability ?? 0.7),
            confidence: Number(parsed.isDramaticHook?.confidence ?? 0.8),
          },
          genreTone: {
            choice: String(parsed.genreTone?.choice || 'comedy'),
            confidence: Number(parsed.genreTone?.confidence ?? 0.8),
            probabilities: {},
          },
          pacingScore: {
            score: Math.round(Number(parsed.pacingScore?.normalized ?? 0.75) * 3),
            normalized: Number(parsed.pacingScore?.normalized ?? 0.75),
            topLabel: String(parsed.pacingScore?.topLabel || 'Punchy escalation'),
            confidence: Number(parsed.pacingScore?.confidence ?? 0.8),
          },
          stagingScore: {
            score: Math.round(Number(parsed.stagingScore?.normalized ?? 0.75) * 2),
            normalized: Number(parsed.stagingScore?.normalized ?? 0.75),
            topLabel: String(parsed.stagingScore?.topLabel || 'Varied dynamic framing'),
            confidence: Number(parsed.stagingScore?.confidence ?? 0.8),
          },
        },
      });
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'Decision evaluation failed.';
      res.status(status).json({ error: message });
    }
  });

  // Document & File Analyzer
  app.post('/api/analyze-doc', async (req, res) => {
    try {
      const fileName = String(req.body?.fileName || 'document');
      const mimeType = String(req.body?.mimeType || 'application/pdf');
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      const textContent = typeof req.body?.textContent === 'string' ? req.body.textContent : '';
      const question = String(
        req.body?.question ||
          'Summarize the key points, characters, and conflict in this file, and craft a vivid 60-second 3D micro-drama story prompt based on it.',
      );

      if (!base64Data && !textContent) {
        res.status(400).json({ error: 'No file content provided.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const backend = chooseLlmBackend(keys);
      const analyzeSystemInstruction = buildSkillFirstInstruction(
        'codirector',
        'You are a story development analyst for MicroDrama 3D Studio. Extract structured insights and return JSON with summary, keyPoints (array of strings), and microDramaPrompt (a vivid 2-3 sentence @JakessWorld-style trio comedy prompt ready for 3D generation).',
      );

      if (backend === 'openai') {
        if (!textContent) {
          res.status(400).json({
            error: 'Binary PDF/DOCX analysis requires a Google AI Studio key, or upload a .txt/.md file with OpenAI.',
          });
          return;
        }
        const raw = await callOpenAiJson({
          apiKey: keys.openaiKey!,
          model: keys.openaiModel,
          systemInstruction: `${analyzeSystemInstruction}\nReturn strict JSON: {"summary": string, "keyPoints": string[], "microDramaPrompt": string}.`,
          userText: `File (${fileName}):\n\n${textContent}\n\nRequest: ${question}`,
        });
        res.json({ analysis: JSON.parse(raw) });
        return;
      }

      const { ai } = createGeminiClients(keys.geminiKey!);
      const inputBlocks = textContent
        ? [
            {
              type: 'text' as const,
              text: `File (${fileName}):\n\n${textContent}\n\nRequest: ${question}`,
            },
          ]
        : [
            {
              type: 'document' as const,
              mime_type: mimeType,
              data: base64Data,
            },
            {
              type: 'text' as const,
              text: `File (${fileName}). ${question}`,
            },
          ];

      const interaction = await withExponentialBackoff(() =>
        withTimeout(
          ai.interactions.create({
            model: keys.geminiModel,
            system_instruction: analyzeSystemInstruction,
            input: inputBlocks,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  summary: { type: 'string' },
                  keyPoints: { type: 'array', items: { type: 'string' } },
                  microDramaPrompt: { type: 'string' },
                },
                required: ['summary', 'keyPoints', 'microDramaPrompt'],
              },
            },
            store: false,
          }),
          24_000,
          'Document analysis',
        ),
      );

      const parsed = JSON.parse(interaction.output_text || '{}');
      res.json({ analysis: parsed });
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'Document analysis failed.';
      res.status(status).json({ error: message });
    }
  });

  // Multi-turn Director Assistant Chatbot
  app.post('/api/chat', async (req, res) => {
    try {
      const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const highThinking = Boolean(req.body?.highThinking);
      const currentPrompt = String(req.body?.currentPrompt || '');
      const currentBlueprintTitle = String(req.body?.currentTitle || '');

      if (messages.length === 0) {
        res.status(400).json({ error: 'Chat message list cannot be empty.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const backend = chooseLlmBackend(keys);
      const baseChatInstruction = `You are the Story & Camera Director (Co-Director) inside MicroDrama 3D Studio.
Help the user sharpen fast-paced @JakessWorld-style vertical 3D comedy Shorts: tighten 0-2s hooks, alternate sarcastic narratorTag punch-ins with trio comebacks, pick punchy expressions/poses (including dumb, laugh, deadpan, mindblown, cry, wink and wave, shrug, facepalm, celebrate, think), suggest sfxCue markers (vine_boom, record_scratch, pop, whoosh, boing, ding, bruh_buzz) and subtle dutchTiltDeg (-12..12), plan grayscale_shock_collage endings with 1-2 word polaroid caption quips, and craft ready-to-shoot prompts.
Context: Current prompt="${currentPrompt}" | Active project="${currentBlueprintTitle}".
Keep responses concise, practical, and creative. When offering a revised story prompt, include it clearly inside quotes so the user can apply it.`;
      const systemInstruction = buildSkillFirstInstruction('codirector', baseChatInstruction);

      if (backend === 'openai') {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${keys.openaiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: keys.openaiModel,
            messages: [
              { role: 'system', content: systemInstruction },
              ...messages.map((m: { role: string; text: string }) => ({
                role: m.role === 'assistant' ? 'assistant' : 'user',
                content: String(m.text || ''),
              })),
            ],
          }),
          signal: AbortSignal.timeout(22_000),
        });
        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`OpenAI HTTP ${response.status}: ${errText.slice(0, 150)}`);
        }
        const json = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        res.json({
          reply: json.choices?.[0]?.message?.content?.trim() || 'Ready to direct your next scene.',
        });
        return;
      }

      const { ai } = createGeminiClients(keys.geminiKey!);
      const inputTurns = messages.map((m: { role: string; text: string }) => ({
        type: m.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
        content: [{ type: 'text' as const, text: String(m.text || '') }],
      }));

      const interaction = await withExponentialBackoff(() =>
        withTimeout(
          ai.interactions.create({
            model: keys.geminiModel,
            system_instruction: systemInstruction,
            input: inputTurns,
            generation_config: highThinking ? { thinking_level: 'high' } : undefined,
            store: false,
          }),
          24_000,
          'Director chat',
        ),
      );

      const thoughtSteps = (interaction.steps ?? []).filter((s) => s.type === 'thought');
      const thoughtSummary = thoughtSteps
        .map((s) =>
          Array.isArray(s.summary)
            ? s.summary
                .filter((c) => c.type === 'text')
                .map((c) => c.text)
                .join('')
            : '',
        )
        .filter(Boolean)
        .join('\n');

      res.json({
        reply: interaction.output_text || 'Ready to direct your next scene.',
        thoughtSummary: thoughtSummary || undefined,
      });
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'Director chat failed.';
      res.status(status).json({ error: message });
    }
  });

  // Fast prompt polisher
  app.post('/api/polish-prompt', async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'Prompt cannot be empty.' });
        return;
      }

      const keys = resolveRequestKeys(req);
      const backend = chooseLlmBackend(keys);
      const polishInstruction = buildSkillFirstInstruction(
        'blueprint',
        `Transform ANY short prompt or rough idea (even 1-5 words) into a razor-sharp @JakessWorld 3-character escalating Shorts pitch in 2-3 vivid sentences (plain text only, no markdown, no surrounding quotes):
- Setting & Cast: Anchor it in a valid stage room (classroom, hallway, bedroom, cafe, or street) matching the user's idea, featuring a 3-character comedy trio (straight-man narrator Leo, overconfident wingman Max, and chaos dimwit Kevin—or the user's exact named cast).
- Escalation Arc:
  1) Absurd 0-2s high-stakes rule, prize, or strict challenge.
  2) Overconfident wingman pitches a smugly wrong loophole or bad idea.
  3) Dimwit enthusiastically causes an instant disaster (and doubles down).
  4) Beat-1 callback punchline ready for a grayscale shock-collage freeze ending.
Output ONLY the rewritten pitch.`,
      );
      const userPrompt = `Transform this idea into a razor-sharp @JakessWorld 3-character escalating Shorts pitch:\n\n${prompt}`;
      const cleanPolishedPrompt = (raw: string): string => {
        let out = raw.trim();
        if (
          out.length >= 2 &&
          ((out.startsWith('"') && out.endsWith('"') && out.indexOf('"', 1) === out.length - 1) ||
            (out.startsWith("'") && out.endsWith("'") && out.indexOf("'", 1) === out.length - 1))
        ) {
          out = out.slice(1, -1).trim();
        }
        return out || prompt;
      };

      if (backend === 'openai') {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${keys.openaiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: keys.openaiModel,
            messages: [
              { role: 'system', content: polishInstruction },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(18_000),
        });
        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`OpenAI HTTP ${response.status}: ${errText.slice(0, 140)}`);
        }
        const json = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        res.json({ prompt: cleanPolishedPrompt(json.choices?.[0]?.message?.content || '') });
        return;
      }

      const { ai, audioAi } = createGeminiClients(keys.geminiKey!);
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            system_instruction: polishInstruction,
            input: userPrompt,
            store: false,
          }),
          18_000,
          'Prompt polish',
        );
        res.json({ prompt: cleanPolishedPrompt(interaction.output_text || '') });
      } catch {
        const genRes = await withTimeout(
          audioAi.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: userPrompt,
            config: {
              systemInstruction: polishInstruction,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
          12_000,
          'Prompt polish fallback',
        );
        res.json({ prompt: cleanPolishedPrompt(genRes.text || '') });
      }
    } catch (err) {
      const status = getErrorStatus(err);
      const message = err instanceof Error ? err.message : 'Prompt polish failed.';
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MicroDrama 3D Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
