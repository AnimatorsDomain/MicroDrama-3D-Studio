import { Loader2, Pause, Play, RotateCcw } from 'lucide-react';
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
  onTogglePlay,
  onRestart,
  onSeek,
}: TimelineScrubberProps) {
  const charMap = new Map(characters.map((c) => [c.id, c]));
  const activeBeat = beats[activeBeatIndex] ?? beats[0] ?? null;
  const activeSpeaker = activeBeat ? charMap.get(activeBeat.speakerId) : null;
  const safeDuration = Math.max(totalDuration, 1);

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 px-3.5 sm:px-5 py-3 sm:py-3.5 shrink-0">
      {/* Transport + Active Beat Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4 mb-2.5 sm:mb-3">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={isRecording || isPreparingAudio || beats.length === 0}
            aria-label={isPlaying ? 'Pause micro-drama' : 'Play micro-drama'}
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
            className="px-3 py-2 sm:py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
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
              <span className="font-semibold text-zinc-200 whitespace-nowrap shrink-0">
                {activeSpeaker?.name || activeBeat.speakerId}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[380px] text-zinc-400">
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
            const isActive = idx === activeBeatIndex;
            const widthPct = Math.max(
              7,
              ((beat.endTime - beat.startTime) / safeDuration) * 100,
            );
            return (
              <button
                key={beat.beatIndex}
                type="button"
                disabled={isRecording}
                onClick={() => onSeek(beat.startTime)}
                style={{ minWidth: `${Math.max(76, Math.round(widthPct * 4))}px` }}
                aria-label={`Jump to Beat ${idx + 1}: ${speaker?.name || beat.speakerId}`}
                className={`text-left px-3 sm:px-2.5 py-2 sm:py-1.5 rounded border transition-colors shrink-0 ${
                  isActive
                    ? 'bg-zinc-800 border-amber-500/80 text-zinc-100'
                    : 'bg-zinc-900/80 border-zinc-800/80 text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
                  <span className="truncate">
                    {idx + 1}. {speaker?.name || beat.speakerId}
                  </span>
                  <span className="font-mono-tabular text-[10px] text-zinc-500">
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
