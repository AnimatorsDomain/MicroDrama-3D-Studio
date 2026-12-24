import type {
  BeatSpec,
  CharacterSpec,
  EndingEffectCardSpec,
  EndingEffectPosition,
  EndingEffectSpec,
  EnvironmentSpec,
  ExpressionType,
  HairStyle,
  MicroDramaBlueprint,
  PoseType,
  PropSpec,
  PropType,
  RoomType,
  SfxCueType,
  ShotType,
  VoiceName,
} from '../types/drama';
import { computeFallbackDuration, lockBeatTimings } from './wavUtils.ts';

const VALID_ROOMS: RoomType[] = ['classroom', 'hallway', 'bedroom', 'cafe', 'street'];
const VALID_PROPS: PropType[] = ['desk', 'locker', 'bed', 'chair', 'table', 'door', 'phone', 'plant'];
const VALID_VOICES: VoiceName[] = ['Puck', 'Kore', 'Aoede', 'Fenrir', 'Charon', 'Zephyr'];
const VALID_HAIR: HairStyle[] = ['blocky_short', 'ponytail', 'spiky', 'bob'];
export const VALID_EXPRESSIONS: ExpressionType[] = [
  'neutral',
  'shocked',
  'angry',
  'smug',
  'sad',
  'sweating',
  'dumb',
  'laugh',
  'deadpan',
  'mindblown',
  'cry',
  'wink',
];
export const VALID_POSES: PoseType[] = [
  'idle',
  'hands_on_head',
  'pointing',
  'holding_phone',
  'crossed_arms',
  'slumped',
  'wave',
  'shrug',
  'facepalm',
  'celebrate',
  'think',
];
export const VALID_ENDING_POSITIONS: EndingEffectPosition[] = [
  'top_left',
  'top_right',
  'bottom_left',
  'bottom_right',
  'mid_left',
  'mid_right',
];
export const VALID_SFX_CUES: SfxCueType[] = [
  'vine_boom',
  'record_scratch',
  'pop',
  'whoosh',
  'boing',
  'ding',
  'bruh_buzz',
];
const VALID_SHOTS: ShotType[] = [
  'wide',
  'medium',
  'closeup',
  'over_the_shoulder',
  'dramatic_zoom',
];
const VALID_MOODS: EnvironmentSpec['lightingMood'][] = [
  'bright_day',
  'golden_hour',
  'moody_night',
  'neon_dusk',
  'fluorescent',
];

const DEFAULT_SKIN_COLORS = ['#f5cba7', '#e0ac69', '#8d5524', '#f1c27d'];
const DEFAULT_SHIRT_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b'];
const DEFAULT_PANTS_COLORS = ['#1e293b', '#334155', '#1d4ed8', '#3f3f46'];
const DEFAULT_HAIR_COLORS = ['#18181b', '#78350f', '#fbbf24', '#7f1d1d'];

function isHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function safeNumber(val: unknown, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function defaultPropDimensions(type: PropType): { width: number; height: number; depth: number } {
  switch (type) {
    case 'desk':
      return { width: 1.4, height: 0.78, depth: 0.8 };
    case 'locker':
      return { width: 0.65, height: 2.0, depth: 0.55 };
    case 'bed':
      return { width: 1.4, height: 0.7, depth: 2.1 };
    case 'chair':
      return { width: 0.55, height: 0.9, depth: 0.55 };
    case 'table':
      return { width: 1.3, height: 0.76, depth: 1.3 };
    case 'door':
      return { width: 1.1, height: 2.3, depth: 0.2 };
    case 'phone':
      return { width: 0.16, height: 0.04, depth: 0.24 };
    case 'plant':
      return { width: 0.55, height: 1.25, depth: 0.55 };
  }
}

function defaultCameraOffsets(shotType: ShotType): { start: { x: number; y: number; z: number }; end: { x: number; y: number; z: number } } {
  switch (shotType) {
    case 'wide':
      return { start: { x: 0.45, y: 1.98, z: 5.2 }, end: { x: -0.2, y: 1.9, z: 4.75 } };
    case 'medium':
      return { start: { x: 0.5, y: 1.64, z: 3.35 }, end: { x: 0.25, y: 1.58, z: 2.95 } };
    case 'closeup':
      return { start: { x: 0.22, y: 1.56, z: 2.72 }, end: { x: 0.08, y: 1.53, z: 2.45 } };
    case 'over_the_shoulder':
      return { start: { x: -0.95, y: 1.66, z: 3.1 }, end: { x: -0.7, y: 1.62, z: 2.75 } };
    case 'dramatic_zoom':
      return { start: { x: 0.2, y: 1.62, z: 3.65 }, end: { x: 0.06, y: 1.54, z: 2.45 } };
  }
}

function sanitizeTranscript(raw: string): string {
  // Strip accidental leading "Name: " speaker labels if the LLM included one
  const stripped = raw.replace(/^[A-Za-z0-9_ ]{1,24}:\s+/, '').trim();
  return stripped || 'Wait... did you just hear that?';
}

export function normalizeCardCaption(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 18).trim();
  return normalized || undefined;
}

export function normalizeHookBanner(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 36).trim();
  return normalized || undefined;
}

export function normalizeEndingEffect(
  raw: unknown,
  characters: CharacterSpec[],
  beatCount: number,
): EndingEffectSpec | undefined {
  if (!raw || typeof raw !== 'object' || beatCount <= 0) {
    return undefined;
  }

  const eff = raw as Record<string, unknown>;
  if (eff.type !== 'grayscale_shock_collage') {
    return undefined;
  }

  const charIds = new Set(characters.map((c) => c.id));
  const rawCards = Array.isArray(eff.reactionCards) ? eff.reactionCards : [];
  const reactionCards: EndingEffectCardSpec[] = [];

  for (const item of rawCards) {
    if (reactionCards.length >= 6) break;
    if (!item || typeof item !== 'object') continue;
    const card = item as Record<string, unknown>;
    const characterId = typeof card.characterId === 'string' ? card.characterId.trim() : '';
    const position = typeof card.position === 'string' ? card.position.trim() : '';
    if (!characterId || !charIds.has(characterId)) continue;
    if (!VALID_ENDING_POSITIONS.includes(position as EndingEffectPosition)) continue;
    const caption = normalizeCardCaption(card.caption);

    reactionCards.push({
      characterId,
      expression: VALID_EXPRESSIONS.includes(card.expression as ExpressionType)
        ? (card.expression as ExpressionType)
        : 'shocked',
      position: position as EndingEffectPosition,
      scale: Number(clamp(safeNumber(card.scale, 1.0), 0.4, 1.8).toFixed(2)),
      tiltDeg: Number(clamp(safeNumber(card.tiltDeg, 0), -35, 35).toFixed(1)),
      appearOffsetSec: Number(clamp(safeNumber(card.appearOffsetSec, 0), 0, 5).toFixed(2)),
      ...(caption ? { caption } : {}),
    });
  }

  return {
    type: 'grayscale_shock_collage',
    triggerBeatIndex: clamp(Math.round(safeNumber(eff.triggerBeatIndex, beatCount - 1)), 0, beatCount - 1),
    contrast: Number(clamp(safeNumber(eff.contrast, 1.38), 0.8, 2.2).toFixed(2)),
    vignette: Number(clamp(safeNumber(eff.vignette, 0.65), 0, 1).toFixed(2)),
    shakePx: Number(clamp(safeNumber(eff.shakePx, 12), 0, 32).toFixed(1)),
    reactionCards,
  };
}

export function validateAndNormalizeBlueprint(raw: unknown): MicroDramaBlueprint {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Blueprint validation failed: response must be a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const rawChars = Array.isArray(obj.characters) ? obj.characters : [];
  const rawBeats = Array.isArray(obj.beats) ? obj.beats : [];

  if (rawChars.length < 2) {
    throw new Error(
      `Blueprint validation failed: expected at least 2 characters, got ${rawChars.length}.`,
    );
  }
  if (rawBeats.length < 1) {
    throw new Error('Blueprint validation failed: expected at least 1 dialogue beat.');
  }

  const usedVoices = new Set<VoiceName>();
  const characters: CharacterSpec[] = rawChars.slice(0, 4).map((item, idx) => {
    const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawPos = (c.position && typeof c.position === 'object' ? c.position : {}) as Record<string, unknown>;

    let voice = VALID_VOICES.includes(c.voiceName as VoiceName)
      ? (c.voiceName as VoiceName)
      : VALID_VOICES[idx % VALID_VOICES.length];

    if (usedVoices.has(voice)) {
      const nextAvailable = VALID_VOICES.find((v) => !usedVoices.has(v));
      if (nextAvailable) voice = nextAvailable;
    }
    usedVoices.add(voice);

    const defaultX = idx === 0 ? -1.2 : idx === 1 ? 1.2 : idx === 2 ? -2.2 : 2.2;
    const defaultZ = idx < 2 ? 0.2 : -1.0;

    return {
      id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `char_${idx + 1}`,
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `Character ${idx + 1}`,
      voiceName: voice,
      skinColor: isHexColor(c.skinColor) ? c.skinColor : DEFAULT_SKIN_COLORS[idx % DEFAULT_SKIN_COLORS.length],
      shirtColor: isHexColor(c.shirtColor) ? c.shirtColor : DEFAULT_SHIRT_COLORS[idx % DEFAULT_SHIRT_COLORS.length],
      pantsColor: isHexColor(c.pantsColor) ? c.pantsColor : DEFAULT_PANTS_COLORS[idx % DEFAULT_PANTS_COLORS.length],
      hairColor: isHexColor(c.hairColor) ? c.hairColor : DEFAULT_HAIR_COLORS[idx % DEFAULT_HAIR_COLORS.length],
      hairStyle: VALID_HAIR.includes(c.hairStyle as HairStyle)
        ? (c.hairStyle as HairStyle)
        : VALID_HAIR[idx % VALID_HAIR.length],
      position: {
        x: clamp(safeNumber(rawPos.x, defaultX), -3.8, 3.8),
        y: 0, // Enforce y=0
        z: clamp(safeNumber(rawPos.z, defaultZ), -3.8, 3.8),
      },
      rotationY: safeNumber(c.rotationY, idx % 2 === 0 ? 0.6 : -0.6),
    };
  });

  const charIds = new Set(characters.map((c) => c.id));
  const rawEnv = (obj.environment && typeof obj.environment === 'object'
    ? obj.environment
    : {}) as Record<string, unknown>;

  const roomType: RoomType = VALID_ROOMS.includes(rawEnv.roomType as RoomType)
    ? (rawEnv.roomType as RoomType)
    : 'hallway';

  const rawProps = Array.isArray(rawEnv.props) ? rawEnv.props : [];
  const props: PropSpec[] = rawProps.slice(0, 14).map((pItem, idx) => {
    const p = (pItem && typeof pItem === 'object' ? pItem : {}) as Record<string, unknown>;
    const pType: PropType = VALID_PROPS.includes(p.type as PropType)
      ? (p.type as PropType)
      : 'desk';
    const rawPos = (p.position && typeof p.position === 'object' ? p.position : {}) as Record<string, unknown>;
    const rawDims = (p.dimensions && typeof p.dimensions === 'object'
      ? p.dimensions
      : {}) as Record<string, unknown>;
    const defDims = defaultPropDimensions(pType);

    return {
      id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `prop_${idx + 1}`,
      type: pType,
      position: {
        x: clamp(safeNumber(rawPos.x, -3.2 + (idx % 4) * 2.0), -4.2, 4.2),
        y: Math.max(0, safeNumber(rawPos.y, 0)),
        z: clamp(safeNumber(rawPos.z, -3.5), -4.3, 4.0),
      },
      rotationY: safeNumber(p.rotationY, 0),
      dimensions: {
        width: clamp(safeNumber(rawDims.width, defDims.width), 0.1, 3.2),
        height: clamp(safeNumber(rawDims.height, defDims.height), 0.04, 3.0),
        depth: clamp(safeNumber(rawDims.depth, defDims.depth), 0.1, 3.2),
      },
    };
  });

  const environment: EnvironmentSpec = {
    roomType,
    wallColor: isHexColor(rawEnv.wallColor) ? rawEnv.wallColor : '#e2e8f0',
    floorColor: isHexColor(rawEnv.floorColor) ? rawEnv.floorColor : '#64748b',
    lightingMood: VALID_MOODS.includes(rawEnv.lightingMood as EnvironmentSpec['lightingMood'])
      ? (rawEnv.lightingMood as EnvironmentSpec['lightingMood'])
      : 'bright_day',
    props,
  };

  const normalizedBeats: BeatSpec[] = rawBeats.slice(0, 16).map((bItem, idx) => {
    const b = (bItem && typeof bItem === 'object' ? bItem : {}) as Record<string, unknown>;
    const speakerId =
      typeof b.speakerId === 'string' && charIds.has(b.speakerId)
        ? b.speakerId
        : characters[idx % characters.length].id;

    const otherChar = characters.find((c) => c.id !== speakerId) ?? characters[0];
    const lookAtCharacterId =
      typeof b.lookAtCharacterId === 'string' && charIds.has(b.lookAtCharacterId)
        ? b.lookAtCharacterId
        : otherChar.id;

    const rawCam = (b.camera && typeof b.camera === 'object' ? b.camera : {}) as Record<string, unknown>;
    const shotType: ShotType = VALID_SHOTS.includes(rawCam.shotType as ShotType)
      ? (rawCam.shotType as ShotType)
      : idx === 0
        ? 'wide'
        : 'medium';
    const defCam = defaultCameraOffsets(shotType);
    const rawStart = (rawCam.startOffset && typeof rawCam.startOffset === 'object'
      ? rawCam.startOffset
      : {}) as Record<string, unknown>;
    const rawEnd = (rawCam.endOffset && typeof rawCam.endOffset === 'object'
      ? rawCam.endOffset
      : {}) as Record<string, unknown>;

    const targetCharacterId =
      typeof rawCam.targetCharacterId === 'string' && charIds.has(rawCam.targetCharacterId)
        ? rawCam.targetCharacterId
        : speakerId;

    const transcript = sanitizeTranscript(typeof b.transcript === 'string' ? b.transcript : '');
    const estimatedDur = computeFallbackDuration(transcript);
    const sfxCue =
      typeof b.sfxCue === 'string' && VALID_SFX_CUES.includes(b.sfxCue as SfxCueType)
        ? (b.sfxCue as SfxCueType)
        : undefined;
    const rawTilt = b.dutchTiltDeg;
    const parsedTilt = typeof rawTilt === 'number' ? rawTilt : Number(rawTilt);
    const dutchTiltDeg =
      rawTilt !== undefined && rawTilt !== null && rawTilt !== '' && Number.isFinite(parsedTilt)
        ? Number(clamp(parsedTilt, -12, 12).toFixed(1))
        : undefined;
    const narratorTag = typeof b.narratorTag === 'boolean' ? b.narratorTag : undefined;

    return {
      beatIndex: idx,
      speakerId,
      transcript,
      deliveryStyle:
        typeof b.deliveryStyle === 'string' && b.deliveryStyle.trim()
          ? b.deliveryStyle.trim()
          : 'dramatic and expressive',
      expression: VALID_EXPRESSIONS.includes(b.expression as ExpressionType)
        ? (b.expression as ExpressionType)
        : 'neutral',
      pose: VALID_POSES.includes(b.pose as PoseType) ? (b.pose as PoseType) : 'idle',
      lookAtCharacterId,
      camera: {
        shotType,
        startOffset: {
          x: clamp(safeNumber(rawStart.x, defCam.start.x), -4.0, 4.0),
          y: clamp(safeNumber(rawStart.y, defCam.start.y), 0.7, 3.5),
          z: clamp(safeNumber(rawStart.z, defCam.start.z), -3.5, 6.0),
        },
        endOffset: {
          x: clamp(safeNumber(rawEnd.x, defCam.end.x), -4.0, 4.0),
          y: clamp(safeNumber(rawEnd.y, defCam.end.y), 0.7, 3.5),
          z: clamp(safeNumber(rawEnd.z, defCam.end.z), -3.5, 6.0),
        },
        targetCharacterId,
      },
      startTime: 0,
      endTime: estimatedDur,
      duration: estimatedDur,
      ...(sfxCue ? { sfxCue } : {}),
      ...(dutchTiltDeg !== undefined ? { dutchTiltDeg } : {}),
      ...(narratorTag !== undefined ? { narratorTag } : {}),
    };
  });

  const { beats } = lockBeatTimings(
    normalizedBeats,
    normalizedBeats.map((b) => b.duration),
  );

  const endingEffect = normalizeEndingEffect(obj.endingEffect, characters, beats.length);
  const hookBanner = normalizeHookBanner(obj.hookBanner);

  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : 'Untitled Micro-Drama',
    logline:
      typeof obj.logline === 'string' && obj.logline.trim()
        ? obj.logline.trim()
        : 'A high-stakes 60-second confrontation unfolds.',
    environment,
    characters,
    beats,
    ...(endingEffect ? { endingEffect } : {}),
    ...(hookBanner ? { hookBanner } : {}),
  };
}
