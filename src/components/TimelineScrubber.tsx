import {
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Zap,
} from 'lucide-react';
import type { BeatSpec, CharacterSpec } from '../types/drama';

interface TimelineScrubberProps {
  beats: BeatSpec[];
  characters: CharacterSpec[];
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  isPreparingAudio?: boolean;
  isRecording: boolean;
  activeBeatIndex: number;
  endingTriggerBeatIndex?: number | null;
  onTogglePlay: () => void;
  onRestart: () => void;
  onSeek: (timeSeconds: number) => void;
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const secs = (clamped % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${secs}`;
}

export function TimelineScrubber({
  beats,
  characters,
  currentTime,
  totalDuration,
  isPlaying,
  isPreparingAudio = false,
  isRecording,
  activeBeatIndex,
  endingTriggerBeatIndex = null,
  onTogglePlay,
  onRestart,
  onSeek,
}: TimelineScrubberProps) {
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const activeBeat = beats[activeBeatIndex] ?? beats[0] ?? null;
  const activeSpeaker = activeBeat ? charMap.get(activeBeat.speakerId) : null;
  const safeDuration = Math.max(totalDuration, 1);

  const canJumpPrev =
    !isRecording &&
    !isPreparingAudio &&
    beats.length > 0 &&
    (activeBeatIndex > 0 || currentTime > (beats[0]?.startTime ?? 0) + 0.1);
  const canJumpNext =
    !isRecording &&
    !isPreparingAudio &&
    beats.length > 0 &&
    activeBeatIndex < beats.length - 1;

  const handlePrevBeat = () => {
    if (beats.length === 0) return;
    if (activeBeatIndex > 0) {
      onSeek(beats[activeBeatIndex - 1].startTime);
    } else {
      onSeek(beats[0].startTime);
    }
  };

  const handleNextBeat = () => {
    if (beats.length === 0 || activeBeatIndex >= beats.length - 1) return;
    onSeek(beats[activeBeatIndex + 1].startTime);
  };

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 px-3.5 sm:px-5 py-3 sm:py-3.5 shrink-0">
      {/* Transport + Active Beat Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4 mb-2.5 sm:mb-3">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={isRecording || isPreparingAudio || beats.length === 0}
            aria-label={isPlaying ? 'Pause micro-drama' : 'Play micro-drama'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className="px-3.5 py-2 sm:py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {isPreparingAudio ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>
              {isPreparingAudio ? 'Loading Voices...' : isPlaying ? 'Pause' : 'Play'}
            </span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            disabled={isRecording || isPreparingAudio || beats.length === 0}
            aria-label="Restart from 0.0s"
            title="Restart from 0.0s"
            className="px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Restart</span>
          </button>

          <button
            type="button"
            onClick={handlePrevBeat}
            disabled={!canJumpPrev}
            aria-label="Previous beat"
            title="Previous beat (←)"
            className="p-2 sm:p-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 text-xs font-medium inline-flex items-center justify-center transition-colors disabled:opacity-45 shrink-0"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleNextBeat}
            disabled={!canJumpNext}
            aria-label="Next beat"
            title="Next beat (→)"
            className="p-2 sm:p-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 text-xs font-medium inline-flex items-center justify-center transition-colors disabled:opacity-45 shrink-0"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <span
            data-testid="timeline-clock"
            className="ml-1 sm:ml-2 text-xs font-mono-tabular text-zinc-300 whitespace-nowrap shrink-0"
          >
            {formatTime(currentTime)} / {formatTime(totalDuration)}
          </span>
        </div>

        <div className="min-w-0 hidden md:flex items-center gap-2 text-xs text-zinc-400">
          {activeBeat && (
            <>
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeSpeaker?.shirtColor || '#f59e0b' }}
              />
              <span className="font-semibold text-zinc-200 whitespace-nowrap shrink-0">
                {activeSpeaker?.name || activeBeat.speakerId}
              </span>
              {activeBeat.sfxCue && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] font-semibold uppercase text-amber-300 shrink-0">
                  SFX: {activeBeat.sfxCue}
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[340px] text-zinc-400">
                {activeBeat.transcript}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Interactive Scrubber Range + Visual Beat Markers */}
      <div className="space-y-2">
        <div className="relative flex items-center py-1 sm:py-0">
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.05}
            value={Math.min(currentTime, safeDuration)}
            disabled={isRecording}
            aria-label="Timeline scrubber"
            onChange={(e) => onSeek(Number(e.target.value))}
            className="w-full accent-amber-500 h-2 sm:h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
          />
        </div>

        {/* Beat Marker Strip */}
        <div className="flex items-stretch gap-1.5 sm:gap-1 overflow-x-auto studio-scroll pb-1">
          {beats.map((beat, idx) => {
            const speaker = charMap.get(beat.speakerId);
            const accentColor = speaker?.shirtColor || '#f59e0b';
            const isActive = idx === activeBeatIndex;
            const isEndingTrigger =
              endingTriggerBeatIndex !== null &&
              endingTriggerBeatIndex !== undefined &&
              idx === endingTriggerBeatIndex;
            const widthPct = Math.max(
              7,
              ((beat.endTime - beat.startTime) / safeDuration) * 100,
            );
            const durationSec = Math.max(0.1, beat.duration || beat.endTime - beat.startTime);

            return (
              <button
                key={beat.beatIndex}
                type="button"
                disabled={isRecording}
                onClick={() => onSeek(beat.startTime)}
                style={{ minWidth: `${Math.max(98, Math.round(widthPct * 4.5))}px` }}
                aria-label={`Jump to Beat ${idx + 1}: ${speaker?.name || beat.speakerId}`}
                className={`relative overflow-hidden text-left pl-3.5 pr-2.5 py-2 sm:py-1.5 rounded border transition-colors shrink-0 ${
                  isActive && isEndingTrigger
                    ? 'bg-zinc-800 border-rose-500/80 ring-1 ring-amber-400/75 text-zinc-100'
                    : isActive
                      ? 'bg-zinc-800 border-amber-500/80 text-zinc-100'
                      : isEndingTrigger
                        ? 'bg-rose-950/25 border-rose-500/80 text-zinc-200 hover:bg-rose-950/40'
                        : 'bg-zinc-900/80 border-zinc-800/80 text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[3px]"
                  style={{ backgroundColor: accentColor }}
                />

                <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium">
                  <span className="truncate font-semibold">
                    {idx + 1}. {speaker?.name || beat.speakerId}
                  </span>
                  <span className="px-1 py-px rounded bg-zinc-950/80 border border-zinc-800 font-mono-tabular text-[9px] text-zinc-400 shrink-0">
                    {durationSec.toFixed(1)}s
                  </span>
                </div>

                <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[9px]">
                  <div className="flex items-center gap-1 min-w-0">
                    {isEndingTrigger && (
                      <span className="inline-flex items-center gap-0.5 px-1 py-px rounded border border-rose-500/80 bg-rose-500/15 font-bold uppercase tracking-wider text-rose-300 shrink-0">
                        <Zap className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                        <span>FREEZE</span>
                      </span>
                    )}
                    {beat.sfxCue ? (
                      <span
                        title={`SFX: ${beat.sfxCue}`}
                        className="px-1 py-px rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-semibold uppercase tracking-tight truncate max-w-[66px]"
                      >
                        SFX
                      </span>
                    ) : beat.narratorTag ? (
                      <span className="px-1 py-px rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-semibold uppercase tracking-tight shrink-0">
                        NARR
                      </span>
                    ) : !isEndingTrigger ? (
                      <span className="text-zinc-500 truncate">
                        {beat.camera.shotType.replace(/_/g, ' ')}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono-tabular text-zinc-500 shrink-0">
                    {beat.startTime.toFixed(1)}s
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
