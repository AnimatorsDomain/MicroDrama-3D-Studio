import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { BeatSpec } from '../types/drama';
import type { MicroDramaStage } from '../three/MicroDramaStage';
import { selectSupportedExportMimeType, type StudioAudioEngine } from './audioEngine';
import { getActiveCaptionChunk } from '../engine/captionChunks';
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
  onProgress?: (info: ExportProgressInfo) => void;
  signal?: AbortSignal;
}

const EXPORT_AUDIO_SAMPLE_RATE = 48000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  caption: string,
): void {
  if (!caption) return;

  const gradHeight = Math.round(height * 0.22);
  const grad = ctx.createLinearGradient(0, height - gradHeight, 0, height);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - gradHeight, width, gradHeight);

  const fontSize = Math.round(Math.min(width, height) * 0.064);
  ctx.save();
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    caption,
    width / 2,
    height - Math.round(height * 0.045),
    Math.max(120, width - Math.round(width * 0.08)),
  );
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

  onProgress?.({ percent: 2, label: 'Mixing voice audio track...' });
  const mixedBuffer = await audio.renderOfflineMix(
    beats,
    totalDuration,
    EXPORT_AUDIO_SAMPLE_RATE,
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
      ctx.drawImage(webglCanvas, 0, 0, width, height);

      const { activeBeat, isInPause } = getBeatStateAtTime(beats, time);
      const caption = getActiveCaptionChunk(activeBeat, time, isInPause);
      if (caption) {
        drawCaptionOverlay(ctx, width, height, caption);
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

  const videoStream = compositeCanvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  const audioTrack = audio.getMediaStreamAudioTrack();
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
  await audio.ensureContext();
  audio.startPlaybackFrom(0, beats);

  const startWall = performance.now();
  const frameIntervalMs = Math.round(1000 / fps);
  try {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('Export cancelled.', 'AbortError');
      }
      const syncTime = audio.getSynchronizedTimelineTime();
      const t = syncTime ?? (performance.now() - startWall) / 1000;
      if (t >= totalDuration) break;

      const webglCanvas = stage.renderDeterministicFrame(t, 1 / fps, audio.isMouthOpen());
      ctx.drawImage(webglCanvas, 0, 0, width, height);
      const { activeBeat, isInPause } = getBeatStateAtTime(beats, t);
      const caption = getActiveCaptionChunk(activeBeat, t, isInPause);
      if (caption) {
        drawCaptionOverlay(ctx, width, height, caption);
      }

      const pct = Math.min(98, Math.round((t / Math.max(0.1, totalDuration)) * 100));
      onProgress?.({ percent: pct, label: `Recording ${pct}%` });
      await sleep(frameIntervalMs);
    }
  } finally {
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
  const fps = isSoft ? 15 : 30;
  const bitrate = isSoft ? 1_400_000 : 4_000_000;
  const width =
    params.aspectRatio === '9:16'
      ? isSoft
        ? 288
        : 720
      : isSoft
        ? 512
        : 1280;
  const height =
    params.aspectRatio === '9:16'
      ? isSoft
        ? 512
        : 1280
      : isSoft
        ? 288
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
