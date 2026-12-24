import * as THREE from 'three';
import type {
  CharacterSpec,
  ExpressionType,
  MicroDramaBlueprint,
  PoseType,
  PropSpec,
  QaFixLog,
  Vec3,
} from '../types/drama';
import {
  normalizeEndingEffect,
  normalizeHookBanner,
  VALID_EXPRESSIONS,
  VALID_POSES,
  VALID_SFX_CUES,
} from './blueprintValidator.ts';

const ROOM_MARGIN = 3.8;
const MIN_CHAR_SPACING = 1.1;
const CHAR_RADIUS = 0.45;
const TARGET_HEAD_HEIGHT = 1.45;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function makePropBox(prop: PropSpec): THREE.Box3 {
  const halfW = prop.dimensions.width / 2 + 0.12;
  const halfD = prop.dimensions.depth / 2 + 0.12;
  const rotated = Math.abs(Math.sin(prop.rotationY)) > 0.5;
  const rx = rotated ? halfD : halfW;
  const rz = rotated ? halfW : halfD;

  return new THREE.Box3(
    new THREE.Vector3(prop.position.x - rx, prop.position.y, prop.position.z - rz),
    new THREE.Vector3(
      prop.position.x + rx,
      prop.position.y + prop.dimensions.height,
      prop.position.z + rz,
    ),
  );
}

function makeCharBox(pos: Vec3): THREE.Box3 {
  return new THREE.Box3(
    new THREE.Vector3(pos.x - CHAR_RADIUS, 0, pos.z - CHAR_RADIUS),
    new THREE.Vector3(pos.x + CHAR_RADIUS, 1.85, pos.z + CHAR_RADIUS),
  );
}

function isSpotClear(
  candidate: Vec3,
  otherChars: CharacterSpec[],
  propBoxes: THREE.Box3[],
): boolean {
  if (
    candidate.x < -ROOM_MARGIN ||
    candidate.x > ROOM_MARGIN ||
    candidate.z < -ROOM_MARGIN ||
    candidate.z > ROOM_MARGIN
  ) {
    return false;
  }

  for (const other of otherChars) {
    const dx = candidate.x - other.position.x;
    const dz = candidate.z - other.position.z;
    if (Math.hypot(dx, dz) < MIN_CHAR_SPACING) {
      return false;
    }
  }

  const candBox = makeCharBox(candidate);
  for (const box of propBoxes) {
    if (candBox.intersectsBox(box)) {
      return false;
    }
  }

  return true;
}

/**
 * Pure Stage 4 QA pass over blueprint data + optional Three.js occluders.
 * 1. Enforces character y=0 and [-3.8, 3.8] bounds.
 * 2. Resolves Box3 prop overlaps and < 1.1 unit character spacing via spiral search + atan2 re-orientation.
 * 3. Raycasts every beat's startOffset & endOffset toward target head (y=1.45) against occluder meshes.
 */
export function runStage4QaPass(
  blueprint: MicroDramaBlueprint,
  occluderMeshes: THREE.Object3D[] = [],
): { blueprint: MicroDramaBlueprint; fixes: QaFixLog[] } {
  const fixes: QaFixLog[] = [];
  const nextChars: CharacterSpec[] = blueprint.characters.map((c) => ({
    ...c,
    position: { ...c.position },
  }));

  const propBoxes = blueprint.environment.props.map(makePropBox);

  // 1. Floor & Bounds Check
  for (const char of nextChars) {
    const clampedX = clamp(char.position.x, -ROOM_MARGIN, ROOM_MARGIN);
    const clampedZ = clamp(char.position.z, -ROOM_MARGIN, ROOM_MARGIN);
    if (
      char.position.y !== 0 ||
      clampedX !== char.position.x ||
      clampedZ !== char.position.z
    ) {
      fixes.push({
        category: 'bounds',
        targetId: char.id,
        message: `Grounded ${char.name} to y=0 and clamped position to (${clampedX.toFixed(2)}, 0, ${clampedZ.toFixed(2)}).`,
      });
      char.position.x = clampedX;
      char.position.y = 0;
      char.position.z = clampedZ;
    }
  }

  // 2. Prop Collision & Character Spacing Check
  const nudgedIds = new Set<string>();
  for (let i = 0; i < nextChars.length; i++) {
    const char = nextChars[i];
    const placedChars = nextChars.slice(0, i);

    if (!isSpotClear(char.position, placedChars, propBoxes)) {
      let resolved: Vec3 | null = null;
      // Spiral search outward along X/Z plane
      for (let radius = 0.35; radius <= 4.5 && !resolved; radius += 0.35) {
        for (let step = 0; step < 16; step++) {
          const angle = (step / 16) * Math.PI * 2;
          const cand: Vec3 = {
            x: Number(clamp(char.position.x + Math.cos(angle) * radius, -ROOM_MARGIN, ROOM_MARGIN).toFixed(2)),
            y: 0,
            z: Number(clamp(char.position.z + Math.sin(angle) * radius, -ROOM_MARGIN, ROOM_MARGIN).toFixed(2)),
          };
          if (isSpotClear(cand, placedChars, propBoxes)) {
            resolved = cand;
            break;
          }
        }
      }

      if (resolved) {
        nudgedIds.add(char.id);
        fixes.push({
          category: 'collision',
          targetId: char.id,
          message: `Nudged ${char.name} from (${char.position.x.toFixed(2)}, ${char.position.z.toFixed(2)}) to clear spot (${resolved.x.toFixed(2)}, ${resolved.z.toFixed(2)}).`,
        });
        char.position = resolved;
      }
    }
  }

  // Re-orient nudged or mis-angled characters while keeping 3/4 face visibility toward camera (+Z)
  if (nextChars.length >= 2) {
    for (let i = 0; i < nextChars.length; i++) {
      const a = nextChars[i];
      const partner = nextChars[(i + 1) % nextChars.length];
      const targetAngle = clamp(
        Math.atan2(partner.position.x - a.position.x, partner.position.z - a.position.z),
        -1.05,
        1.05,
      );
      if (nudgedIds.has(a.id) || Math.abs(a.rotationY - targetAngle) > 2.4) {
        const rounded = Number(targetAngle.toFixed(3));
        if (Math.abs(a.rotationY - rounded) > 0.05) {
          a.rotationY = rounded;
          fixes.push({
            category: 'facing',
            targetId: a.id,
            message: `Re-oriented ${a.name} (rotationY=${rounded} rad) toward ${partner.name}.`,
          });
        }
      }
    }
  }

  // 3. Camera Line-of-Sight Raycast
  for (const obj of occluderMeshes) {
    obj.updateMatrixWorld(true);
  }
  const charMap = new Map(nextChars.map((c) => [c.id, c]));
  const raycaster = new THREE.Raycaster();
  const nextBeats = blueprint.beats.map((beat) => {
    const target = charMap.get(beat.camera.targetCharacterId) ?? nextChars[0];
    const headPos = new THREE.Vector3(
      target.position.x,
      TARGET_HEAD_HEIGHT,
      target.position.z,
    );

    const minDist =
      beat.camera.shotType === 'wide'
        ? 4.1
        : beat.camera.shotType === 'medium' || beat.camera.shotType === 'over_the_shoulder'
          ? 2.75
          : 2.35;

    const fixOffset = (offset: Vec3, label: 'startOffset' | 'endOffset'): Vec3 => {
      // Ensure front-facing +Z offset unless wide/OTS explicitly angles from side
      const safeZ = offset.z < 1.65 ? Math.max(offset.z, minDist * 0.9) : offset.z;
      const camWorld = new THREE.Vector3(
        target.position.x + offset.x,
        offset.y,
        target.position.z + safeZ,
      );

      // Keep camera inside stage envelope
      const boundedCam = new THREE.Vector3(
        clamp(camWorld.x, -4.4, 4.4),
        clamp(camWorld.y, 1.25, 2.95),
        clamp(camWorld.z, -4.2, 6.1),
      );

      // Anti-face-zoom check: push camera back if too close to target head
      const planarVec = new THREE.Vector3(
        boundedCam.x - target.position.x,
        0,
        boundedCam.z - target.position.z,
      );
      const planarDist = planarVec.length();
      if (planarDist < minDist) {
        if (planarDist < 0.05) {
          planarVec.set(0, 0, 1);
        } else {
          planarVec.normalize();
        }
        // Keep camera in +Z front hemisphere when backing off
        if (planarVec.z < 0.35) {
          planarVec.z = 0.85;
          planarVec.normalize();
        }
        boundedCam.x = clamp(target.position.x + planarVec.x * minDist, -4.4, 4.4);
        boundedCam.z = clamp(target.position.z + planarVec.z * minDist, -4.2, 6.1);
        fixes.push({
          category: 'camera_los',
          targetId: `beat_${beat.beatIndex}`,
          message: `Pulled Beat ${beat.beatIndex + 1} ${label} back to ${minDist.toFixed(2)}m to avoid tight face cropping.`,
        });
      }

      if (occluderMeshes.length > 0) {
        const dirToHead = new THREE.Vector3().subVectors(headPos, boundedCam);
        const totalDist = dirToHead.length();
        if (totalDist > 0.4) {
          dirToHead.normalize();
          raycaster.set(boundedCam, dirToHead);
          raycaster.near = 0.05;
          raycaster.far = totalDist - 0.35;
          const hits = raycaster.intersectObjects(occluderMeshes, true);
          if (hits.length > 0) {
            // Pull camera forward past the furthest occluder hit along the ray toward head
            const lastHit = hits[hits.length - 1];
            const advanceDist = Math.min(lastHit.distance + 0.35, Math.max(0, totalDist - 2.15));
            if (advanceDist > 0.1) {
              boundedCam.addScaledVector(dirToHead, advanceDist);
              fixes.push({
                category: 'camera_los',
                targetId: `beat_${beat.beatIndex}`,
                message: `Pulled Beat ${beat.beatIndex + 1} ${label} forward by ${advanceDist.toFixed(2)}m to clear ${lastHit.object.name || 'room geometry'}.`,
              });
            }
          }
        }
      }

      return {
        x: Number((boundedCam.x - target.position.x).toFixed(3)),
        y: Number(boundedCam.y.toFixed(3)),
        z: Number((boundedCam.z - target.position.z).toFixed(3)),
      };
    };

    const expression: ExpressionType = VALID_EXPRESSIONS.includes(beat.expression)
      ? beat.expression
      : 'neutral';
    const pose: PoseType = VALID_POSES.includes(beat.pose) ? beat.pose : 'idle';
    const sfxCue =
      beat.sfxCue && VALID_SFX_CUES.includes(beat.sfxCue) ? beat.sfxCue : undefined;
    const dutchTiltDeg =
      typeof beat.dutchTiltDeg === 'number' && Number.isFinite(beat.dutchTiltDeg)
        ? Number(clamp(beat.dutchTiltDeg, -12, 12).toFixed(1))
        : undefined;
    const narratorTag = typeof beat.narratorTag === 'boolean' ? beat.narratorTag : undefined;
    const {
      sfxCue: _ignoredSfx,
      dutchTiltDeg: _ignoredTilt,
      narratorTag: _ignoredNarrator,
      ...baseBeat
    } = beat;

    return {
      ...baseBeat,
      expression,
      pose,
      camera: {
        ...beat.camera,
        startOffset: fixOffset(beat.camera.startOffset, 'startOffset'),
        endOffset: fixOffset(beat.camera.endOffset, 'endOffset'),
      },
      ...(sfxCue ? { sfxCue } : {}),
      ...(dutchTiltDeg !== undefined ? { dutchTiltDeg } : {}),
      ...(narratorTag !== undefined ? { narratorTag } : {}),
    };
  });

  const normalizedEnding = normalizeEndingEffect(
    blueprint.endingEffect,
    nextChars,
    nextBeats.length,
  );
  const hookBanner = normalizeHookBanner(blueprint.hookBanner);
  const {
    endingEffect: _ignoredEnding,
    hookBanner: _ignoredHookBanner,
    ...baseBlueprint
  } = blueprint;

  return {
    blueprint: {
      ...baseBlueprint,
      characters: nextChars,
      beats: nextBeats,
      ...(normalizedEnding ? { endingEffect: normalizedEnding } : {}),
      ...(hookBanner ? { hookBanner } : {}),
    },
    fixes,
  };
}
