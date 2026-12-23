import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Eye, Maximize2, Minimize2, Video } from 'lucide-react';
import type {
  BeatSpec,
  CharacterSpec,
  EndingEffectSpec,
  MicroDramaBlueprint,
} from '../types/drama';
import { getActiveCaptionChunk } from '../engine/captionChunks';
import {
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
}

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
}: ViewportStageProps) {
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const [stageBlueprint, setStageBlueprint] = useState<MicroDramaBlueprint | null>(null);
  const [blueprintRev, setBlueprintRev] = useState(0);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number }>({
    width: 360,
    height: 640,
  });
  const [cutoutUrls, setCutoutUrls] = useState<Record<string, string>>({});
  const cutoutCacheRef = useRef<Map<string, string>>(new Map());
  const lastRevRef = useRef(-1);

  const captionChunk = getActiveCaptionChunk(activeBeat, currentTime, isInPause);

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

  // Track frame pixel size so polaroid cards match export sizing across 9:16 and 16:9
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

  const endingTriggerTime = useMemo(
    () => resolveEndingTriggerTime(resolvedBeats, resolvedEnding),
    [resolvedBeats, resolvedEnding],
  );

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

  return (
    <div className="flex-none lg:flex-1 lg:min-h-0 flex flex-col bg-zinc-950 relative overflow-hidden">
      {/* Studio Viewport Top Bar (3-zone clean contract) */}
      <div className="flex items-center justify-between gap-3 sm:gap-4 px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-zinc-800/80 bg-zinc-950 shrink-0">
        <div className="min-w-0 flex items-center gap-2.5">
          <span className="font-display text-sm font-semibold text-zinc-100 truncate">
            {title}
          </span>
          <span className="hidden sm:inline text-zinc-600" aria-hidden="true">/</span>
          <span className="hidden sm:inline text-xs text-zinc-400 whitespace-nowrap shrink-0">
            {activeBeat ? `Beat ${activeBeat.beatIndex + 1} · ${activeBeat.camera.shotType.replace(/_/g, ' ')}` : 'Ready'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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

          {/* Live grayscale shock collage overlay (vignette + tilted color polaroids) */}
          {endingActive && resolvedEnding && endingMetrics && (
            <div
              data-testid="ending-effect-overlay"
              className="absolute inset-0 z-[5] pointer-events-none overflow-hidden"
            >
              {endingMetrics.vignette > 0.005 && (
                <div
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 32%, rgba(0,0,0,${(endingMetrics.vignette * 0.38).toFixed(3)}) 66%, rgba(0,0,0,${Math.min(0.95, endingMetrics.vignette).toFixed(3)}) 100%)`,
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
                const anchor = getReactionCardAnchor(card.position, isPortrait);
                const cardScale = Math.max(0.4, Math.min(1.6, card.scale || 1));
                const cardW =
                  Math.min(
                    frameSize.width * (isPortrait ? 0.31 : 0.19),
                    frameSize.height * 0.25,
                  ) * cardScale;
                const border = Math.max(3, cardW * 0.055);
                const chin = Math.max(15, cardW * 0.22);
                const photoSize = Math.max(24, cardW - border * 2);
                const fontSize = Math.max(8, Math.round(cardW * 0.115));

                return (
                  <div
                    key={`${key}-${idx}`}
                    data-testid="ending-reaction-card"
                    className="absolute bg-zinc-50 rounded-[4px] shadow-[0_8px_24px_rgba(0,0,0,0.72)] select-none"
                    style={{
                      left: `${anchor.x * 100}%`,
                      top: `${anchor.y * 100}%`,
                      width: `${cardW}px`,
                      padding: `${border}px ${border}px ${chin}px ${border}px`,
                      transform: `translate(-50%, -50%) rotate(${card.tiltDeg ?? 0}deg) scale(${pop.toFixed(3)})`,
                    }}
                  >
                    <div
                      className="w-full overflow-hidden border border-zinc-900/15 bg-zinc-200 flex items-center justify-center"
                      style={{ height: `${photoSize}px` }}
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={`${label} ${card.expression}`}
                          className="w-full h-full object-cover block"
                          draggable={false}
                        />
                      ) : (
                        <span
                          className="font-display font-bold text-zinc-700 uppercase tracking-tight"
                          style={{ fontSize: `${Math.max(8, fontSize * 0.85)}px` }}
                        >
                          {card.expression}
                        </span>
                      )}
                    </div>
                    <div
                      className="absolute inset-x-0 bottom-0 flex items-center justify-center px-1"
                      style={{ height: `${chin}px` }}
                    >
                      <span
                        className="font-display font-black tracking-tight text-zinc-900 truncate leading-none"
                        style={{ fontSize: `${fontSize}px` }}
                      >
                        {label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Recording / Exporting badge */}
          {isRecording && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold tracking-wide pointer-events-none">
              <Video className="w-3.5 h-3.5" />
              <span>{exportProgress ? `MP4 ${exportProgress.percent}%` : 'REC MP4'}</span>
            </div>
          )}

          {/* Punchy 2-3 word lower-third caption (hidden during offline export so stale 0s text doesn't clash with advancing frames) */}
          {!isRecording && captionChunk && (
            <div
              className={`absolute inset-x-0 bottom-0 z-10 pointer-events-none bg-gradient-to-t ${
                endingActive
                  ? 'from-black/90 via-black/55 to-transparent pt-5 pb-3 sm:pb-4 px-3 sm:px-5'
                  : 'from-black/75 via-black/30 to-transparent pt-6 pb-3.5 sm:pb-5 px-3 sm:px-5'
              }`}
            >
              <p
                data-testid="active-caption"
                className={`text-center font-display text-base sm:text-xl font-extrabold tracking-tight leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                  endingActive ? 'text-yellow-300' : 'text-white'
                }`}
              >
                {captionChunk}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
