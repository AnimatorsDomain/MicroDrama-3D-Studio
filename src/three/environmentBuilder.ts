import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { EnvironmentSpec, PropSpec, RoomType } from '../types/drama';
import {
  createAwningStripeTexture,
  createChalkboardTexture,
  createClockFaceTexture,
  createDoorWarningTexture,
  createFloorTextures,
  createMenuBoardTexture,
  createNeonSignTexture,
  createPosterTexture,
  createThermostatTexture,
  createWallTexture,
} from './materials';

export interface BuiltEnvironment {
  group: THREE.Group;
  occluderMeshes: THREE.Object3D[];
}

function addContactShadow(
  parent: THREE.Group,
  width: number,
  depth: number,
  shadowTex: THREE.Texture,
): void {
  const geo = new THREE.PlaneGeometry(width * 1.25, depth * 1.25);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const plane = new THREE.Mesh(geo, mat);
  plane.position.y = 0.012;
  parent.add(plane);
}

function createLathePotGeometry(radius: number, height: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.65, 0),
    new THREE.Vector2(radius * 0.85, height * 0.45),
    new THREE.Vector2(radius * 1.02, height * 0.88),
    new THREE.Vector2(radius * 1.08, height * 0.94),
    new THREE.Vector2(radius * 0.96, height),
    new THREE.Vector2(radius * 0.86, height * 0.92),
    new THREE.Vector2(0, height * 0.86),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

function createTrophyGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.14, 0),
    new THREE.Vector2(0.12, 0.05),
    new THREE.Vector2(0.045, 0.1),
    new THREE.Vector2(0.045, 0.22),
    new THREE.Vector2(0.16, 0.34),
    new THREE.Vector2(0.18, 0.5),
    new THREE.Vector2(0.15, 0.5),
    new THREE.Vector2(0.11, 0.37),
    new THREE.Vector2(0, 0.32),
  ];
  return new THREE.LatheGeometry(pts, 16);
}

function createMugMesh(colorHex: string): THREE.Group {
  const mug = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.048, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.25, metalness: 0.05 }),
  );
  body.position.y = 0.055;
  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.01, 12),
    new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.2 }),
  );
  coffee.position.y = 0.102;
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.008, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.25 }),
  );
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.055, 0.058, 0);
  mug.add(body, coffee, handle);
  return mug;
}

function createOpenLaptopMesh(): THREE.Group {
  const laptop = new THREE.Group();
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.28,
    metalness: 0.72,
  });
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.02, 0.23, 2, 0.006), chassisMat);
  base.position.y = 0.01;
  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, 0.004, 0.12),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
  );
  keyboard.position.set(0, 0.021, -0.02);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.018, -0.11);
  lidPivot.rotation.x = -0.32;

  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.22, 0.014, 2, 0.005), chassisMat);
  lid.position.set(0, 0.11, 0);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.31, 0.185),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      roughness: 0.15,
    }),
  );
  screen.position.set(0, 0.11, 0.009);
  lidPivot.add(lid, screen);

  laptop.add(base, keyboard, lidPivot);
  return laptop;
}

function createFramedSign(params: {
  width: number;
  height: number;
  depth?: number;
  frameColor: string;
  texture: THREE.CanvasTexture;
  emissiveIntensity?: number;
}): THREE.Group {
  const { width, height, depth = 0.06, frameColor, texture, emissiveIntensity = 0 } = params;
  const g = new THREE.Group();

  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.1, height + 0.1, depth, 2, 0.015),
    new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.48, metalness: 0.18 }),
  );
  g.add(frame);

  const faceMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: emissiveIntensity > 0 ? 0.3 : 0.65,
    metalness: 0.04,
    ...(emissiveIntensity > 0
      ? {
          emissive: new THREE.Color('#ffffff'),
          emissiveMap: texture,
          emissiveIntensity,
        }
      : {}),
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
  face.position.z = depth / 2 + 0.004;
  g.add(face);
  return g;
}

function createAnalogClock(radius: number, maxAnisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.06, 24),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.55 }),
  );
  rim.rotation.x = Math.PI / 2;

  const clockTex = createClockFaceTexture(maxAnisotropy);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.86, 24),
    new THREE.MeshStandardMaterial({
      map: clockTex,
      roughness: 0.42,
      metalness: 0.02,
    }),
  );
  face.position.z = 0.032;
  g.add(rim, face);
  return g;
}

function createCorkBulletinBoard(
  width: number,
  height: number,
  maxAnisotropy: number,
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.14, height + 0.14, 0.08, 2, 0.018),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.68 }),
  );
  const corkTex = createPosterTexture('cork_notes', maxAnisotropy);
  const corkFace = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.035),
    new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.86 }),
  );
  corkFace.position.z = 0.03;
  g.add(frame, corkFace);

  // Tactile 3D sticky notes + pushpins popping off the cork surface
  const noteColors = ['#fef08a', '#fda4af', '#93c5fd', '#86efac', '#e9d5ff'];
  const pinColors = ['#ef4444', '#2563eb', '#16a34a', '#f59e0b'];
  const offsets: Array<[number, number, number]> = [
    [-width * 0.3, height * 0.2, 0.09],
    [0.0, height * 0.18, -0.06],
    [width * 0.29, height * 0.22, 0.07],
    [-width * 0.18, -height * 0.2, -0.08],
    [width * 0.2, -height * 0.18, 0.06],
  ];
  offsets.forEach(([nx, ny, rot], idx) => {
    const note = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.16, height * 0.24, 0.015),
      new THREE.MeshStandardMaterial({ color: noteColors[idx % noteColors.length], roughness: 0.65 }),
    );
    note.position.set(nx, ny, 0.055);
    note.rotation.z = rot;
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      new THREE.MeshStandardMaterial({ color: pinColors[idx % pinColors.length], roughness: 0.28 }),
    );
    pin.position.set(nx, ny + height * 0.09, 0.068);
    g.add(note, pin);
  });

  return g;
}

function createGlowLampMesh(shadeHex: string, emissiveHex: string): THREE.Group {
  const lamp = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.7 });
  const stemMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.25, metalness: 0.8 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 16), baseMat);
  base.position.y = 0.02;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.24, 12), stemMat);
  stem.position.y = 0.16;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.2, 0.22, 18),
    new THREE.MeshStandardMaterial({
      color: shadeHex,
      emissive: emissiveHex,
      emissiveIntensity: 0.85,
      roughness: 0.32,
    }),
  );
  shade.position.y = 0.34;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), stemMat);
  finial.position.y = 0.46;
  lamp.add(base, stem, shade, finial);
  return lamp;
}

function buildCompositeProp(
  spec: PropSpec,
  contactShadowTexture: THREE.Texture,
  roomType: RoomType,
  maxAnisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `prop_${spec.id}`;
  group.position.set(spec.position.x, spec.position.y, spec.position.z);
  group.rotation.y = spec.rotationY;

  const { width: W, height: H, depth: D } = spec.dimensions;

  const woodMat = new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.68, metalness: 0.05 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#7c4a21', roughness: 0.72, metalness: 0.04 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.74 });
  const lockerMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.36, metalness: 0.48 });
  const trimMetalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.84 });

  if (spec.type === 'locker') {
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(W, H, D, 2, 0.025),
      lockerMat,
    );
    body.position.y = H / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.08, D * 0.96), darkMetalMat);
    plinth.position.y = 0.04;
    group.add(plinth);

    const door = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.86, H * 0.88, 0.04, 2, 0.012),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4, metalness: 0.42 }),
    );
    door.position.set(0, H * 0.51, D / 2 + 0.008);
    group.add(door);

    for (let v = 0; v < 4; v++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(W * 0.48, 0.024, 0.028), darkMetalMat);
      vent.position.set(0, H * 0.82 - v * 0.055, D / 2 + 0.024);
      group.add(vent);
    }

    const nameplate = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.26, 0.08, 0.02, 1, 0.006),
      trimMetalMat,
    );
    nameplate.position.set(0, H * 0.64, D / 2 + 0.025);
    group.add(nameplate);

    const handle = new THREE.Mesh(
      new RoundedBoxGeometry(0.055, 0.16, 0.045, 2, 0.012),
      trimMetalMat,
    );
    handle.position.set(W * 0.3, H * 0.49, D / 2 + 0.032);
    group.add(handle);

    const lockDial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.7 }),
    );
    lockDial.rotation.x = Math.PI / 2;
    lockDial.position.set(W * 0.3, H * 0.41, D / 2 + 0.045);
    group.add(lockDial);
  } else if (spec.type === 'desk' || spec.type === 'table') {
    const top = new THREE.Mesh(
      new RoundedBoxGeometry(W, 0.075, D, 2, 0.022),
      woodMat,
    );
    top.position.y = H - 0.038;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    const apron = new THREE.Mesh(new RoundedBoxGeometry(W * 0.88, 0.08, D * 0.84, 2, 0.015), darkMetalMat);
    apron.position.y = H - 0.11;
    group.add(apron);

    const legGeo = new THREE.CylinderGeometry(0.036, 0.03, H - 0.08, 12);
    const footGeo = new THREE.CylinderGeometry(0.042, 0.045, 0.025, 12);
    const lx = W / 2 - 0.09;
    const lz = D / 2 - 0.09;
    for (const [x, z] of [
      [-lx, -lz],
      [lx, -lz],
      [-lx, lz],
      [lx, lz],
    ]) {
      const leg = new THREE.Mesh(legGeo, darkMetalMat);
      leg.position.set(x, (H - 0.08) / 2, z);
      leg.castShadow = true;
      const foot = new THREE.Mesh(footGeo, trimMetalMat);
      foot.position.set(x, 0.012, z);
      group.add(leg, foot);
    }

    if (spec.type === 'desk') {
      const laptop = createOpenLaptopMesh();
      laptop.position.set(-W * 0.14, H, 0.02);
      laptop.rotation.y = 0.18;
      group.add(laptop);

      const book1 = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.04, 0.18, 2, 0.008),
        new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.6 }),
      );
      book1.position.set(W * 0.25, H + 0.02, -0.04);
      book1.rotation.y = -0.15;
      const book2 = new THREE.Mesh(
        new RoundedBoxGeometry(0.22, 0.035, 0.17, 2, 0.008),
        new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.6 }),
      );
      book2.position.set(W * 0.24, H + 0.056, -0.04);
      book2.rotation.y = 0.08;
      group.add(book1, book2);
    } else {
      const mugA = createMugMesh('#f8fafc');
      mugA.position.set(-W * 0.18, H, 0.06);
      const mugB = createMugMesh('#f59e0b');
      mugB.position.set(W * 0.18, H, -0.06);
      mugB.rotation.y = 2.1;
      group.add(mugA, mugB);
    }
  } else if (spec.type === 'chair') {
    const seatH = H * 0.48;
    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(W, 0.07, D, 2, 0.025),
      woodMat,
    );
    seat.position.y = seatH;
    seat.castShadow = true;
    group.add(seat);

    const back = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.96, H * 0.44, 0.065, 2, 0.024),
      woodMat,
    );
    back.position.set(0, seatH + H * 0.28, -D / 2 + 0.035);
    back.rotation.x = -0.08;
    back.castShadow = true;
    group.add(back);

    const legGeo = new THREE.CylinderGeometry(0.028, 0.024, seatH, 10);
    const lx = W / 2 - 0.06;
    const lz = D / 2 - 0.06;
    for (const [x, z] of [
      [-lx, -lz],
      [lx, -lz],
      [-lx, lz],
      [lx, lz],
    ]) {
      const leg = new THREE.Mesh(legGeo, darkMetalMat);
      leg.position.set(x, seatH / 2, z);
      group.add(leg);
    }
  } else if (spec.type === 'bed') {
    const frame = new THREE.Mesh(
      new RoundedBoxGeometry(W, 0.28, D, 2, 0.03),
      darkWoodMat,
    );
    frame.position.y = 0.18;
    frame.castShadow = true;
    frame.receiveShadow = true;
    group.add(frame);

    const headboard = new THREE.Mesh(
      new RoundedBoxGeometry(W, H + 0.25, 0.11, 2, 0.03),
      darkWoodMat,
    );
    headboard.position.set(0, (H + 0.25) / 2, -D / 2 + 0.05);
    headboard.castShadow = true;
    group.add(headboard);

    const mattress = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.92, 0.24, D * 0.92, 3, 0.045),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }),
    );
    mattress.position.y = 0.42;
    group.add(mattress);

    const blanket = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.94, 0.25, D * 0.62, 3, 0.04),
      new THREE.MeshStandardMaterial({ color: '#6366f1', roughness: 0.8 }),
    );
    blanket.position.set(0, 0.43, D * 0.15);
    group.add(blanket);

    for (const px of [-W * 0.22, W * 0.22]) {
      const pillow = new THREE.Mesh(
        new RoundedBoxGeometry(W * 0.36, 0.12, 0.32, 3, 0.05),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 }),
      );
      pillow.position.set(px, 0.58, -D * 0.32);
      group.add(pillow);
    }
  } else if (spec.type === 'door') {
    const isForbiddenHallwayDoor = roomType === 'hallway';
    const jambMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: isForbiddenHallwayDoor ? '#b91c1c' : '#92400e',
      roughness: 0.55,
      metalness: 0.08,
    });
    const insetMat = new THREE.MeshStandardMaterial({
      color: isForbiddenHallwayDoor ? '#7f1d1d' : '#78350f',
      roughness: 0.65,
    });

    const leftJamb = new THREE.Mesh(new RoundedBoxGeometry(0.11, H, D + 0.07, 2, 0.015), jambMat);
    leftJamb.position.set(-W / 2, H / 2, 0);
    const rightJamb = new THREE.Mesh(new RoundedBoxGeometry(0.11, H, D + 0.07, 2, 0.015), jambMat);
    rightJamb.position.set(W / 2, H / 2, 0);
    const topJamb = new THREE.Mesh(new RoundedBoxGeometry(W + 0.14, 0.12, D + 0.08, 2, 0.015), jambMat);
    topJamb.position.set(0, H, 0);

    const doorPanel = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, H - 0.04, D * 0.6, 2, 0.015), leafMat);
    doorPanel.position.y = (H - 0.04) / 2;
    doorPanel.castShadow = true;
    doorPanel.receiveShadow = true;

    const doorGlass = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.52, H * 0.26, D * 0.66, 1, 0.008),
      new THREE.MeshStandardMaterial({
        color: isForbiddenHallwayDoor ? '#fca5a5' : '#bae6fd',
        emissive: isForbiddenHallwayDoor ? '#ef4444' : '#38bdf8',
        emissiveIntensity: isForbiddenHallwayDoor ? 0.35 : 0.22,
        roughness: 0.18,
      }),
    );
    doorGlass.position.set(0, H * 0.74, 0);

    const lowerInset = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.62, H * 0.34, D * 0.64, 1, 0.01),
      insetMat,
    );
    lowerInset.position.set(0, H * 0.28, 0);

    const rose = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12),
      trimMetalMat,
    );
    rose.rotation.x = Math.PI / 2;
    rose.position.set(W * 0.33, H * 0.47, D * 0.34);
    const lever = new THREE.Mesh(
      new RoundedBoxGeometry(0.12, 0.025, 0.03, 2, 0.008),
      isForbiddenHallwayDoor
        ? new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.24, metalness: 0.84 })
        : trimMetalMat,
    );
    lever.position.set(W * 0.29, H * 0.47, D * 0.38);

    group.add(leftJamb, rightJamb, topJamb, doorPanel, doorGlass, lowerInset, rose, lever);

    // Glowing red "DO NOT OPEN" plaque above hallway doors
    if (isForbiddenHallwayDoor) {
      const warnTex = createDoorWarningTexture('DO NOT OPEN', 'danger', maxAnisotropy);
      const plaque = createFramedSign({
        width: Math.max(0.96, W * 0.94),
        height: 0.34,
        depth: 0.08,
        frameColor: '#18181b',
        texture: warnTex,
        emissiveIntensity: 0.65,
      });
      plaque.position.set(0, H + 0.24, D * 0.2);
      group.add(plaque);

      // Dual red warning LED domes atop the plaque
      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 1.0,
        roughness: 0.2,
      });
      for (const bx of [-W * 0.36, W * 0.36]) {
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), beaconMat);
        beacon.position.set(bx, H + 0.46, D * 0.2);
        group.add(beacon);
      }
    }
  } else if (spec.type === 'plant') {
    const pot = new THREE.Mesh(
      createLathePotGeometry(W * 0.44, H * 0.36),
      new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.72 }),
    );
    pot.castShadow = true;
    group.add(pot);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(W * 0.36, W * 0.36, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: '#3f2e21', roughness: 0.95 }),
    );
    soil.position.y = H * 0.32;
    group.add(soil);

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, H * 0.3, 0),
      new THREE.Vector3(0.03, H * 0.55, 0.02),
      new THREE.Vector3(-0.02, H * 0.82, -0.01),
    ]);
    const stem = new THREE.Mesh(
      new THREE.TubeGeometry(stemCurve, 10, 0.032, 8, false),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 }),
    );
    group.add(stem);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.48 });
    const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.52 });
    for (let l = 0; l < 6; l++) {
      const leaf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(W * (0.24 + (l % 2) * 0.06), 1),
        l % 2 === 0 ? leafMat : leafDarkMat,
      );
      const angle = (l / 6) * Math.PI * 2;
      leaf.position.set(
        Math.cos(angle) * W * 0.2,
        H * (0.56 + (l % 3) * 0.14),
        Math.sin(angle) * W * 0.2,
      );
      leaf.scale.set(1.1, 0.85, 1.1);
      leaf.castShadow = true;
      group.add(leaf);
    }
  } else {
    const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 2, 0.01), darkMetalMat);
    body.position.y = H / 2;
    const screen = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.86, 0.01, D * 0.86, 1, 0.004),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.48,
        roughness: 0.15,
      }),
    );
    screen.position.y = H + 0.005;
    group.add(body, screen);
  }

  addContactShadow(group, W, D, contactShadowTexture);
  return group;
}

export function buildEnvironment(
  env: EnvironmentSpec,
  maxAnisotropy: number,
  contactShadowTexture: THREE.Texture,
): BuiltEnvironment {
  const group = new THREE.Group();
  group.name = 'studio_environment';
  const occluderMeshes: THREE.Object3D[] = [];

  const stageSize = 11.2;
  const wallHeight = 5.6;

  const { map: floorMap, bumpMap: floorBump } = createFloorTextures(
    env.roomType,
    env.floorColor,
    maxAnisotropy,
  );
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#d4dce6',
    map: floorMap,
    bumpMap: floorBump,
    bumpScale: 0.025,
    roughness: 0.65,
    metalness: 0.1,
  });

  if (env.roomType === 'street') {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'ground_plane';
    group.add(ground);

    // Sidewalk curb + alternating painted yellow & charcoal safety blocks
    const curb = new THREE.Mesh(
      new RoundedBoxGeometry(18, 0.15, 0.45, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82 }),
    );
    curb.position.set(0, 0.075, -3.9);
    curb.receiveShadow = true;
    group.add(curb);

    const yellowPaintMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 });
    const darkPaintMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 });
    const whitePaintMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.68 });

    for (let cx = -8; cx <= 8; cx += 1.0) {
      const curbStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.025, 0.46),
        Math.abs(cx) % 2 === 0 ? yellowPaintMat : darkPaintMat,
      );
      curbStripe.position.set(cx, 0.152, -3.9);
      group.add(curbStripe);
    }

    // Foreground painted yellow sidewalk safety warning line + side edge curbs (outside [-2.6, 2.6])
    for (let sx = -8.5; sx <= 8.5; sx += 0.85) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.015, 0.12), yellowPaintMat);
      dash.position.set(sx, 0.01, -3.55);
      group.add(dash);
    }
    for (const sideX of [-4.05, 4.05]) {
      const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.015, 5.8), yellowPaintMat);
      edgeLine.position.set(sideX, 0.01, -0.75);
      group.add(edgeLine);
    }

    // Crisp white zebra crosswalk bars + double yellow road centerline
    for (let s = -4; s <= 4; s++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.02, 1.55), whitePaintMat);
      stripe.position.set(s * 1.12, 0.016, -5.15);
      group.add(stripe);
    }
    for (const cz of [-6.2, -6.38]) {
      const centerLine = new THREE.Mesh(new THREE.BoxGeometry(20, 0.018, 0.1), yellowPaintMat);
      centerLine.position.set(0, 0.016, cz);
      group.add(centerLine);
    }

    // Wooden park bench on sidewalk
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.7 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.78 });
    const benchSeat = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.08, 0.5, 2, 0.02), benchWoodMat);
    benchSeat.position.set(-2.5, 0.46, -3.2);
    const benchBack = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.38, 0.07, 2, 0.02), benchWoodMat);
    benchBack.position.set(-2.5, 0.72, -3.43);
    benchBack.rotation.x = -0.14;
    for (const bx of [-3.1, -1.9]) {
      const leg = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.46, 0.46, 1, 0.01), poleMat);
      leg.position.set(bx, 0.23, -3.2);
      group.add(leg);
    }
    group.add(benchSeat, benchBack);

    // Gooseneck curved streetlamps via TubeGeometry
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fbbf24',
      emissiveIntensity: 0.92,
      roughness: 0.2,
    });
    for (const lx of [-4.2, 4.2]) {
      const dir = lx < 0 ? 1 : -1;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, 0, -3.7),
        new THREE.Vector3(lx, 3.2, -3.7),
        new THREE.Vector3(lx + dir * 0.25, 3.7, -3.7),
        new THREE.Vector3(lx + dir * 0.65, 3.55, -3.7),
      ]);
      const pole = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.055, 10, false), poleMat);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 12), poleMat);
      base.position.set(lx, 0.175, -3.7);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 14), poleMat);
      shade.position.set(lx + dir * 0.65, 3.55, -3.7);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), lampBulbMat);
      bulb.position.set(lx + dir * 0.65, 3.45, -3.7);
      group.add(pole, base, shade, bulb);
    }

    // Stylized city backdrop with storefront windows, glowing "24/7 MART" signs & striped awnings
    const buildingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.56,
      roughness: 0.28,
    });
    const awningColors = ['#e11d48', '#2563eb', '#059669', '#d97706'];
    const buildingPositions = [
      [-5.4, 5.8, -7.6, 2.9],
      [-1.9, 7.2, -8.8, 3.1],
      [2.1, 5.6, -8.0, 2.7],
      [5.6, 6.6, -7.4, 2.9],
    ];
    buildingPositions.forEach(([bx, bh, bz, bw], i) => {
      const bldg = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, 2.4, 2, 0.06), buildingMat);
      bldg.position.set(bx, bh / 2, bz);
      group.add(bldg);
      occluderMeshes.push(bldg);

      // Lit upper windows
      for (const wy of [3.55, 4.45]) {
        for (const wx of [-0.65, 0.65]) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.08), windowGlowMat);
          win.position.set(bx + wx, wy, bz + 1.2);
          group.add(win);
        }
      }

      // Ground-floor illuminated storefront window + neon signage
      const storefrontGlass = new THREE.Mesh(
        new RoundedBoxGeometry(bw * 0.78, 1.35, 0.08, 2, 0.02),
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          emissive: i === 2 ? '#0e7490' : '#1e3a8a',
          emissiveIntensity: 0.35,
          roughness: 0.2,
        }),
      );
      storefrontGlass.position.set(bx, 1.35, bz + 1.21);
      group.add(storefrontGlass);

      if (i === 2) {
        // Hero "24/7 MART" glowing storefront window sign + top marquee
        const martWinTex = createNeonSignTexture('24/7 MART', '#22d3ee', 'OPEN 24 HRS', maxAnisotropy);
        const martWindowSign = createFramedSign({
          width: bw * 0.68,
          height: 0.78,
          depth: 0.06,
          frameColor: '#09090b',
          texture: martWinTex,
          emissiveIntensity: 0.92,
        });
        martWindowSign.position.set(bx, 1.48, bz + 1.26);
        group.add(martWindowSign);

        const martMarqueeTex = createNeonSignTexture('24/7 MART', '#facc15', 'SNACKS & BLOX', maxAnisotropy);
        const martMarquee = createFramedSign({
          width: bw * 0.74,
          height: 0.44,
          depth: 0.1,
          frameColor: '#18181b',
          texture: martMarqueeTex,
          emissiveIntensity: 0.85,
        });
        martMarquee.position.set(bx, 2.88, bz + 1.25);
        group.add(martMarquee);
      } else if (i === 1) {
        const bloxStopTex = createNeonSignTexture('BLOX STOP', '#ec4899', 'VIP DEALS', maxAnisotropy);
        const bloxMarquee = createFramedSign({
          width: bw * 0.74,
          height: 0.46,
          depth: 0.1,
          frameColor: '#18181b',
          texture: bloxStopTex,
          emissiveIntensity: 0.82,
        });
        bloxMarquee.position.set(bx, 2.88, bz + 1.25);
        group.add(bloxMarquee);

        const pizzaWinTex = createNeonSignTexture('OPEN', '#4ade80', 'ARCADE', maxAnisotropy);
        const pizzaWinSign = createFramedSign({
          width: bw * 0.54,
          height: 0.62,
          depth: 0.06,
          frameColor: '#09090b',
          texture: pizzaWinTex,
          emissiveIntensity: 0.82,
        });
        pizzaWinSign.position.set(bx, 1.48, bz + 1.26);
        group.add(pizzaWinSign);
      } else {
        const sign = new THREE.Mesh(new RoundedBoxGeometry(bw * 0.68, 0.38, 0.12, 2, 0.03), windowGlowMat);
        sign.position.set(bx, 2.85, bz + 1.24);
        group.add(sign);
      }

      // Colorful striped awning + scalloped valance edge
      const stripeTex = createAwningStripeTexture(
        awningColors[i % awningColors.length],
        '#f8fafc',
        maxAnisotropy,
      );
      const awningMat = new THREE.MeshStandardMaterial({
        map: stripeTex,
        roughness: 0.54,
      });
      const awning = new THREE.Mesh(
        new RoundedBoxGeometry(bw * 0.84, 0.14, 0.76, 2, 0.035),
        awningMat,
      );
      awning.position.set(bx, 2.35, bz + 1.5);
      awning.rotation.x = 0.25;

      const valance = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.84, 0.18, 0.05),
        new THREE.MeshStandardMaterial({
          map: createAwningStripeTexture(awningColors[i % awningColors.length], '#f8fafc', maxAnisotropy),
          roughness: 0.54,
        }),
      );
      valance.position.set(bx, 2.2, bz + 1.84);
      group.add(awning, valance);
    });
  } else {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(stageSize, stageSize), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = 'room_floor';
    group.add(floor);

    const wallTex = createWallTexture(env.wallColor, maxAnisotropy);
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      map: wallTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#d8e0eb',
      roughness: 0.52,
      metalness: 0.08,
    });
    const wainscotColor =
      env.roomType === 'cafe'
        ? '#5c3419'
        : env.roomType === 'bedroom'
          ? '#312e81'
          : env.roomType === 'classroom'
            ? '#64748b'
            : '#475569';
    const wainscotMat = new THREE.MeshStandardMaterial({
      color: wainscotColor,
      roughness: 0.76,
      metalness: 0.04,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.92,
      metalness: 0.02,
    });

    const half = stageSize / 2;

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(stageSize, stageSize), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallHeight;
    ceiling.name = 'room_ceiling';
    group.add(ceiling);

    const ceilingLightMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: env.lightingMood === 'golden_hour' ? '#fde68a' : '#bae6fd',
      emissiveIntensity: 0.58,
      roughness: 0.22,
    });
    for (const lz of [-2.4, 0.6]) {
      const bezel = new THREE.Mesh(
        new RoundedBoxGeometry(2.74, 0.06, 0.82, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.45, metalness: 0.4 }),
      );
      bezel.position.set(0, wallHeight - 0.03, lz);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.05, 0.66), ceilingLightMat);
      panel.position.set(0, wallHeight - 0.045, lz);
      group.add(bezel, panel);
    }

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(stageSize, wallHeight, 0.25), wallMat);
    backWall.position.set(0, wallHeight / 2, -half);
    backWall.receiveShadow = true;
    backWall.name = 'back_wall';
    group.add(backWall);
    occluderMeshes.push(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, wallHeight, stageSize), wallMat);
    leftWall.position.set(-half, wallHeight / 2, 0);
    leftWall.receiveShadow = true;
    leftWall.name = 'left_wall';
    group.add(leftWall);
    occluderMeshes.push(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, wallHeight, stageSize), wallMat);
    rightWall.position.set(half, wallHeight / 2, 0);
    rightWall.receiveShadow = true;
    rightWall.name = 'right_wall';
    group.add(rightWall);
    occluderMeshes.push(rightWall);

    // Baseboard, lower wainscoting band, chair rail, and crown molding along all 3 walls
    const backBase = new THREE.Mesh(new THREE.BoxGeometry(stageSize, 0.18, 0.3), trimMat);
    backBase.position.set(0, 0.09, -half + 0.02);
    const backWainscot = new THREE.Mesh(new THREE.BoxGeometry(stageSize - 0.2, 0.96, 0.04), wainscotMat);
    backWainscot.position.set(0, 0.66, -half + 0.13);
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(stageSize, 0.08, 0.31), trimMat);
    backRail.position.set(0, 1.16, -half + 0.025);
    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(stageSize, 0.15, 0.32), trimMat);
    backCrown.position.set(0, wallHeight - 0.075, -half + 0.03);
    group.add(backBase, backWainscot, backRail, backCrown);

    for (const side of [-1, 1]) {
      const sideBase = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, stageSize), trimMat);
      sideBase.position.set(side * (half - 0.02), 0.09, 0);
      const sideWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.96, stageSize - 0.2), wainscotMat);
      sideWainscot.position.set(side * (half - 0.13), 0.66, 0);
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.08, stageSize), trimMat);
      sideRail.position.set(side * (half - 0.025), 1.16, 0);
      const sideCrown = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, stageSize), trimMat);
      sideCrown.position.set(side * (half - 0.03), wallHeight - 0.075, 0);
      group.add(sideBase, sideWainscot, sideRail, sideCrown);
    }

    // Mullioned Window on left wall
    const winFrame = new THREE.Mesh(new RoundedBoxGeometry(0.14, 1.55, 1.85, 2, 0.02), trimMat);
    winFrame.position.set(-half + 0.15, 2.35, -0.8);
    group.add(winFrame);

    const winPaneColor =
      env.lightingMood === 'moody_night' || env.lightingMood === 'neon_dusk'
        ? '#312e81'
        : '#38bdf8';
    const winPane = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.34, 1.64),
      new THREE.MeshStandardMaterial({
        color: winPaneColor,
        emissive: winPaneColor,
        emissiveIntensity: 0.48,
        roughness: 0.18,
      }),
    );
    winPane.position.set(-half + 0.19, 2.35, -0.8);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.38, 0.06), trimMat);
    mullionV.position.set(-half + 0.19, 2.35, -0.8);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 1.66), trimMat);
    mullionH.position.set(-half + 0.19, 2.35, -0.8);
    group.add(winPane, mullionV, mullionH);

    // Rich room-specific 9:16 wall & background set dressing
    if (env.roomType === 'hallway') {
      // Glowing red "EXIT" sign (crisp CanvasTexture)
      const exitTex = createDoorWarningTexture('EXIT', 'exit', maxAnisotropy);
      const exitSign = createFramedSign({
        width: 0.72,
        height: 0.28,
        depth: 0.1,
        frameColor: '#18181b',
        texture: exitTex,
        emissiveIntensity: 0.85,
      });
      exitSign.position.set(2.35, 3.72, -half + 0.17);
      group.add(exitSign);

      // Detailed analog wall clock below EXIT sign
      const clock = createAnalogClock(0.3, maxAnisotropy);
      clock.position.set(2.35, 2.98, -half + 0.16);
      group.add(clock);

      // Hallway "NO RUNNING!" and "WIN $10,000?" colorful posters
      const noRunPoster = createFramedSign({
        width: 0.96,
        height: 1.2,
        depth: 0.05,
        frameColor: '#18181b',
        texture: createPosterTexture('no_running', maxAnisotropy),
      });
      noRunPoster.position.set(-2.3, 2.92, -half + 0.16);
      group.add(noRunPoster);

      const winPoster = createFramedSign({
        width: 0.96,
        height: 1.2,
        depth: 0.05,
        frameColor: '#ca8a04',
        texture: createPosterTexture('win_10k', maxAnisotropy),
        emissiveIntensity: 0.14,
      });
      winPoster.position.set(1.35, 2.92, -half + 0.16);
      group.add(winPoster);

      // Cork bulletin board high above center door clearance
      const corkBoard = createCorkBulletinBoard(1.52, 0.94, maxAnisotropy);
      corkBoard.position.set(0.0, 3.85, -half + 0.16);
      group.add(corkBoard);

      // Fallback "DO NOT OPEN" wall plaque if hallway blueprint omits a door prop
      if (!env.props.some((p) => p.type === 'door')) {
        const doorWarn = createFramedSign({
          width: 1.25,
          height: 0.44,
          depth: 0.08,
          frameColor: '#18181b',
          texture: createDoorWarningTexture('DO NOT OPEN', 'danger', maxAnisotropy),
          emissiveIntensity: 0.65,
        });
        doorWarn.position.set(0.05, 2.7, -half + 0.17);
        group.add(doorWarn);
      }

      // School Trophy Case with gold shelf trim, navy velvet interior & gold trophies
      const caseWood = new THREE.Mesh(
        new RoundedBoxGeometry(1.06, 1.56, 0.34, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#573619', roughness: 0.68 }),
      );
      caseWood.position.set(-1.22, 2.25, -half + 0.24);
      const caseBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 1.38, 0.03),
        new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.85 }),
      );
      caseBack.position.set(-1.22, 2.25, -half + 0.14);

      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.22,
        metalness: 0.85,
      });
      const trophyShelf = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.26), goldTrimMat);
      trophyShelf.position.set(-1.22, 2.02, -half + 0.26);
      const trophyUpperTrim = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.36), goldTrimMat);
      trophyUpperTrim.position.set(-1.22, 3.04, -half + 0.24);
      const trophyLowerTrim = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.36), goldTrimMat);
      trophyLowerTrim.position.set(-1.22, 1.46, -half + 0.24);

      const trophy = new THREE.Mesh(
        createTrophyGeometry(),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.18, metalness: 0.9 }),
      );
      trophy.position.set(-1.32, 2.05, -half + 0.27);
      const miniTrophy = new THREE.Mesh(
        createTrophyGeometry(),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.88 }),
      );
      miniTrophy.scale.set(0.68, 0.68, 0.68);
      miniTrophy.position.set(-1.02, 2.05, -half + 0.27);

      const glassDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 1.38, 0.02),
        new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.18,
          roughness: 0.08,
          metalness: 0.2,
        }),
      );
      glassDoor.position.set(-1.22, 2.25, -half + 0.41);
      group.add(
        caseWood,
        caseBack,
        trophyShelf,
        trophyUpperTrim,
        trophyLowerTrim,
        trophy,
        miniTrophy,
        glassDoor,
      );

      // Side-wall hallway posters for angled OTS shots
      const leftPoster = createFramedSign({
        width: 1.0,
        height: 1.25,
        depth: 0.05,
        frameColor: '#18181b',
        texture: createPosterTexture('win_10k', maxAnisotropy),
      });
      leftPoster.rotation.y = Math.PI / 2;
      leftPoster.position.set(-half + 0.16, 2.65, -2.9);
      const rightPoster = createFramedSign({
        width: 1.0,
        height: 1.25,
        depth: 0.05,
        frameColor: '#18181b',
        texture: createPosterTexture('no_running', maxAnisotropy),
      });
      rightPoster.rotation.y = -Math.PI / 2;
      rightPoster.position.set(half - 0.16, 2.65, -2.6);
      group.add(leftPoster, rightPoster);
    } else if (env.roomType === 'classroom') {
      // Giant wall chalkboard with funny "2 + 2 = 5??" sketch + chalk & eraser tray
      const boardFrame = new THREE.Mesh(
        new RoundedBoxGeometry(3.45, 1.62, 0.09, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 }),
      );
      boardFrame.position.set(-0.55, 2.72, -half + 0.15);

      const chalkTex = createChalkboardTexture('classroom', maxAnisotropy);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(3.25, 1.44, 0.06),
        new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.88 }),
      );
      board.position.set(-0.55, 2.72, -half + 0.18);

      const tray = new THREE.Mesh(
        new RoundedBoxGeometry(3.45, 0.09, 0.2, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.68 }),
      );
      tray.position.set(-0.55, 1.9, -half + 0.23);

      const chalkColors = ['#f8fafc', '#fde047', '#fda4af'];
      chalkColors.forEach((cHex, ci) => {
        const chalk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, 0.09, 8),
          new THREE.MeshStandardMaterial({ color: cHex, roughness: 0.85 }),
        );
        chalk.rotation.z = Math.PI / 2;
        chalk.position.set(-1.35 + ci * 0.22, 1.96, -half + 0.25);
        group.add(chalk);
      });

      const eraser = new THREE.Mesh(
        new RoundedBoxGeometry(0.18, 0.055, 0.075, 1, 0.008),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }),
      );
      eraser.position.set(0.35, 1.97, -half + 0.25);
      const eraserTop = new THREE.Mesh(
        new RoundedBoxGeometry(0.18, 0.025, 0.075, 1, 0.004),
        new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.7 }),
      );
      eraserTop.position.set(0.35, 2.005, -half + 0.25);
      group.add(boardFrame, board, tray, eraser, eraserTop);

      // Round analog wall clock directly ABOVE the chalkboard
      const clock = createAnalogClock(0.34, maxAnisotropy);
      clock.position.set(-0.55, 3.96, -half + 0.16);
      group.add(clock);

      // Classroom PA intercom speaker box beside clock
      const speakerBox = new THREE.Mesh(
        new RoundedBoxGeometry(0.46, 0.34, 0.1, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.3 }),
      );
      speakerBox.position.set(-2.65, 3.65, -half + 0.17);
      const speakerGrille = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.22, 0.04),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
      );
      speakerGrille.position.set(-2.65, 3.65, -half + 0.21);
      const intercomLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.9 }),
      );
      intercomLed.position.set(-2.48, 3.74, -half + 0.22);
      group.add(speakerBox, speakerGrille, intercomLed);

      // Pinned cork bulletin board with colorful sticky notes
      const corkBoard = createCorkBulletinBoard(1.38, 1.12, maxAnisotropy);
      corkBoard.position.set(2.05, 2.78, -half + 0.16);
      group.add(corkBoard);

      // Right-wall classroom poster
      const rightPoster = createFramedSign({
        width: 1.0,
        height: 1.25,
        depth: 0.05,
        frameColor: '#18181b',
        texture: createPosterTexture('no_running', maxAnisotropy),
      });
      rightPoster.rotation.y = -Math.PI / 2;
      rightPoster.position.set(half - 0.16, 2.65, -2.5);
      group.add(rightPoster);
    } else if (env.roomType === 'cafe') {
      // Glowing "JAVA BLITZ" menu chalkboard behind counter ("$49 LATTE")
      const menuBoard = createFramedSign({
        width: 2.55,
        height: 1.26,
        depth: 0.09,
        frameColor: '#78350f',
        texture: createMenuBoardTexture(maxAnisotropy),
        emissiveIntensity: 0.42,
      });
      menuBoard.position.set(-0.32, 2.98, -half + 0.16);

      // Glowing Neon "OPEN" sign beside menu board
      const neonOpen = createFramedSign({
        width: 1.16,
        height: 0.58,
        depth: 0.08,
        frameColor: '#09090b',
        texture: createNeonSignTexture('OPEN', '#ec4899', 'FRESH COFFEE', maxAnisotropy),
        emissiveIntensity: 0.9,
      });
      neonOpen.position.set(1.82, 2.98, -half + 0.17);

      // Cozy left-side cafe donut promo poster
      const donutPoster = createFramedSign({
        width: 0.9,
        height: 1.12,
        depth: 0.05,
        frameColor: '#78350f',
        texture: createPosterTexture('cafe_special', maxAnisotropy),
      });
      donutPoster.position.set(-2.35, 2.92, -half + 0.16);
      group.add(menuBoard, neonOpen, donutPoster);

      // Counter behind hero stage (z ~ -4.94)
      const counter = new THREE.Mesh(
        new RoundedBoxGeometry(3.9, 0.96, 0.88, 2, 0.03),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 }),
      );
      counter.position.set(0, 0.48, -half + 0.66);
      counter.castShadow = true;
      counter.receiveShadow = true;

      // Chrome espresso machine + glass pastry dome with golden donut inside
      const espresso = new THREE.Mesh(
        new RoundedBoxGeometry(0.58, 0.44, 0.42, 2, 0.03),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.85 }),
      );
      espresso.position.set(-0.8, 1.18, -half + 0.64);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.3,
          roughness: 0.08,
        }),
      );
      dome.position.set(0.9, 0.97, -half + 0.64);
      const goldDonut = new THREE.Mesh(
        new THREE.TorusGeometry(0.095, 0.042, 10, 18),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.22, metalness: 0.82 }),
      );
      goldDonut.rotation.x = Math.PI / 2;
      goldDonut.position.set(0.9, 1.03, -half + 0.64);

      group.add(counter, espresso, dome, goldDonut);
      occluderMeshes.push(counter);

      // Warm pendant lamp globes along upper back wall
      const cordMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5 });
      const brassMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.28, metalness: 0.78 });
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 0.88,
        roughness: 0.22,
      });
      for (const px of [-2.1, -0.7, 0.7, 2.1]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.48, 8), cordMat);
        cord.position.set(px, wallHeight - 0.74, -half + 0.85);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 14), brassMat);
        shade.position.set(px, wallHeight - 1.48, -half + 0.85);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), bulbMat);
        bulb.position.set(px, wallHeight - 1.58, -half + 0.85);
        group.add(cord, shade, bulb);
      }
    } else if (env.roomType === 'bedroom') {
      // Cozy layered area rug (flat on floor, never blocks actors or LOS)
      const rug = new THREE.Mesh(
        new RoundedBoxGeometry(4.3, 0.03, 2.9, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#3730a3', roughness: 0.92 }),
      );
      rug.position.set(0, 0.015, -0.2);
      rug.receiveShadow = true;

      const innerRug = new THREE.Mesh(
        new RoundedBoxGeometry(3.6, 0.035, 2.2, 2, 0.01),
        new THREE.MeshStandardMaterial({ color: '#4f46e5', roughness: 0.9 }),
      );
      innerRug.position.set(0, 0.018, -0.2);
      group.add(rug, innerRug);

      // RGB LED glowing wall strip bars along ceiling & framing back wall
      const rgbColors = ['#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
      const channelMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.4 });
      const backStripChannel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 0.05), channelMat);
      backStripChannel.position.set(0, 4.18, -half + 0.16);
      group.add(backStripChannel);

      const segW = 6.6 / rgbColors.length;
      rgbColors.forEach((col, si) => {
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(segW - 0.04, 0.045, 0.04),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.98,
            roughness: 0.2,
          }),
        );
        seg.position.set(-3.3 + segW * (si + 0.5), 4.18, -half + 0.185);
        group.add(seg);
      });

      // Ceiling cove RGB LED strips on back/left/right upper edges
      const topBackLed = new THREE.Mesh(
        new THREE.BoxGeometry(10.4, 0.05, 0.05),
        new THREE.MeshStandardMaterial({
          color: '#22d3ee',
          emissive: '#22d3ee',
          emissiveIntensity: 0.85,
        }),
      );
      topBackLed.position.set(0, wallHeight - 0.22, -half + 0.17);
      const topLeftLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.05, 10.4),
        new THREE.MeshStandardMaterial({
          color: '#a855f7',
          emissive: '#a855f7',
          emissiveIntensity: 0.85,
        }),
      );
      topLeftLed.position.set(-half + 0.17, wallHeight - 0.22, 0);
      const topRightLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.05, 10.4),
        new THREE.MeshStandardMaterial({
          color: '#ec4899',
          emissive: '#ec4899',
          emissiveIntensity: 0.85,
        }),
      );
      topRightLed.position.set(half - 0.17, wallHeight - 0.22, 0);
      group.add(topBackLed, topLeftLed, topRightLed);

      // Vertical corner RGB LED bars framing the gaming wall
      for (const [vx, vCol] of [
        [-2.75, '#06b6d4'],
        [2.75, '#ec4899'],
      ] as const) {
        const vBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 2.85, 0.045),
          new THREE.MeshStandardMaterial({
            color: vCol,
            emissive: vCol,
            emissiveIntensity: 0.95,
          }),
        );
        vBar.position.set(vx, 2.75, -half + 0.17);
        group.add(vBar);
      }

      // Dual gaming posters (positioned to clear back doors/desks in 9:16 shots)
      const leftGamePoster = createFramedSign({
        width: 1.14,
        height: 1.32,
        depth: 0.05,
        frameColor: '#18181b',
        texture: createPosterTexture('gaming_pixel', maxAnisotropy),
        emissiveIntensity: 0.22,
      });
      leftGamePoster.position.set(-1.45, 3.06, -half + 0.16);

      const rightGamePoster = createFramedSign({
        width: 1.14,
        height: 1.32,
        depth: 0.05,
        frameColor: '#18181b',
        texture: createPosterTexture('gaming_boss', maxAnisotropy),
        emissiveIntensity: 0.2,
      });
      rightGamePoster.position.set(1.45, 3.06, -half + 0.16);
      group.add(leftGamePoster, rightGamePoster);

      // Center digital thermostat + floating shelf with mini glowing lamp
      const thermostat = createFramedSign({
        width: 0.56,
        height: 0.42,
        depth: 0.06,
        frameColor: '#334155',
        texture: createThermostatTexture('72°F', maxAnisotropy),
        emissiveIntensity: 0.58,
      });
      thermostat.position.set(0, 3.24, -half + 0.16);

      const shelf = new THREE.Mesh(
        new RoundedBoxGeometry(1.36, 0.07, 0.28, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.68 }),
      );
      shelf.position.set(0, 2.38, -half + 0.26);

      const shelfLamp = createGlowLampMesh('#fde047', '#fb923c');
      shelfLamp.scale.set(0.75, 0.75, 0.75);
      shelfLamp.position.set(0.42, 2.41, -half + 0.28);

      const gameBoxA = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.3, 0.07, 1, 0.01),
        new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 }),
      );
      gameBoxA.position.set(-0.36, 2.56, -half + 0.26);
      const gameBoxB = new THREE.Mesh(
        new RoundedBoxGeometry(0.22, 0.26, 0.07, 1, 0.01),
        new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.5 }),
      );
      gameBoxB.position.set(-0.14, 2.54, -half + 0.26);
      gameBoxB.rotation.z = -0.1;
      group.add(thermostat, shelf, shelfLamp, gameBoxA, gameBoxB);

      // Bedside nightstand + glowing bedside lamp tucked cleanly against back wall
      const nightstand = new THREE.Mesh(
        new RoundedBoxGeometry(0.58, 0.64, 0.48, 2, 0.025),
        new THREE.MeshStandardMaterial({ color: '#7c4a21', roughness: 0.7 }),
      );
      nightstand.position.set(2.45, 0.32, -half + 0.42);
      nightstand.castShadow = true;
      nightstand.receiveShadow = true;
      const bedsideLamp = createGlowLampMesh('#fed7aa', '#fb923c');
      bedsideLamp.position.set(2.45, 0.64, -half + 0.42);

      // Left-wall glowing bedside sconce lamp above bed corner
      const leftBedLamp = createGlowLampMesh('#fed7aa', '#fb923c');
      leftBedLamp.scale.set(0.8, 0.8, 0.8);
      leftBedLamp.position.set(-half + 0.32, 1.48, -3.45);
      group.add(nightstand, bedsideLamp, leftBedLamp);
    }
  }

  for (const propSpec of env.props) {
    const propGroup = buildCompositeProp(
      propSpec,
      contactShadowTexture,
      env.roomType,
      maxAnisotropy,
    );
    group.add(propGroup);
    occluderMeshes.push(propGroup);
  }

  return { group, occluderMeshes };
}
