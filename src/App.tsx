import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  createDemoBlueprint,
  createPresetBlueprint,
  STORY_PRESETS,
} from './engine/demoDrama';
import {
  DRAMATIC_PAUSE_SECONDS,
  FAST_CUT_PAUSE_SECONDS,
  lockBeatTimings,
} from './engine/wavUtils';
import { buildExportFileName, getBeatStateAtTime } from './engine/exportHelpers';
import { runStage4QaPass } from './engine/qaAutoHeal';
import { MicroDramaStage, type StageFrameInput } from './three/MicroDramaStage';
import { StudioAudioEngine } from './services/audioEngine';
import { exportMicroDramaVideo, type ExportProgressInfo } from './services/mp4Exporter';
import {
  buildByokHeaders,
  clearSavedByokConfig,
  DEFAULT_BYOK_CONFIG,
  loadByokConfig,
  resolveActiveProviderSummary,
  saveByokConfig,
} from './services/byokStore';
import {
  downloadDriveFileTextOrBase64,
  googleSignIn,
  initAuth,
  listDriveFiles,
  logout,
  uploadBlobToDrive,
  type DriveFileItem,
} from './services/auth';
import { DirectorSidebar, type SidebarTab } from './components/DirectorSidebar';
import { ViewportStage } from './components/ViewportStage';
import { TimelineScrubber } from './components/TimelineScrubber';
import type {
  ByokConfig,
  ByokVerifyResult,
  ChatTurn,
  EndingEffectSpec,
  ExportResolutionPreset,
  ExpressionType,
  LockedCharacterVoice,
  MicroDramaBlueprint,
  PipelineStageState,
  PoseType,
  QaFixLog,
  ScriptEvaluationResult,
  ServerKeyAvailability,
  SfxCueType,
} from './types/drama';

function createInitialStages(): PipelineStageState[] {
  return [
    {
      stage: 1,
      title: "Director's Blueprint",
      subtitle: 'Structured JSON scene & beats',
      status: 'done',
      logs: ['Loaded starter story: "The $10,000 Hallway Challenge".'],
    },
    {
      stage: 2,
      title: 'Voice Synthesis & Lock',
      subtitle: 'Locked cast voices + fast-cut pauses',
      status: 'done',
      logs: ['Press Play or Generate to synthesize character voices.'],
    },
    {
      stage: 3,
      title: '3D Procedural Assembly',
      subtitle: 'Room, props, actors & background extras',
      status: 'done',
      logs: ['Assembled hallway stage, articulated cast, and background extras.'],
    },
    {
      stage: 4,
      title: 'Automated QA Pass',
      subtitle: 'Bounds, Box3 spacing & raycast LOS',
      status: 'done',
      logs: ['Stage 4 validation ready.'],
    },
    {
      stage: 5,
      title: 'Motion & Export Ready',
      subtitle: 'Audio-locked clock & MP4 export',
      status: 'done',
      logs: ['Timeline unlocked for playback and .mp4 recording.'],
    },
  ];
}

function createPendingStages(): PipelineStageState[] {
  return [
    {
      stage: 1,
      title: "Director's Blueprint",
      subtitle: 'Planning characters, props & beats',
      status: 'pending',
      logs: [],
    },
    {
      stage: 2,
      title: 'Voice Synthesis & Lock',
      subtitle: 'Sequential TTS & WAV header guard',
      status: 'pending',
      logs: [],
    },
    {
      stage: 3,
      title: '3D Procedural Assembly',
      subtitle: 'Building Three.js scene & rigs',
      status: 'pending',
      logs: [],
    },
    {
      stage: 4,
      title: 'Automated QA Pass',
      subtitle: 'Bounds, Box3 spacing & raycast LOS',
      status: 'pending',
      logs: [],
    },
    {
      stage: 5,
      title: 'Motion & Export Ready',
      subtitle: 'Syncing clock & master bus',
      status: 'pending',
      logs: [],
    },
  ];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[,']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export default function App() {
  const initialDemo = useMemo(() => createDemoBlueprint(), []);

  const [activeTab, setActiveTab] = useState<SidebarTab>('director');
  const [prompt, setPrompt] = useState(STORY_PRESETS[0].prompt);
  const [blueprint, setBlueprint] = useState<MicroDramaBlueprint>(initialDemo);
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9'>('9:16');
  const [resolutionPreset, setResolutionPreset] = useState<ExportResolutionPreset>('720p');
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [skillsStatus, setSkillsStatus] = useState<{
    loadedCount: number;
    names: string[];
  } | null>(null);

  // Pipeline state
  const [stages, setStages] = useState<PipelineStageState[]>(createInitialStages);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [failedStage, setFailedStage] = useState<number | null>(null);
  const [qaFixes, setQaFixes] = useState<QaFixLog[]>([]);

  // Playback & timeline state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [manualCameraMode, setManualCameraMode] = useState(false);
  const [selectedCharacterId, setSelectedCharacterId] = useState(
    initialDemo.characters[0].id,
  );
  const [isRecording, setIsRecording] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgressInfo | null>(null);
  const [exportFilename, setExportFilename] = useState('the-10000-hallway-challenge');
  const [lastExportedBlob, setLastExportedBlob] = useState<Blob | null>(null);
  const [lastExportExtension, setLastExportExtension] = useState<'mp4' | 'webm'>('mp4');
  const exportAbortRef = useRef<AbortController | null>(null);

  // Story Lab states (Decisions, Docs, Chat)
  const [evaluation, setEvaluation] = useState<ScriptEvaluationResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [docAnalysis, setDocAnalysis] = useState<{
    summary: string;
    keyPoints: string[];
    microDramaPrompt: string;
  } | null>(null);
  const [isAnalyzingDoc, setIsAnalyzingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [isChatting, setIsChatting] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [highThinking, setHighThinking] = useState(false);

  // Google Drive Auth & Files states
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [pendingDriveSave, setPendingDriveSave] = useState<'blueprint' | 'video' | null>(null);
  const [isUploadingDrive, setIsUploadingDrive] = useState(false);

  // BYOK Key Vault state
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => loadByokConfig());
  const [serverKeys, setServerKeys] = useState<ServerKeyAvailability>({
    gemini: false,
    openai: false,
    elevenlabs: false,
  });
  const [isVerifyingKeys, setIsVerifyingKeys] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ByokVerifyResult | null>(null);

  // Isolated WebGL & Audio refs
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<MicroDramaStage | null>(null);
  const audioEngineRef = useRef<StudioAudioEngine | null>(null);

  // Mutable clock refs read inside Three.js animation loop without tearing down canvas
  const timeRef = useRef(0);
  const isPlayingRef = useRef(false);
  const manualCamRef = useRef(false);
  const selectedCharRef = useRef(selectedCharacterId);
  const blueprintRef = useRef(blueprint);
  const totalDurationRef = useRef(0);
  const usingAudioClockRef = useRef(false);
  const lastUiSyncRef = useRef(0);

  const totalDuration = useMemo(() => {
    const last = blueprint.beats[blueprint.beats.length - 1];
    return last ? Number((last.endTime + 0.25).toFixed(3)) : 0;
  }, [blueprint]);

  useEffect(() => {
    totalDurationRef.current = totalDuration;
  }, [totalDuration]);

  useEffect(() => {
    blueprintRef.current = blueprint;
  }, [blueprint]);

  useEffect(() => {
    selectedCharRef.current = selectedCharacterId;
    stageRef.current?.requestRender();
  }, [selectedCharacterId]);

  useEffect(() => {
    manualCamRef.current = manualCameraMode;
    stageRef.current?.ensureLoopRunning();
  }, [manualCameraMode]);

  useEffect(() => {
    document.body.dataset.playing = isPlaying ? 'true' : 'false';
    document.body.dataset.aspect = aspectRatio;
  }, [isPlaying, aspectRatio]);

  // Compute active beat for HUD & timeline
  const { activeBeatIndex, activeBeat, isInPause } = useMemo(
    () => getBeatStateAtTime(blueprint.beats, currentTime),
    [blueprint.beats, currentTime],
  );

  // Initialize Three.js stage ONCE on mount
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audioEngine = new StudioAudioEngine();
    audioEngineRef.current = audioEngine;

    const stage = new MicroDramaStage(mount, (): StageFrameInput => {
      return {
        time: timeRef.current,
        isPlaying: isPlayingRef.current,
        mouthOpen: isPlayingRef.current ? audioEngine.isMouthOpen() : false,
        selectedCharacterId: selectedCharRef.current,
        manualCameraMode: manualCamRef.current,
      };
    });
    stageRef.current = stage;

    // Load initial demo blueprint + run Stage 4 QA once on demo
    const qaDemo = runStage4QaPass(initialDemo, []);
    stage.loadBlueprint(qaDemo.blueprint);
    const qaWithMesh = runStage4QaPass(qaDemo.blueprint, stage.getOccluderMeshes());
    setBlueprint(qaWithMesh.blueprint);
    setQaFixes(qaWithMesh.fixes);
    stage.syncTransformsFromBlueprint(qaWithMesh.blueprint);

    return () => {
      stage.dispose();
      stageRef.current = null;
      audioEngine.dispose();
      audioEngineRef.current = null;
    };
  }, [initialDemo]);

  // Check server-side fallback key availability (booleans only)
  useEffect(() => {
    let active = true;
    fetch('/api/byok/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.serverKeys) {
          setServerKeys(data.serverKeys as ServerKeyAvailability);
        }
      })
      .catch(() => {
        // Ignore transient startup poll failure
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch active @JakessWorld skills manifest once on mount (best-effort)
  useEffect(() => {
    let active = true;
    fetch('/api/skills')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const rawSkills = Array.isArray(data.skills)
          ? (data.skills as Array<{ id?: string; title?: string; loaded?: boolean }>)
          : [];
        const loadedSkills = rawSkills.filter((s) => s.loaded !== false);
        const loadedCount =
          typeof data.loadedCount === 'number' ? data.loadedCount : loadedSkills.length;
        const names = loadedSkills
          .map(
            (s) =>
              (typeof s.title === 'string' && s.title.trim()) ||
              (typeof s.id === 'string' ? s.id.trim() : ''),
          )
          .filter(Boolean);
        setSkillsStatus({ loadedCount, names });
      })
      .catch(() => {
        // Ignore transient or static-preview startup without Express API
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChangeByokConfig = useCallback((next: ByokConfig) => {
    setByokConfig(next);
    saveByokConfig(next);
  }, []);

  const handleVerifyKeys = useCallback(async () => {
    setIsVerifyingKeys(true);
    try {
      const res = await fetch('/api/byok/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildByokHeaders(byokConfig),
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data?.results) {
        setVerifyResult(data.results as ByokVerifyResult);
      }
    } catch {
      setVerifyResult(null);
    } finally {
      setIsVerifyingKeys(false);
    }
  }, [byokConfig]);

  const handleClearKeys = useCallback(() => {
    clearSavedByokConfig();
    const cleared = { ...DEFAULT_BYOK_CONFIG };
    setByokConfig(cleared);
    setVerifyResult(null);
  }, []);

  // Resize Three.js viewport cleanly when aspectRatio toggles
  useEffect(() => {
    const timer = window.setTimeout(() => {
      stageRef.current?.handleResize();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [aspectRatio]);

  // Master playback clock loop (synced to AudioContext.currentTime when running)
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastPerf = performance.now();

    const step = () => {
      if (!isPlayingRef.current) return;
      const now = performance.now();
      const dt = Math.min((now - lastPerf) / 1000, 0.1);
      lastPerf = now;

      const audioTime = usingAudioClockRef.current
        ? audioEngineRef.current?.getSynchronizedTimelineTime()
        : null;

      if (audioTime !== null && audioTime !== undefined) {
        timeRef.current = audioTime;
      } else {
        timeRef.current += dt;
      }

      const end = totalDurationRef.current;
      if (timeRef.current >= end) {
        timeRef.current = end;
        isPlayingRef.current = false;
        usingAudioClockRef.current = false;
        audioEngineRef.current?.stopAll();
        setCurrentTime(end);
        setIsPlaying(false);
        stageRef.current?.ensureLoopRunning();
        return;
      }

      if (now - lastUiSyncRef.current > 80) {
        lastUiSyncRef.current = now;
        setCurrentTime(timeRef.current);
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  // Google Drive Auth Lifecycle
  useEffect(() => {
    const unsub = initAuth(
      (user, accessToken) => {
        setDriveUser(user);
        setDriveToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setDriveUser(null);
        setDriveToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
    );
    return unsub;
  }, []);

  const refreshDrive = useCallback(
    async (tokenOverride?: string, query?: string) => {
      const tok = tokenOverride || driveToken;
      if (!tok) return;
      setIsLoadingDrive(true);
      setDriveError(null);
      try {
        const files = await listDriveFiles(tok, query);
        setDriveFiles(files);
      } catch (err) {
        if (err instanceof Error && err.message === 'DRIVE_UNAUTHORIZED') {
          setNeedsAuth(true);
          setDriveToken(null);
          setAuthNotice('Your Google Drive session expired. Please sign in again.');
        } else {
          setDriveError(err instanceof Error ? err.message : 'Failed to list Drive files.');
        }
      } finally {
        setIsLoadingDrive(false);
      }
    },
    [driveToken],
  );

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const res = await googleSignIn();
      setDriveUser(res.user);
      setDriveToken(res.accessToken);
      setNeedsAuth(false);
      await refreshDrive(res.accessToken);
    } catch (err) {
      console.error('Google sign-in error:', err);
      setAuthNotice('Sign-in was cancelled or blocked. Allow pop-ups and try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setDriveUser(null);
    setDriveToken(null);
    setDriveFiles([]);
    setNeedsAuth(true);
  };

  const handleImportDriveFile = async (file: DriveFileItem) => {
    if (!driveToken) return;
    setIsLoadingDrive(true);
    setDriveError(null);
    try {
      const data = await downloadDriveFileTextOrBase64(driveToken, file);
      if (data.text) {
        setPrompt(data.text.slice(0, 2500));
        setActiveTab('director');
      } else if (data.base64) {
        setActiveTab('lab');
        setIsAnalyzingDoc(true);
        const res = await fetch('/api/analyze-doc', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...buildByokHeaders(byokConfig),
          },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: data.mimeType,
            base64Data: data.base64,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to analyze Drive file.');
        setDocAnalysis(json.analysis);
        setIsAnalyzingDoc(false);
      }
    } catch (err) {
      setIsAnalyzingDoc(false);
      setDriveError(err instanceof Error ? err.message : 'Failed to import file from Drive.');
    } finally {
      setIsLoadingDrive(false);
    }
  };

  const handleConfirmSaveToDrive = async () => {
    if (!driveToken || !pendingDriveSave) return;
    setIsUploadingDrive(true);
    setDriveError(null);
    try {
      const safeBase =
        exportFilename.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') ||
        blueprint.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) ||
        'microdrama';
      if (pendingDriveSave === 'blueprint') {
        const jsonBlob = new Blob([JSON.stringify(blueprint, null, 2)], {
          type: 'application/json',
        });
        await uploadBlobToDrive(driveToken, `${safeBase}-blueprint.json`, jsonBlob);
      } else if (pendingDriveSave === 'video' && lastExportedBlob) {
        await uploadBlobToDrive(driveToken, `${safeBase}.${lastExportExtension}`, lastExportedBlob);
      }
      setPendingDriveSave(null);
      await refreshDrive(driveToken);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Failed to upload to Google Drive.');
      setPendingDriveSave(null);
    } finally {
      setIsUploadingDrive(false);
    }
  };

  // Helper to update a specific pipeline stage
  const patchStage = useCallback(
    (stageNum: 1 | 2 | 3 | 4 | 5, patch: Partial<PipelineStageState>, appendLog?: string) => {
      setStages((prev) =>
        prev.map((s) => {
          if (s.stage !== stageNum) return s;
          return {
            ...s,
            ...patch,
            logs: appendLog ? [...s.logs, appendLog] : patch.logs ?? s.logs,
          };
        }),
      );
    },
    [],
  );

  // Synthesize deterministic 1-to-1 cast-locked voice clips via /api/tts/resolve-cast + /api/tts
  const synthesizeBlueprintVoices = useCallback(
    async (targetBlueprint: MicroDramaBlueprint): Promise<MicroDramaBlueprint> => {
      const audio = audioEngineRef.current;
      if (!audio) return targetBlueprint;

      audio.clearBuffers();
      const byokHeaders = buildByokHeaders(byokConfig);

      // Step 2A: Lock a unique, non-colliding voice per character across the entire episode
      const resolveRes = await fetch('/api/tts/resolve-cast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...byokHeaders,
        },
        body: JSON.stringify({ characters: targetBlueprint.characters }),
      });
      const resolveData = await resolveRes.json();
      if (!resolveRes.ok || !resolveData.castVoices) {
        throw new Error(resolveData.error || `Cast voice lock failed (HTTP ${resolveRes.status})`);
      }

      const castVoices = resolveData.castVoices as Record<string, LockedCharacterVoice>;
      const lockedCharacters = targetBlueprint.characters.map((c) => ({
        ...c,
        lockedVoice: castVoices[c.id] ?? c.lockedVoice,
      }));
      const lockedBlueprint: MicroDramaBlueprint = {
        ...targetBlueprint,
        characters: lockedCharacters,
      };
      blueprintRef.current = lockedBlueprint;
      setBlueprint(lockedBlueprint);

      patchStage(
        2,
        { status: 'running' },
        `Locked cast voices (${resolveData.provider}): ${lockedCharacters
          .map((c) => `${c.name} -> ${c.lockedVoice?.voiceLabel || c.voiceName}`)
          .join(', ')}`,
      );

      const charMap = new Map(lockedCharacters.map((c) => [c.id, c]));
      const durations: number[] = [];
      const fallbackFlags: boolean[] = [];

      for (let i = 0; i < lockedBlueprint.beats.length; i++) {
        const beat = lockedBlueprint.beats[i];
        const speaker = charMap.get(beat.speakerId) ?? lockedCharacters[0];
        const locked = speaker.lockedVoice;

        patchStage(2, {
          status: 'running',
          progressText: `Synthesizing beat ${i + 1}/${lockedBlueprint.beats.length} (${speaker.name})`,
        });

        try {
          const ttsRes = await fetch('/api/tts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...byokHeaders,
            },
            body: JSON.stringify({
              transcript: beat.transcript,
              speaker: speaker.name,
              style: beat.deliveryStyle,
              voiceName: speaker.voiceName,
              lockedProvider: locked?.provider,
              lockedVoiceId: locked?.voiceId,
            }),
          });
          const ttsData = await ttsRes.json();
          if (!ttsRes.ok || !ttsData.audioBase64) {
            throw new Error(ttsData.error || `TTS HTTP ${ttsRes.status}`);
          }

          const decoded = await audio.decodeBeatAudio(
            beat.beatIndex,
            ttsData.audioBase64,
            beat.transcript,
            ttsData.mimeType,
          );
          durations.push(decoded.duration);
          fallbackFlags.push(decoded.isFallback);
          patchStage(
            2,
            {},
            `Beat ${i + 1} (${speaker.name} · ${locked?.voiceLabel || speaker.voiceName}): ${decoded.duration.toFixed(2)}s`,
          );
        } catch (beatErr) {
          const warnMsg = beatErr instanceof Error ? beatErr.message : 'TTS request error';
          if (/\b400\b|\b401\b|\b403\b|key is missing|invalid_api_key/i.test(warnMsg)) {
            throw new Error(warnMsg);
          }
          console.warn(`[Stage 2 Warning] Beat ${i + 1} failed: ${warnMsg}`);
          const fallback = await audio.createSilentFallback(beat.beatIndex, beat.transcript);
          durations.push(fallback.duration);
          fallbackFlags.push(true);
          patchStage(
            2,
            {},
            `Beat ${i + 1} warning (${warnMsg}) -> silent buffer ${fallback.duration.toFixed(2)}s`,
          );
        }

        if (i < lockedBlueprint.beats.length - 1) {
          await sleep(120);
        }
      }

      const locked = lockBeatTimings(
        lockedBlueprint.beats,
        durations,
        lockedBlueprint.endingEffect ? FAST_CUT_PAUSE_SECONDS : DRAMATIC_PAUSE_SECONDS,
      );
      const updatedBlueprint: MicroDramaBlueprint = {
        ...lockedBlueprint,
        beats: locked.beats.map((b, idx) => ({
          ...b,
          isFallbackAudio: fallbackFlags[idx],
        })),
      };
      blueprintRef.current = updatedBlueprint;
      setBlueprint(updatedBlueprint);
      patchStage(2, {
        status: 'done',
        progressText: `Locked ${locked.totalDuration.toFixed(1)}s timeline`,
      });
      return updatedBlueprint;
    },
    [byokConfig, patchStage],
  );

  // Playback Controls
  const startPlaybackAt = useCallback(
    async (startAt: number) => {
      const audio = audioEngineRef.current;
      if (audio) {
        await audio.ensureContext();
        if (!audio.hasAllBeatBuffers(blueprintRef.current.beats)) {
          setIsPreparingAudio(true);
          try {
            await synthesizeBlueprintVoices(blueprintRef.current);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Voice synthesis failed.';
            setPipelineError(msg);
            setFailedStage(2);
            patchStage(
              2,
              { status: 'error', progressText: 'Failed', error: msg },
              `Error: ${msg}`,
            );
            return;
          } finally {
            setIsPreparingAudio(false);
          }
        }
        audio.startPlaybackFrom(startAt, blueprintRef.current.beats);
        usingAudioClockRef.current = true;
      } else {
        usingAudioClockRef.current = false;
      }

      if (startAt <= 0.001) {
        stageRef.current?.snapCamera();
      }
      timeRef.current = startAt;
      isPlayingRef.current = true;
      setManualCameraMode(false);
      manualCamRef.current = false;
      setCurrentTime(startAt);
      setIsPlaying(true);
      stageRef.current?.ensureLoopRunning();
    },
    [patchStage, synthesizeBlueprintVoices],
  );

  const pausePlayback = useCallback(() => {
    isPlayingRef.current = false;
    usingAudioClockRef.current = false;
    audioEngineRef.current?.stopAll();
    setIsPlaying(false);
    setCurrentTime(timeRef.current);
    stageRef.current?.ensureLoopRunning();
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isRecording || isGenerating || isPreparingAudio) return;
    if (isPlayingRef.current) {
      pausePlayback();
    } else {
      if (blueprintRef.current.beats.length === 0) return;
      const resumeAt =
        timeRef.current >= totalDurationRef.current - 0.1 ? 0 : timeRef.current;
      void startPlaybackAt(resumeAt);
    }
  }, [isGenerating, isPreparingAudio, isRecording, pausePlayback, startPlaybackAt]);

  const handleRestart = useCallback(() => {
    if (isRecording || isGenerating || isPreparingAudio) return;
    stageRef.current?.snapCamera();
    void startPlaybackAt(0);
  }, [isGenerating, isPreparingAudio, isRecording, startPlaybackAt]);

  const handleSeek = useCallback(
    (timeSeconds: number) => {
      const clamped = Math.max(0, Math.min(totalDurationRef.current, timeSeconds));
      timeRef.current = clamped;
      setCurrentTime(clamped);
      if (isPlayingRef.current) {
        void startPlaybackAt(clamped);
      } else {
        stageRef.current?.ensureLoopRunning();
      }
    },
    [startPlaybackAt],
  );

  const handleToggleBgm = useCallback(() => {
    setBgmEnabled((v) => !v);
  }, []);

  // Studio keyboard shortcuts: Space = Play/Pause, ArrowLeft/ArrowRight = Step Beats
  useEffect(() => {
    const isEditableElement = (el: EventTarget | null): boolean => {
      if (!el || !(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        el.isContentEditable
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (pendingDriveSave !== null) return;
      if (isEditableElement(document.activeElement) || isEditableElement(e.target)) {
        return;
      }
      if (isRecording || isGenerating) return;
      const beats = blueprintRef.current.beats;
      if (beats.length === 0) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (e.repeat || isPreparingAudio) return;
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const { activeBeatIndex: curIdx } = getBeatStateAtTime(beats, timeRef.current);
        const prevIdx = Math.max(0, curIdx - 1);
        handleSeek(beats[prevIdx].startTime);
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const { activeBeatIndex: curIdx } = getBeatStateAtTime(beats, timeRef.current);
        const nextIdx = Math.min(beats.length - 1, curIdx + 1);
        handleSeek(beats[nextIdx].startTime);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    pendingDriveSave,
    isRecording,
    isGenerating,
    isPreparingAudio,
    handleTogglePlay,
    handleSeek,
  ]);

  // 1-Click Preset 3D Preview Loader (zero LLM cost)
  const handleLoadPresetBlueprint = useCallback(
    (presetId: string) => {
      if (isGenerating || isRecording) return;

      pausePlayback();
      audioEngineRef.current?.clearBuffers();

      timeRef.current = 0;
      setCurrentTime(0);
      setManualCameraMode(false);
      manualCamRef.current = false;

      const presetMeta =
        STORY_PRESETS.find((p) => p.id === presetId || p.label === presetId) ??
        STORY_PRESETS[0];
      const rawPreset = createPresetBlueprint(presetId);

      const qaPre = runStage4QaPass(rawPreset, []);
      const stage = stageRef.current;
      let finalBlueprint = qaPre.blueprint;
      let finalFixes = qaPre.fixes;

      if (stage) {
        stage.loadBlueprint(qaPre.blueprint);
        const qaWithMesh = runStage4QaPass(qaPre.blueprint, stage.getOccluderMeshes());
        finalBlueprint = qaWithMesh.blueprint;
        finalFixes = qaWithMesh.fixes;
        stage.snapCamera();
        stage.syncTransformsFromBlueprint(finalBlueprint);
        stage.ensureLoopRunning();
      }

      blueprintRef.current = finalBlueprint;
      setBlueprint(finalBlueprint);
      setQaFixes(finalFixes);
      setSelectedCharacterId(finalBlueprint.characters[0]?.id || '');

      if (presetMeta?.prompt) {
        setPrompt(presetMeta.prompt);
      }
      const slug = slugifyTitle(finalBlueprint.title);
      if (slug) {
        setExportFilename(slug);
      }

      setPipelineError(null);
      setFailedStage(null);
      setEvalError(null);
      setEvaluation(null);

      setStages([
        {
          stage: 1,
          title: "Director's Blueprint",
          subtitle: 'Structured JSON scene & beats',
          status: 'done',
          progressText: `${finalBlueprint.characters.length} chars · ${finalBlueprint.beats.length} beats`,
          logs: [
            `Loaded preset: "${finalBlueprint.title}" (${finalBlueprint.environment.roomType}).`,
            'Loaded preset · press Play to synthesize voices or inspect 3D!',
          ],
        },
        {
          stage: 2,
          title: 'Voice Synthesis & Lock',
          subtitle: 'Locked cast voices + fast-cut pauses',
          status: 'pending',
          progressText: 'Synthesizes on Play or Export',
          logs: ['Press Play or Export to synthesize cast voices.'],
        },
        {
          stage: 3,
          title: '3D Procedural Assembly',
          subtitle: 'Room, props, actors & background extras',
          status: 'done',
          progressText: `${finalBlueprint.environment.props.length} props · ${finalBlueprint.characters.length} rigs`,
          logs: [
            `Assembled ${finalBlueprint.environment.roomType} stage, ${finalBlueprint.characters.length} actors, and background extras.`,
          ],
        },
        {
          stage: 4,
          title: 'Automated QA Pass',
          subtitle: 'Bounds, Box3 spacing & raycast LOS',
          status: 'done',
          progressText: `${finalFixes.length} auto-fixes applied`,
          logs:
            finalFixes.length === 0
              ? ['All floor bounds, Box3 spacing, and camera sightlines passed cleanly.']
              : finalFixes.map((f) => `[${f.category}] ${f.message}`),
        },
        {
          stage: 5,
          title: 'Motion & Export Ready',
          subtitle: 'Audio-locked clock & MP4 export',
          status: 'done',
          progressText: 'Loaded preset · press Play to synthesize voices or inspect 3D!',
          logs: ['Loaded preset · press Play to synthesize voices or inspect 3D!'],
        },
      ]);
    },
    [isGenerating, isRecording, pausePlayback],
  );

  // Sequential 5-Stage Production Pipeline
  const runPipelineFromStage = async (startStage: 1 | 2 | 3 | 4 | 5) => {
    if (isGenerating) return;
    pausePlayback();
    setIsGenerating(true);
    setPipelineError(null);
    setFailedStage(null);

    if (startStage === 1) {
      setStages(createPendingStages());
    }

    const audio = audioEngineRef.current;
    if (audio) {
      // Mandatory user-gesture AudioContext unlock before Stage 2 decoding
      await audio.ensureContext();
    }

    let workingBlueprint = blueprintRef.current;
    let activeStage: 1 | 2 | 3 | 4 | 5 = startStage;

    try {
      // ================= STAGE 1: DIRECTOR'S BLUEPRINT =================
      if (startStage <= 1) {
        activeStage = 1;
        const t0 = performance.now();
        const providerSummary = resolveActiveProviderSummary(byokConfig, serverKeys);
        patchStage(1, {
          status: 'running',
          progressText: `Calling ${providerSummary.scriptLabel}...`,
          logs: [],
        });

        const res = await fetch('/api/blueprint', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...buildByokHeaders(byokConfig),
          },
          body: JSON.stringify({ prompt }),
        });
        const data = await res.json();
        if (!res.ok || !data.blueprint) {
          throw new Error(data.error || `Stage 1 HTTP ${res.status}`);
        }

        workingBlueprint = data.blueprint as MicroDramaBlueprint;
        blueprintRef.current = workingBlueprint;
        setBlueprint(workingBlueprint);
        setSelectedCharacterId(workingBlueprint.characters[0]?.id || '');
        const slug = slugifyTitle(workingBlueprint.title);
        if (slug) {
          setExportFilename(slug);
        }

        patchStage(1, {
          status: 'done',
          durationMs: performance.now() - t0,
          progressText: `${workingBlueprint.characters.length} chars · ${workingBlueprint.beats.length} beats`,
          logs: [
            `Model: ${data.model || providerSummary.scriptLabel}`,
            `Title: "${workingBlueprint.title}" (${workingBlueprint.environment.roomType})`,
            `Cast: ${workingBlueprint.characters.map((c) => `${c.name}[${c.voiceName}]`).join(', ')}`,
            `Planned ${workingBlueprint.beats.length} sequential beats.`,
          ],
        });
      }

      // ================= STAGE 2: VOICE SYNTHESIS & TIMING LOCK =================
      if (startStage <= 2) {
        activeStage = 2;
        const t0 = performance.now();
        patchStage(2, {
          status: 'running',
          progressText: `0/${workingBlueprint.beats.length} clips`,
          logs: ['Locking 1-to-1 character voices & starting sequential synthesis...'],
        });

        workingBlueprint = await synthesizeBlueprintVoices(workingBlueprint);
        patchStage(2, {
          status: 'done',
          durationMs: performance.now() - t0,
        });
      }

      // ================= STAGE 3: PROCEDURAL 3D ASSEMBLY =================
      if (startStage <= 3) {
        activeStage = 3;
        const t0 = performance.now();
        patchStage(3, {
          status: 'running',
          progressText: 'Building room & character rigs...',
          logs: [],
        });

        const stage = stageRef.current;
        if (!stage) {
          throw new Error('Three.js stage container is not initialized.');
        }

        stage.loadBlueprint(workingBlueprint);

        patchStage(3, {
          status: 'done',
          durationMs: performance.now() - t0,
          progressText: `${workingBlueprint.environment.props.length} props · ${workingBlueprint.characters.length} rigs`,
          logs: [
            'Disposed previous scene geometries, materials & textures.',
            `Built ${workingBlueprint.environment.roomType} stage with ${workingBlueprint.environment.props.length} composite props.`,
            `Rigged ${workingBlueprint.characters.length} +Z articulated characters with 512x512 face canvases.`,
          ],
        });
      }

      // ================= STAGE 4: AUTOMATED QUALITY CHECKS =================
      if (startStage <= 4) {
        activeStage = 4;
        const t0 = performance.now();
        patchStage(4, {
          status: 'running',
          progressText: 'Running bounds, Box3 & raycast LOS...',
          logs: [],
        });

        const stage = stageRef.current;
        const occluders = stage ? stage.getOccluderMeshes() : [];
        const qa = runStage4QaPass(workingBlueprint, occluders);
        workingBlueprint = qa.blueprint;
        blueprintRef.current = workingBlueprint;
        setBlueprint(workingBlueprint);
        setQaFixes(qa.fixes);
        stage?.syncTransformsFromBlueprint(workingBlueprint);

        patchStage(4, {
          status: 'done',
          durationMs: performance.now() - t0,
          progressText: `${qa.fixes.length} auto-fixes applied`,
          logs:
            qa.fixes.length === 0
              ? ['All floor bounds, Box3 spacing, and camera sightlines passed cleanly.']
              : qa.fixes.map((f) => `[${f.category}] ${f.message}`),
        });
      }

      // ================= STAGE 5: MOTION & EXPORT READY =================
      activeStage = 5;
      const t0 = performance.now();
      timeRef.current = 0;
      setCurrentTime(0);
      setManualCameraMode(false);
      manualCamRef.current = false;
      stageRef.current?.ensureLoopRunning();

      patchStage(5, {
        status: 'done',
        durationMs: performance.now() - t0,
        progressText: 'Ready at 0.0s',
        logs: [
          'AudioContext clock & AnalyserNode lip-sync bus armed.',
          'Cubic ease-in-out camera keyframes locked.',
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pipeline stage failed.';
      setPipelineError(msg);
      setFailedStage(activeStage);
      patchStage(activeStage, {
        status: 'error',
        progressText: 'Failed',
        error: msg,
      }, `Error: ${msg}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const triggerVideoDownload = useCallback(
    (blob: Blob, ext: 'mp4' | 'webm') => {
      const filename = buildExportFileName(exportFilename, ext);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    },
    [exportFilename],
  );

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  // Export deterministic, zero-lag .mp4 (30fps WebCodecs + mp4-muxer + offline mixed audio + baked captions)
  const handleExportVideo = async () => {
    const stage = stageRef.current;
    const audio = audioEngineRef.current;
    if (!stage || !audio || blueprint.beats.length === 0 || isRecording) return;

    const controller = new AbortController();
    exportAbortRef.current = controller;

    setPipelineError(null);
    setIsRecording(true);
    setExportProgress({ percent: 1, label: 'Preparing voices...' });
    pausePlayback();

    try {
      await audio.ensureContext();
      let activeBlueprint = blueprintRef.current;
      if (!audio.hasAllBeatBuffers(activeBlueprint.beats)) {
        setIsPreparingAudio(true);
        try {
          activeBlueprint = await synthesizeBlueprintVoices(activeBlueprint);
        } finally {
          setIsPreparingAudio(false);
        }
      }

      if (controller.signal.aborted) return;

      const lastBeat = activeBlueprint.beats[activeBlueprint.beats.length - 1];
      const exportDuration = lastBeat ? Number((lastBeat.endTime + 0.25).toFixed(3)) : 1;

      const result = await exportMicroDramaVideo({
        stage,
        audio,
        beats: activeBlueprint.beats,
        totalDuration: exportDuration,
        aspectRatio,
        resolutionPreset,
        bgmEnabled,
        hookBanner: activeBlueprint.hookBanner,
        endingEffect: activeBlueprint.endingEffect,
        characters: activeBlueprint.characters,
        onProgress: setExportProgress,
        signal: controller.signal,
      });

      setLastExportExtension(result.extension);
      setLastExportedBlob(result.blob);
      triggerVideoDownload(result.blob, result.extension);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'MP4 export failed.';
        setPipelineError(msg);
      }
    } finally {
      exportAbortRef.current = null;
      setIsRecording(false);
      setExportProgress(null);
      stage.ensureLoopRunning();
    }
  };

  // Inspector Handlers
  const handleUpdateCharacterTransform = (
    charId: string,
    patch: { x?: number; y?: number; z?: number; rotationY?: number },
  ) => {
    setBlueprint((prev) => {
      const next: MicroDramaBlueprint = {
        ...prev,
        characters: prev.characters.map((c) => {
          if (c.id !== charId) return c;
          return {
            ...c,
            position: {
              x: patch.x !== undefined ? patch.x : c.position.x,
              y: patch.y !== undefined ? patch.y : c.position.y,
              z: patch.z !== undefined ? patch.z : c.position.z,
            },
            rotationY: patch.rotationY !== undefined ? patch.rotationY : c.rotationY,
          };
        }),
      };
      blueprintRef.current = next;
      stageRef.current?.syncTransformsFromBlueprint(next);
      return next;
    });
  };

  const handleUpdateBeatCameraOffset = (
    beatIndex: number,
    which: 'startOffset' | 'endOffset',
    axis: 'x' | 'y' | 'z',
    value: number,
  ) => {
    setBlueprint((prev) => {
      const next: MicroDramaBlueprint = {
        ...prev,
        beats: prev.beats.map((b, i) => {
          if (i !== beatIndex) return b;
          return {
            ...b,
            camera: {
              ...b.camera,
              [which]: {
                ...b.camera[which],
                [axis]: Number.isFinite(value) ? value : 0,
              },
            },
          };
        }),
      };
      blueprintRef.current = next;
      stageRef.current?.requestRender();
      return next;
    });
  };

  const handleUpdateBeatPerformance = useCallback(
    (
      beatIndex: number,
      patch: {
        transcript?: string;
        expression?: ExpressionType;
        pose?: PoseType;
        sfxCue?: SfxCueType | '';
        dutchTiltDeg?: number;
        narratorTag?: boolean;
      },
    ) => {
      const prev = blueprintRef.current;
      const next: MicroDramaBlueprint = {
        ...prev,
        beats: prev.beats.map((b, i) => {
          if (i !== beatIndex) return b;
          const nextBeat = { ...b };
          if (patch.transcript !== undefined) {
            nextBeat.transcript = patch.transcript;
          }
          if (patch.expression !== undefined) {
            nextBeat.expression = patch.expression;
          }
          if (patch.pose !== undefined) {
            nextBeat.pose = patch.pose;
          }
          if ('sfxCue' in patch) {
            if (patch.sfxCue) {
              nextBeat.sfxCue = patch.sfxCue;
            } else {
              delete nextBeat.sfxCue;
            }
          }
          if ('dutchTiltDeg' in patch) {
            if (
              typeof patch.dutchTiltDeg === 'number' &&
              Number.isFinite(patch.dutchTiltDeg)
            ) {
              nextBeat.dutchTiltDeg = Number(
                Math.max(-12, Math.min(12, patch.dutchTiltDeg)).toFixed(1),
              );
            } else {
              delete nextBeat.dutchTiltDeg;
            }
          }
          if ('narratorTag' in patch) {
            if (patch.narratorTag) {
              nextBeat.narratorTag = true;
            } else {
              delete nextBeat.narratorTag;
            }
          }
          return nextBeat;
        }),
      };
      blueprintRef.current = next;
      setBlueprint(next);
      stageRef.current?.syncTransformsFromBlueprint(next);
    },
    [],
  );

  const handleUpdateEndingEffect = useCallback(
    (patch: Partial<EndingEffectSpec>) => {
      const prev = blueprintRef.current;
      let next: MicroDramaBlueprint;
      if (!patch || ('type' in patch && patch.type === undefined)) {
        const { endingEffect: _removed, ...rest } = prev;
        next = rest;
      } else {
        const maxBeatIdx = Math.max(0, prev.beats.length - 1);
        const base: EndingEffectSpec = prev.endingEffect ?? {
          type: 'grayscale_shock_collage',
          triggerBeatIndex: maxBeatIdx,
          contrast: 1.38,
          vignette: 0.65,
          shakePx: 14,
          reactionCards: [],
        };
        const rawTrigger = patch.triggerBeatIndex ?? base.triggerBeatIndex;
        const clampedTrigger = Number.isFinite(rawTrigger)
          ? Math.max(0, Math.min(maxBeatIdx, Math.round(rawTrigger)))
          : maxBeatIdx;
        next = {
          ...prev,
          endingEffect: {
            ...base,
            ...patch,
            type: 'grayscale_shock_collage',
            triggerBeatIndex: clampedTrigger,
            reactionCards: patch.reactionCards ?? base.reactionCards,
          },
        };
      }
      blueprintRef.current = next;
      setBlueprint(next);
      stageRef.current?.syncTransformsFromBlueprint(next);
    },
    [],
  );

  const handleRunManualQa = () => {
    const occluders = stageRef.current?.getOccluderMeshes() ?? [];
    const qa = runStage4QaPass(blueprintRef.current, occluders);
    blueprintRef.current = qa.blueprint;
    setBlueprint(qa.blueprint);
    setQaFixes(qa.fixes);
    stageRef.current?.syncTransformsFromBlueprint(qa.blueprint);
  };

  // Story Lab Handlers
  const handlePolishPrompt = async () => {
    if (!prompt.trim() || isPolishing) return;
    setIsPolishing(true);
    setPipelineError(null);
    try {
      const res = await fetch('/api/polish-prompt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildByokHeaders(byokConfig),
        },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to polish prompt.');
      if (data.prompt) setPrompt(data.prompt);
    } catch (err) {
      setPipelineError(err instanceof Error ? err.message : 'Failed to polish prompt.');
    } finally {
      setIsPolishing(false);
    }
  };

  const handleEvaluateScript = async () => {
    setIsEvaluating(true);
    setEvalError(null);
    try {
      const res = await fetch('/api/decisions/evaluate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildByokHeaders(byokConfig),
        },
        body: JSON.stringify({ blueprint: blueprintRef.current }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Decision scoring failed.');
      setEvaluation(data.evaluation);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Decision scoring failed.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleUploadDocFile = async (file: File) => {
    setIsAnalyzingDoc(true);
    setDocError(null);
    try {
      const isText =
        file.type.startsWith('text/') ||
        file.name.endsWith('.txt') ||
        file.name.endsWith('.md');

      let bodyPayload: Record<string, string>;
      if (isText) {
        const textContent = await file.text();
        bodyPayload = {
          fileName: file.name,
          mimeType: 'text/plain',
          textContent,
        };
      } else {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const ext = file.name.split('.').pop()?.toLowerCase();
        const inferredMime =
          file.type ||
          (ext === 'pdf'
            ? 'application/pdf'
            : ext === 'docx'
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : ext === 'xlsx'
                ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                : ext === 'pptx'
                  ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                  : 'application/pdf');

        bodyPayload = {
          fileName: file.name,
          mimeType: inferredMime,
          base64Data: btoa(binary),
        };
      }

      const res = await fetch('/api/analyze-doc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildByokHeaders(byokConfig),
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document analysis failed.');
      setDocAnalysis(data.analysis);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setIsAnalyzingDoc(false);
    }
  };

  const handleSendChat = async (text: string) => {
    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text };
    const nextHistory = [...chatHistory, userTurn];
    setChatHistory(nextHistory);
    setIsChatting(true);
    setChatError(null);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildByokHeaders(byokConfig),
        },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          highThinking,
          currentPrompt: prompt,
          currentTitle: blueprint.title,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat request failed.');

      const botTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        thoughtSummary: data.thoughtSummary,
      };
      setChatHistory((prev) => [...prev, botTurn]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Chat failed.');
    } finally {
      setIsChatting(false);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden lg:h-screen lg:overflow-hidden bg-zinc-950 text-zinc-100 flex flex-col lg:flex-row">
      {/* Mobile & Tablet Studio Brand Header (rendered above viewport) */}
      <header className="lg:hidden px-4 py-3 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between gap-4 shrink-0">
        <span className="font-display text-base sm:text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
          MicroDrama 3D Studio
        </span>
        <span className="text-xs text-zinc-500 whitespace-nowrap shrink-0">
          5-Stage Engine
        </span>
      </header>

      {/* Left Sidebar (Desktop) / Scrollable Console Panel below Viewport (Mobile & Tablet) */}
      <DirectorSidebar
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'drive' && driveToken && driveFiles.length === 0) {
            void refreshDrive();
          }
        }}
        prompt={prompt}
        onChangePrompt={setPrompt}
        isGenerating={isGenerating}
        isRecording={isRecording}
        pipelineError={pipelineError}
        failedStage={failedStage}
        stages={stages}
        onGenerate={() => void runPipelineFromStage(1)}
        onRetryFailedStage={() => {
          if (failedStage) {
            void runPipelineFromStage(failedStage as 1 | 2 | 3 | 4 | 5);
          }
        }}
        onPolishPrompt={handlePolishPrompt}
        isPolishing={isPolishing}
        exportFilename={exportFilename}
        onChangeExportFilename={setExportFilename}
        onExportVideo={() => void handleExportVideo()}
        onCancelExport={handleCancelExport}
        exportProgress={exportProgress}
        onRedownloadExport={() => {
          if (lastExportedBlob) {
            triggerVideoDownload(lastExportedBlob, lastExportExtension);
          }
        }}
        lastExportedBlob={lastExportedBlob}
        lastExportExtension={lastExportExtension}
        onLoadPresetBlueprint={handleLoadPresetBlueprint}
        skillsStatus={skillsStatus}
        resolutionPreset={resolutionPreset}
        onChangeResolutionPreset={setResolutionPreset}
        bgmEnabled={bgmEnabled}
        onToggleBgm={handleToggleBgm}
        blueprint={blueprint}
        selectedCharacterId={selectedCharacterId}
        onSelectCharacter={setSelectedCharacterId}
        onUpdateCharacterTransform={handleUpdateCharacterTransform}
        activeBeatIndex={activeBeatIndex}
        onSelectBeatIndex={(idx) => {
          const b = blueprint.beats[idx];
          if (b) handleSeek(b.startTime);
        }}
        onUpdateBeatCameraOffset={handleUpdateBeatCameraOffset}
        onUpdateBeatPerformance={handleUpdateBeatPerformance}
        onUpdateEndingEffect={handleUpdateEndingEffect}
        qaFixes={qaFixes}
        onRunQaPass={handleRunManualQa}
        evaluation={evaluation}
        isEvaluating={isEvaluating}
        evalError={evalError}
        onEvaluateScript={() => void handleEvaluateScript()}
        docAnalysis={docAnalysis}
        isAnalyzingDoc={isAnalyzingDoc}
        docError={docError}
        onUploadDocFile={(f) => void handleUploadDocFile(f)}
        chatHistory={chatHistory}
        isChatting={isChatting}
        chatError={chatError}
        highThinking={highThinking}
        onToggleHighThinking={() => setHighThinking((v) => !v)}
        onSendChatMessage={(t) => void handleSendChat(t)}
        isCheckingAuth={isCheckingAuth}
        needsAuth={needsAuth}
        authNotice={authNotice}
        isLoggingIn={isLoggingIn}
        driveUser={driveUser}
        driveFiles={driveFiles}
        isLoadingDrive={isLoadingDrive}
        driveError={driveError}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onGoogleLogout={() => void handleGoogleLogout()}
        onRefreshDrive={(q) => void refreshDrive(undefined, q)}
        onImportDriveFile={(f) => void handleImportDriveFile(f)}
        onRequestSaveToDrive={(kind) => setPendingDriveSave(kind)}
        byokConfig={byokConfig}
        serverKeys={serverKeys}
        isVerifyingKeys={isVerifyingKeys}
        verifyResult={verifyResult}
        onChangeByokConfig={handleChangeByokConfig}
        onVerifyKeys={() => void handleVerifyKeys()}
        onClearKeys={handleClearKeys}
      />

      {/* Main Area: 9:16 / 16:9 3D Viewport + Bottom Scrubber Timeline */}
      <main className="order-1 lg:order-2 flex-none lg:flex-1 min-w-0 lg:min-h-0 flex flex-col bg-zinc-950">
        <ViewportStage
          canvasMountRef={canvasMountRef}
          aspectRatio={aspectRatio}
          onToggleAspectRatio={setAspectRatio}
          title={blueprint.title}
          activeBeat={activeBeat}
          currentTime={currentTime}
          isInPause={isInPause}
          isPlaying={isPlaying}
          isRecording={isRecording}
          exportProgress={exportProgress}
          manualCameraMode={manualCameraMode}
          onToggleManualCamera={() => setManualCameraMode((v) => !v)}
          blueprint={blueprint}
          endingEffect={blueprint.endingEffect ?? null}
          characters={blueprint.characters}
          bgmEnabled={bgmEnabled}
          onToggleBgm={handleToggleBgm}
        />

        <TimelineScrubber
          beats={blueprint.beats}
          characters={blueprint.characters}
          currentTime={currentTime}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          isPreparingAudio={isPreparingAudio}
          isRecording={isRecording}
          activeBeatIndex={activeBeatIndex}
          endingTriggerBeatIndex={blueprint.endingEffect?.triggerBeatIndex ?? null}
          onTogglePlay={handleTogglePlay}
          onRestart={handleRestart}
          onSeek={handleSeek}
        />
      </main>

      {/* Explicit Confirmation Dialog for Google Drive Write/Upload Operations */}
      {pendingDriveSave && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-zinc-900 border border-zinc-800 p-5 space-y-4 shadow-2xl">
            <h2 id="drive-confirm-title" className="font-display text-base font-bold text-zinc-100">
              Confirm Google Drive Upload
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {pendingDriveSave === 'video'
                ? `Save the exported video for "${blueprint.title}" (.${lastExportExtension}) to your Google Drive?`
                : `Save the 3D blueprint JSON for "${blueprint.title}" to your Google Drive?`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isUploadingDrive}
                onClick={() => setPendingDriveSave(null)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUploadingDrive}
                onClick={() => void handleConfirmSaveToDrive()}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950"
              >
                {isUploadingDrive ? 'Uploading...' : 'Confirm Upload'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
