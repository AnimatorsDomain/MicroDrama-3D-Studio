import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  BeatSpec,
  CharacterSpec,
  EndingEffectPosition,
  EndingEffectSpec,
  EnvironmentSpec,
  ExpressionType,
  MicroDramaBlueprint,
} from '../types/drama';
import { buildEnvironment } from './environmentBuilder';
import { RobloxCharacterRig } from './characterRig';
import { createContactShadowTexture } from './materials';

export const STAGE_BLUEPRINT_EVENT = 'microdrama:blueprint';

const stageByContainer = new WeakMap<HTMLElement, MicroDramaStage>();

export function getStageForMount(el: HTMLElement | null): MicroDramaStage | null {
  return el ? stageByContainer.get(el) ?? null : null;
}

export function resolveEndingTriggerTime(
  beats: BeatSpec[],
  endingEffect?: EndingEffectSpec | null,
): number | null {
  if (!endingEffect || endingEffect.type !== 'grayscale_shock_collage' || beats.length === 0) {
    return null;
  }
  const exact = beats.find((b) => b.beatIndex === endingEffect.triggerBeatIndex);
  if (exact) return exact.startTime;
  const clampedIdx = Math.max(0, Math.min(beats.length - 1, Math.round(endingEffect.triggerBeatIndex)));
  return beats[clampedIdx]?.startTime ?? null;
}

export function elasticPopScale(ageSec: number): number {
  if (ageSec <= 0) return 0;
  if (ageSec >= 0.42) return 1;
  const t = ageSec / 0.42;
  const c4 = (2 * Math.PI) / 3;
  const val = Math.pow(2, -9 * t) * Math.sin((t * 8 - 0.75) * c4) + 1;
  return Math.max(0, Math.min(1.28, val));
}

export const CAPTION_COLORS: Record<'normal' | 'emphasis' | 'panic' | 'money', string> = {
  normal: '#ffffff',
  emphasis: '#fde047',
  panic: '#ff4d4d',
  money: '#4ade80',
};

export function captionPopScale(chunkAgeSec: number): number {
  if (chunkAgeSec <= 0) return 1.15;
  if (chunkAgeSec >= 0.22) return 1.0;
  const t = chunkAgeSec / 0.22;
  return 1 + 0.15 * Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 1.8);
}

export interface EndingFrameMetrics {
  contrast: number;
  vignette: number;
  vignettePulse: number;
  flashAlpha: number;
  shakeX: number;
  shakeY: number;
  zoom: number;
  elapsedInEnding: number;
}

export function computeEndingFrameMetrics(
  endingEffect: EndingEffectSpec,
  elapsedInEnding: number,
  viewportWidth: number,
): EndingFrameMetrics {
  const safeElapsed = Math.max(0, elapsedInEnding);
  const contrast = THREE.MathUtils.clamp(endingEffect.contrast ?? 1.38, 0.8, 2.2);
  const vignette = THREE.MathUtils.clamp(endingEffect.vignette ?? 0.65, 0.0, 1.0);
  const vignettePulse = Math.min(0.96, vignette * (0.94 + 0.09 * Math.sin(safeElapsed * 5.2)));
  const flashAlpha =
    safeElapsed < 0.08 ? Math.pow(1 - safeElapsed / 0.08, 1.4) * 0.92 : 0;
  const shakePx = THREE.MathUtils.clamp(endingEffect.shakePx ?? 12, 0, 32);
  const scaleFactor = Math.max(0.35, viewportWidth / 720);
  const shakeDecay = safeElapsed < 0.26 ? Math.pow(1 - safeElapsed / 0.26, 1.8) : 0;
  return {
    contrast,
    vignette,
    vignettePulse,
    flashAlpha,
    shakeX: Math.sin(safeElapsed * 122) * shakePx * scaleFactor * shakeDecay,
    shakeY: Math.cos(safeElapsed * 151) * shakePx * scaleFactor * shakeDecay,
    zoom: 1 + Math.min(0.095, safeElapsed * 0.032),
    elapsedInEnding: safeElapsed,
  };
}

export function getReactionCardAnchor(
  position: EndingEffectPosition,
  isPortrait: boolean,
): { x: number; y: number } {
  switch (position) {
    case 'top_left':
      return { x: isPortrait ? 0.21 : 0.14, y: 0.21 };
    case 'top_right':
      return { x: isPortrait ? 0.79 : 0.86, y: 0.21 };
    case 'mid_left':
      return { x: isPortrait ? 0.19 : 0.13, y: 0.43 };
    case 'mid_right':
      return { x: isPortrait ? 0.81 : 0.87, y: 0.43 };
    case 'bottom_left':
      return { x: isPortrait ? 0.22 : 0.15, y: 0.64 };
    case 'bottom_right':
      return { x: isPortrait ? 0.78 : 0.85, y: 0.64 };
  }
}

const _camStart = new THREE.Vector3();
const _camEnd = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function cubicEaseInOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export interface StageFrameInput {
  time: number;
  isPlaying: boolean;
  mouthOpen: boolean;
  selectedCharacterId: string | null;
  manualCameraMode: boolean;
}

interface BackgroundNpcAgent {
  rig: RobloxCharacterRig;
  mode: 'walk' | 'phone' | 'chat';
  laneZ: number;
  minX: number;
  maxX: number;
  speed: number;
  phaseOffset: number;
  baseRotationY: number;
}

export class MicroDramaStage {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;
  public readonly isSoftwareGl: boolean;

  private container: HTMLElement;
  private resizeObserver: ResizeObserver;
  private envTex: THREE.Texture;
  private contactShadowTex: THREE.CanvasTexture;
  private sceneRoot: THREE.Group;
  private rigs = new Map<string, RobloxCharacterRig>();
  private npcs: BackgroundNpcAgent[] = [];
  private occluderMeshes: THREE.Object3D[] = [];
  private blueprint: MicroDramaBlueprint | null = null;
  private cutoutCache = new Map<string, HTMLCanvasElement>();

  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private frameId = 0;
  private disposed = false;
  private isExporting = false;
  private snapCameraNextFrame = false;
  private currentCameraRoll = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastClockTime = performance.now();
  private frameInputProvider: () => StageFrameInput;

  constructor(
    container: HTMLElement,
    frameInputProvider: () => StageFrameInput,
  ) {
    this.container = container;
    this.frameInputProvider = frameInputProvider;
    this.isSoftwareGl = detectSoftwareWebGL();
    stageByContainer.set(container, this);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      preserveDrawingBuffer: true, // Mandatory for canvas.captureStream() recording
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0f172a');
    this.scene.fog = new THREE.FogExp2('#0f172a', 0.025);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(0.6, 1.9, 4.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 1.35, 0);
    this.controls.enabled = false;
    this.controls.addEventListener('change', () => {
      if (this.frameInputProvider().manualCameraMode) {
        this.requestRender();
      }
    });

    // Studio PBR environment reflection via RoomEnvironment (restrained intensity so colors stay rich)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    this.contactShadowTex = createContactShadowTexture();

    // Calibrated 4-light Roblox-style rig (zero blown-out skin highlights, crisp color + B&W contrast)
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.46);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.55);
    this.keyLight.position.set(4.5, 7.5, 5.5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 6;
    this.keyLight.shadow.camera.bottom = -6;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.28);
    this.fillLight.position.set(-4.2, 2.8, 4.6);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.72);
    this.rimLight.position.set(-3.8, 4.2, -4.6);
    this.scene.add(this.rimLight);

    this.sceneRoot = new THREE.Group();
    this.scene.add(this.sceneRoot);

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(container);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public getBlueprint(): MicroDramaBlueprint | null {
    return this.blueprint;
  }

  public getCharacters(): CharacterSpec[] {
    return this.blueprint?.characters ?? [];
  }

  public getEndingEffect(): EndingEffectSpec | undefined {
    return this.blueprint?.endingEffect;
  }

  public getCharacterDisplayName(characterId: string): string {
    const match = this.blueprint?.characters.find((c) => c.id === characterId);
    if (match?.name) return match.name;
    return characterId.replace(/^char_/, '').replace(/_/g, ' ');
  }

  public getOccluderMeshes(): THREE.Object3D[] {
    return this.occluderMeshes;
  }

  public handleResize(): void {
    if (this.disposed || this.isExporting) return;
    const width = Math.max(this.container.clientWidth, 100);
    const height = Math.max(this.container.clientHeight, 100);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 58 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.applyTimelineFrame(this.frameInputProvider(), 0.016);
    this.renderer.render(this.scene, this.camera);
    this.requestRender();
  }

  public snapCamera(): void {
    this.snapCameraNextFrame = true;
  }

  /**
   * Locks viewport dimensions for deterministic frame-by-frame MP4 rendering without
   * ResizeObserver interference, returning a restore handle to return to interactive sizing.
   */
  public beginOfflineRender(width: number, height: number): { restore: () => void } {
    this.isExporting = true;
    this.snapCameraNextFrame = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.frameId = 0;
    this.renderBusy = false;

    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevSize = this.renderer.getSize(new THREE.Vector2());
    const prevControlsEnabled = this.controls.enabled;

    this.controls.enabled = false;
    this.renderer.setPixelRatio(1);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 58 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);

    return {
      restore: () => {
        this.isExporting = false;
        this.snapCameraNextFrame = true;
        this.controls.enabled = prevControlsEnabled;
        this.renderer.setPixelRatio(prevPixelRatio);
        this.renderer.setSize(prevSize.x, prevSize.y, false);
        this.handleResize();
      },
    };
  }

  public renderDeterministicFrame(
    time: number,
    dt: number,
    mouthOpen: boolean,
  ): HTMLCanvasElement {
    this.applyTimelineFrame(
      {
        time,
        isPlaying: true,
        mouthOpen,
        selectedCharacterId: null,
        manualCameraMode: false,
      },
      dt,
    );
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  public loadBlueprint(blueprint: MicroDramaBlueprint): void {
    this.disposeSceneGraph();
    this.blueprint = blueprint;
    this.applyLightingMood(blueprint.environment.lightingMood);

    const maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
    const builtEnv = buildEnvironment(
      blueprint.environment,
      maxAnisotropy,
      this.contactShadowTex,
    );
    this.sceneRoot.add(builtEnv.group);
    this.occluderMeshes = builtEnv.occluderMeshes;

    for (const charSpec of blueprint.characters) {
      const rig = new RobloxCharacterRig(charSpec, this.contactShadowTex);
      this.rigs.set(charSpec.id, rig);
      this.sceneRoot.add(rig.root);
    }

    this.spawnBackgroundPeople(blueprint.environment.roomType);

    // Ensure world matrices are computed before Stage 4 Raycaster QA runs
    this.sceneRoot.updateMatrixWorld(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.applyTimelineFrame(this.frameInputProvider(), 0.016);
    this.container.dispatchEvent(
      new CustomEvent(STAGE_BLUEPRINT_EVENT, { detail: this.blueprint }),
    );
    this.requestRender();
  }

  /**
   * Renders and caches a crisp square headshot of the given character in a specific expression
   * using isolated bright 3-point studio lighting without disrupting the live stage scene.
   */
  public captureCharacterCutout(
    characterId: string,
    expression: ExpressionType,
    size = 320,
  ): HTMLCanvasElement | null {
    if (this.disposed) return null;
    const rig = this.rigs.get(characterId);
    if (!rig) return null;

    const clampedSize = Math.max(64, Math.min(512, Math.round(size)));
    const cacheKey = `${characterId}::${expression}::${clampedSize}`;
    const cached = this.cutoutCache.get(cacheKey);
    if (cached) return cached;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = clampedSize;
    outCanvas.height = clampedSize;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    // Save rig & renderer state atomically
    const prevParent = rig.root.parent;
    const prevRootPos = rig.root.position.clone();
    const prevRootQuat = rig.root.quaternion.clone();
    const prevRootScale = rig.root.scale.clone();
    const prevPelvisPos = rig.pelvis.position.clone();
    const prevPelvisQuat = rig.pelvis.quaternion.clone();
    const prevTorsoQuat = rig.torso.quaternion.clone();
    const prevHeadQuat = rig.head.quaternion.clone();
    const prevLShRot = rig.leftShoulder.rotation.clone();
    const prevRShRot = rig.rightShoulder.rotation.clone();
    const prevLElRot = rig.leftElbow.rotation.clone();
    const prevRElRot = rig.rightElbow.rotation.clone();
    const prevRingVis = rig.selectionRing.visible;
    const prevPhoneVis = rig.phoneProp.visible;
    const prevFaceState = rig.faceController.getState();

    const prevSize = this.renderer.getSize(new THREE.Vector2());
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevShadowAutoUpdate = this.renderer.shadowMap.autoUpdate;
    const prevRenderTarget = this.renderer.getRenderTarget();

    const portraitScene = new THREE.Scene();
    portraitScene.environment = this.envTex;
    portraitScene.environmentIntensity = 0.36;
    const bgTint = new THREE.Color(rig.spec.shirtColor).lerp(
      new THREE.Color('#334155'),
      0.42,
    );
    portraitScene.background = bgTint;

    const portraitHemi = new THREE.HemisphereLight(0xffffff, 0x475569, 0.72);
    const portraitKey = new THREE.DirectionalLight(0xfffaf0, 1.32);
    portraitKey.position.set(2.2, 3.0, 3.6);
    const portraitRim = new THREE.DirectionalLight(0x7dd3fc, 0.56);
    portraitRim.position.set(-2.5, 2.2, 1.2);
    portraitScene.add(portraitHemi, portraitKey, portraitRim);

    const portraitCam = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    portraitCam.position.set(0.14, 1.82, 1.85);
    portraitCam.lookAt(0, 1.74, 0);

    try {
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.setRenderTarget(null);

      portraitScene.add(rig.root);
      rig.root.position.set(0, 0, 0);
      rig.root.quaternion.identity();
      rig.root.scale.set(1, 1, 1);
      rig.pelvis.position.set(0, 0.72, 0);
      rig.pelvis.quaternion.identity();
      rig.torso.quaternion.identity();
      rig.head.rotation.set(-0.02, 0.08, 0);
      rig.leftShoulder.rotation.set(0.06, 0, 0.12);
      rig.leftElbow.rotation.set(-0.18, 0, 0);
      rig.rightShoulder.rotation.set(0.06, 0, -0.12);
      rig.rightElbow.rotation.set(-0.18, 0, 0);
      rig.selectionRing.visible = false;
      rig.phoneProp.visible = false;
      rig.faceController.redraw(expression, false, false);
      rig.root.updateMatrixWorld(true);

      this.renderer.setPixelRatio(1);
      this.renderer.setSize(clampedSize, clampedSize, false);
      this.renderer.render(portraitScene, portraitCam);
      outCtx.drawImage(this.renderer.domElement, 0, 0, clampedSize, clampedSize);

      this.cutoutCache.set(cacheKey, outCanvas);
      return outCanvas;
    } catch {
      return null;
    } finally {
      portraitScene.remove(rig.root);
      if (prevParent) {
        prevParent.add(rig.root);
      }
      rig.root.position.copy(prevRootPos);
      rig.root.quaternion.copy(prevRootQuat);
      rig.root.scale.copy(prevRootScale);
      rig.pelvis.position.copy(prevPelvisPos);
      rig.pelvis.quaternion.copy(prevPelvisQuat);
      rig.torso.quaternion.copy(prevTorsoQuat);
      rig.head.quaternion.copy(prevHeadQuat);
      rig.leftShoulder.rotation.copy(prevLShRot);
      rig.rightShoulder.rotation.copy(prevRShRot);
      rig.leftElbow.rotation.copy(prevLElRot);
      rig.rightElbow.rotation.copy(prevRElRot);
      rig.selectionRing.visible = prevRingVis;
      rig.phoneProp.visible = prevPhoneVis;
      rig.faceController.redraw(
        prevFaceState.expression,
        prevFaceState.mouthOpen,
        prevFaceState.isBlinking,
      );

      this.renderer.setRenderTarget(prevRenderTarget);
      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(prevSize.x, prevSize.y, false);
      this.renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
      this.sceneRoot.updateMatrixWorld(true);
      this.renderer.render(this.scene, this.camera);
    }
  }

  private spawnBackgroundPeople(roomType: EnvironmentSpec['roomType']): void {
    const npcTemplates: Array<{
      id: string;
      skinColor: string;
      shirtColor: string;
      pantsColor: string;
      hairColor: string;
      hairStyle: 'blocky_short' | 'ponytail' | 'spiky' | 'bob';
      mode: 'walk' | 'phone' | 'chat';
      x: number;
      z: number;
      minX: number;
      maxX: number;
      speed: number;
      phase: number;
      rotY: number;
    }> =
      roomType === 'street'
        ? [
            { id: 'npc_1', skinColor: '#f3c6a5', shirtColor: '#10b981', pantsColor: '#1e293b', hairColor: '#3b2416', hairStyle: 'blocky_short', mode: 'walk', x: -2.2, z: -2.8, minX: -4.2, maxX: 4.2, speed: 1.05, phase: 1.2, rotY: 1.57 },
            { id: 'npc_2', skinColor: '#c68642', shirtColor: '#f97316', pantsColor: '#334155', hairColor: '#18181b', hairStyle: 'ponytail', mode: 'walk', x: 2.8, z: -4.3, minX: -4.4, maxX: 4.4, speed: 0.9, phase: 4.6, rotY: -1.57 },
            { id: 'npc_3', skinColor: '#f7d5ba', shirtColor: '#8b5cf6', pantsColor: '#0f172a', hairColor: '#78350f', hairStyle: 'bob', mode: 'phone', x: -3.2, z: -2.5, minX: -3.2, maxX: -3.2, speed: 0, phase: 0.4, rotY: 0.45 },
            { id: 'npc_4', skinColor: '#8d5524', shirtColor: '#eab308', pantsColor: '#1e293b', hairColor: '#18181b', hairStyle: 'spiky', mode: 'chat', x: 3.1, z: -2.6, minX: 3.1, maxX: 3.1, speed: 0, phase: 2.1, rotY: -0.5 },
          ]
        : roomType === 'cafe'
          ? [
              { id: 'npc_1', skinColor: '#e0ac69', shirtColor: '#059669', pantsColor: '#18181b', hairColor: '#18181b', hairStyle: 'ponytail', mode: 'chat', x: 0.3, z: -3.6, minX: 0.3, maxX: 0.3, speed: 0, phase: 0.5, rotY: 0.1 },
              { id: 'npc_2', skinColor: '#f3c6a5', shirtColor: '#6366f1', pantsColor: '#334155', hairColor: '#451a03', hairStyle: 'bob', mode: 'phone', x: -3.1, z: -2.7, minX: -3.1, maxX: -3.1, speed: 0, phase: 1.7, rotY: 0.65 },
              { id: 'npc_3', skinColor: '#8d5524', shirtColor: '#f43f5e', pantsColor: '#1e293b', hairColor: '#18181b', hairStyle: 'blocky_short', mode: 'walk', x: -1.8, z: -2.35, minX: -3.6, maxX: 3.6, speed: 0.78, phase: 2.8, rotY: 1.57 },
              { id: 'npc_4', skinColor: '#f7d5ba', shirtColor: '#14b8a6', pantsColor: '#334155', hairColor: '#78350f', hairStyle: 'spiky', mode: 'chat', x: 3.1, z: -2.75, minX: 3.1, maxX: 3.1, speed: 0, phase: 3.4, rotY: -0.55 },
            ]
          : roomType === 'bedroom'
            ? [
                { id: 'npc_1', skinColor: '#f3c6a5', shirtColor: '#22c55e', pantsColor: '#1e293b', hairColor: '#3b2416', hairStyle: 'spiky', mode: 'phone', x: -3.3, z: -2.8, minX: -3.3, maxX: -3.3, speed: 0, phase: 0.8, rotY: 0.7 },
                { id: 'npc_2', skinColor: '#d99b72', shirtColor: '#a855f7', pantsColor: '#334155', hairColor: '#18181b', hairStyle: 'ponytail', mode: 'chat', x: 3.15, z: -2.9, minX: 3.15, maxX: 3.15, speed: 0, phase: 2.3, rotY: -0.65 },
              ]
            : [
                // Hallway & Classroom bustling background students along the back locker corridor
                { id: 'npc_1', skinColor: '#f5cba7', shirtColor: '#10b981', pantsColor: '#1e293b', hairColor: '#3b2416', hairStyle: 'blocky_short', mode: 'walk', x: -2.2, z: -2.85, minX: -3.9, maxX: 3.9, speed: 0.92, phase: 1.4, rotY: 1.57 },
                { id: 'npc_2', skinColor: '#8d5524', shirtColor: '#8b5cf6', pantsColor: '#334155', hairColor: '#18181b', hairStyle: 'ponytail', mode: 'walk', x: 2.3, z: -3.25, minX: -3.7, maxX: 3.7, speed: 0.76, phase: 5.2, rotY: -1.57 },
                { id: 'npc_3', skinColor: '#f7d5ba', shirtColor: '#0ea5e9', pantsColor: '#1e293b', hairColor: '#78350f', hairStyle: 'bob', mode: 'phone', x: -3.25, z: -2.75, minX: -3.25, maxX: -3.25, speed: 0, phase: 0.9, rotY: 0.65 },
                { id: 'npc_4', skinColor: '#e0ac69', shirtColor: '#f97316', pantsColor: '#334155', hairColor: '#18181b', hairStyle: 'spiky', mode: 'chat', x: 3.2, z: -2.75, minX: 3.2, maxX: 3.2, speed: 0, phase: 2.7, rotY: -0.65 },
              ];

    for (const t of npcTemplates) {
      const rig = new RobloxCharacterRig(
        {
          id: t.id,
          name: t.id,
          voiceName: 'Puck',
          skinColor: t.skinColor,
          shirtColor: t.shirtColor,
          pantsColor: t.pantsColor,
          hairColor: t.hairColor,
          hairStyle: t.hairStyle,
          position: { x: t.x, y: 0, z: t.z },
          rotationY: t.rotY,
        },
        this.contactShadowTex,
      );
      rig.selectionRing.visible = false;
      this.sceneRoot.add(rig.root);
      this.npcs.push({
        rig,
        mode: t.mode,
        laneZ: t.z,
        minX: t.minX,
        maxX: t.maxX,
        speed: t.speed,
        phaseOffset: t.phase,
        baseRotationY: t.rotY,
      });
    }
  }

  public syncTransformsFromBlueprint(blueprint: MicroDramaBlueprint): void {
    this.blueprint = blueprint;
    for (const charSpec of blueprint.characters) {
      const rig = this.rigs.get(charSpec.id);
      if (rig) {
        rig.root.position.set(charSpec.position.x, 0, charSpec.position.z);
        rig.root.rotation.y = charSpec.rotationY;
      }
    }
    this.sceneRoot.updateMatrixWorld(true);
    this.applyTimelineFrame(this.frameInputProvider(), 0.016);
    this.container.dispatchEvent(
      new CustomEvent(STAGE_BLUEPRINT_EVENT, { detail: this.blueprint }),
    );
    this.requestRender();
  }

  private applyLightingMood(mood: EnvironmentSpec['lightingMood']): void {
    if (mood === 'golden_hour') {
      this.scene.background = new THREE.Color('#2d1e2f');
      this.scene.fog = new THREE.FogExp2('#2d1e2f', 0.024);
      this.keyLight.color.set('#ffd08a');
      this.keyLight.intensity = 1.65;
      this.fillLight.color.set('#93c5fd');
      this.fillLight.intensity = 0.26;
      this.hemiLight.color.set('#fed7aa');
      this.hemiLight.groundColor.set('#451a03');
      this.hemiLight.intensity = 0.42;
      this.rimLight.color.set('#fb7185');
      this.rimLight.intensity = 0.8;
    } else if (mood === 'moody_night') {
      this.scene.background = new THREE.Color('#090d1a');
      this.scene.fog = new THREE.FogExp2('#090d1a', 0.032);
      this.keyLight.color.set('#93c5fd');
      this.keyLight.intensity = 1.32;
      this.fillLight.color.set('#818cf8');
      this.fillLight.intensity = 0.28;
      this.hemiLight.color.set('#64748b');
      this.hemiLight.groundColor.set('#0f172a');
      this.hemiLight.intensity = 0.36;
      this.rimLight.color.set('#22d3ee');
      this.rimLight.intensity = 0.95;
    } else if (mood === 'neon_dusk') {
      this.scene.background = new THREE.Color('#131126');
      this.scene.fog = new THREE.FogExp2('#131126', 0.026);
      this.keyLight.color.set('#fde047');
      this.keyLight.intensity = 1.48;
      this.fillLight.color.set('#38bdf8');
      this.fillLight.intensity = 0.32;
      this.hemiLight.color.set('#a5b4fc');
      this.hemiLight.groundColor.set('#1e1b4b');
      this.hemiLight.intensity = 0.44;
      this.rimLight.color.set('#f43f5e');
      this.rimLight.intensity = 0.9;
    } else if (mood === 'fluorescent') {
      this.scene.background = new THREE.Color('#1e293b');
      this.scene.fog = new THREE.FogExp2('#1e293b', 0.02);
      this.keyLight.color.set('#fffdf8');
      this.keyLight.intensity = 1.5;
      this.fillLight.color.set('#bfdbfe');
      this.fillLight.intensity = 0.3;
      this.hemiLight.color.set('#e2e8f0');
      this.hemiLight.groundColor.set('#334155');
      this.hemiLight.intensity = 0.48;
      this.rimLight.color.set('#38bdf8');
      this.rimLight.intensity = 0.72;
    } else {
      // bright_day
      this.scene.background = new THREE.Color('#1e293b');
      this.scene.fog = new THREE.FogExp2('#1e293b', 0.018);
      this.keyLight.color.set('#fff3d6');
      this.keyLight.intensity = 1.55;
      this.fillLight.color.set('#fed7aa');
      this.fillLight.intensity = 0.28;
      this.hemiLight.color.set('#bae6fd');
      this.hemiLight.groundColor.set('#475569');
      this.hemiLight.intensity = 0.46;
      this.rimLight.color.set('#7dd3fc');
      this.rimLight.intensity = 0.72;
    }
  }

  public startLoop(): void {
    if (this.frameId) return;
    this.lastClockTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastClockTime) / 1000, 0.1);
      this.lastClockTime = now;

      const input = this.frameInputProvider();
      this.controls.enabled = input.manualCameraMode && !input.isPlaying;

      if (input.isPlaying) {
        this.applyTimelineFrame(input, dt);
        this.renderer.render(this.scene, this.camera);
        if (this.isSoftwareGl) {
          this.afterDraw(tick);
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
      } else {
        // When paused, idle gently if inspecting or settle on-demand
        this.frameId = 0;
      }
    };

    const input = this.frameInputProvider();
    if (input.isPlaying) {
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    } else {
      this.requestRender();
    }
  }

  public ensureLoopRunning(): void {
    const input = this.frameInputProvider();
    this.controls.enabled = input.manualCameraMode && !input.isPlaying;
    if (this.controls.enabled) {
      this.currentCameraRoll = 0;
      this.camera.up.set(0, 1, 0);
    }
    if (input.isPlaying && !this.frameId) {
      this.startLoop();
    } else if (!input.isPlaying) {
      this.applyTimelineFrame(input, 0.016);
      this.requestRender();
    }
  }

  public requestRender(): void {
    if (this.disposed || this.frameInputProvider().isPlaying) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = 0;
      this.renderDirty = false;
      if (this.disposed) return;
      const input = this.frameInputProvider();
      this.controls.enabled = input.manualCameraMode && !input.isPlaying;
      if (this.controls.enabled) {
        this.currentCameraRoll = 0;
        this.camera.up.set(0, 1, 0);
        this.controls.update();
      } else {
        this.applyTimelineFrame(input, 0.016);
      }
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  public applyTimelineFrame(input: StageFrameInput, dt: number): void {
    if (!this.blueprint || this.blueprint.beats.length === 0) return;

    const beats = this.blueprint.beats;
    let activeBeat: BeatSpec = beats[beats.length - 1];
    let inDramaticPause = false;

    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      if (input.time >= b.startTime && input.time <= b.endTime) {
        activeBeat = b;
        break;
      }
      if (i < beats.length - 1 && input.time > b.endTime && input.time < beats[i + 1].startTime) {
        activeBeat = b;
        inDramaticPause = true;
        break;
      }
      if (input.time < b.startTime) {
        activeBeat = b;
        break;
      }
    }

    const speakerRig = this.rigs.get(activeBeat.speakerId);
    const lookTargetRig = this.rigs.get(activeBeat.lookAtCharacterId);
    const beatElapsed = Math.max(0, input.time - activeBeat.startTime);
    const endingTriggerTime = resolveEndingTriggerTime(
      beats,
      this.blueprint.endingEffect,
    );
    const isFrozen = endingTriggerTime !== null && input.time >= endingTriggerTime;

    // Heightened bystander reactions when the speaker hits intense beats
    const bystanderExpr: ExpressionType =
      activeBeat.expression === 'mindblown' || activeBeat.expression === 'shocked'
        ? 'shocked'
        : activeBeat.expression === 'dumb'
          ? 'deadpan'
          : activeBeat.expression === 'angry'
            ? 'sweating'
            : 'neutral';
    const bystanderTorsoLean =
      activeBeat.expression === 'mindblown' || activeBeat.expression === 'shocked'
        ? -0.09
        : activeBeat.expression === 'dumb'
          ? 0.06
          : activeBeat.expression === 'angry'
            ? -0.05
            : 0;

    // Update each character rig
    for (const [charId, rig] of this.rigs.entries()) {
      const isSpeaker = charId === activeBeat.speakerId && !inDramaticPause;
      rig.selectionRing.visible = input.selectedCharacterId === charId && !input.isPlaying;

      let lookWorld: THREE.Vector3 | null = null;
      if (isSpeaker && lookTargetRig && lookTargetRig !== rig) {
        lookWorld = lookTargetRig.root.position;
      } else if (!isSpeaker && speakerRig && speakerRig !== rig) {
        lookWorld = speakerRig.root.position;
      }

      rig.setPoseAndMotion({
        dt,
        elapsed: input.time,
        isSpeaking: isSpeaker,
        mouthOpen: isFrozen ? false : input.mouthOpen,
        expression: isSpeaker ? activeBeat.expression : bystanderExpr,
        pose: isSpeaker ? activeBeat.pose : 'idle',
        lookAtWorldPos: lookWorld,
        beatElapsed,
        isFrozen,
      });

      if (!isFrozen && !isSpeaker && Math.abs(bystanderTorsoLean) > 0.001) {
        rig.torso.rotateX(bystanderTorsoLean);
      }
    }

    // Update ambient background people (walkers, phone scrollers, bystanders)
    for (const npc of this.npcs) {
      npc.rig.setNpcBehavior({
        elapsed: input.time,
        mode: npc.mode,
        laneZ: npc.laneZ,
        minX: npc.minX,
        maxX: npc.maxX,
        speed: npc.speed,
        phaseOffset: npc.phaseOffset,
        baseRotationY: npc.baseRotationY,
        isFrozen,
      });
    }

    // Crisp Camera Interpolation + 9:16 wide auto-fit + dramatic_zoom whip ease-in + micro Dutch roll
    if (!input.manualCameraMode || input.isPlaying) {
      const targetRig = this.rigs.get(activeBeat.camera.targetCharacterId) ?? speakerRig;
      if (targetRig) {
        const beatSpan = Math.max(activeBeat.endTime - activeBeat.startTime, 0.1);
        const progress = THREE.MathUtils.clamp(
          (input.time - activeBeat.startTime) / beatSpan,
          0,
          1,
        );
        const isDramaticZoom = activeBeat.camera.shotType === 'dramatic_zoom';
        const isWidePortrait =
          activeBeat.camera.shotType === 'wide' && this.camera.aspect < 0.85;
        const eased = isDramaticZoom
          ? progress >= 1
            ? 1
            : 1 - Math.pow(2, -7 * progress)
          : cubicEaseInOut(progress);

        let minCharX = targetRig.root.position.x;
        let maxCharX = targetRig.root.position.x;
        let avgCharZ = targetRig.root.position.z;
        if (isWidePortrait && this.rigs.size > 1) {
          minCharX = Infinity;
          maxCharX = -Infinity;
          let sumZ = 0;
          for (const r of this.rigs.values()) {
            minCharX = Math.min(minCharX, r.root.position.x);
            maxCharX = Math.max(maxCharX, r.root.position.x);
            sumZ += r.root.position.z;
          }
          avgCharZ = sumZ / this.rigs.size;
        }
        const focusX = isWidePortrait
          ? (minCharX + maxCharX) * 0.5
          : targetRig.root.position.x;
        const focusZ = isWidePortrait ? avgCharZ : targetRig.root.position.z;

        // Pull wide shots back on vertical 9:16 so outer trio members + arms stay comfortably in frame
        let wideMinZ = 0;
        if (isWidePortrait) {
          const halfSpan = Math.max(1.2, (maxCharX - minCharX) * 0.5 + 0.68);
          const halfVFov = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
          const tanHalfHFov = Math.max(0.2, Math.tan(halfVFov) * this.camera.aspect);
          wideMinZ = Math.min(7.8, halfSpan / tanHalfHFov);
        }

        _camStart.set(
          focusX + activeBeat.camera.startOffset.x,
          isWidePortrait
            ? Math.max(1.75, activeBeat.camera.startOffset.y)
            : activeBeat.camera.startOffset.y,
          focusZ + Math.max(activeBeat.camera.startOffset.z, wideMinZ),
        );
        _camEnd.set(
          focusX + activeBeat.camera.endOffset.x,
          isWidePortrait
            ? Math.max(1.68, activeBeat.camera.endOffset.y)
            : activeBeat.camera.endOffset.y,
          focusZ + Math.max(activeBeat.camera.endOffset.z, wideMinZ * 0.94),
        );
        _camPos.lerpVectors(_camStart, _camEnd, eased);

        const camDamp =
          this.snapCameraNextFrame || !input.isPlaying
            ? 1
            : 1 - Math.exp(-(isDramaticZoom ? 14 : 9) * Math.max(dt, 0.016));
        this.camera.position.lerp(_camPos, camDamp);

        _desiredLook.set(focusX, 1.32, focusZ);
        if (this.snapCameraNextFrame || _lookAtPos.lengthSq() === 0) {
          _lookAtPos.copy(_desiredLook);
        } else {
          _lookAtPos.lerp(_desiredLook, camDamp);
        }

        const explicitTilt = activeBeat.dutchTiltDeg;
        const altSign = activeBeat.beatIndex % 2 === 0 ? 1 : -1;
        const dutchDeg =
          typeof explicitTilt === 'number' && Number.isFinite(explicitTilt)
            ? THREE.MathUtils.clamp(explicitTilt, -12, 12)
            : isDramaticZoom
              ? altSign * 6.5
              : activeBeat.expression === 'mindblown' || activeBeat.expression === 'shocked'
                ? altSign * 5.0
                : activeBeat.expression === 'angry'
                  ? altSign * 3.5
                  : activeBeat.expression === 'dumb'
                    ? altSign * -2.8
                    : 0;
        const targetRollRad = THREE.MathUtils.degToRad(dutchDeg);
        this.currentCameraRoll =
          this.snapCameraNextFrame || !input.isPlaying
            ? targetRollRad
            : THREE.MathUtils.lerp(this.currentCameraRoll, targetRollRad, camDamp);

        this.snapCameraNextFrame = false;
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(_lookAtPos);
        if (Math.abs(this.currentCameraRoll) > 0.0005) {
          this.camera.rotateZ(this.currentCameraRoll);
        }
      }
    }
  }

  private disposeSceneGraph(): void {
    for (const rig of this.rigs.values()) {
      rig.dispose();
    }
    this.rigs.clear();
    for (const npc of this.npcs) {
      npc.rig.dispose();
    }
    this.npcs = [];
    this.occluderMeshes = [];
    this.cutoutCache.clear();

    this.sceneRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.bumpMap?.dispose();
          std.roughnessMap?.dispose();
          std.normalMap?.dispose();
          m.dispose();
        }
      }
    });

    while (this.sceneRoot.children.length > 0) {
      this.sceneRoot.remove(this.sceneRoot.children[0]);
    }
  }

  public dispose(): void {
    this.disposed = true;
    stageByContainer.delete(this.container);
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.disposeSceneGraph();
    this.contactShadowTex.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
