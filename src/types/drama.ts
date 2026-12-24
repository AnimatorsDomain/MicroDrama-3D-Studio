export type RoomType = 'classroom' | 'hallway' | 'bedroom' | 'cafe' | 'street';

export type PropType =
  | 'desk'
  | 'locker'
  | 'bed'
  | 'chair'
  | 'table'
  | 'door'
  | 'phone'
  | 'plant';

export type VoiceName = 'Puck' | 'Kore' | 'Aoede' | 'Fenrir' | 'Charon' | 'Zephyr';

export type HairStyle = 'blocky_short' | 'ponytail' | 'spiky' | 'bob';

export type ExpressionType =
  | 'neutral'
  | 'shocked'
  | 'angry'
  | 'smug'
  | 'sad'
  | 'sweating'
  | 'dumb'
  | 'laugh'
  | 'deadpan'
  | 'mindblown'
  | 'cry'
  | 'wink';

export const ALL_EXPRESSIONS: readonly ExpressionType[] = [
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

export type PoseType =
  | 'idle'
  | 'hands_on_head'
  | 'pointing'
  | 'holding_phone'
  | 'crossed_arms'
  | 'slumped'
  | 'wave'
  | 'shrug'
  | 'facepalm'
  | 'celebrate'
  | 'think';

export const ALL_POSES: readonly PoseType[] = [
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

export type EndingEffectPosition =
  | 'top_left'
  | 'top_right'
  | 'bottom_left'
  | 'bottom_right'
  | 'mid_left'
  | 'mid_right';

export const ALL_ENDING_POSITIONS: readonly EndingEffectPosition[] = [
  'top_left',
  'top_right',
  'bottom_left',
  'bottom_right',
  'mid_left',
  'mid_right',
];

export type ShotType =
  | 'wide'
  | 'medium'
  | 'closeup'
  | 'over_the_shoulder'
  | 'dramatic_zoom';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PropSpec {
  id: string;
  type: PropType;
  position: Vec3;
  rotationY: number;
  dimensions: {
    width: number;
    height: number;
    depth: number;
  };
}

export interface EnvironmentSpec {
  roomType: RoomType;
  wallColor: string;
  floorColor: string;
  lightingMood: 'bright_day' | 'golden_hour' | 'moody_night' | 'neon_dusk' | 'fluorescent';
  props: PropSpec[];
}

export type LockedVoiceProvider = 'elevenlabs' | 'openai' | 'gemini';

export interface LockedCharacterVoice {
  provider: LockedVoiceProvider;
  voiceId: string;
  voiceLabel: string;
}

export interface CharacterSpec {
  id: string;
  name: string;
  voiceName: VoiceName;
  skinColor: string;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  position: Vec3;
  rotationY: number;
  lockedVoice?: LockedCharacterVoice;
}

export interface CameraBeatSpec {
  shotType: ShotType;
  startOffset: Vec3;
  endOffset: Vec3;
  targetCharacterId: string;
}

export type SfxCueType =
  | 'vine_boom'
  | 'record_scratch'
  | 'pop'
  | 'whoosh'
  | 'boing'
  | 'ding'
  | 'bruh_buzz';

export const ALL_SFX_CUES: readonly SfxCueType[] = [
  'vine_boom',
  'record_scratch',
  'pop',
  'whoosh',
  'boing',
  'ding',
  'bruh_buzz',
];

export interface BeatSpec {
  beatIndex: number;
  speakerId: string;
  transcript: string;
  deliveryStyle: string;
  expression: ExpressionType;
  pose: PoseType;
  lookAtCharacterId: string;
  camera: CameraBeatSpec;
  startTime: number;
  endTime: number;
  duration: number;
  isFallbackAudio?: boolean;
  sfxCue?: SfxCueType;
  dutchTiltDeg?: number;
  narratorTag?: boolean;
}

export interface EndingEffectCardSpec {
  characterId: string;
  expression: ExpressionType;
  position: EndingEffectPosition;
  scale: number;
  tiltDeg: number;
  appearOffsetSec: number;
  caption?: string;
}

export interface EndingEffectSpec {
  type: 'grayscale_shock_collage';
  triggerBeatIndex: number;
  contrast?: number;
  vignette?: number;
  shakePx?: number;
  reactionCards: EndingEffectCardSpec[];
}

export type ExportResolutionPreset = '720p' | '1080p';

export interface MicroDramaBlueprint {
  title: string;
  logline: string;
  environment: EnvironmentSpec;
  characters: CharacterSpec[];
  beats: BeatSpec[];
  endingEffect?: EndingEffectSpec;
  hookBanner?: string;
}

export type StageStatus = 'pending' | 'running' | 'done' | 'error';

export interface PipelineStageState {
  stage: 1 | 2 | 3 | 4 | 5;
  title: string;
  subtitle: string;
  status: StageStatus;
  durationMs?: number;
  progressText?: string;
  logs: string[];
  error?: string;
}

export interface QaFixLog {
  category: 'bounds' | 'collision' | 'spacing' | 'facing' | 'camera_los';
  targetId: string;
  message: string;
}

export interface ScriptEvaluationResult {
  isDramaticHook: { probability: number; confidence: number };
  genreTone: { choice: string; confidence: number; probabilities: Record<string, number> };
  pacingScore: { score: number; normalized: number; topLabel: string; confidence: number };
  stagingScore: { score: number; normalized: number; topLabel: string; confidence: number };
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thoughtSummary?: string;
  suggestedPrompt?: string;
}

export type LlmProviderChoice = 'auto' | 'gemini' | 'openai';
export type TtsProviderChoice = 'auto' | 'elevenlabs' | 'openai' | 'gemini';

export interface ByokConfig {
  llmProvider: LlmProviderChoice;
  geminiKey: string;
  geminiModel: 'gemini-4-hydrogen' | 'gemini-4-neon' | 'gemini-3-flash-preview';
  openaiKey: string;
  openaiModel: 'gpt-4o-mini' | 'gpt-4.1-mini' | 'gpt-4o';
  ttsProvider: TtsProviderChoice;
  elevenLabsKey: string;
  elevenLabsModel: 'eleven_flash_v2_5' | 'eleven_multilingual_v2';
  rememberInBrowser: boolean;
}

export interface ServerKeyAvailability {
  gemini: boolean;
  openai: boolean;
  elevenlabs: boolean;
}

export interface ByokVerifyResult {
  gemini?: { ok: boolean; detail: string };
  openai?: { ok: boolean; detail: string };
  elevenlabs?: { ok: boolean; detail: string; voicesCount?: number };
}
