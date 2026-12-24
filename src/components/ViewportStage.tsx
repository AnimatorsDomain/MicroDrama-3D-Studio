import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  Eye,
  Maximize2,
  Minimize2,
  Music,
  Scan,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  BeatSpec,
  CharacterSpec,
  EndingEffectSpec,
  MicroDramaBlueprint,
} from '../types/drama';
import { getActiveCaptionChunkState } from '../engine/captionChunks';
import { buildSfxTimeline, LiveSfxPlayer } from '../services/sfxSynth';
import {
  CAPTION_COLORS,
  captionPopScale,
  computeEndingFrameMetrics,
  elasticPopScale,
  getReactionCardAnchor,
  getStageForMount,
  resolveEndingTriggerTime,
  STAGE_BLUEPRINT_EVENT,
} from '../three/MicroDramaStage';

interface ViewportStageProps {
  canvasMountRef: RefObject<HTMLDivElement | null>;
  aspectRatio: '9:16' | '16:9';
  onToggleAspectRatio: (mode: '9:16' | '16:9') => void;
  title: string;
  activeBeat: BeatSpec | null;
  currentTime: number;
  isInPause: boolean;
  isPlaying: boolean;
  isRecording: boolean;
  exportProgress?: { percent: number; label: string } | null;
  manualCameraMode: boolean;
  onToggleManualCamera: () => void;
  blueprint?: MicroDramaBlueprint | null;
  endingEffect?: EndingEffectSpec | null;
  characters?: CharacterSpec[];
  bgmEnabled?: boolean;
  onToggleBgm?: () => void;
}

const HOOK_BANNER_DURATION_SEC = 2.2;

const SPEEDLINE_RAYS = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const halfAngle = i % 3 === 0 ? 0.055 : i % 2 === 0 ? 0.032 : 0.02;
  const rStart = i % 2 === 0 ? 24 : 30;
  const rEnd = 78;
  const pt = (r: number, a: number) =>
    `${(50 + Math.cos(a) * r).toFixed(2)},${(50 + Math.sin(a) * r).toFixed(2)}`;
  return {
    points: `${pt(rStart, angle - halfAngle * 0.22)} ${pt(rEnd, angle - halfAngle)} ${pt(rEnd, angle + halfAngle)} ${pt(rStart, angle + halfAngle * 0.22)}`,
    fill: i % 2 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.28)',
  };
});

export function ViewportStage({
  canvasMountRef,
  aspectRatio,
  onToggleAspectRatio,
  title,
  activeBeat,
  currentTime,
  isInPause,
  isPlaying,
  isRecording,
  exportProgress,
  manualCameraMode,
  onToggleManualCamera,
  blueprint: blueprintProp,
  endingEffect: endingEffectProp,
  characters: charactersProp,
  bgmEnabled: bgmEnabledProp,
  onToggleBgm,
}: ViewportStageProps) {
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const sfxPlayerRef = useRef<LiveSfxPlayer | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [localBgmEnabled, setLocalBgmEnabled] = useState(true);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [stageBlueprint, setStageBlueprint] = useState<MicroDramaBlueprint | null>(null);
  const [blueprintRev, setBlueprintRev] = useState(0);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number }>({
    width: 360,
    height: 640,
  });
  const [cutoutUrls, setCutoutUrls] = useState<Record<string, string>>({});
  const cutoutCacheRef = useRef<Map<string, string>>(new Map());
  const lastRevRef = useRef(-1);

  const isBgmControlled = bgmEnabledProp !== undefined && onToggleBgm !== undefined;
  const resolvedBgmEnabled = isBgmControlled ? Boolean(bgmEnabledProp) : localBgmEnabled;

  const handleToggleBgm = () => {
    if (isBgmControlled) {
      onToggleBgm();
    } else {
      setLocalBgmEnabled((enabled) => !enabled);
    }
  };

  const captionState = getActiveCaptionChunkState(activeBeat, currentTime, isInPause);

  // Lazy-create LiveSfxPlayer and cleanly dispose on unmount
  useEffect(() => {
    const player = new LiveSfxPlayer();
    sfxPlayerRef.current = player;
    return () => {
      player.dispose();
      sfxPlayerRef.current = null;
    };
  }, []);

  // Track active blueprint automatically from MicroDramaStage even when App.tsx passes no extra props
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const syncFromStage = (detail?: MicroDramaBlueprint | null) => {
      const stage = getStageForMount(mountEl);
      const nextBp = detail ?? stage?.getBlueprint() ?? null;
      if (nextBp) {
        setStageBlueprint(nextBp);
        setBlueprintRev((r) => r + 1);
      }
    };

    const handler = (ev: Event) => {
      const customEv = ev as CustomEvent<MicroDramaBlueprint | null>;
      syncFromStage(customEv.detail ?? null);
    };

    mountEl.addEventListener(STAGE_BLUEPRINT_EVENT, handler);
    syncFromStage();
    return () => {
      mountEl.removeEventListener(STAGE_BLUEPRINT_EVENT, handler);
    };
  }, [canvasMountRef, title]);

  // Track frame pixel size so polaroid cards & hook banner match export sizing across 9:16 and 16:9
  useEffect(() => {
    const el = stageFrameRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      setFrameSize({
        width: Math.max(120, el.clientWidth),
        height: Math.max(120, el.clientHeight),
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspectRatio]);

  const resolvedBlueprint = blueprintProp ?? stageBlueprint;
  const resolvedEnding = endingEffectProp ?? resolvedBlueprint?.endingEffect ?? null;
  const resolvedCharacters = useMemo(
    () => charactersProp ?? resolvedBlueprint?.characters ?? [],
    [charactersProp, resolvedBlueprint],
  );
  const resolvedBeats = useMemo(
    () => resolvedBlueprint?.beats ?? (activeBeat ? [activeBeat] : []),
    [resolvedBlueprint, activeBeat],
  );

  const sfxEvents = useMemo(
    () => buildSfxTimeline(resolvedBeats, resolvedEnding),
    [resolvedBeats, resolvedEnding],
  );

  const endingTriggerTime = useMemo(
    () => resolveEndingTriggerTime(resolvedBeats, resolvedEnding),
    [resolvedBeats, resolvedEnding],
  );

  // Sync procedural comedy SFX & sneaky BGM to live preview playback clock (muted during offline MP4 export)
  useEffect(() => {
    const player = sfxPlayerRef.current;
    if (!player) return;
    player.setMuted(sfxMuted || isRecording);
    player.setBgmEnabled(resolvedBgmEnabled && !isRecording);
    player.syncTimeline(
      currentTime,
      isPlaying && !isRecording,
      sfxEvents,
      endingTriggerTime,
    );
  }, [
    sfxMuted,
    resolvedBgmEnabled,
    isRecording,
    isPlaying,
    currentTime,
    sfxEvents,
    endingTriggerTime,
  ]);

  const endingActive =
    !isRecording &&
    resolvedEnding !== null &&
    endingTriggerTime !== null &&
    currentTime >= endingTriggerTime;

  const endingMetrics = useMemo(() => {
    if (!endingActive || !resolvedEnding || endingTriggerTime === null) return null;
    return computeEndingFrameMetrics(
      resolvedEnding,
      Math.max(0, currentTime - endingTriggerTime),
      frameSize.width,
    );
  }, [endingActive, resolvedEnding, endingTriggerTime, currentTime, frameSize.width]);

  // Capture & cache polaroid headshot data URLs outside render when entering endingEffect
  useEffect(() => {
    if (!endingActive || !resolvedEnding) return;
    const stage = getStageForMount(canvasMountRef.current);
    if (!stage) return;

    if (lastRevRef.current !== blueprintRev) {
      cutoutCacheRef.current.clear();
      lastRevRef.current = blueprintRev;
    }

    let changed = false;
    const nextUrls: Record<string, string> = {};
    for (const card of resolvedEnding.reactionCards) {
      const key = `${card.characterId}::${card.expression}`;
      let url = cutoutCacheRef.current.get(key);
      if (!url) {
        const canvas = stage.captureCharacterCutout(card.characterId, card.expression, 320);
        if (canvas) {
          url = canvas.toDataURL('image/png');
          cutoutCacheRef.current.set(key, url);
          changed = true;
        }
      }
      if (url) {
        nextUrls[key] = url;
      }
    }
    if (changed || Object.keys(nextUrls).length > 0) {
      setCutoutUrls((prev) => {
        const sameKeys =
          Object.keys(nextUrls).length === Object.keys(prev).length &&
          Object.entries(nextUrls).every(([k, v]) => prev[k] === v);
        return sameKeys ? prev : nextUrls;
      });
    }
  }, [endingActive, resolvedEnding, blueprintRev, canvasMountRef]);

  const isPortrait = frameSize.height >= frameSize.width;
  const applyTransformFx = Boolean(endingMetrics && (!manualCameraMode || isPlaying));
  const speakerChar = activeBeat
    ? resolvedCharacters.find((c) => c.id === activeBeat.speakerId)
    : undefined;
  const speakerBadgeLabel = activeBeat
    ? (activeBeat.narratorTag
        ? 'NARRATOR'
        : speakerChar?.name ?? activeBeat.speakerId.replace(/^char_/, '').replace(/_/g, ' ')
      ).toUpperCase()
    : '';
  const captionScale = captionState ? captionPopScale(captionState.chunkAgeSec) : 1;

  // Top Hook Banner pill (0.0s .. 2.2s, matching mp4Exporter.ts drawHookBanner 1:1)
  const hookBannerText = resolvedBlueprint?.hookBanner?.trim().toUpperCase().slice(0, 40) ?? '';
  const showHookBanner =
    !isRecording &&
    !endingActive &&
    hookBannerText.length > 0 &&
    currentTime >= 0 &&
    currentTime < HOOK_BANNER_DURATION_SEC;
  const hookFadeOut =
    currentTime > 1.8 ? Math.max(0, 1 - (currentTime - 1.8) / 0.4) : 1;
  const hookPopScale =
    currentTime < 0.16
      ? 0.86 + 0.14 * Math.sin((currentTime / 0.16) * (Math.PI / 2))
      : 1;
  const baseHookFontSize = Math.max(
    11,
    Math.round(Math.min(frameSize.width, frameSize.height) * 0.041),
  );
  const hookFontSize =
    hookBannerText.length > 26
      ? Math.max(10, Math.round(baseHookFontSize * (26 / hookBannerText.length)))
      : baseHookFontSize;
  const hookPillHeight = hookFontSize * 1.85;

  return (
    <div className="flex-none lg:flex-1 lg:min-h-0 flex flex-col bg-zinc-950 relative overflow-hidden">
      {/* Studio Viewport Top Bar */}
      <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-5 py-2.5 sm:py-3 border-b border-zinc-800/80 bg-zinc-950 shrink-0">
        <div className="min-w-0 flex items-center gap-2">
          <span className="font-display text-sm font-semibold text-zinc-100 truncate">
            {title}
          </span>
          <span className="hidden lg:inline text-zinc-600" aria-hidden="true">/</span>
          <span className="hidden lg:inline text-xs text-zinc-400 whitespace-nowrap shrink-0">
            {activeBeat ? `Beat ${activeBeat.beatIndex + 1} · ${activeBeat.camera.shotType.replace(/_/g, ' ')}` : 'Ready'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="sfx-mute-toggle"
            onClick={() => setSfxMuted((m) => !m)}
            aria-label={sfxMuted ? 'Unmute comedy SFX preview' : 'Mute comedy SFX preview'}
            aria-pressed={sfxMuted}
            title={sfxMuted ? 'Unmute SFX' : 'Mute SFX'}
            className={`px-2 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
              sfxMuted
                ? 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-300'
                : 'bg-zinc-900 text-amber-400 border-zinc-800 hover:bg-zinc-800'
            }`}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{sfxMuted ? 'SFX Off' : 'SFX'}</span>
          </button>

          <button
            type="button"
            data-testid="bgm-toggle"
            onClick={handleToggleBgm}
            aria-label={resolvedBgmEnabled ? 'Mute comedy BGM preview' : 'Enable comedy BGM preview'}
            aria-pressed={resolvedBgmEnabled}
            title={resolvedBgmEnabled ? 'Comedy BGM On (cuts at freeze)' : 'Comedy BGM Off'}
            className={`px-2 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
              resolvedBgmEnabled && !sfxMuted
                ? 'bg-zinc-900 text-emerald-400 border-zinc-800 hover:bg-zinc-800'
                : resolvedBgmEnabled
                  ? 'bg-zinc-900 text-emerald-400/60 border-zinc-800 hover:bg-zinc-800'
                  : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-300'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{resolvedBgmEnabled ? 'BGM' : 'BGM Off'}</span>
          </button>

          <button
            type="button"
            data-testid="safezone-toggle"
            onClick={() => setShowSafeZones((v) => !v)}
            aria-label={showSafeZones ? 'Hide 9:16 safe zones' : 'Show 9:16 safe zones'}
            aria-pressed={showSafeZones}
            title="Toggle 9:16 YouTube Shorts Safe Zones HUD"
            className={`px-2 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 ${
              showSafeZones
                ? 'bg-sky-500/20 text-sky-300 border-sky-400/70 hover:bg-sky-500/30'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
            }`}
          >
            <Scan className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">9:16 Safe Zones</span>
          </button>

          <button
            type="button"
            onClick={onToggleManualCamera}
            disabled={isPlaying || isRecording}
            aria-label={manualCameraMode ? 'Switch to beat camera' : 'Enable free orbit camera'}
            className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
              manualCameraMode && !isPlaying
                ? 'bg-amber-500 text-zinc-950 border-amber-400'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800 disabled:opacity-40'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{manualCameraMode && !isPlaying ? 'Orbit Active' : 'Free Orbit'}</span>
          </button>

          <div
            role="group"
            aria-label="Viewport aspect ratio"
            className="flex items-center p-0.5 bg-zinc-900 border border-zinc-800 rounded-md shrink-0"
          >
            <button
              type="button"
              onClick={() => onToggleAspectRatio('9:16')}
              aria-label="9:16 Vertical Mobile Drama"
              className={`px-2 sm:px-2.5 py-1 text-xs font-medium rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                aspectRatio === '9:16'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Minimize2 className="w-3 h-3" />
              <span>9:16</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleAspectRatio('16:9')}
              aria-label="16:9 Widescreen Studio"
              className={`px-2 sm:px-2.5 py-1 text-xs font-medium rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                aspectRatio === '16:9'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>16:9</span>
            </button>
          </div>
        </div>
      </div>

      {/* Centered Aspect-Constrained 3D Stage */}
      <div className="h-[52vh] min-h-[360px] max-h-[540px] md:h-[52vh] md:min-h-[440px] md:max-h-[600px] lg:h-auto lg:min-h-0 lg:max-h-none lg:flex-1 flex items-center justify-center p-3 sm:p-4 bg-zinc-950 overflow-hidden">
        <div
          ref={stageFrameRef}
          data-testid="stage-frame"
          data-aspect={aspectRatio}
          data-ending-active={endingActive ? 'true' : 'false'}
          className={`relative bg-zinc-900 rounded-xl overflow-hidden border border-zinc-800 shadow-2xl transition-all duration-200 ${
            aspectRatio === '9:16'
              ? 'h-full max-h-full aspect-[9/16] max-w-full'
              : 'w-full max-w-[960px] aspect-[16/9] max-h-full'
          }`}
        >
          {/* Isolated WebGL mount node (never re-rendered or unmounted by React HUD updates) */}
          <div
            ref={canvasMountRef}
            data-testid="three-canvas-mount"
            className="w-full h-full will-change-transform"
            style={
              endingMetrics
                ? {
                    filter: `grayscale(1) contrast(${endingMetrics.contrast.toFixed(2)})`,
                    transform: applyTransformFx
                      ? `translate3d(${endingMetrics.shakeX.toFixed(1)}px, ${endingMetrics.shakeY.toFixed(1)}px, 0) scale(${endingMetrics.zoom.toFixed(3)})`
                      : undefined,
                    transformOrigin: 'center center',
                  }
                : undefined
            }
          />

          {/* Top Hook Banner Pill (0.0s .. 2.2s, matching mp4Exporter.ts drawHookBanner) */}
          {showHookBanner && (
            <div
              data-testid="hook-banner"
              className="absolute inset-x-0 z-10 pointer-events-none flex justify-center px-3 select-none"
              style={{
                top: '5.5%',
                opacity: hookFadeOut,
              }}
            >
              <div
                className="max-w-[86%] font-display font-black uppercase tracking-tight text-zinc-950 text-center leading-none truncate shadow-[0_4px_14px_rgba(0,0,0,0.72)]"
                style={{
                  backgroundColor: '#fde047',
                  border: `${Math.max(2.5, Math.round(hookFontSize * 0.16 * 10) / 10)}px solid #09090b`,
                  borderRadius: `${Math.max(8, Math.round(hookPillHeight * 0.34))}px`,
                  fontSize: `${hookFontSize}px`,
                  padding: `${Math.max(4, Math.round(hookFontSize * 0.38))}px ${Math.max(10, Math.round(hookFontSize * 0.85))}px`,
                  transform: `scale(${hookPopScale.toFixed(3)})`,
                }}
              >
                {hookBannerText}
              </div>
            </div>
          )}

          {/* Live grayscale shock collage overlay (speedlines + pulsing vignette + color polaroids + 2-frame flash) */}
          {endingActive && resolvedEnding && endingMetrics && (
            <div
              data-testid="ending-effect-overlay"
              className="absolute inset-0 z-[5] pointer-events-none overflow-hidden"
            >
              {/* Monochrome radial comic speedlines behind polaroids */}
              <svg
                data-testid="ending-speedlines"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full"
                style={{
                  transform: `rotate(${(Math.sin(endingMetrics.elapsedInEnding * 18) * 0.9).toFixed(2)}deg)`,
                }}
              >
                {SPEEDLINE_RAYS.map((ray, i) => (
                  <polygon key={i} points={ray.points} fill={ray.fill} />
                ))}
              </svg>

              {endingMetrics.vignettePulse > 0.005 && (
                <div
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 28%, rgba(0,0,0,${(endingMetrics.vignettePulse * 0.42).toFixed(3)}) 62%, rgba(0,0,0,${Math.min(0.96, endingMetrics.vignettePulse).toFixed(3)}) 100%)`,
                  }}
                />
              )}

              {resolvedEnding.reactionCards.map((card, idx) => {
                const age = endingMetrics.elapsedInEnding - (card.appearOffsetSec ?? 0);
                if (age < 0) return null;
                const pop = elasticPopScale(age);
                if (pop <= 0.01) return null;

                const key = `${card.characterId}::${card.expression}`;
                const imgUrl = cutoutUrls[key];
                const char = resolvedCharacters.find((c) => c.id === card.characterId);
                const label = (
                  char?.name ??
                  card.characterId.replace(/^char_/, '').replace(/_/g, ' ')
                ).toUpperCase();
                const quip =
                  typeof card.caption === 'string' ? card.caption.trim().toUpperCase() : '';
                const anchor = getReactionCardAnchor(card.position, isPortrait);
                const cardScale = Math.max(0.4, Math.min(1.6, card.scale || 1));
                const cardW =
                  Math.min(
                    frameSize.width * (isPortrait ? 0.31 : 0.19),
                    frameSize.height * 0.25,
                  ) * cardScale;
                const border = Math.max(3, cardW * 0.055);
                const chin = Math.max(quip ? 22 : 15, cardW * (quip ? 0.27 : 0.22));
                const photoSize = Math.max(24, cardW - border * 2);
                const nameSize = Math.max(7, Math.round(cardW * (quip ? 0.082 : 0.115)));
                const quipSize = Math.max(8, Math.round(cardW * 0.118));
                const tapeW = Math.max(16, Math.round(cardW * 0.34));
                const tapeH = Math.max(5, Math.round(cardW * 0.08));

                return (
                  <div
                    key={`${key}-${idx}`}
                    data-testid="ending-reaction-card"
                    className="absolute bg-white rounded-[5px] ring-2 ring-zinc-950/90 shadow-[0_0_0_2px_rgba(255,255,255,0.92),0_12px_30px_rgba(0,0,0,0.88)] select-none"
                    style={{
                      left: `${anchor.x * 100}%`,
                      top: `${anchor.y * 100}%`,
                      width: `${cardW}px`,
                      padding: `${border}px ${border}px ${chin}px ${border}px`,
                      transform: `translate(-50%, -50%) rotate(${card.tiltDeg ?? 0}deg) scale(${pop.toFixed(3)})`,
                    }}
                  >
                    {/* Subtle comic masking tape accent */}
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 -top-1.5 rounded-[1px] bg-amber-200/90 border border-amber-950/30 shadow-sm pointer-events-none"
                      style={{
                        width: `${tapeW}px`,
                        height: `${tapeH}px`,
                        transform: `translateX(-50%) rotate(${idx % 2 === 0 ? -4 : 4}deg)`,
                      }}
                    />

                    <div
                      className="w-full overflow-hidden rounded-[2px] border border-zinc-950/35 ring-1 ring-zinc-950/15 bg-zinc-200 flex items-center justify-center"
                      style={{ height: `${photoSize}px` }}
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={`${label} ${card.expression}`}
                          className="w-full h-full object-cover block saturate-[1.12] contrast-[1.05]"
                          draggable={false}
                        />
                      ) : (
                        <span
                          className="font-display font-bold text-zinc-700 uppercase tracking-tight"
                          style={{ fontSize: `${Math.max(8, nameSize * 0.85)}px` }}
                        >
                          {card.expression}
                        </span>
                      )}
                    </div>
                    <div
                      className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center px-1 leading-none"
                      style={{ height: `${chin}px`, gap: quip ? '2px' : 0 }}
                    >
                      {quip ? (
                        <>
                          <span
                            className="font-display font-extrabold tracking-wide text-zinc-500 truncate max-w-full"
                            style={{ fontSize: `${nameSize}px` }}
                          >
                            {label}
                          </span>
                          <span
                            data-testid="ending-card-quip"
                            className="font-display font-black tracking-tight text-zinc-950 bg-yellow-300/75 px-1 rounded-[2px] truncate max-w-full"
                            style={{ fontSize: `${quipSize}px` }}
                          >
                            {quip}
                          </span>
                        </>
                      ) : (
                        <span
                          className="font-display font-black tracking-tight text-zinc-900 truncate max-w-full"
                          style={{ fontSize: `${nameSize}px` }}
                        >
                          {label}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* 2-frame bright white flash hit at freeze cut */}
              {endingMetrics.flashAlpha > 0.01 && (
                <div
                  data-testid="ending-flash-hit"
                  className="absolute inset-0 bg-white z-[7]"
                  style={{ opacity: endingMetrics.flashAlpha }}
                />
              )}
            </div>
          )}

          {/* 9:16 YouTube Shorts Safe Zones HUD overlay */}
          {showSafeZones && !isRecording && (
            <div
              data-testid="safezone-overlay"
              aria-hidden="true"
              className="absolute inset-0 z-[15] pointer-events-none overflow-hidden select-none"
            >
              {/* Safe inner clearance frame (x <= 82%, y <= 84%) */}
              <div
                className="absolute border border-dashed border-sky-400/50 rounded-sm"
                style={{ left: '3%', right: '18%', top: '4%', bottom: '16%' }}
              >
                <span className="inline-block m-1.5 px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-400/50 text-[9px] font-mono-tabular font-semibold tracking-wider uppercase text-sky-200">
                  9:16 Safe Frame
                </span>
              </div>

              {/* Right-side YouTube Shorts action buttons zone (x > 82%) */}
              <div
                data-testid="safezone-right-actions"
                className="absolute border-l border-dashed border-rose-400/70 bg-rose-500/12 flex flex-col items-center justify-end pb-4 gap-2.5"
                style={{ left: '82%', right: 0, top: 0, bottom: '16%' }}
              >
                <span className="px-1 py-0.5 rounded bg-rose-950/80 border border-rose-400/45 text-[8px] font-mono-tabular font-bold uppercase text-rose-200 tracking-tight">
                  UI x&gt;82%
                </span>
                <div className="flex flex-col items-center gap-2 opacity-75">
                  {['LIKE', 'MSG', 'SHARE', 'REMIX'].map((btn) => (
                    <div key={btn} className="flex flex-col items-center gap-0.5">
                      <span className="w-5 h-5 rounded-full border border-rose-300/60 bg-zinc-950/55" />
                      <span className="text-[7px] font-mono-tabular font-bold text-rose-200/90">
                        {btn}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom YouTube Shorts title / channel / subscribe zone (y > 84%) */}
              <div
                data-testid="safezone-bottom-ui"
                className="absolute inset-x-0 border-t border-dashed border-amber-400/75 bg-amber-500/12 flex items-end justify-between px-3 py-2"
                style={{ top: '84%', bottom: 0 }}
              >
                <div className="flex flex-col gap-1 opacity-80">
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-amber-300/35 border border-amber-300/60" />
                    <span className="text-[9px] font-mono-tabular font-semibold text-amber-200">
                      @Channel · Subscribe
                    </span>
                  </div>
                  <span className="h-2 w-28 rounded bg-amber-300/25 border border-amber-300/40" />
                </div>
                <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-400/45 text-[8px] font-mono-tabular font-bold uppercase text-amber-200 tracking-tight">
                  Title y&gt;84%
                </span>
              </div>
            </div>
          )}

          {/* Recording / Exporting badge */}
          {isRecording && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold tracking-wide pointer-events-none">
              <Video className="w-3.5 h-3.5" />
              <span>{exportProgress ? `MP4 ${exportProgress.percent}%` : 'REC MP4'}</span>
            </div>
          )}

          {/* Punchy 2-3 word uppercase pop-in captions with semantic active-word colors + NARRATOR/speaker pill */}
          {!isRecording && captionState && (
            <div
              className={`absolute inset-x-0 bottom-0 z-10 pointer-events-none flex flex-col items-center gap-1 bg-gradient-to-t ${
                endingActive
                  ? 'from-black/92 via-black/58 to-transparent pt-6 pb-3 sm:pb-4 px-3 sm:px-5'
                  : 'from-black/80 via-black/32 to-transparent pt-6 pb-3.5 sm:pb-5 px-3 sm:px-5'
              }`}
            >
              {speakerBadgeLabel && (
                <span
                  data-testid="active-speaker-pill"
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black tracking-wider uppercase leading-none shadow-md ${
                    activeBeat?.narratorTag
                      ? 'bg-yellow-300 text-zinc-950 border border-zinc-950'
                      : 'bg-zinc-950/85 text-white border border-white/25'
                  }`}
                >
                  {!activeBeat?.narratorTag && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: speakerChar?.shirtColor ?? '#38bdf8' }}
                    />
                  )}
                  <span>{speakerBadgeLabel}</span>
                </span>
              )}

              <p
                data-testid="active-caption"
                className="flex flex-wrap items-center justify-center gap-x-1.5 sm:gap-x-2 text-center font-display text-lg sm:text-2xl font-black uppercase tracking-tight leading-none origin-center"
                style={{ transform: `scale(${captionScale.toFixed(3)})` }}
              >
                {captionState.words.map((word, idx) => {
                  const isActiveWord = idx === captionState.activeWordIndex;
                  return (
                    <span
                      key={`${captionState.chunkIndex}-${idx}`}
                      style={{
                        color: CAPTION_COLORS[word.highlight],
                        transform: isActiveWord ? 'scale(1.08)' : undefined,
                        WebkitTextStroke: '1.25px #09090b',
                        paintOrder: 'stroke fill',
                        textShadow: '0 2px 6px rgba(0,0,0,0.95)',
                      }}
                      className="inline-block transition-transform duration-75"
                    >
                      {word.text.toUpperCase()}
                    </span>
                  );
                })}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
