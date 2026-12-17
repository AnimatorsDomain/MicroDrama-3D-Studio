import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { EnvironmentSpec, PropSpec } from '../types/drama';
import { createFloorTextures, createWallTexture } from './materials';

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
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.1, 0.04),
    new THREE.Vector2(0.035, 0.08),
    new THREE.Vector2(0.035, 0.16),
    new THREE.Vector2(0.12, 0.25),
    new THREE.Vector2(0.14, 0.38),
    new THREE.Vector2(0.12, 0.38),
    new THREE.Vector2(0.09, 0.28),
    new THREE.Vector2(0, 0.25),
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
      emissiveIntensity: 0.55,
      roughness: 0.15,
    }),
  );
  screen.position.set(0, 0.11, 0.009);
  lidPivot.add(lid, screen);

  laptop.add(base, keyboard, lidPivot);
  return laptop;
}

function buildCompositeProp(
  spec: PropSpec,
  contactShadowTexture: THREE.Texture,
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

    // Kick-plate plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.08, D * 0.96), darkMetalMat);
    plinth.position.y = 0.04;
    group.add(plinth);

    // Recessed door panel + louver vents + nameplate + combination padlock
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

      // Stack of two colorful textbooks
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
      // Cafe/meeting table gets ceramic coffee mugs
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
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }),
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
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }),
      );
      pillow.position.set(px, 0.58, -D * 0.32);
      group.add(pillow);
    }
  } else if (spec.type === 'door') {
    const jambMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.62, metalness: 0.08 });
    const insetMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.68 });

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

    // Upper transom glass + lower recessed wood panel
    const doorGlass = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.52, H * 0.26, D * 0.66, 1, 0.008),
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.28,
        roughness: 0.15,
      }),
    );
    doorGlass.position.set(0, H * 0.74, 0);

    const lowerInset = new THREE.Mesh(
      new RoundedBoxGeometry(W * 0.62, H * 0.34, D * 0.64, 1, 0.01),
      insetMat,
    );
    lowerInset.position.set(0, H * 0.28, 0);

    // Metallic lever handle
    const rose = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12),
      trimMetalMat,
    );
    rose.rotation.x = Math.PI / 2;
    rose.position.set(W * 0.33, H * 0.47, D * 0.34);
    const lever = new THREE.Mesh(
      new RoundedBoxGeometry(0.12, 0.025, 0.03, 2, 0.008),
      trimMetalMat,
    );
    lever.position.set(W * 0.29, H * 0.47, D * 0.38);

    group.add(leftJamb, rightJamb, topJamb, doorPanel, doorGlass, lowerInset, rose, lever);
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
        emissiveIntensity: 0.6,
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
    color: 0xffffff,
    map: floorMap,
    bumpMap: floorBump,
    bumpScale: 0.025,
    roughness: 0.72,
    metalness: 0.06,
  });

  if (env.roomType === 'street') {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'ground_plane';
    group.add(ground);

    const curb = new THREE.Mesh(
      new RoundedBoxGeometry(18, 0.15, 0.45, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.82 }),
    );
    curb.position.set(0, 0.075, -3.9);
    curb.receiveShadow = true;
    group.add(curb);

    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.75 });
    for (let s = -3; s <= 3; s++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 1.35), stripeMat);
      stripe.position.set(s * 1.15, 0.02, -5.2);
      group.add(stripe);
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
      emissiveIntensity: 0.95,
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

    // Stylized city backdrop with storefront doors, signs, and striped awnings
    const buildingMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.3,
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
      for (const wy of [3.5, 4.4]) {
        for (const wx of [-0.65, 0.65]) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.08), windowGlowMat);
          win.position.set(bx + wx, wy, bz + 1.2);
          group.add(win);
        }
      }

      const sign = new THREE.Mesh(new RoundedBoxGeometry(bw * 0.68, 0.38, 0.12, 2, 0.03), windowGlowMat);
      sign.position.set(bx, 2.85, bz + 1.24);
      group.add(sign);

      const awning = new THREE.Mesh(
        new RoundedBoxGeometry(bw * 0.82, 0.14, 0.72, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: awningColors[i % awningColors.length], roughness: 0.6 }),
      );
      awning.position.set(bx, 2.35, bz + 1.48);
      awning.rotation.x = 0.25;
      group.add(awning);
    });
  } else {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(stageSize, stageSize), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = 'room_floor';
    group.add(floor);

    const wallTex = createWallTexture(env.wallColor, maxAnisotropy);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wallTex,
      roughness: 0.84,
      metalness: 0.02,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.5,
      metalness: 0.08,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.9,
      metalness: 0.02,
    });

    const half = stageSize / 2;

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(stageSize, stageSize), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallHeight;
    ceiling.name = 'room_ceiling';
    group.add(ceiling);

    const ceilingLightMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: env.lightingMood === 'golden_hour' ? '#fde68a' : '#f1f5f9',
      emissiveIntensity: 0.72,
      roughness: 0.2,
    });
    for (const lz of [-2.4, 0.6]) {
      const bezel = new THREE.Mesh(
        new RoundedBoxGeometry(2.74, 0.06, 0.82, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.4 }),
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

    // Baseboard & crown trim
    const backBase = new THREE.Mesh(new THREE.BoxGeometry(stageSize, 0.18, 0.29), trimMat);
    backBase.position.set(0, 0.09, -half + 0.02);
    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(stageSize, 0.14, 0.3), trimMat);
    backCrown.position.set(0, wallHeight - 0.07, -half + 0.03);
    group.add(backBase, backCrown);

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

    // Mullioned Window on left wall
    const winFrame = new THREE.Mesh(new RoundedBoxGeometry(0.14, 1.55, 1.85, 2, 0.02), trimMat);
    winFrame.position.set(-half + 0.15, 2.35, -0.8);
    group.add(winFrame);

    const winPaneColor =
      env.lightingMood === 'moody_night' || env.lightingMood === 'neon_dusk'
        ? '#1e1b4b'
        : '#bae6fd';
    const winPane = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.34, 1.64),
      new THREE.MeshStandardMaterial({
        color: winPaneColor,
        emissive: winPaneColor,
        emissiveIntensity: 0.55,
        roughness: 0.15,
      }),
    );
    winPane.position.set(-half + 0.19, 2.35, -0.8);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.38, 0.06), trimMat);
    mullionV.position.set(-half + 0.19, 2.35, -0.8);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 1.66), trimMat);
    mullionH.position.set(-half + 0.19, 2.35, -0.8);
    group.add(winPane, mullionV, mullionH);

    // Rich room-specific details
    if (env.roomType === 'hallway') {
      // Illuminated EXIT sign above back hallway wall
      const exitBox = new THREE.Mesh(
        new RoundedBoxGeometry(0.58, 0.24, 0.1, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35 }),
      );
      exitBox.position.set(2.35, 3.65, -half + 0.17);
      const exitGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.16, 0.04),
        new THREE.MeshStandardMaterial({
          color: '#ef4444',
          emissive: '#dc2626',
          emissiveIntensity: 0.9,
        }),
      );
      exitGlow.position.set(2.35, 3.65, -half + 0.21);
      group.add(exitBox, exitGlow);

      // Cork bulletin board with layered flyers & pushpins
      const boardFrame = new THREE.Mesh(
        new RoundedBoxGeometry(1.78, 1.18, 0.09, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.68 }),
      );
      boardFrame.position.set(0.5, 2.15, -half + 0.15);
      const cork = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.0, 0.04),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.9 }),
      );
      cork.position.set(0.5, 2.15, -half + 0.19);
      group.add(boardFrame, cork);

      const noteColors = ['#fef08a', '#fda4af', '#93c5fd', '#86efac', '#e9d5ff'];
      const pinMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3 });
      [
        [0.05, 2.35],
        [0.48, 2.28],
        [0.92, 2.32],
        [0.32, 1.92],
        [0.82, 1.95],
      ].forEach(([nx, ny], idx) => {
        const note = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.24, 0.02),
          new THREE.MeshStandardMaterial({ color: noteColors[idx % noteColors.length], roughness: 0.6 }),
        );
        note.position.set(nx, ny, -half + 0.22);
        note.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), pinMat);
        pin.position.set(nx, ny + 0.09, -half + 0.235);
        group.add(note, pin);
      });

      // School Trophy Case with glass front & LatheGeometry gold trophy
      const caseWood = new THREE.Mesh(
        new RoundedBoxGeometry(1.1, 1.65, 0.34, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#573619', roughness: 0.7 }),
      );
      caseWood.position.set(-1.35, 1.75, -half + 0.24);
      const trophy = new THREE.Mesh(
        createTrophyGeometry(),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.2, metalness: 0.88 }),
      );
      trophy.position.set(-1.35, 1.78, -half + 0.28);
      const glassDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.35, 0.02),
        new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.24,
          roughness: 0.08,
          metalness: 0.2,
        }),
      );
      glassDoor.position.set(-1.35, 1.75, -half + 0.42);
      group.add(caseWood, trophy, glassDoor);

      // Detailed wall clock with hour & minute hands
      const clockRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.06, 22),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.5 }),
      );
      clockRim.rotation.x = Math.PI / 2;
      clockRim.position.set(2.35, 3.02, -half + 0.16);
      const clockFace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.23, 0.07, 22),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
      );
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(2.35, 3.02, -half + 0.17);
      const handMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 });
      const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.02), handMat);
      hourHand.position.set(2.35, 3.06, -half + 0.21);
      const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), handMat);
      minHand.position.set(2.41, 3.02, -half + 0.21);
      group.add(clockRim, clockFace, hourHand, minHand);
    } else if (env.roomType === 'classroom') {
      const boardFrame = new THREE.Mesh(
        new RoundedBoxGeometry(3.75, 1.65, 0.09, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 }),
      );
      boardFrame.position.set(0, 2.25, -half + 0.15);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(3.55, 1.45, 0.06),
        new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.85 }),
      );
      board.position.set(0, 2.25, -half + 0.18);
      const tray = new THREE.Mesh(
        new RoundedBoxGeometry(3.75, 0.09, 0.18, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.68 }),
      );
      tray.position.set(0, 1.46, -half + 0.22);
      const chalkA = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.08, 8),
        new THREE.MeshStandardMaterial({ color: '#f8fafc' }),
      );
      chalkA.rotation.z = Math.PI / 2;
      chalkA.position.set(-0.6, 1.52, -half + 0.24);
      const eraser = new THREE.Mesh(
        new RoundedBoxGeometry(0.16, 0.045, 0.06, 1, 0.008),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }),
      );
      eraser.position.set(0.4, 1.53, -half + 0.24);
      group.add(boardFrame, board, tray, chalkA, eraser);
    } else if (env.roomType === 'cafe') {
      const menuFrame = new THREE.Mesh(
        new RoundedBoxGeometry(2.55, 1.22, 0.09, 2, 0.02),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 }),
      );
      menuFrame.position.set(0, 2.6, -half + 0.15);
      const menu = new THREE.Mesh(
        new THREE.BoxGeometry(2.36, 1.05, 0.06),
        new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.72 }),
      );
      menu.position.set(0, 2.6, -half + 0.18);
      const counter = new THREE.Mesh(
        new RoundedBoxGeometry(3.9, 0.96, 0.88, 2, 0.03),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 }),
      );
      counter.position.set(0, 0.48, -half + 0.66);
      counter.castShadow = true;
      counter.receiveShadow = true;

      // Chrome espresso machine + glass pastry dome on counter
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
          opacity: 0.35,
          roughness: 0.08,
        }),
      );
      dome.position.set(0.9, 0.97, -half + 0.64);
      group.add(menuFrame, menu, counter, espresso, dome);
      occluderMeshes.push(counter);

      // Warm hanging Edison pendant bulbs above counter
      const cordMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5 });
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 0.9,
      });
      for (const px of [-1.2, 0, 1.2]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8), cordMat);
        cord.position.set(px, wallHeight - 0.7, -half + 0.85);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 14), cordMat);
        shade.position.set(px, wallHeight - 1.4, -half + 0.85);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), bulbMat);
        bulb.position.set(px, wallHeight - 1.48, -half + 0.85);
        group.add(cord, shade, bulb);
      }
    } else if (env.roomType === 'bedroom') {
      const rug = new THREE.Mesh(
        new RoundedBoxGeometry(4.3, 0.03, 2.9, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#4f46e5', roughness: 0.92 }),
      );
      rug.position.set(0, 0.015, -0.2);
      rug.receiveShadow = true;

      const innerRug = new THREE.Mesh(
        new RoundedBoxGeometry(3.6, 0.035, 2.2, 2, 0.01),
        new THREE.MeshStandardMaterial({ color: '#6366f1', roughness: 0.9 }),
      );
      innerRug.position.set(0, 0.018, -0.2);

      const posterFrame = new THREE.Mesh(
        new RoundedBoxGeometry(1.18, 1.48, 0.05, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.45 }),
      );
      posterFrame.position.set(-1.5, 2.25, -half + 0.15);
      const poster = new THREE.Mesh(
        new THREE.BoxGeometry(1.04, 1.34, 0.03),
        new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.55 }),
      );
      poster.position.set(-1.5, 2.25, -half + 0.175);

      const shelf = new THREE.Mesh(
        new RoundedBoxGeometry(1.4, 0.07, 0.28, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.68 }),
      );
      shelf.position.set(1.4, 2.25, -half + 0.24);
      group.add(rug, innerRug, posterFrame, poster, shelf);
    }
  }

  for (const propSpec of env.props) {
    const propGroup = buildCompositeProp(propSpec, contactShadowTexture);
    group.add(propGroup);
    occluderMeshes.push(propGroup);
  }

  return { group, occluderMeshes };
}
