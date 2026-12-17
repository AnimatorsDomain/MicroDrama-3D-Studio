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

export function loadByokConfig(): ByokConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_BYOK_CONFIG };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BYOK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ByokConfig>;
    return {
      llmProvider:
        parsed.llmProvider === 'gemini' || parsed.llmProvider === 'openai' || parsed.llmProvider === 'auto'
          ? parsed.llmProvider
          : 'auto',
      geminiKey: typeof parsed.geminiKey === 'string' ? parsed.geminiKey : '',
      geminiModel:
        parsed.geminiModel === 'gemini-4-neon' || parsed.geminiModel === 'gemini-3-flash-preview'
          ? parsed.geminiModel
          : 'gemini-4-hydrogen',
      openaiKey: typeof parsed.openaiKey === 'string' ? parsed.openaiKey : '',
      openaiModel:
        parsed.openaiModel === 'gpt-4.1-mini' || parsed.openaiModel === 'gpt-4o'
          ? parsed.openaiModel
          : 'gpt-4o-mini',
      ttsProvider:
        parsed.ttsProvider === 'elevenlabs' ||
        parsed.ttsProvider === 'openai' ||
        parsed.ttsProvider === 'gemini' ||
        parsed.ttsProvider === 'auto'
          ? parsed.ttsProvider
          : 'auto',
      elevenLabsKey: typeof parsed.elevenLabsKey === 'string' ? parsed.elevenLabsKey : '',
      elevenLabsModel:
        parsed.elevenLabsModel === 'eleven_multilingual_v2'
          ? 'eleven_multilingual_v2'
          : 'eleven_flash_v2_5',
      rememberInBrowser: parsed.rememberInBrowser !== false,
    };
  } catch {
    return { ...DEFAULT_BYOK_CONFIG };
  }
}

export function saveByokConfig(config: ByokConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!config.rememberInBrowser) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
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
  const headers: Record<string, string> = {
    'x-llm-provider': config.llmProvider,
    'x-gemini-model': config.geminiModel,
    'x-openai-model': config.openaiModel,
    'x-tts-provider': config.ttsProvider,
    'x-elevenlabs-model': config.elevenLabsModel,
  };
  const gKey = config.geminiKey.trim();
  const oKey = config.openaiKey.trim();
  const eKey = config.elevenLabsKey.trim();
  if (gKey) headers['x-gemini-key'] = gKey;
  if (oKey) headers['x-openai-key'] = oKey;
  if (eKey) headers['x-elevenlabs-key'] = eKey;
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
  const hasGemini = Boolean(config.geminiKey.trim()) || serverKeys.gemini;
  const hasOpenai = Boolean(config.openaiKey.trim()) || serverKeys.openai;
  const hasEleven = Boolean(config.elevenLabsKey.trim()) || serverKeys.elevenlabs;

  let scriptReady = false;
  let scriptLabel = 'Add Google AI Studio or OpenAI key';

  if (config.llmProvider === 'openai') {
    scriptReady = hasOpenai;
    scriptLabel = hasOpenai ? `OpenAI (${config.openaiModel})` : 'OpenAI key required';
  } else if (config.llmProvider === 'gemini') {
    scriptReady = hasGemini;
    scriptLabel = hasGemini
      ? `Google AI Studio (${config.geminiModel})`
      : 'Google AI Studio key required';
  } else {
    if (config.openaiKey.trim() && !config.geminiKey.trim()) {
      scriptReady = true;
      scriptLabel = `OpenAI (${config.openaiModel})`;
    } else if (hasGemini) {
      scriptReady = true;
      scriptLabel = `Google AI Studio (${config.geminiModel})`;
    } else if (hasOpenai) {
      scriptReady = true;
      scriptLabel = `OpenAI (${config.openaiModel})`;
    }
  }

  let voiceReady = false;
  let voiceLabel = 'Add ElevenLabs or OpenAI key';

  if (config.ttsProvider === 'elevenlabs') {
    voiceReady = hasEleven;
    voiceLabel = hasEleven ? 'ElevenLabs' : 'ElevenLabs key required';
  } else if (config.ttsProvider === 'openai') {
    voiceReady = hasOpenai;
    voiceLabel = hasOpenai ? 'OpenAI Voice' : 'OpenAI key required';
  } else if (config.ttsProvider === 'gemini') {
    voiceReady = hasGemini;
    voiceLabel = hasGemini ? 'Gemini Lite TTS' : 'Google AI Studio key required';
  } else {
    if (hasEleven) {
      voiceReady = true;
      voiceLabel = 'ElevenLabs';
    } else if (hasOpenai) {
      voiceReady = true;
      voiceLabel = 'OpenAI Voice';
    } else if (hasGemini) {
      voiceReady = true;
      voiceLabel = 'Gemini Lite TTS';
    }
  }

  return { scriptReady, scriptLabel, voiceReady, voiceLabel };
}
