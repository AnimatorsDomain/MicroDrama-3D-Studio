import { useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Film,
  FolderOpen,
  KeyRound,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import {
  ALL_EXPRESSIONS,
  ALL_POSES,
  type BeatSpec,
  type ByokConfig,
  type ByokVerifyResult,
  type CharacterSpec,
  type ChatTurn,
  type ExpressionType,
  type MicroDramaBlueprint,
  type PipelineStageState,
  type PoseType,
  type QaFixLog,
  type ScriptEvaluationResult,
  type ServerKeyAvailability,
} from '../types/drama';
import type { DriveFileItem } from '../services/auth';
import { resolveActiveProviderSummary } from '../services/byokStore';
import { STORY_PRESETS } from '../engine/demoDrama';
import { ApiKeysPanel } from './ApiKeysPanel';

export type SidebarTab = 'director' | 'inspector' | 'lab' | 'keys' | 'drive';

interface DirectorSidebarProps {
  activeTab: SidebarTab;
  onChangeTab: (tab: SidebarTab) => void;
  prompt: string;
  onChangePrompt: (next: string) => void;
  isGenerating: boolean;
  isRecording: boolean;
  pipelineError: string | null;
  failedStage: number | null;
  stages: PipelineStageState[];
  onGenerate: () => void;
  onRetryFailedStage: () => void;
  onPolishPrompt: () => Promise<void>;
  isPolishing: boolean;
  exportFilename: string;
  onChangeExportFilename: (name: string) => void;
  onExportVideo: () => void;
  onCancelExport: () => void;
  exportProgress: { percent: number; label: string } | null;
  onRedownloadExport: () => void;
  lastExportedBlob: Blob | null;
  lastExportExtension: 'mp4' | 'webm';

  // Inspector & QA
  blueprint: MicroDramaBlueprint;
  selectedCharacterId: string;
  onSelectCharacter: (id: string) => void;
  onUpdateCharacterTransform: (
    charId: string,
    patch: { x?: number; y?: number; z?: number; rotationY?: number },
  ) => void;
  activeBeatIndex: number;
  onSelectBeatIndex: (index: number) => void;
  onUpdateBeatCameraOffset: (
    beatIndex: number,
    which: 'startOffset' | 'endOffset',
    axis: 'x' | 'y' | 'z',
    value: number,
  ) => void;
  onUpdateBeatPerformance?: (
    beatIndex: number,
    patch: { expression?: ExpressionType; pose?: PoseType },
  ) => void;
  qaFixes: QaFixLog[];
  onRunQaPass: () => void;

  // Story Lab (Decisions API, Doc Analyzer, Multi-turn Chat)
  evaluation: ScriptEvaluationResult | null;
  isEvaluating: boolean;
  evalError: string | null;
  onEvaluateScript: () => void;

  docAnalysis: { summary: string; keyPoints: string[]; microDramaPrompt: string } | null;
  isAnalyzingDoc: boolean;
  docError: string | null;
  onUploadDocFile: (file: File) => void;

  chatHistory: ChatTurn[];
  isChatting: boolean;
  chatError: string | null;
  highThinking: boolean;
  onToggleHighThinking: () => void;
  onSendChatMessage: (text: string) => void;

  // Google Drive Integration
  isCheckingAuth: boolean;
  needsAuth: boolean;
  authNotice: string | null;
  isLoggingIn: boolean;
  driveUser: User | null;
  driveFiles: DriveFileItem[];
  isLoadingDrive: boolean;
  driveError: string | null;
  onGoogleSignIn: () => void;
  onGoogleLogout: () => void;
  onRefreshDrive: (query?: string) => void;
  onImportDriveFile: (file: DriveFileItem) => void;
  onRequestSaveToDrive: (kind: 'blueprint' | 'video') => void;

  // BYOK Key Vault
  byokConfig: ByokConfig;
  serverKeys: ServerKeyAvailability;
  isVerifyingKeys: boolean;
  verifyResult: ByokVerifyResult | null;
  onChangeByokConfig: (next: ByokConfig) => void;
  onVerifyKeys: () => void;
  onClearKeys: () => void;
}

export function DirectorSidebar(props: DirectorSidebarProps) {
  const {
    activeTab,
    onChangeTab,
    prompt,
    onChangePrompt,
    isGenerating,
    isRecording,
    pipelineError,
    failedStage,
    stages,
    onGenerate,
    onRetryFailedStage,
    onPolishPrompt,
    isPolishing,
    exportFilename,
    onChangeExportFilename,
    onExportVideo,
    onCancelExport,
    exportProgress,
    onRedownloadExport,
    lastExportedBlob,
    lastExportExtension,
    blueprint,
    selectedCharacterId,
    onSelectCharacter,
    onUpdateCharacterTransform,
    activeBeatIndex,
    onSelectBeatIndex,
    onUpdateBeatCameraOffset,
    onUpdateBeatPerformance,
    qaFixes,
    onRunQaPass,
    evaluation,
    isEvaluating,
    evalError,
    onEvaluateScript,
    docAnalysis,
    isAnalyzingDoc,
    docError,
    onUploadDocFile,
    chatHistory,
    isChatting,
    chatError,
    highThinking,
    onToggleHighThinking,
    onSendChatMessage,
    isCheckingAuth,
    needsAuth,
    authNotice,
    isLoggingIn,
    driveUser,
    driveFiles,
    isLoadingDrive,
    driveError,
    onGoogleSignIn,
    onGoogleLogout,
    onRefreshDrive,
    onImportDriveFile,
    onRequestSaveToDrive,
    byokConfig,
    serverKeys,
    isVerifyingKeys,
    verifyResult,
    onChangeByokConfig,
    onVerifyKeys,
    onClearKeys,
  } = props;

  const providerSummary = resolveActiveProviderSummary(byokConfig, serverKeys);

  const [expandedStage, setExpandedStage] = useState<number | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [driveQuery, setDriveQuery] = useState('');

  const selectedChar: CharacterSpec | undefined =
    blueprint.characters.find((c) => c.id === selectedCharacterId) ?? blueprint.characters[0];
  const inspectedBeat: BeatSpec | undefined =
    blueprint.beats[activeBeatIndex] ?? blueprint.beats[0];

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadDocFile(file);
      e.target.value = '';
    }
  };

  return (
    <aside className="order-2 lg:order-1 w-full lg:w-[410px] xl:w-[430px] shrink-0 border-t lg:border-t-0 lg:border-r border-zinc-800 bg-zinc-950 flex flex-col lg:min-h-0 lg:h-full">
      {/* Studio Brand Header (Desktop sidebar; mobile/tablet renders top header above viewport) */}
      <div className="hidden lg:flex px-5 py-3.5 border-b border-zinc-800 items-center justify-between gap-4 shrink-0">
        <h1 className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
          MicroDrama 3D Studio
        </h1>
        <span className="text-xs text-zinc-500 whitespace-nowrap shrink-0">
          5-Stage Engine
        </span>
      </div>

      {/* Console Tab Bar */}
      <nav
        aria-label="Director console sections"
        className="grid grid-cols-5 gap-1 p-1.5 mx-3.5 sm:mx-5 lg:mx-4 mt-3.5 lg:mt-3 bg-zinc-900 border border-zinc-800 rounded-lg shrink-0"
      >
        {(
          [
            { id: 'director', label: 'Director' },
            { id: 'inspector', label: 'Inspector' },
            { id: 'lab', label: 'Lab' },
            { id: 'keys', label: 'API Keys' },
            { id: 'drive', label: 'Drive' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            className={`py-2 lg:py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-zinc-100 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Console Content (page-scrollable on mobile/tablet, panel-scrollable on desktop) */}
      <div className="lg:flex-1 lg:overflow-y-auto studio-scroll px-3.5 sm:px-5 py-4 lg:py-3 space-y-4 lg:space-y-3.5 pb-8 lg:pb-4">
        {activeTab === 'director' && (
          <div className="space-y-4 md:grid md:grid-cols-2 md:gap-6 md:space-y-0 lg:block lg:space-y-3.5">
            {/* 1. Story Prompt Input + Generate Button */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="story-prompt-input"
                  className="text-sm font-semibold text-zinc-200"
                >
                  Story Prompt
                </label>
                <button
                  type="button"
                  onClick={onPolishPrompt}
                  disabled={isGenerating || isPolishing || !prompt.trim()}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  {isPolishing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Wand2 className="w-3 h-3" />
                  )}
                  <span>Polish Idea</span>
                </button>
              </div>

              <textarea
                id="story-prompt-input"
                rows={3}
                value={prompt}
                onChange={(e) => onChangePrompt(e.target.value)}
                disabled={isGenerating}
                placeholder="Describe a dramatic 60-second 3D micro-drama (setting, characters, twist)..."
                className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500 transition-colors resize-y"
              />

              {/* Quick Story Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-zinc-500 mr-1">Presets:</span>
                {STORY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => onChangePrompt(preset.prompt)}
                    className="text-[11px] px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Active BYOK Provider Strip */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-zinc-900/60 border border-zinc-800/90 text-[11px]">
                <div className="min-w-0 truncate text-zinc-300">
                  <span className={providerSummary.scriptReady ? 'text-emerald-400' : 'text-amber-400'}>
                    {providerSummary.scriptLabel}
                  </span>
                  <span className="text-zinc-600 mx-1.5">·</span>
                  <span className={providerSummary.voiceReady ? 'text-emerald-400' : 'text-amber-400'}>
                    {providerSummary.voiceLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab('keys')}
                  className="text-amber-400 hover:text-amber-300 font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>API Keys</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onGenerate}
                disabled={isGenerating || isRecording || !prompt.trim()}
                className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 whitespace-nowrap"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating 5-Stage Drama...</span>
                  </>
                ) : (
                  <>
                    <Film className="w-4 h-4" />
                    <span>Generate Micro-Drama</span>
                  </>
                )}
              </button>

              {/* Error Banner + Retry Failed Stage */}
              {pipelineError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-950/60 border border-red-800/80 text-red-200 text-xs space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{pipelineError}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {failedStage !== null && (
                      <button
                        type="button"
                        onClick={onRetryFailedStage}
                        disabled={isGenerating}
                        className="px-3 py-1.5 rounded bg-red-500 hover:bg-red-400 text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry Stage {failedStage}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeTab('keys')}
                      className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 font-medium text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Open API Keys</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Live 5-Stage Pipeline Tracker + Export Video */}
            <div className="space-y-4 lg:space-y-3.5">
            <section className="space-y-2.5 pt-2 md:pt-0 lg:pt-2 border-t md:border-t-0 lg:border-t border-zinc-800/80">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-200">
                  Production Pipeline
                </h2>
                <span className="text-xs text-zinc-500 font-mono-tabular">
                  {stages.filter((s) => s.status === 'done').length}/5 stages
                </span>
              </div>

              <div className="space-y-1.5">
                {stages.map((st) => {
                  const isExpanded = expandedStage === st.stage;
                  return (
                    <div
                      key={st.stage}
                      className="rounded-lg border border-zinc-800/90 bg-zinc-900/50 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedStage(isExpanded ? null : st.stage)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-zinc-900 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {st.status === 'done' && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          )}
                          {st.status === 'running' && (
                            <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                          )}
                          {st.status === 'error' && (
                            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                          )}
                          {st.status === 'pending' && (
                            <span className="w-4 h-4 rounded-full border border-zinc-700 shrink-0 inline-block" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-zinc-200 truncate">
                              {st.stage}. {st.title}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              {st.progressText || st.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {st.durationMs !== undefined && (
                            <span className="text-[11px] font-mono-tabular text-zinc-400">
                              {(st.durationMs / 1000).toFixed(2)}s
                            </span>
                          )}
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-2.5 pt-1 border-t border-zinc-800/70 bg-zinc-950/60 space-y-1">
                          {st.logs.length === 0 ? (
                            <p className="text-[11px] text-zinc-500">Waiting to execute...</p>
                          ) : (
                            st.logs.map((line, i) => (
                              <p
                                key={i}
                                className="text-[11px] font-mono-tabular text-zinc-400 leading-relaxed"
                              >
                                {line}
                              </p>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Export Video (.mp4) */}
            <section className="space-y-2.5 pt-2 border-t border-zinc-800/80">
              <h2 className="text-sm font-semibold text-zinc-200">Export Video (.mp4)</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Records the 3D viewport and synchronized character voices from 0.0s to finish.
              </p>

              <div className="space-y-1">
                <label
                  htmlFor="export-filename-input"
                  className="text-[11px] font-medium text-zinc-400"
                >
                  File Name
                </label>
                <div className="flex items-center rounded-lg bg-zinc-900 border border-zinc-800 focus-within:border-amber-500 overflow-hidden">
                  <input
                    id="export-filename-input"
                    type="text"
                    value={exportFilename}
                    onChange={(e) => onChangeExportFilename(e.target.value)}
                    disabled={isRecording}
                    placeholder="microdrama-3d"
                    aria-label="Export video file name"
                    className="flex-1 min-w-0 bg-transparent px-3 py-1.5 text-xs text-zinc-100 focus:outline-none"
                  />
                  <span className="px-2.5 py-1.5 text-xs font-mono-tabular text-zinc-400 bg-zinc-950/60 border-l border-zinc-800">
                    .{lastExportExtension}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExportVideo}
                  disabled={isGenerating || isRecording || blueprint.beats.length === 0}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 whitespace-nowrap"
                >
                  {isRecording ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{exportProgress?.label || `Rendering .${lastExportExtension}...`}</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Export Video (.mp4)</span>
                    </>
                  )}
                </button>

                {isRecording && (
                  <button
                    type="button"
                    onClick={onCancelExport}
                    className="py-2.5 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium whitespace-nowrap"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {isRecording && exportProgress && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${Math.max(4, exportProgress.percent)}%` }}
                    />
                  </div>
                </div>
              )}

              {lastExportedBlob && !isRecording && (
                <div className="flex items-center justify-between gap-2 text-xs text-emerald-400">
                  <span>
                    Ready ({(lastExportedBlob.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                  <button
                    type="button"
                    onClick={onRedownloadExport}
                    className="text-amber-400 hover:text-amber-300 font-medium underline whitespace-nowrap"
                  >
                    Download again
                  </button>
                </div>
              )}
            </section>
            </div>
          </div>
        )}

        {activeTab === 'inspector' && (
          <div className="space-y-4 md:grid md:grid-cols-2 md:gap-5 md:space-y-0 lg:block lg:space-y-3.5">
            {/* Quick-Tweak Character Inspector */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-200 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <Sliders className="w-4 h-4 text-amber-400" />
                  <span>Character Transform</span>
                </h2>
                <select
                  aria-label="Select character to inspect"
                  value={selectedChar?.id || ''}
                  onChange={(e) => onSelectCharacter(e.target.value)}
                  className="min-w-0 flex-1 max-w-[205px] truncate bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-xs text-zinc-100"
                >
                  {blueprint.characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.lockedVoice?.voiceLabel || c.voiceName}
                    </option>
                  ))}
                </select>
              </div>

              {selectedChar && (
                <div className="space-y-3 p-3 rounded-lg bg-zinc-900/60 border border-zinc-800">
                  {(['x', 'y', 'z'] as const).map((axis) => (
                    <div key={axis} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor={`char-pos-${axis}`}
                          className="text-zinc-400 uppercase"
                        >
                          Position {axis}
                        </label>
                        <span className="font-mono-tabular text-zinc-200">
                          {selectedChar.position[axis].toFixed(2)}m
                        </span>
                      </div>
                      <input
                        id={`char-pos-${axis}`}
                        type="range"
                        min={axis === 'y' ? 0 : -3.8}
                        max={axis === 'y' ? 1.5 : 3.8}
                        step={0.05}
                        value={selectedChar.position[axis]}
                        onChange={(e) =>
                          onUpdateCharacterTransform(selectedChar.id, {
                            [axis]: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>
                  ))}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="char-rot-y" className="text-zinc-400">
                        Y-Rotation
                      </label>
                      <span className="font-mono-tabular text-zinc-200">
                        {selectedChar.rotationY.toFixed(2)} rad
                      </span>
                    </div>
                    <input
                      id="char-rot-y"
                      type="range"
                      min={-3.14}
                      max={3.14}
                      step={0.05}
                      value={selectedChar.rotationY}
                      onChange={(e) =>
                        onUpdateCharacterTransform(selectedChar.id, {
                          rotationY: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-500"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Active Beat Camera Offset Inspector */}
            <section className="space-y-3 pt-2 md:pt-0 lg:pt-2 border-t md:border-t-0 lg:border-t border-zinc-800/80">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-200">
                  Beat Camera Offsets
                </h2>
                <select
                  aria-label="Select beat to inspect camera"
                  value={activeBeatIndex}
                  onChange={(e) => onSelectBeatIndex(Number(e.target.value))}
                  className="bg-zinc-900 border border-zinc-800 rounded px-2.5 py-1 text-xs text-zinc-100"
                >
                  {blueprint.beats.map((b, i) => (
                    <option key={b.beatIndex} value={i}>
                      Beat {i + 1} · {b.camera.shotType}
                    </option>
                  ))}
                </select>
              </div>

              {inspectedBeat && (
                <div className="space-y-3 p-3 rounded-lg bg-zinc-900/60 border border-zinc-800">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-zinc-500">Expression</span>
                      <select
                        aria-label="Inspect beat expression"
                        value={inspectedBeat.expression}
                        disabled={!onUpdateBeatPerformance}
                        onChange={(e) =>
                          onUpdateBeatPerformance?.(activeBeatIndex, {
                            expression: e.target.value as ExpressionType,
                          })
                        }
                        className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-xs text-zinc-100 disabled:opacity-75"
                      >
                        {ALL_EXPRESSIONS.map((expr) => (
                          <option key={expr} value={expr}>
                            {expr}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-zinc-500">Pose</span>
                      <select
                        aria-label="Inspect beat pose"
                        value={inspectedBeat.pose}
                        disabled={!onUpdateBeatPerformance}
                        onChange={(e) =>
                          onUpdateBeatPerformance?.(activeBeatIndex, {
                            pose: e.target.value as PoseType,
                          })
                        }
                        className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-xs text-zinc-100 disabled:opacity-75"
                      >
                        {ALL_POSES.map((pose) => (
                          <option key={pose} value={pose}>
                            {pose}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {(['startOffset', 'endOffset'] as const).map((which) => (
                    <div key={which} className="space-y-2">
                      <div className="text-xs font-medium text-zinc-300">
                        {which === 'startOffset' ? 'Start Camera Offset' : 'End Camera Offset'}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['x', 'y', 'z'] as const).map((axis) => (
                          <label key={axis} className="block space-y-1">
                            <span className="text-[11px] text-zinc-500 uppercase">{axis}</span>
                            <input
                              type="number"
                              step={0.1}
                              min={-4.5}
                              max={4.5}
                              value={inspectedBeat.camera[which][axis]}
                              onChange={(e) =>
                                onUpdateBeatCameraOffset(
                                  activeBeatIndex,
                                  which,
                                  axis,
                                  Number(e.target.value),
                                )
                              }
                              className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-xs font-mono-tabular text-zinc-100"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  {blueprint.endingEffect && (
                    <div className="pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400">
                      Ending FX: <span className="text-amber-400">{blueprint.endingEffect.type}</span> on Beat{' '}
                      {blueprint.endingEffect.triggerBeatIndex + 1} ({blueprint.endingEffect.reactionCards.length}{' '}
                      cards)
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Stage 4 QA Auto-Heal Pass */}
            <section className="space-y-3 pt-2 border-t border-zinc-800/80 md:col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Stage 4 QA Pass</span>
                </h2>
                <button
                  type="button"
                  onClick={onRunQaPass}
                  className="px-3 py-1.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Run QA Auto-Heal
                </button>
              </div>
              <div className="rounded-lg bg-zinc-900/50 border border-zinc-800 p-3 space-y-1.5 max-h-48 overflow-y-auto studio-scroll">
                {qaFixes.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    All character bounds, Box3 spacing, facing angles, and camera sightlines passed cleanly.
                  </p>
                ) : (
                  qaFixes.map((fix, i) => (
                    <p key={i} className="text-xs text-zinc-300 leading-relaxed">
                      <span className="text-amber-400 font-medium">{fix.category}</span> · {fix.message}
                    </p>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'lab' && (
          <div className="space-y-4 md:grid md:grid-cols-2 md:gap-5 md:space-y-0 lg:block lg:space-y-3.5">
            <div className="space-y-4 lg:space-y-3.5">
            {/* Decisions API Rubric Grader (gemini-decision-1) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-200">
                  Script Quality Rubric
                </h2>
                <button
                  type="button"
                  onClick={onEvaluateScript}
                  disabled={isEvaluating}
                  className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {isEvaluating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Score Script</span>
                </button>
              </div>

              {evalError && (
                <p className="text-xs text-red-300 bg-red-950/50 border border-red-800 rounded p-2.5">
                  {evalError}
                </p>
              )}

              {evaluation && (
                <div className="p-3 rounded-lg bg-zinc-900/60 border border-zinc-800 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Hook Strength P(yes)</span>
                    <span className="font-mono-tabular font-semibold text-zinc-100">
                      {(evaluation.isDramaticHook.probability * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Detected Genre</span>
                    <span className="font-semibold text-amber-400 capitalize">
                      {evaluation.genreTone.choice} · {(evaluation.genreTone.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Pacing Score</span>
                      <span className="font-mono-tabular text-zinc-100">
                        {(evaluation.pacingScore.normalized * 100).toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">{evaluation.pacingScore.topLabel}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Visual Staging</span>
                      <span className="font-mono-tabular text-zinc-100">
                        {(evaluation.stagingScore.normalized * 100).toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">{evaluation.stagingScore.topLabel}</p>
                  </div>
                </div>
              )}
            </section>

            {/* Document & File Analyzer (gemini-4-hydrogen) */}
            <section className="space-y-3 pt-2 border-t border-zinc-800/80">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-zinc-400" />
                  <span>Analyze Story File</span>
                </h2>
                <label className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  {isAnalyzingDoc ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Upload PDF/DOCX/TXT</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx,.pptx,.txt,.md"
                    onChange={handleFileChange}
                    disabled={isAnalyzingDoc}
                    className="sr-only"
                  />
                </label>
              </div>

              {docError && (
                <p className="text-xs text-red-300 bg-red-950/50 border border-red-800 rounded p-2.5">
                  {docError}
                </p>
              )}

              {docAnalysis && (
                <div className="p-3 rounded-lg bg-zinc-900/60 border border-zinc-800 space-y-2.5 text-xs">
                  <p className="text-zinc-200 leading-relaxed">{docAnalysis.summary}</p>
                  <ul className="list-disc pl-4 space-y-1 text-zinc-400">
                    {docAnalysis.keyPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      onChangePrompt(docAnalysis.microDramaPrompt);
                      onChangeTab('director');
                    }}
                    className="w-full py-1.5 px-3 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs"
                  >
                    Use Extracted Story Prompt
                  </button>
                </div>
              )}
            </section>
            </div>

            {/* Multi-Turn Director Assistant Chatbot */}
            <section className="space-y-3 pt-2 md:pt-0 lg:pt-2 border-t md:border-t-0 lg:border-t border-zinc-800/80">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-200 inline-flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-amber-400" />
                  <span>Director Assistant</span>
                </h2>
                <button
                  type="button"
                  onClick={onToggleHighThinking}
                  aria-pressed={highThinking}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    highThinking
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                  }`}
                >
                  Deep Think: {highThinking ? 'High' : 'Standard'}
                </button>
              </div>

              <div className="rounded-lg bg-zinc-900/50 border border-zinc-800 p-3 space-y-3 max-h-60 overflow-y-auto studio-scroll">
                {chatHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    Ask the Director Assistant for plot twists, sharper dialogue, or custom staging ideas.
                  </p>
                ) : (
                  chatHistory.map((turn) => (
                    <div
                      key={turn.id}
                      className={`text-xs space-y-1 ${
                        turn.role === 'user' ? 'text-amber-200' : 'text-zinc-200'
                      }`}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                        {turn.role === 'user' ? 'You' : 'Director AI'}
                      </div>
                      {turn.thoughtSummary && (
                        <p className="text-[11px] italic text-zinc-500 border-b border-zinc-800 pb-1">
                          {turn.thoughtSummary}
                        </p>
                      )}
                      <p className="leading-relaxed whitespace-pre-wrap">{turn.text}</p>
                      {turn.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => {
                            onChangePrompt(turn.text);
                            onChangeTab('director');
                          }}
                          className="text-[11px] text-amber-400 hover:text-amber-300 font-medium"
                        >
                          Use reply as story prompt
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {chatError && (
                <p className="text-xs text-red-300">{chatError}</p>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim() || isChatting) return;
                  onSendChatMessage(chatInput.trim());
                  setChatInput('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask for a twist or rewrite..."
                  aria-label="Message Director Assistant"
                  className="flex-1 rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={isChatting || !chatInput.trim()}
                  aria-label="Send message to Director Assistant"
                  className="p-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-45 shrink-0"
                >
                  {isChatting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </section>
          </div>
        )}

        {activeTab === 'keys' && (
          <ApiKeysPanel
            config={byokConfig}
            serverKeys={serverKeys}
            verifying={isVerifyingKeys}
            verifyResult={verifyResult}
            onChangeConfig={onChangeByokConfig}
            onVerifyKeys={onVerifyKeys}
            onClearKeys={onClearKeys}
          />
        )}

        {activeTab === 'drive' && (
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-zinc-200 inline-flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-amber-400" />
              <span>Google Drive Studio Sync</span>
            </h2>

            {isCheckingAuth ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking Google Drive connection...</span>
              </div>
            ) : needsAuth ? (
              <div className="p-4 rounded-lg bg-zinc-900/60 border border-zinc-800 space-y-3">
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Connect your Google Drive account to browse and import story scripts or documents and save exported `.mp4` videos and studio blueprints directly to Drive.
                </p>

                {authNotice && (
                  <p className="text-xs text-amber-300 bg-amber-950/40 border border-amber-800/60 rounded p-2">
                    {authNotice}
                  </p>
                )}

                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  disabled={isLoggingIn}
                  className="gsi-material-button w-full"
                >
                  <span className="gsi-material-button-content-wrapper">
                    <span className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </span>
                    <span>{isLoggingIn ? 'Signing in...' : 'Sign in with Google'}</span>
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-300 truncate">
                    Connected: {driveUser?.displayName || driveUser?.email}
                  </span>
                  <button
                    type="button"
                    onClick={onGoogleLogout}
                    className="text-zinc-400 hover:text-zinc-200 underline whitespace-nowrap shrink-0"
                  >
                    Sign out
                  </button>
                </div>

                {/* Save to Google Drive actions (trigger confirmation modal) */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onRequestSaveToDrive('blueprint')}
                    className="py-2 px-3 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 whitespace-nowrap"
                  >
                    Save Blueprint JSON
                  </button>
                  <button
                    type="button"
                    disabled={!lastExportedBlob}
                    onClick={() => onRequestSaveToDrive('video')}
                    className="py-2 px-3 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                  >
                    Save .{lastExportExtension} Video
                  </button>
                </div>

                {/* Search & Refresh Live Drive Files */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRefreshDrive(driveQuery);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={driveQuery}
                    onChange={(e) => setDriveQuery(e.target.value)}
                    placeholder="Filter Drive files..."
                    aria-label="Filter Google Drive files"
                    className="flex-1 rounded bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={isLoadingDrive}
                    aria-label="Refresh Google Drive files"
                    className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-100"
                  >
                    Refresh
                  </button>
                </form>

                {driveError && (
                  <p className="text-xs text-red-300 bg-red-950/50 border border-red-800 rounded p-2">
                    {driveError}
                  </p>
                )}

                {/* Live Drive Files List */}
                <div className="space-y-1.5 max-h-64 overflow-y-auto studio-scroll">
                  {isLoadingDrive ? (
                    <div className="space-y-2">
                      <div className="h-10 rounded bg-zinc-900 animate-pulse" />
                      <div className="h-10 rounded bg-zinc-900 animate-pulse" />
                    </div>
                  ) : driveFiles.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">
                      No matching files found in your Google Drive.
                    </p>
                  ) : (
                    driveFiles.map((file) => (
                      <div
                        key={file.id}
                        className="p-2.5 rounded bg-zinc-900/60 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-200 truncate">
                            {file.name}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            {file.mimeType.split('.').pop()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onImportDriveFile(file)}
                          className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-zinc-100 whitespace-nowrap shrink-0"
                        >
                          Import
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
