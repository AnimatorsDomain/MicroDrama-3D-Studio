import type { RefObject } from 'react';
import { Eye, Maximize2, Minimize2, Video } from 'lucide-react';
import type { BeatSpec } from '../types/drama';
import { getActiveCaptionChunk } from '../engine/captionChunks';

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
}: ViewportStageProps) {
  const captionChunk = getActiveCaptionChunk(activeBeat, currentTime, isInPause);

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
          data-testid="stage-frame"
          data-aspect={aspectRatio}
          className={`relative bg-zinc-900 rounded-xl overflow-hidden border border-zinc-800 shadow-2xl transition-all duration-200 ${
            aspectRatio === '9:16'
              ? 'h-full max-h-full aspect-[9/16] max-w-full'
              : 'w-full max-w-[960px] aspect-[16/9] max-h-full'
          }`}
        >
          {/* Isolated WebGL mount node (never re-rendered by React HUD updates) */}
          <div
            ref={canvasMountRef}
            data-testid="three-canvas-mount"
            className="w-full h-full"
          />

          {/* Recording / Exporting badge */}
          {isRecording && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold tracking-wide pointer-events-none">
              <Video className="w-3.5 h-3.5" />
              <span>{exportProgress ? `MP4 ${exportProgress.percent}%` : 'REC MP4'}</span>
            </div>
          )}

          {/* Punchy 2-3 word lower-third caption (hidden during offline export so stale 0s text doesn't clash with advancing frames) */}
          {!isRecording && captionChunk && (
            <div className="absolute inset-x-0 bottom-0 z-10 pointer-events-none bg-gradient-to-t from-black/75 via-black/30 to-transparent pt-6 pb-3.5 sm:pb-5 px-3 sm:px-5">
              <p
                data-testid="active-caption"
                className="text-center font-display text-base sm:text-xl font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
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
