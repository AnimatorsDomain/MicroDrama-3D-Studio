import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type {
  BeatSpec,
  CharacterSpec,
  EndingEffectSpec,
  ExportResolutionPreset,
} from '../types/drama';
import {
  CAPTION_COLORS,
  captionPopScale,
  computeEndingFrameMetrics,
  elasticPopScale,
  getReactionCardAnchor,
  resolveEndingTriggerTime,
  type MicroDramaStage,
} from '../three/MicroDramaStage';
import { selectSupportedExportMimeType, type StudioAudioEngine } from './audioEngine';
import { buildSfxTimeline, type SfxTimelineEvent } from './sfxSynth';
import {
  getActiveCaptionChunkState,
  type ActiveCaptionChunkState,
} from '../engine/captionChunks';
import { computeMouthOpenAtFrame, getBeatStateAtTime } from '../engine/exportHelpers';

export interface ExportProgressInfo {
  percent: number;
  label: string;
}

export interface ExportMicroDramaParams {
  stage: MicroDramaStage;
  audio: StudioAudioEngine;
  beats: BeatSpec[];
  totalDuration: number;
  aspectRatio: '9:16' | '16:9';
  resolutionPreset?: ExportResolutionPreset;
  bgmEnabled?: boolean;
  hookBanner?: string;
  endingEffect?: EndingEffectSpec;
  characters?: CharacterSpec[];
  onProgress?: (info: ExportProgressInfo) => void;
  signal?: AbortSignal;
}

const EXPORT_AUDIO_SAMPLE_RATE = 48000;
const HOOK_BANNER_DURATION_SEC = 2.2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function drawHookBanner(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hookBanner: string,
  time: number,
): void {
  const clean = hookBanner.trim().toUpperCase().slice(0, 40);
  if (!clean || time < 0 || time >= HOOK_BANNER_DURATION_SEC) return;

  // Snappy pop-in and smooth fade-out at end of 2.2s hook window
  const fadeOut = time > 1.8 ? Math.max(0, 1 - (time - 1.8) / 0.4) : 1;
  const pop = time < 0.16 ? 0.86 + 0.14 * Math.sin((time / 0.16) * (Math.PI / 2)) : 1;
  const fontSize = Math.max(11, Math.round(Math.min(width, height) * 0.041));
  const maxWidth = width * 0.86;

  ctx.save();
  ctx.globalAlpha = fadeOut;
  ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
  const textW = Math.min(maxWidth - fontSize * 1.4, ctx.measureText(clean).width);
  const padX = fontSize * 0.85;
  const pillH = fontSize * 1.85;
  const pillW = textW + padX * 2;
  const topY = Math.round(height * 0.055);

  ctx.translate(width / 2, topY + pillH / 2);
  ctx.scale(pop, pop);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = Math.max(2.5, fontSize * 0.16);
  ctx.beginPath();
  ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, Math.max(8, pillH * 0.34));
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#09090b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 0, 1, maxWidth - padX * 1.2);
  ctx.restore();
}

function resolveCharacterLabel(
  characterId: string,
  characters: CharacterSpec[],
  stage: MicroDramaStage,
): string {
  const match = characters.find((c) => c.id === characterId);
  if (match?.name) return match.name;
  return stage.getCharacterDisplayName(characterId);
}

function drawMonochromeSpeedlines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedInEnding: number,
): void {
  const cx = width / 2;
  const cy = height / 2;
  const innerR = Math.min(width, height) * 0.24;
  const outerR = Math.hypot(width, height) * 0.65;
  const rayCount = 28;
  const jitter = Math.sin(elapsedInEnding * 18) * 0.015;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(jitter);
  for (let i = 0; i < rayCount; i++) {
    const baseAngle = (i / rayCount) * Math.PI * 2;
    const widthFactor = i % 3 === 0 ? 0.055 : i % 2 === 0 ? 0.032 : 0.02;
    const rStart = innerR * (i % 2 === 0 ? 0.92 : 1.12);
    ctx.beginPath();
    ctx.moveTo(Math.cos(baseAngle - widthFactor * 0.22) * rStart, Math.sin(baseAngle - widthFactor * 0.22) * rStart);
    ctx.lineTo(Math.cos(baseAngle - widthFactor) * outerR, Math.sin(baseAngle - widthFactor) * outerR);
    ctx.lineTo(Math.cos(baseAngle + widthFactor) * outerR, Math.sin(baseAngle + widthFactor) * outerR);
    ctx.lineTo(Math.cos(baseAngle + widthFactor * 0.22) * rStart, Math.sin(baseAngle + widthFactor * 0.22) * rStart);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.28)';
    ctx.fill();
  }
  ctx.restore();
}

function compositeEndingEffectFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  webglCanvas: HTMLCanvasElement,
  stage: MicroDramaStage,
  endingEffect: EndingEffectSpec,
  characters: CharacterSpec[],
  elapsedInEnding: number,
): void {
  const metrics = computeEndingFrameMetrics(endingEffect, elapsedInEnding, width);

  // Draw zoomed + shaken 3D base frame
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2 + metrics.shakeX, height / 2 + metrics.shakeY);
  ctx.scale(metrics.zoom, metrics.zoom);
  ctx.drawImage(webglCanvas, -width / 2, -height / 2, width, height);
  ctx.restore();

  // Convert base frame deterministically to high-contrast Rec.709 grayscale
  // with soft highlight roll-off so skin/eyes never blow out to pure white.
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const c = Math.min(metrics.contrast, 1.32);
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    const toned = (luma - 122) * c + 114;
    // Gentle shoulder compression above 210 keeps facial details sharp
    const rolled = toned > 210 ? 210 + (toned - 210) * 0.42 : toned;
    const v = rolled < 0 ? 0 : rolled > 246 ? 246 : rolled;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
  ctx.putImageData(imageData, 0, 0);

  // Dramatic monochrome radial comic speedlines behind polaroids
  drawMonochromeSpeedlines(ctx, width, height, metrics.elapsedInEnding);

  // Apply pulsing radial vignette
  const vig = metrics.vignettePulse;
  if (vig > 0.005) {
    const rad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.22,
      width / 2,
      height / 2,
      Math.hypot(width, height) * 0.56,
    );
    rad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    rad.addColorStop(0.58, `rgba(0, 0, 0, ${(vig * 0.42).toFixed(3)})`);
    rad.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.96, vig).toFixed(3)})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  // Composite tilted full-color white-bordered polaroid reaction cutouts
  const isPortrait = height >= width;
  const scaleFactor = Math.max(0.35, width / 720);
  for (const card of endingEffect.reactionCards) {
    const age = elapsedInEnding - (card.appearOffsetSec ?? 0);
    if (age < 0) continue;

    const pop = elasticPopScale(age);
    if (pop <= 0.01) continue;

    const cutout = stage.captureCharacterCutout(card.characterId, card.expression, 320);
    if (!cutout) continue;

    const anchor = getReactionCardAnchor(card.position, isPortrait);
    const cardScale = Math.max(0.4, Math.min(1.6, card.scale || 1));
    const quip = typeof card.caption === 'string' ? card.caption.trim().toUpperCase() : '';
    const cardW = Math.min(width * (isPortrait ? 0.31 : 0.19), height * 0.25) * cardScale;
    const border = Math.max(4, cardW * 0.055);
    const chin = Math.max(quip ? 24 : 18, cardW * (quip ? 0.27 : 0.22));
    const photoSize = cardW - border * 2;
    const cardH = border + photoSize + chin;
    const cx = anchor.x * width;
    const cy = anchor.y * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((card.tiltDeg ?? 0) * Math.PI) / 180);
    ctx.scale(pop, pop);

    // Crisp drop shadow separating color polaroid from monochrome backdrop
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 20 * scaleFactor;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 9 * scaleFactor;

    ctx.fillStyle = '#fafafa';
    ctx.beginPath();
    ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, Math.max(3, 6 * scaleFactor));
    ctx.fill();

    // Clear shadow before drawing photo & text
    ctx.shadowColor = 'rgba(0, 0, 0, 0)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.drawImage(cutout, -cardW / 2 + border, -cardH / 2 + border, photoSize, photoSize);

    ctx.strokeStyle = 'rgba(24, 24, 27, 0.16)';
    ctx.lineWidth = Math.max(1, 1.5 * scaleFactor);
    ctx.strokeRect(-cardW / 2 + border, -cardH / 2 + border, photoSize, photoSize);

    // Character name + optional polaroid quip sub-tag in bottom chin
    const label = resolveCharacterLabel(card.characterId, characters, stage).toUpperCase();
    const chinTopY = -cardH / 2 + border + photoSize;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (quip) {
      const nameSize = Math.max(7, Math.round(cardW * 0.082));
      ctx.font = `800 ${nameSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = '#52525b';
      ctx.fillText(label, 0, chinTopY + chin * 0.28, Math.max(24, photoSize));

      const quipSize = Math.max(9, Math.round(cardW * 0.118));
      ctx.font = `900 ${quipSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = '#09090b';
      ctx.fillText(quip, 0, chinTopY + chin * 0.68, Math.max(24, photoSize));
    } else {
      const labelSize = Math.max(9, Math.round(cardW * 0.115));
      ctx.font = `900 ${labelSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = '#18181b';
      ctx.fillText(label, 0, chinTopY + chin * 0.52, Math.max(24, photoSize));
    }
    ctx.restore();
  }

  // 2-frame bright white flash hit right at the freeze cut
  if (metrics.flashAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${metrics.flashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

function drawSpeakerBadge(
  ctx: CanvasRenderingContext2D,
  width: number,
  pillBottomY: number,
  fontSize: number,
  isNarrator: boolean,
  speakerName: string,
  dotColor: string,
): void {
  const label = (isNarrator ? 'NARRATOR' : speakerName).toUpperCase();
  if (!label) return;

  const pillFontSize = Math.max(9, Math.round(fontSize * 0.34));
  ctx.save();
  ctx.font = `900 ${pillFontSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
  const textW = ctx.measureText(label).width;
  const dotR = isNarrator ? 0 : Math.max(2.5, pillFontSize * 0.24);
  const dotGap = isNarrator ? 0 : dotR * 2 + pillFontSize * 0.35;
  const padX = pillFontSize * 0.72;
  const pillH = pillFontSize * 1.58;
  const pillW = textW + padX * 2 + dotGap;
  const px = width / 2 - pillW / 2;
  const py = pillBottomY - pillH;

  ctx.fillStyle = isNarrator ? '#fde047' : 'rgba(9, 9, 11, 0.86)';
  ctx.strokeStyle = isNarrator ? '#09090b' : 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = Math.max(1.5, pillFontSize * 0.14);
  ctx.beginPath();
  ctx.roundRect(px, py, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.stroke();

  if (!isNarrator) {
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(px + padX + dotR, py + pillH / 2, dotR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = isNarrator ? '#09090b' : '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + padX + dotGap, py + pillH / 2 + 0.5);
  ctx.restore();
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  chunkState: ActiveCaptionChunkState,
  activeBeat: BeatSpec | null,
  characters: CharacterSpec[],
  stage: MicroDramaStage,
  highContrastEnding = false,
): void {
  if (!chunkState || chunkState.words.length === 0) return;

  const gradHeight = Math.round(height * (highContrastEnding ? 0.21 : 0.23));
  const grad = ctx.createLinearGradient(0, height - gradHeight, 0, height);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.45, highContrastEnding ? 'rgba(0, 0, 0, 0.58)' : 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, highContrastEnding ? 'rgba(0, 0, 0, 0.92)' : 'rgba(0, 0, 0, 0.8)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - gradHeight, width, gradHeight);

  const baseFontSize = Math.round(Math.min(width, height) * 0.068);
  const textY = height - Math.round(height * 0.044);
  const maxWidth = Math.max(120, width - Math.round(width * 0.08));

  ctx.save();
  ctx.font = `900 ${baseFontSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
  const upperWords = chunkState.words.map((w) => w.text.toUpperCase());
  const rawGap = baseFontSize * 0.28;
  const rawWidths = upperWords.map((uw) => ctx.measureText(uw).width);
  const rawTotal =
    rawWidths.reduce((s, w) => s + w, 0) + rawGap * Math.max(0, upperWords.length - 1);
  const fitScale = rawTotal > maxWidth ? maxWidth / rawTotal : 1;
  const fontSize = Math.max(12, Math.round(baseFontSize * fitScale));
  const gap = fontSize * 0.28;

  ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
  const widths = upperWords.map((uw) => ctx.measureText(uw).width);
  const totalW = widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, upperWords.length - 1);
  const popScale = captionPopScale(chunkState.chunkAgeSec);

  // Compact NARRATOR or speaker badge pill above caption line
  if (activeBeat) {
    const speakerChar = characters.find((c) => c.id === activeBeat.speakerId);
    const speakerName = speakerChar?.name ?? stage.getCharacterDisplayName(activeBeat.speakerId);
    drawSpeakerBadge(
      ctx,
      width,
      textY - fontSize * 1.18,
      baseFontSize,
      Boolean(activeBeat.narratorTag),
      speakerName,
      speakerChar?.shirtColor ?? '#38bdf8',
    );
  }

  ctx.translate(width / 2, textY - fontSize * 0.42);
  ctx.scale(popScale, popScale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  let cursorX = -totalW / 2;
  for (let i = 0; i < upperWords.length; i++) {
    const uw = upperWords[i];
    const wWidth = widths[i];
    const wCenterX = cursorX + wWidth / 2;
    const isActive = i === chunkState.activeWordIndex;
    const wordScale = isActive ? 1.09 : 1.0;
    const fillHex = CAPTION_COLORS[chunkState.words[i].highlight];

    ctx.save();
    ctx.translate(wCenterX, 0);
    ctx.scale(wordScale, wordScale);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;

    ctx.lineWidth = Math.max(3.5, fontSize * 0.22);
    ctx.strokeStyle = '#09090b';
    ctx.strokeText(uw, 0, 0);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = fillHex;
    ctx.fillText(uw, 0, 0);
    ctx.restore();

    cursorX += wWidth + gap;
  }

  ctx.restore();
}

async function pickWebCodecsConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<{
  videoCodec: string;
  muxerVideoCodec: 'avc' | 'vp9';
  audioCodec: string;
  muxerAudioCodec: 'aac' | 'opus';
} | null> {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') {
    return null;
  }

  const videoCandidates: Array<{ web: string; mux: 'avc' | 'vp9' }> = [
    { web: 'avc1.4D401F', mux: 'avc' },
    { web: 'avc1.640028', mux: 'avc' },
    { web: 'avc1.42E01F', mux: 'avc' },
    { web: 'avc1.42E01E', mux: 'avc' },
    { web: 'vp09.00.10.08', mux: 'vp9' },
  ];

  let chosenVideo: { web: string; mux: 'avc' | 'vp9' } | null = null;
  for (const cand of videoCandidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: cand.web,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) {
        chosenVideo = cand;
        break;
      }
    } catch {
      // Try next codec
    }
  }
  if (!chosenVideo) return null;

  const audioCandidates: Array<{ web: string; mux: 'aac' | 'opus' }> = [
    { web: 'mp4a.40.2', mux: 'aac' },
    { web: 'opus', mux: 'opus' },
  ];

  let chosenAudio: { web: string; mux: 'aac' | 'opus' } | null = null;
  for (const cand of audioCandidates) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: cand.web,
        numberOfChannels: 2,
        sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
        bitrate: 128_000,
      });
      if (support.supported) {
        chosenAudio = cand;
        break;
      }
    } catch {
      // Try next audio codec
    }
  }
  if (!chosenAudio) return null;

  return {
    videoCodec: chosenVideo.web,
    muxerVideoCodec: chosenVideo.mux,
    audioCodec: chosenAudio.web,
    muxerAudioCodec: chosenAudio.mux,
  };
}

async function exportWithWebCodecsMp4(
  params: ExportMicroDramaParams,
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  config: NonNullable<Awaited<ReturnType<typeof pickWebCodecsConfig>>>,
): Promise<Blob> {
  const { stage, audio, beats, totalDuration, onProgress, signal } = params;
  const endingEffect = params.endingEffect ?? stage.getEndingEffect();
  const characters = params.characters ?? stage.getCharacters();
  const hookBanner = params.hookBanner ?? stage.getBlueprint()?.hookBanner ?? '';
  const bgmEnabled = params.bgmEnabled ?? true;
  const endingTriggerTime = resolveEndingTriggerTime(beats, endingEffect);
  const sfxEvents: SfxTimelineEvent[] = buildSfxTimeline(beats, endingEffect);

  onProgress?.({ percent: 2, label: 'Mixing voice, SFX & BGM track...' });
  const mixedBuffer = await audio.renderOfflineMix(
    beats,
    totalDuration,
    EXPORT_AUDIO_SAMPLE_RATE,
    sfxEvents,
    { bgmEnabled, bgmCutTime: endingTriggerTime },
  );
  if (signal?.aborted) {
    throw new DOMException('Export cancelled.', 'AbortError');
  }

  const leftSamples = mixedBuffer.getChannelData(0);
  const rightSamples =
    mixedBuffer.numberOfChannels > 1 ? mixedBuffer.getChannelData(1) : leftSamples;

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: config.muxerVideoCodec,
      width,
      height,
      frameRate: fps,
    },
    audio: {
      codec: config.muxerAudioCodec,
      numberOfChannels: 2,
      sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: config.videoCodec,
    width,
    height,
    bitrate,
    framerate: fps,
    ...(config.muxerVideoCodec === 'avc' ? { avc: { format: 'avc' } } : {}),
  });

  audioEncoder.configure({
    codec: config.audioCodec,
    numberOfChannels: 2,
    sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
    bitrate: 128_000,
  });

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const ctx = compositeCanvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Could not initialize 2D export canvas.');
  }

  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);
  const dt = 1 / fps;

  const offlineHandle = stage.beginOfflineRender(width, height);
  try {
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal?.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      if (encoderError) {
        throw encoderError;
      }

      const time = Math.min(totalDuration, frameIdx * dt);
      const mouthOpen = computeMouthOpenAtFrame(
        leftSamples,
        EXPORT_AUDIO_SAMPLE_RATE,
        frameIdx,
        fps,
      );

      const webglCanvas = stage.renderDeterministicFrame(time, dt, mouthOpen);
      const endingFxActive =
        Boolean(endingEffect) &&
        endingTriggerTime !== null &&
        time >= endingTriggerTime;
      if (endingFxActive && endingEffect && endingTriggerTime !== null) {
        compositeEndingEffectFrame(
          ctx,
          width,
          height,
          webglCanvas,
          stage,
          endingEffect,
          characters,
          time - endingTriggerTime,
        );
      } else {
        ctx.drawImage(webglCanvas, 0, 0, width, height);
      }

      if (hookBanner && !endingFxActive) {
        drawHookBanner(ctx, width, height, hookBanner, time);
      }

      const { activeBeat, isInPause } = getBeatStateAtTime(beats, time);
      const chunkState = getActiveCaptionChunkState(activeBeat, time, isInPause);
      if (chunkState) {
        drawCaptionOverlay(
          ctx,
          width,
          height,
          chunkState,
          activeBeat,
          characters,
          stage,
          endingFxActive,
        );
      }

      const timestamp = Math.round(frameIdx * (1_000_000 / fps));
      const frame = new VideoFrame(compositeCanvas, {
        timestamp,
        duration: frameDurationUs,
      });
      videoEncoder.encode(frame, { keyFrame: frameIdx % (fps * 2) === 0 });
      frame.close();

      while (videoEncoder.encodeQueueSize >= 6) {
        await sleep(8);
        if (signal?.aborted) {
          throw new DOMException('Export cancelled.', 'AbortError');
        }
      }

      if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
        const pct = Math.min(88, 4 + Math.round(((frameIdx + 1) / totalFrames) * 84));
        onProgress?.({
          percent: pct,
          label: `Rendering MP4 ${pct}% (${frameIdx + 1}/${totalFrames})`,
        });
        await sleep(0);
      }
    }

    onProgress?.({ percent: 90, label: 'Encoding voice track...' });

    const chunkSamples = 1024;
    const totalSamples = leftSamples.length;
    for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
      if (signal?.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      if (encoderError) {
        throw encoderError;
      }

      const count = Math.min(chunkSamples, totalSamples - offset);
      const planar = new Float32Array(count * 2);
      planar.set(leftSamples.subarray(offset, offset + count), 0);
      planar.set(rightSamples.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: EXPORT_AUDIO_SAMPLE_RATE,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / EXPORT_AUDIO_SAMPLE_RATE) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();

      while (audioEncoder.encodeQueueSize >= 16) {
        await sleep(4);
      }
    }

    onProgress?.({ percent: 96, label: 'Finalizing .mp4...' });
    await videoEncoder.flush();
    await audioEncoder.flush();
    if (encoderError) {
      throw encoderError;
    }

    muxer.finalize();
    onProgress?.({ percent: 100, label: 'Export ready' });
    return new Blob([muxer.target.buffer], { type: 'video/mp4' });
  } finally {
    offlineHandle.restore();
    if (videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // ignore close error
      }
    }
    if (audioEncoder.state !== 'closed') {
      try {
        audioEncoder.close();
      } catch {
        // ignore close error
      }
    }
  }
}

async function exportWithMediaRecorderFallback(
  params: ExportMicroDramaParams,
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<{ blob: Blob; extension: 'mp4' | 'webm' }> {
  const { stage, audio, beats, totalDuration, onProgress, signal } = params;
  const picked = selectSupportedExportMimeType();
  if (!picked) {
    throw new Error('Video export is not supported in this browser.');
  }

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = width;
  compositeCanvas.height = height;
  const ctx = compositeCanvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Could not initialize 2D export canvas.');
  }

  const endingEffect = params.endingEffect ?? stage.getEndingEffect();
  const characters = params.characters ?? stage.getCharacters();
  const hookBanner = params.hookBanner ?? stage.getBlueprint()?.hookBanner ?? '';
  const bgmEnabled = params.bgmEnabled ?? true;
  const endingTriggerTime = resolveEndingTriggerTime(beats, endingEffect);
  const sfxEvents: SfxTimelineEvent[] = buildSfxTimeline(beats, endingEffect);

  // Attempt to record dialogue + procedural SFX + BGM via offline mix into a dedicated MediaStream track
  let sfxMixCtx: AudioContext | null = null;
  let sfxMixSource: AudioBufferSourceNode | null = null;
  let sfxMixLeft: Float32Array | null = null;
  let sfxMixStartPerf = 0;
  let customAudioTrack: MediaStreamTrack | null = null;
  try {
    if (typeof AudioContext !== 'undefined') {
      const mixedBuffer = await audio.renderOfflineMix(
        beats,
        totalDuration,
        EXPORT_AUDIO_SAMPLE_RATE,
        sfxEvents,
        { bgmEnabled, bgmCutTime: endingTriggerTime },
      );
      if (signal?.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      sfxMixLeft = mixedBuffer.getChannelData(0);
      sfxMixCtx = new AudioContext();
      if (sfxMixCtx.state === 'suspended') {
        await sfxMixCtx.resume().catch(() => {
          // Ignore autoplay restriction in headless contexts
        });
      }
      const dest = sfxMixCtx.createMediaStreamDestination();
      sfxMixSource = sfxMixCtx.createBufferSource();
      sfxMixSource.buffer = mixedBuffer;
      sfxMixSource.connect(dest);
      customAudioTrack = dest.stream.getAudioTracks()[0] ?? null;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    if (sfxMixCtx && sfxMixCtx.state !== 'closed') {
      void sfxMixCtx.close().catch(() => {
        // Ignore close error
      });
    }
    sfxMixCtx = null;
    sfxMixSource = null;
    sfxMixLeft = null;
    customAudioTrack = null;
  }

  const videoStream = compositeCanvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  const audioTrack = customAudioTrack ?? audio.getMediaStreamAudioTrack();
  if (audioTrack) {
    tracks.push(audioTrack);
  }
  const combinedStream = new MediaStream(tracks);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: picked.mimeType,
    videoBitsPerSecond: bitrate,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mimeType }));
  });

  const offlineHandle = stage.beginOfflineRender(width, height);
  recorder.start(250);
  if (sfxMixSource && sfxMixCtx) {
    sfxMixStartPerf = performance.now();
    sfxMixSource.start();
  } else {
    await audio.ensureContext();
    audio.startPlaybackFrom(0, beats);
  }

  const startWall = performance.now();
  const frameIntervalMs = Math.round(1000 / fps);
  try {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      const syncTime = sfxMixSource
        ? (performance.now() - sfxMixStartPerf) / 1000
        : audio.getSynchronizedTimelineTime();
      const t = syncTime ?? (performance.now() - startWall) / 1000;
      if (t >= totalDuration) break;

      const mouthOpen = sfxMixLeft
        ? computeMouthOpenAtFrame(
            sfxMixLeft,
            EXPORT_AUDIO_SAMPLE_RATE,
            Math.max(0, Math.floor(t * fps)),
            fps,
          )
        : audio.isMouthOpen();
      const webglCanvas = stage.renderDeterministicFrame(t, 1 / fps, mouthOpen);
      const endingFxActive =
        Boolean(endingEffect) &&
        endingTriggerTime !== null &&
        t >= endingTriggerTime;
      if (endingFxActive && endingEffect && endingTriggerTime !== null) {
        compositeEndingEffectFrame(
          ctx,
          width,
          height,
          webglCanvas,
          stage,
          endingEffect,
          characters,
          t - endingTriggerTime,
        );
      } else {
        ctx.drawImage(webglCanvas, 0, 0, width, height);
      }
      if (hookBanner && !endingFxActive) {
        drawHookBanner(ctx, width, height, hookBanner, t);
      }
      const { activeBeat, isInPause } = getBeatStateAtTime(beats, t);
      const chunkState = getActiveCaptionChunkState(activeBeat, t, isInPause);
      if (chunkState) {
        drawCaptionOverlay(
          ctx,
          width,
          height,
          chunkState,
          activeBeat,
          characters,
          stage,
          endingFxActive,
        );
      }

      const pct = Math.min(98, Math.round((t / Math.max(0.1, totalDuration)) * 100));
      onProgress?.({ percent: pct, label: `Recording ${pct}%` });
      await sleep(frameIntervalMs);
    }
  } finally {
    if (sfxMixSource) {
      try {
        sfxMixSource.stop();
        sfxMixSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
    }
    if (sfxMixCtx && sfxMixCtx.state !== 'closed') {
      void sfxMixCtx.close().catch(() => {
        // Ignore close error
      });
    }
    audio.stopAll();
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    offlineHandle.restore();
  }

  const blob = await stopped;
  onProgress?.({ percent: 100, label: 'Export ready' });
  return { blob, extension: picked.extension };
}

export async function exportMicroDramaVideo(
  params: ExportMicroDramaParams,
): Promise<{ blob: Blob; extension: 'mp4' | 'webm' }> {
  const isSoft = params.stage.isSoftwareGl;
  const isHd = params.resolutionPreset === '1080p' && !isSoft;
  const fps = isSoft ? 15 : 30;
  const bitrate = isSoft ? 1_400_000 : isHd ? 7_500_000 : 4_000_000;
  const width =
    params.aspectRatio === '9:16'
      ? isSoft
        ? 288
        : isHd
          ? 1080
          : 720
      : isSoft
        ? 512
        : isHd
          ? 1920
          : 1280;
  const height =
    params.aspectRatio === '9:16'
      ? isSoft
        ? 512
        : isHd
          ? 1920
          : 1280
      : isSoft
        ? 288
        : isHd
          ? 1080
          : 720;

  const webCodecsConfig = await pickWebCodecsConfig(width, height, fps, bitrate);
  if (webCodecsConfig) {
    const blob = await exportWithWebCodecsMp4(
      params,
      width,
      height,
      fps,
      bitrate,
      webCodecsConfig,
    );
    return { blob, extension: 'mp4' };
  }

  return exportWithMediaRecorderFallback(params, width, height, fps, bitrate);
}
