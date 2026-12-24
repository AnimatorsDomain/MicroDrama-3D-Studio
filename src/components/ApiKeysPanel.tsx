import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mic,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  ByokConfig,
  ByokVerifyResult,
  LlmProviderChoice,
  ServerKeyAvailability,
  TtsProviderChoice,
} from '../types/drama';

interface ApiKeysPanelProps {
  config: ByokConfig;
  serverKeys: ServerKeyAvailability;
  verifying: boolean;
  verifyResult: ByokVerifyResult | null;
  onChangeConfig: (next: ByokConfig) => void;
  onVerifyKeys: () => void;
  onClearKeys: () => void;
}

export function ApiKeysPanel({
  config,
  serverKeys,
  verifying,
  verifyResult,
  onChangeConfig,
  onVerifyKeys,
  onClearKeys,
}: ApiKeysPanelProps) {
  const [showGemini, setShowGemini] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);
  const [showEleven, setShowEleven] = useState(false);

  const patch = (partial: Partial<ByokConfig>) => {
    onChangeConfig({ ...config, ...partial });
  };

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-lg bg-zinc-900/75 border border-zinc-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
            <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Bring Your Own Keys (BYOK)</span>
          </div>
          <span className="px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-[10px] text-zinc-400">
            Local Vault
          </span>
        </div>
        <p className="text-[11px] text-zinc-400 leading-relaxed">
          Drop in your own Google AI Studio, OpenAI, and ElevenLabs keys. Each character gets locked 1-to-1 to a distinct voice for the entire episode.
        </p>
        <div className="px-2.5 py-1.5 rounded-md bg-zinc-950/90 border border-zinc-800/90 text-[11px] text-zinc-300 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="font-medium">
            Scripts: Google AI Studio / OpenAI · Voices: ElevenLabs / OpenAI / Gemini
          </span>
        </div>
      </div>

      {/* Script & Director LLM Provider */}
      <section className="p-3 rounded-lg bg-zinc-900/50 border border-zinc-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Story & Script Model</span>
          </h2>
          <div className="flex items-center rounded bg-zinc-950 border border-zinc-800 p-0.5 text-[11px]">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'gemini', label: 'Google' },
                { id: 'openai', label: 'OpenAI' },
              ] as Array<{ id: LlmProviderChoice; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ llmProvider: opt.id })}
                className={`px-2 py-0.5 rounded font-medium transition-colors ${
                  config.llmProvider === opt.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Google AI Studio Key */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="byok-gemini-key" className="text-[11px] font-medium text-zinc-300">
              Google AI Studio API Key
            </label>
            {config.geminiKey.trim() ? (
              <span className="text-[10px] text-amber-400 font-medium">Custom key active</span>
            ) : serverKeys.gemini ? (
              <span className="text-[10px] text-emerald-400">Server key available</span>
            ) : (
              <span className="text-[10px] text-zinc-500">Optional if OpenAI set</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center rounded bg-zinc-950 border border-zinc-800 focus-within:border-amber-500 overflow-hidden">
              <input
                id="byok-gemini-key"
                type={showGemini ? 'text' : 'password'}
                value={config.geminiKey}
                onChange={(e) => patch({ geminiKey: e.target.value })}
                placeholder="AIza..."
                autoComplete="off"
                className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-zinc-100 font-mono-tabular placeholder:text-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowGemini((v) => !v)}
                aria-label={showGemini ? 'Hide Google AI Studio key' : 'Show Google AI Studio key'}
                className="px-2 py-1.5 text-zinc-400 hover:text-zinc-200"
              >
                {showGemini ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <select
              aria-label="Google AI Studio model"
              value={config.geminiModel}
              onChange={(e) =>
                patch({ geminiModel: e.target.value as ByokConfig['geminiModel'] })
              }
              className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              <option value="gemini-4-neon">gemini-4-neon</option>
              <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
            </select>
          </div>
          {verifyResult?.gemini && (
            <div
              className={`flex items-center gap-1.5 text-[11px] ${
                verifyResult.gemini.ok ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {verifyResult.gemini.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{verifyResult.gemini.detail}</span>
            </div>
          )}
        </div>

        {/* OpenAI Key */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="byok-openai-key" className="text-[11px] font-medium text-zinc-300">
              OpenAI API Key
            </label>
            {config.openaiKey.trim() ? (
              <span className="text-[10px] text-amber-400 font-medium">Custom key active</span>
            ) : serverKeys.openai ? (
              <span className="text-[10px] text-emerald-400">Server key available</span>
            ) : (
              <span className="text-[10px] text-zinc-500">Scripts & fallback voices</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center rounded bg-zinc-950 border border-zinc-800 focus-within:border-amber-500 overflow-hidden">
              <input
                id="byok-openai-key"
                type={showOpenai ? 'text' : 'password'}
                value={config.openaiKey}
                onChange={(e) => patch({ openaiKey: e.target.value })}
                placeholder="sk-..."
                autoComplete="off"
                className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-zinc-100 font-mono-tabular placeholder:text-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowOpenai((v) => !v)}
                aria-label={showOpenai ? 'Hide OpenAI key' : 'Show OpenAI key'}
                className="px-2 py-1.5 text-zinc-400 hover:text-zinc-200"
              >
                {showOpenai ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <select
              aria-label="OpenAI model"
              value={config.openaiModel}
              onChange={(e) =>
                patch({ openaiModel: e.target.value as ByokConfig['openaiModel'] })
              }
              className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200"
            >
              <option value="gpt-4o-mini">gpt-4o-mini</option>
              <option value="gpt-4.1-mini">gpt-4.1-mini</option>
              <option value="gpt-4o">gpt-4o</option>
            </select>
          </div>
          {verifyResult?.openai && (
            <div
              className={`flex items-center gap-1.5 text-[11px] ${
                verifyResult.openai.ok ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {verifyResult.openai.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{verifyResult.openai.detail}</span>
            </div>
          )}
        </div>
      </section>

      {/* Voice Acting (TTS) */}
      <section className="p-3 rounded-lg bg-zinc-900/50 border border-zinc-800 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5">
            <Mic className="w-3.5 h-3.5 text-amber-400" />
            <span>Character Voices</span>
          </h2>
          <div className="flex items-center rounded bg-zinc-950 border border-zinc-800 p-0.5 text-[11px]">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'elevenlabs', label: 'ElevenLabs' },
                { id: 'openai', label: 'OpenAI' },
                { id: 'gemini', label: 'Gemini' },
              ] as Array<{ id: TtsProviderChoice; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ ttsProvider: opt.id })}
                className={`px-2 py-0.5 rounded font-medium transition-colors ${
                  config.ttsProvider === opt.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="byok-eleven-key" className="text-[11px] font-medium text-zinc-300">
              ElevenLabs API Key
            </label>
            {config.elevenLabsKey.trim() ? (
              <span className="text-[10px] text-amber-400 font-medium">Custom key active</span>
            ) : serverKeys.elevenlabs ? (
              <span className="text-[10px] text-emerald-400">Server key available</span>
            ) : (
              <span className="text-[10px] text-zinc-500">Top voice quality</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center rounded bg-zinc-950 border border-zinc-800 focus-within:border-amber-500 overflow-hidden">
              <input
                id="byok-eleven-key"
                type={showEleven ? 'text' : 'password'}
                value={config.elevenLabsKey}
                onChange={(e) => patch({ elevenLabsKey: e.target.value })}
                placeholder="sk_..."
                autoComplete="off"
                className="flex-1 min-w-0 bg-transparent px-2.5 py-1.5 text-xs text-zinc-100 font-mono-tabular placeholder:text-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowEleven((v) => !v)}
                aria-label={showEleven ? 'Hide ElevenLabs key' : 'Show ElevenLabs key'}
                className="px-2 py-1.5 text-zinc-400 hover:text-zinc-200"
              >
                {showEleven ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <select
              aria-label="ElevenLabs voice model"
              value={config.elevenLabsModel}
              onChange={(e) =>
                patch({ elevenLabsModel: e.target.value as ByokConfig['elevenLabsModel'] })
              }
              className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200"
            >
              <option value="eleven_flash_v2_5">Flash v2.5</option>
              <option value="eleven_multilingual_v2">Multilingual v2</option>
            </select>
          </div>
          {verifyResult?.elevenlabs && (
            <div
              className={`flex items-center gap-1.5 text-[11px] ${
                verifyResult.elevenlabs.ok ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {verifyResult.elevenlabs.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{verifyResult.elevenlabs.detail}</span>
            </div>
          )}
        </div>
      </section>

      {/* Remember + Verify + Clear */}
      <div className="space-y-2.5">
        <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={config.rememberInBrowser}
            onChange={(e) => patch({ rememberInBrowser: e.target.checked })}
            className="rounded border-zinc-700 bg-zinc-900 accent-amber-500"
          />
          <span>Remember keys in this browser</span>
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onVerifyKeys}
            disabled={verifying}
            className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {verifying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>{verifying ? 'Verifying...' : 'Verify Keys'}</span>
          </button>

          <button
            type="button"
            onClick={onClearKeys}
            disabled={verifying}
            className="py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>
    </div>
  );
}
