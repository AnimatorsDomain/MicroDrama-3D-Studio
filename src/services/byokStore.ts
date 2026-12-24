import type { ByokConfig, ServerKeyAvailability } from '../types/drama';

const STORAGE_KEY = 'microdrama_byok_v1';

export const DEFAULT_BYOK_CONFIG: ByokConfig = {
  llmProvider: 'auto',
  geminiKey: '',
  geminiModel: 'gemini-4-hydrogen',
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
  ttsProvider: 'auto',
  elevenLabsKey: '',
  elevenLabsModel: 'eleven_flash_v2_5',
  rememberInBrowser: true,
};

function normalizeApiKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n]+/g, '').trim();
}

function normalizeByokConfig(raw?: Partial<ByokConfig> | null): ByokConfig {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    llmProvider:
      source.llmProvider === 'gemini' ||
      source.llmProvider === 'openai' ||
      source.llmProvider === 'auto'
        ? source.llmProvider
        : DEFAULT_BYOK_CONFIG.llmProvider,
    geminiKey: normalizeApiKey(source.geminiKey),
    geminiModel:
      source.geminiModel === 'gemini-4-neon' ||
      source.geminiModel === 'gemini-3-flash-preview' ||
      source.geminiModel === 'gemini-4-hydrogen'
        ? source.geminiModel
        : DEFAULT_BYOK_CONFIG.geminiModel,
    openaiKey: normalizeApiKey(source.openaiKey),
    openaiModel:
      source.openaiModel === 'gpt-4.1-mini' ||
      source.openaiModel === 'gpt-4o' ||
      source.openaiModel === 'gpt-4o-mini'
        ? source.openaiModel
        : DEFAULT_BYOK_CONFIG.openaiModel,
    ttsProvider:
      source.ttsProvider === 'elevenlabs' ||
      source.ttsProvider === 'openai' ||
      source.ttsProvider === 'gemini' ||
      source.ttsProvider === 'auto'
        ? source.ttsProvider
        : DEFAULT_BYOK_CONFIG.ttsProvider,
    elevenLabsKey: normalizeApiKey(source.elevenLabsKey),
    elevenLabsModel:
      source.elevenLabsModel === 'eleven_multilingual_v2' ||
      source.elevenLabsModel === 'eleven_flash_v2_5'
        ? source.elevenLabsModel
        : DEFAULT_BYOK_CONFIG.elevenLabsModel,
    rememberInBrowser: source.rememberInBrowser !== false,
  };
}

export function loadByokConfig(): ByokConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_BYOK_CONFIG };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BYOK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ByokConfig> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_BYOK_CONFIG };
    }
    return normalizeByokConfig(parsed);
  } catch {
    return { ...DEFAULT_BYOK_CONFIG };
  }
}

export function saveByokConfig(config: ByokConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!config || !config.rememberInBrowser) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const sanitized = normalizeByokConfig(config);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedByokConfig(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function buildByokHeaders(config: ByokConfig): Record<string, string> {
  const normalized = normalizeByokConfig(config);
  const headers: Record<string, string> = {
    'x-llm-provider': normalized.llmProvider,
    'x-gemini-model': normalized.geminiModel,
    'x-openai-model': normalized.openaiModel,
    'x-tts-provider': normalized.ttsProvider,
    'x-elevenlabs-model': normalized.elevenLabsModel,
  };
  if (normalized.geminiKey) headers['x-gemini-key'] = normalized.geminiKey;
  if (normalized.openaiKey) headers['x-openai-key'] = normalized.openaiKey;
  if (normalized.elevenLabsKey) headers['x-elevenlabs-key'] = normalized.elevenLabsKey;
  return headers;
}

export function resolveActiveProviderSummary(
  config: ByokConfig,
  serverKeys: ServerKeyAvailability,
): {
  scriptReady: boolean;
  scriptLabel: string;
  voiceReady: boolean;
  voiceLabel: string;
} {
  const normalized = normalizeByokConfig(config);
  const serverGemini = Boolean(serverKeys?.gemini);
  const serverOpenai = Boolean(serverKeys?.openai);
  const serverEleven = Boolean(serverKeys?.elevenlabs);

  const hasByokGemini = Boolean(normalized.geminiKey);
  const hasByokOpenai = Boolean(normalized.openaiKey);
  const hasByokEleven = Boolean(normalized.elevenLabsKey);

  const hasGemini = hasByokGemini || serverGemini;
  const hasOpenai = hasByokOpenai || serverOpenai;
  const hasEleven = hasByokEleven || serverEleven;

  let scriptReady = false;
  let scriptLabel = 'Add Google AI Studio or OpenAI key';

  if (normalized.llmProvider === 'openai') {
    scriptReady = hasOpenai;
    scriptLabel = hasOpenai
      ? hasByokOpenai
        ? `OpenAI (${normalized.openaiModel})`
        : `OpenAI (${normalized.openaiModel} · server)`
      : hasGemini
        ? 'OpenAI key required (or switch to Auto)'
        : 'OpenAI key required';
  } else if (normalized.llmProvider === 'gemini') {
    scriptReady = hasGemini;
    scriptLabel = hasGemini
      ? hasByokGemini
        ? `Google AI Studio (${normalized.geminiModel})`
        : `Google AI Studio (${normalized.geminiModel} · server)`
      : hasOpenai
        ? 'Google AI Studio key required (or switch to Auto)'
        : 'Google AI Studio key required';
  } else {
    if (hasByokOpenai && !hasByokGemini) {
      scriptReady = true;
      scriptLabel = `OpenAI (${normalized.openaiModel})`;
    } else if (hasGemini) {
      scriptReady = true;
      scriptLabel = hasByokGemini
        ? `Google AI Studio (${normalized.geminiModel})`
        : `Google AI Studio (${normalized.geminiModel} · server)`;
    } else if (hasOpenai) {
      scriptReady = true;
      scriptLabel = hasByokOpenai
        ? `OpenAI (${normalized.openaiModel})`
        : `OpenAI (${normalized.openaiModel} · server)`;
    }
  }

  let voiceReady = false;
  let voiceLabel = 'Add ElevenLabs, OpenAI, or Gemini key';

  if (normalized.ttsProvider === 'elevenlabs') {
    voiceReady = hasEleven;
    voiceLabel = hasEleven
      ? hasByokEleven
        ? 'ElevenLabs'
        : 'ElevenLabs (server)'
      : hasOpenai || hasGemini
        ? 'ElevenLabs key required (or switch to Auto)'
        : 'ElevenLabs key required';
  } else if (normalized.ttsProvider === 'openai') {
    voiceReady = hasOpenai;
    voiceLabel = hasOpenai
      ? hasByokOpenai
        ? 'OpenAI Voice'
        : 'OpenAI Voice (server)'
      : hasEleven || hasGemini
        ? 'OpenAI key required (or switch to Auto)'
        : 'OpenAI key required';
  } else if (normalized.ttsProvider === 'gemini') {
    voiceReady = hasGemini;
    voiceLabel = hasGemini
      ? hasByokGemini
        ? 'Gemini Lite TTS'
        : 'Gemini Lite TTS (server)'
      : hasEleven || hasOpenai
        ? 'Google AI Studio key required (or switch to Auto)'
        : 'Google AI Studio key required';
  } else {
    if (hasEleven) {
      voiceReady = true;
      voiceLabel = hasByokEleven ? 'ElevenLabs' : 'ElevenLabs (server)';
    } else if (hasOpenai) {
      voiceReady = true;
      voiceLabel = hasByokOpenai ? 'OpenAI Voice' : 'OpenAI Voice (server)';
    } else if (hasGemini) {
      voiceReady = true;
      voiceLabel = hasByokGemini ? 'Gemini Lite TTS' : 'Gemini Lite TTS (server)';
    }
  }

  return { scriptReady, scriptLabel, voiceReady, voiceLabel };
}

