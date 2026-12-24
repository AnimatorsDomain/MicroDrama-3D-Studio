import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { CharacterSpec, ExpressionType, HairStyle, PoseType } from '../types/drama';
import { FaceTextureController } from './faceTexture';

const _targetLook = new THREE.Vector3();
const _localDir = new THREE.Vector3();
const _desiredHeadQuat = new THREE.Quaternion();
const _desiredTorsoQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();

const IRIS_PALETTE = ['#2563eb', '#3b2f2f', '#15803d', '#7c2d12', '#0f766e'];

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Detailed Articulated 3D Stylized Character Rig.
 * - Faces +Z in local space (rotation.y = 0 looks toward +Z).
 * - Multi-part beveled RoundedBoxGeometry torso/jacket/hoodie, 3D ears/nose,
 *   two-segment elbow/knee joints, sculpted hands with thumbs, 4-part sneakers,
 *   and character accessories (glasses, headphones, cap, backpack, lanyard).
 */
export class RobloxCharacterRig {
  public readonly spec: CharacterSpec;
  public readonly root: THREE.Group;
  public readonly pelvis: THREE.Group;
  public readonly torso: THREE.Group;
  public readonly head: THREE.Group;
  public readonly leftShoulder: THREE.Group;
  public readonly leftArm: THREE.Group;
  public readonly leftElbow: THREE.Group;
  public readonly rightShoulder: THREE.Group;
  public readonly rightArm: THREE.Group;
  public readonly rightElbow: THREE.Group;
  public readonly leftHip: THREE.Group;
  public readonly leftLeg: THREE.Group;
  public readonly leftKnee: THREE.Group;
  public readonly rightHip: THREE.Group;
  public readonly rightLeg: THREE.Group;
  public readonly rightKnee: THREE.Group;
  public readonly phoneProp: THREE.Group;
  public readonly selectionRing: THREE.Mesh;
  public readonly faceController: FaceTextureController;

  private baseTorsoY = 0.72;
  private lastPose: PoseType | null = null;
  private lastExpr: ExpressionType | null = null;
  private cutPopElapsed = 99;
  private lastNpcElapsed: number | null = null;
  private frozenNpcElapsed: number | null = null;

  constructor(spec: CharacterSpec, contactShadowTexture: THREE.Texture) {
    this.spec = spec;
    const seed = hashString(`${spec.id}_${spec.name}`);
    const irisColor = IRIS_PALETTE[seed % IRIS_PALETTE.length];
    this.faceController = new FaceTextureController(spec.skinColor, irisColor);

    this.root = new THREE.Group();
    this.root.name = `char_${spec.id}`;
    this.root.position.set(spec.position.x, 0, spec.position.z);
    this.root.rotation.y = spec.rotationY;

    // Grounded soft contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(0.58, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = 0.015;
    shadowDisc.name = 'contact_shadow';
    this.root.add(shadowDisc);

    // Subtle inspector selection highlight ring
    const ringGeo = new THREE.RingGeometry(0.46, 0.55, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.y = 0.022;
    this.selectionRing.visible = false;
    this.root.add(this.selectionRing);

    const skinMat = new THREE.MeshStandardMaterial({
      color: spec.skinColor,
      roughness: 0.62,
      metalness: 0.04,
    });
    const earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.skinColor).multiplyScalar(0.82),
      roughness: 0.7,
      metalness: 0.02,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: spec.shirtColor,
      roughness: 0.72,
      metalness: 0.06,
    });
    const shirtTrimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.shirtColor).multiplyScalar(0.68),
      roughness: 0.48,
      metalness: 0.14,
    });
    const innerTeeMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.82,
      metalness: 0.02,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: spec.pantsColor,
      roughness: 0.82,
      metalness: 0.05,
    });
    const pantsCuffMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.pantsColor).multiplyScalar(0.76),
      roughness: 0.85,
      metalness: 0.04,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: seed % 3 === 0 ? '#dc2626' : seed % 3 === 1 ? '#1e293b' : '#2563eb',
      roughness: 0.42,
      metalness: 0.1,
    });
    const shoeSoleMat = new THREE.MeshStandardMaterial({
      color: '#f4f4f5',
      roughness: 0.55,
      metalness: 0.05,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: spec.hairColor,
      roughness: 0.54,
      metalness: 0.08,
    });
    const metalAccentMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      roughness: 0.22,
      metalness: 0.85,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.2,
      metalness: 0.85,
    });

    // Pelvis joint at hip height (0.72)
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, this.baseTorsoY, 0);
    this.root.add(this.pelvis);

    const pelvisBlock = new THREE.Mesh(
      new RoundedBoxGeometry(0.62, 0.14, 0.34, 2, 0.04),
      pantsMat,
    );
    pelvisBlock.position.y = -0.02;
    pelvisBlock.castShadow = true;
    this.pelvis.add(pelvisBlock);

    // Sculpted belt + loops + metallic buckle
    const beltMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.65, 0.075, 0.365, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.42, metalness: 0.28 }),
    );
    beltMesh.position.y = 0.045;
    beltMesh.castShadow = true;
    this.pelvis.add(beltMesh);

    for (const lx of [-0.22, -0.09, 0.09, 0.22]) {
      const loop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.375), pantsCuffMat);
      loop.position.set(lx, 0.045, 0);
      this.pelvis.add(loop);
    }

    const buckleMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.12, 0.08, 0.04, 2, 0.012),
      metalAccentMat,
    );
    buckleMesh.position.set(0, 0.045, 0.185);
    this.pelvis.add(buckleMesh);

    // Torso joint (child of Pelvis)
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.08, 0);
    this.pelvis.add(this.torso);

    // Layered Jacket / Hoodie Torso
    const innerTorso = new THREE.Mesh(
      new RoundedBoxGeometry(0.63, 0.64, 0.34, 3, 0.05),
      innerTeeMat,
    );
    innerTorso.position.y = 0.32;
    innerTorso.castShadow = true;
    innerTorso.receiveShadow = true;
    this.torso.add(innerTorso);

    // Open front jacket / varsity sweater left + right panels & back panel
    const backJacket = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.63, 0.21, 3, 0.045),
      shirtMat,
    );
    backJacket.position.set(0, 0.325, -0.09);
    backJacket.castShadow = true;
    this.torso.add(backJacket);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(
        new RoundedBoxGeometry(0.245, 0.62, 0.18, 2, 0.035),
        shirtMat,
      );
      panel.position.set(side * 0.21, 0.325, 0.1);
      panel.castShadow = true;
      this.torso.add(panel);

      // Vertical jacket trim stripe / lapel
      const lapel = new THREE.Mesh(
        new RoundedBoxGeometry(0.042, 0.58, 0.03, 2, 0.01),
        shirtTrimMat,
      );
      lapel.position.set(side * 0.1, 0.33, 0.192);
      this.torso.add(lapel);
    }

    // Bottom ribbed hoodie/jacket hem + sculpted collar
    const hemRib = new THREE.Mesh(
      new RoundedBoxGeometry(0.69, 0.075, 0.38, 2, 0.025),
      shirtTrimMat,
    );
    hemRib.position.set(0, 0.045, 0);
    this.torso.add(hemRib);

    const collarRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.042, 10, 22),
      shirtTrimMat,
    );
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.set(0, 0.63, -0.01);
    this.torso.add(collarRing);

    // Chest pocket + school ID badge / lanyard
    const pocketMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.14, 0.03, 2, 0.01),
      shirtTrimMat,
    );
    pocketMesh.position.set(0.2, 0.42, 0.19);
    this.torso.add(pocketMesh);

    const badgeStrap = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.015, 8, 20, Math.PI * 1.1),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 }),
    );
    badgeStrap.position.set(0, 0.55, 0.155);
    badgeStrap.rotation.x = 0.28;
    badgeStrap.rotation.z = Math.PI;
    this.torso.add(badgeStrap);

    const idCard = new THREE.Mesh(
      new RoundedBoxGeometry(0.095, 0.12, 0.018, 2, 0.006),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
    );
    idCard.position.set(-0.08, 0.35, 0.195);
    this.torso.add(idCard);

    // Stylish compact backpack on main cast (non-NPCs)
    if (!spec.id.startsWith('npc_')) {
      const pack = new THREE.Mesh(
        new RoundedBoxGeometry(0.46, 0.5, 0.22, 3, 0.06),
        shirtTrimMat,
      );
      pack.position.set(0, 0.34, -0.27);
      pack.castShadow = true;
      this.torso.add(pack);

      const packPocket = new THREE.Mesh(
        new RoundedBoxGeometry(0.36, 0.24, 0.08, 2, 0.03),
        chromeMat,
      );
      packPocket.position.set(0, 0.22, -0.37);
      this.torso.add(packPocket);
    }

    // Head joint (child of Torso)
    this.head = new THREE.Group();
    this.head.position.set(0, 0.67, 0);
    this.torso.add(this.head);

    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.135, 0.12, 16),
      skinMat,
    );
    neckMesh.position.y = 0.03;
    this.head.add(neckMesh);

    // Sculpted beveled head block
    const headMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.5, 0.48, 0.48, 3, 0.065),
      skinMat,
    );
    headMesh.position.y = 0.3;
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.head.add(headMesh);

    // Crisp +Z face plate mapped cleanly onto front surface
    const headFaceMat = new THREE.MeshStandardMaterial({
      map: this.faceController.texture,
      roughness: 0.52,
      metalness: 0.03,
    });
    const facePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.39), headFaceMat);
    facePlate.position.set(0, 0.3, 0.242);
    this.head.add(facePlate);

    // 3D sculpted ears + subtle 3D nose
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new RoundedBoxGeometry(0.065, 0.13, 0.09, 2, 0.025),
        skinMat,
      );
      ear.position.set(side * 0.262, 0.29, -0.01);
      ear.castShadow = true;
      this.head.add(ear);

      const earInner = new THREE.Mesh(
        new RoundedBoxGeometry(0.02, 0.075, 0.05, 2, 0.01),
        earInnerMat,
      );
      earInner.position.set(side * 0.286, 0.29, -0.005);
      this.head.add(earInner);
    }

    const noseMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.062, 0.068, 0.055, 2, 0.02),
      skinMat,
    );
    noseMesh.position.set(0, 0.275, 0.254);
    this.head.add(noseMesh);

    // Multi-part hair + character accessories
    this.buildHair(spec.hairStyle, hairMat);
    if (!spec.id.startsWith('npc_')) {
      this.buildCharacterAccessory(seed, chromeMat, shirtTrimMat);
    }

    // Two-segment articulated Arms: Shoulder -> UpperArm -> Elbow -> Forearm + Hand
    this.leftShoulder = new THREE.Group();
    this.leftShoulder.position.set(0.45, 0.59, 0);
    this.torso.add(this.leftShoulder);
    this.leftArm = new THREE.Group();
    this.leftShoulder.add(this.leftArm);
    this.leftElbow = this.buildArmMeshes(
      this.leftArm,
      shirtMat,
      shirtTrimMat,
      skinMat,
      chromeMat,
      true,
    );

    this.rightShoulder = new THREE.Group();
    this.rightShoulder.position.set(-0.45, 0.59, 0);
    this.torso.add(this.rightShoulder);
    this.rightArm = new THREE.Group();
    this.rightShoulder.add(this.rightArm);
    this.rightElbow = this.buildArmMeshes(
      this.rightArm,
      shirtMat,
      shirtTrimMat,
      skinMat,
      chromeMat,
      false,
    );

    // Handheld phone prop anchored inside the Right Elbow's forearm hand
    this.phoneProp = this.buildHandheldPhone();
    this.phoneProp.position.set(0.02, -0.34, 0.11);
    this.phoneProp.rotation.set(-Math.PI / 4, 0, 0);
    this.phoneProp.visible = false;
    this.rightElbow.add(this.phoneProp);

    // Two-segment articulated Legs + 4-part Sneakers: Hip -> Thigh -> Knee -> Shin + Shoe
    this.leftHip = new THREE.Group();
    this.leftHip.position.set(0.165, 0, 0);
    this.pelvis.add(this.leftHip);
    this.leftLeg = new THREE.Group();
    this.leftHip.add(this.leftLeg);
    this.leftKnee = this.buildLegMeshes(
      this.leftLeg,
      pantsMat,
      pantsCuffMat,
      shoeMat,
      shoeSoleMat,
    );

    this.rightHip = new THREE.Group();
    this.rightHip.position.set(-0.165, 0, 0);
    this.pelvis.add(this.rightHip);
    this.rightLeg = new THREE.Group();
    this.rightHip.add(this.rightLeg);
    this.rightKnee = this.buildLegMeshes(
      this.rightLeg,
      pantsMat,
      pantsCuffMat,
      shoeMat,
      shoeSoleMat,
    );
  }

  private buildArmMeshes(
    armGroup: THREE.Group,
    shirtMat: THREE.Material,
    cuffMat: THREE.Material,
    skinMat: THREE.Material,
    watchMat: THREE.Material,
    hasWatch: boolean,
  ): THREE.Group {
    // Rounded shoulder cap
    const shoulderCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 14, 10),
      shirtMat,
    );
    shoulderCap.position.y = -0.02;
    shoulderCap.castShadow = true;
    armGroup.add(shoulderCap);

    // Upper sleeve
    const sleeve = new THREE.Mesh(
      new RoundedBoxGeometry(0.21, 0.28, 0.22, 2, 0.04),
      shirtMat,
    );
    sleeve.position.y = -0.15;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const cuff = new THREE.Mesh(
      new RoundedBoxGeometry(0.225, 0.055, 0.235, 2, 0.02),
      cuffMat,
    );
    cuff.position.y = -0.275;
    armGroup.add(cuff);

    // Articulated Elbow Pivot
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.295, 0);
    armGroup.add(elbow);

    const forearm = new THREE.Mesh(
      new RoundedBoxGeometry(0.175, 0.26, 0.185, 2, 0.035),
      skinMat,
    );
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    elbow.add(forearm);

    if (hasWatch) {
      const watchBand = new THREE.Mesh(
        new RoundedBoxGeometry(0.185, 0.045, 0.195, 2, 0.012),
        new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 }),
      );
      watchBand.position.y = -0.225;
      const watchDial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.038, 0.025, 12),
        watchMat,
      );
      watchDial.rotation.z = Math.PI / 2;
      watchDial.position.set(0.095, -0.225, 0);
      elbow.add(watchBand, watchDial);
    }

    // Sculpted palm + thumb + finger mitt
    const palm = new THREE.Mesh(
      new RoundedBoxGeometry(0.16, 0.11, 0.15, 2, 0.03),
      skinMat,
    );
    palm.position.y = -0.305;
    palm.castShadow = true;
    elbow.add(palm);

    const thumb = new THREE.Mesh(
      new RoundedBoxGeometry(0.055, 0.075, 0.06, 2, 0.02),
      skinMat,
    );
    thumb.position.set(0, -0.29, 0.085);
    thumb.rotation.x = 0.35;
    elbow.add(thumb);

    return elbow;
  }

  private buildLegMeshes(
    legGroup: THREE.Group,
    pantsMat: THREE.Material,
    cuffMat: THREE.Material,
    shoeMat: THREE.Material,
    soleMat: THREE.Material,
  ): THREE.Group {
    const thigh = new THREE.Mesh(
      new RoundedBoxGeometry(0.27, 0.31, 0.28, 2, 0.04),
      pantsMat,
    );
    thigh.position.y = -0.145;
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    legGroup.add(thigh);

    // Knee pivot
    const knee = new THREE.Group();
    knee.position.set(0, -0.29, 0);
    legGroup.add(knee);

    const shin = new THREE.Mesh(
      new RoundedBoxGeometry(0.255, 0.28, 0.265, 2, 0.04),
      pantsMat,
    );
    shin.position.y = -0.135;
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    // Rolled pant cuff
    const pantHem = new THREE.Mesh(
      new RoundedBoxGeometry(0.27, 0.05, 0.28, 2, 0.018),
      cuffMat,
    );
    pantHem.position.y = -0.265;
    knee.add(pantHem);

    // 4-part Sneaker
    const upper = new THREE.Mesh(
      new RoundedBoxGeometry(0.275, 0.11, 0.35, 2, 0.035),
      shoeMat,
    );
    upper.position.set(0, -0.34, 0.04);
    upper.castShadow = true;
    knee.add(upper);

    const toeCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.25, 0.075, 0.11, 2, 0.028),
      soleMat,
    );
    toeCap.position.set(0, -0.365, 0.17);
    knee.add(toeCap);

    const sole = new THREE.Mesh(
      new RoundedBoxGeometry(0.29, 0.045, 0.37, 2, 0.015),
      soleMat,
    );
    sole.position.set(0, -0.405, 0.045);
    knee.add(sole);

    const laces = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.02, 0.11),
      soleMat,
    );
    laces.position.set(0, -0.29, 0.1);
    laces.rotation.x = 0.22;
    knee.add(laces);

    return knee;
  }

  private buildHair(style: HairStyle, hairMat: THREE.Material): void {
    const hairGroup = new THREE.Group();
    hairGroup.position.y = 0.3;

    // Beveled sculpted hair crown
    const topCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.555, 0.155, 0.545, 3, 0.055),
      hairMat,
    );
    topCap.position.set(0, 0.255, -0.01);
    topCap.castShadow = true;
    hairGroup.add(topCap);

    // Back hair shell (-Z)
    const backCap = new THREE.Mesh(
      new RoundedBoxGeometry(0.54, 0.42, 0.13, 2, 0.04),
      hairMat,
    );
    backCap.position.set(0, 0.04, -0.235);
    backCap.castShadow = true;
    hairGroup.add(backCap);

    if (style === 'ponytail') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.078, 0.024, 8, 18),
        new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.4 }),
      );
      band.position.set(0, 0.14, -0.3);
      hairGroup.add(band);

      const tailUpper = new THREE.Mesh(
        new RoundedBoxGeometry(0.18, 0.22, 0.15, 2, 0.05),
        hairMat,
      );
      tailUpper.position.set(0, 0.06, -0.37);
      tailUpper.rotation.x = 0.34;
      tailUpper.castShadow = true;

      const tailLower = new THREE.Mesh(
        new RoundedBoxGeometry(0.14, 0.22, 0.12, 2, 0.045),
        hairMat,
      );
      tailLower.position.set(0, -0.1, -0.43);
      tailLower.rotation.x = 0.14;
      tailLower.castShadow = true;

      const bangsLeft = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.09, 0.1, 2, 0.03),
        hairMat,
      );
      bangsLeft.position.set(-0.13, 0.21, 0.23);
      bangsLeft.rotation.z = 0.14;

      const bangsRight = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.09, 0.1, 2, 0.03),
        hairMat,
      );
      bangsRight.position.set(0.13, 0.21, 0.23);
      bangsRight.rotation.z = -0.14;

      hairGroup.add(tailUpper, tailLower, bangsLeft, bangsRight);
    } else if (style === 'spiky') {
      const spikes: Array<[number, number, number, number, number]> = [
        [-0.17, 0.34, 0.11, 0.22, 0.2],
        [-0.04, 0.38, 0.14, 0.28, 0.05],
        [0.11, 0.36, 0.12, 0.24, -0.16],
        [0.2, 0.31, 0.02, 0.1, -0.32],
        [-0.2, 0.31, 0.0, 0.1, 0.32],
        [-0.1, 0.37, -0.06, -0.15, 0.12],
        [0.09, 0.37, -0.08, -0.18, -0.12],
        [0.0, 0.34, -0.18, -0.28, 0],
      ];
      const spikeGeo = new THREE.ConeGeometry(0.088, 0.21, 6);
      for (const [sx, sy, sz, rx, rz] of spikes) {
        const spike = new THREE.Mesh(spikeGeo, hairMat);
        spike.position.set(sx, sy, sz);
        spike.rotation.set(rx, 0, rz);
        spike.castShadow = true;
        hairGroup.add(spike);
      }
    } else if (style === 'bob') {
      for (const side of [-1, 1]) {
        const lock = new THREE.Mesh(
          new RoundedBoxGeometry(0.11, 0.44, 0.44, 2, 0.04),
          hairMat,
        );
        lock.position.set(side * 0.265, -0.01, -0.035);
        lock.castShadow = true;
        hairGroup.add(lock);
      }
      const bangs = new THREE.Mesh(
        new RoundedBoxGeometry(0.52, 0.1, 0.11, 2, 0.035),
        hairMat,
      );
      bangs.position.set(0, 0.21, 0.245);
      hairGroup.add(bangs);
    } else {
      // blocky_short with layered sweep + sideburns
      const sweep = new THREE.Mesh(
        new RoundedBoxGeometry(0.49, 0.1, 0.14, 2, 0.035),
        hairMat,
      );
      sweep.position.set(0.02, 0.22, 0.225);
      sweep.rotation.z = -0.06;
      hairGroup.add(sweep);

      for (const side of [-1, 1]) {
        const sideburn = new THREE.Mesh(
          new RoundedBoxGeometry(0.06, 0.18, 0.14, 2, 0.02),
          hairMat,
        );
        sideburn.position.set(side * 0.25, 0.1, 0.08);
        hairGroup.add(sideburn);
      }
    }

    this.head.add(hairGroup);
  }

  private buildCharacterAccessory(
    seed: number,
    chromeMat: THREE.Material,
    accentMat: THREE.Material,
  ): void {
    const variant = seed % 3;
    if (variant === 0) {
      // Stylish rimmed glasses
      const frameMat = new THREE.MeshStandardMaterial({
        color: '#18181b',
        roughness: 0.25,
        metalness: 0.55,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
      });
      for (const lx of [-0.095, 0.095]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.01, 8, 18), frameMat);
        rim.position.set(lx, 0.315, 0.258);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 16), lensMat);
        lens.position.set(lx, 0.315, 0.256);
        this.head.add(rim, lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), frameMat);
      bridge.position.set(0, 0.322, 0.258);
      this.head.add(bridge);
    } else if (variant === 1) {
      // Over-ear studio headphones resting around neck
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.19, 0.022, 8, 22, Math.PI * 1.15),
        chromeMat,
      );
      band.position.set(0, 0.61, 0.01);
      band.rotation.x = Math.PI / 2 - 0.32;
      band.rotation.z = -0.15;
      this.torso.add(band);

      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.065, 0.05, 14),
          accentMat,
        );
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * 0.175, 0.59, 0.14);
        this.torso.add(cup);
      }
    }
  }

  private buildHandheldPhone(): THREE.Group {
    const group = new THREE.Group();
    const chassis = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 0.24, 0.026, 2, 0.008),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.28, metalness: 0.68 }),
    );
    const screen = new THREE.Mesh(
      new RoundedBoxGeometry(0.118, 0.205, 0.008, 1, 0.003),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.8,
        roughness: 0.15,
      }),
    );
    screen.position.z = 0.012;

    const camBump = new THREE.Mesh(
      new RoundedBoxGeometry(0.048, 0.052, 0.012, 1, 0.003),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.7 }),
    );
    camBump.position.set(-0.032, 0.075, -0.015);
    group.add(chassis, screen, camBump);
    return group;
  }

  public setPoseAndMotion(params: {
    dt: number;
    elapsed: number;
    isSpeaking: boolean;
    mouthOpen: boolean;
    expression: ExpressionType;
    pose: PoseType;
    lookAtWorldPos: THREE.Vector3 | null;
    beatElapsed?: number;
    isFrozen?: boolean;
  }): void {
    const {
      dt,
      elapsed,
      isSpeaking,
      mouthOpen,
      expression,
      pose,
      lookAtWorldPos,
      beatElapsed,
      isFrozen,
    } = params;
    const frozen = Boolean(isFrozen);

    if (frozen) {
      this.lastPose = pose;
      this.lastExpr = expression;
      this.cutPopElapsed = 99;
    } else {
      if (
        (this.lastPose !== null && this.lastPose !== pose) ||
        (this.lastExpr !== null && this.lastExpr !== expression)
      ) {
        this.cutPopElapsed = 0;
      }
      this.lastPose = pose;
      this.lastExpr = expression;
      this.cutPopElapsed = Math.min(this.cutPopElapsed + Math.max(0, dt), 10);
    }

    // Snappy beat-cut squash-and-stretch anticipation pop (disabled cleanly when frozen)
    let squashY = 1;
    let squashXZ = 1;
    if (!frozen) {
      const popT =
        beatElapsed !== undefined && isSpeaking
          ? Math.max(0, beatElapsed)
          : this.cutPopElapsed;
      if (popT >= 0 && popT < 0.28) {
        const u = popT / 0.28;
        const popWave = Math.sin(u * Math.PI * 2.2 - 0.35) * Math.exp(-u * 2.6);
        squashY = 1 + popWave * 0.14;
        squashXZ = 1 - popWave * 0.085;
      }
    }
    this.root.scale.set(squashXZ, squashY, squashXZ);

    const blinkPhase = (elapsed + Math.abs(this.root.position.x) * 0.7) % 3.6;
    const isBlinking = !frozen && blinkPhase > 3.45;
    this.faceController.redraw(expression, !frozen && isSpeaking && mouthOpen, isBlinking);

    // Livelier breathing & subtle comic sway (zeroed completely when frozen)
    const breathSpeed = isSpeaking ? 4.6 : 2.3;
    const breathAmp = isSpeaking ? 0.03 : 0.016;
    const breath = frozen
      ? 0
      : Math.sin(elapsed * breathSpeed + this.root.position.x) * breathAmp;
    const swayZ = frozen
      ? 0
      : Math.sin(elapsed * (isSpeaking ? 2.4 : 1.35) + this.root.position.z) *
        (isSpeaking ? 0.034 : 0.02);

    // Micro shake jitter on high-intensity rage/shock reactions (zeroed when frozen)
    const jitterAmp = frozen
      ? 0
      : expression === 'mindblown'
        ? 0.022
        : expression === 'shocked'
          ? 0.016
          : expression === 'angry'
            ? 0.013
            : 0;
    const jitterX =
      jitterAmp > 0 ? Math.sin(elapsed * 92 + this.root.position.x * 3.1) * jitterAmp : 0;
    const jitterHeadYaw =
      jitterAmp > 0 ? Math.cos(elapsed * 107 + this.root.position.z * 2.3) * jitterAmp * 2.4 : 0;
    const jitterHeadRoll =
      jitterAmp > 0 ? Math.sin(elapsed * 121 + this.root.position.x) * jitterAmp * 1.9 : 0;

    this.pelvis.position.x = jitterX;
    this.pelvis.rotation.z = swayZ;

    const torsoSlerpAlpha = frozen ? 1 : 1 - Math.exp(-8 * Math.max(dt, 0.016));
    const headSlerpAlpha = frozen ? 1 : 1 - Math.exp(-11 * Math.max(dt, 0.016));
    const limbAlpha = frozen ? 1 : 1 - Math.exp(-10 * Math.max(dt, 0.016));

    let targetHeadYaw = 0;
    let targetHeadPitch = 0;
    let targetHeadRoll = jitterHeadRoll;
    let targetTorsoYaw = 0;

    if (lookAtWorldPos) {
      _targetLook.copy(lookAtWorldPos);
      _localDir.subVectors(_targetLook, this.root.position);
      const worldYaw = Math.atan2(_localDir.x, _localDir.z);
      let relYaw = worldYaw - this.root.rotation.y;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;

      targetTorsoYaw = THREE.MathUtils.clamp(relYaw * 0.3, -0.28, 0.28);
      targetHeadYaw = THREE.MathUtils.clamp(relYaw * 0.68, -0.58, 0.58);
    }
    targetHeadYaw += jitterHeadYaw;

    // Expressive head bob / nod when not frozen
    if (!frozen) {
      if (expression === 'dumb') {
        // Goofy slow head bob + dopey tilt
        targetHeadPitch += Math.sin(elapsed * 2.7 + this.root.position.x) * 0.08 - 0.04;
        targetHeadRoll += Math.sin(elapsed * 1.9 + 0.6) * 0.12;
      } else if (isSpeaking) {
        if (expression === 'deadpan') {
          targetHeadPitch += Math.sin(elapsed * 5.0) * 0.022;
        } else {
          const pitchAmp = pose === 'facepalm' ? 0.028 : 0.065;
          targetHeadPitch += Math.sin(elapsed * 7.2) * pitchAmp;
          targetHeadRoll += Math.sin(elapsed * 3.8) * 0.032;
        }
      }
    } else if (expression === 'dumb') {
      // Static goofy head tilt on freeze-frame
      targetHeadPitch += -0.04;
      targetHeadRoll += 0.08;
    }

    let torsoPitch = 0;
    let pelvisBounceY = 0;
    if (!frozen && isSpeaking) {
      if (expression === 'deadpan') {
        pelvisBounceY = Math.abs(Math.sin(elapsed * 5.6)) * 0.006;
      } else if (expression === 'dumb') {
        pelvisBounceY = Math.abs(Math.sin(elapsed * 3.4)) * 0.016;
      } else {
        pelvisBounceY = Math.abs(Math.sin(elapsed * 8.2)) * 0.024;
      }
    }

    let lArmX = 0.06;
    let lArmZ = 0.1;
    let lElbowX = -0.18;
    let lElbowZ = 0;
    let rArmX = 0.06;
    let rArmZ = -0.1;
    let rElbowX = -0.18;
    let rElbowZ = 0;
    const lLegX = 0;
    const rLegX = 0;
    let lKneeX = 0.04;
    let rKneeX = 0.04;

    if (pose === 'hands_on_head') {
      // Arms raised wide to frame ears/hair cleanly at x≈±0.43, z≈0.10 without blocking eyes/tears
      const speakTremor = !frozen && isSpeaking ? Math.abs(Math.sin(elapsed * 7.0)) * 0.05 : 0;
      lArmX = -2.85;
      lArmZ = 0.28 + speakTremor;
      lElbowX = -0.25;
      lElbowZ = -0.6;
      rArmX = -2.85;
      rArmZ = -0.28 - speakTremor;
      rElbowX = -0.25;
      rElbowZ = 0.6;
      torsoPitch = -0.06;
    } else if (pose === 'wave') {
      // Right arm raised high & waving smoothly outward away from face + friendly left-arm speaking articulation
      const waveOsc = frozen ? 0.45 : Math.sin(elapsed * 8.5);
      rArmX = -2.55;
      rArmZ = -0.42 - (!frozen && isSpeaking ? Math.sin(elapsed * 4.25) * 0.06 : 0);
      rElbowX = -0.1;
      rElbowZ = -0.17 + waveOsc * 0.25;
      lArmX = !frozen && isSpeaking ? -0.1 + Math.sin(elapsed * 4.8) * 0.14 : 0.08;
      lArmZ = 0.18;
      lElbowX = !frozen && isSpeaking ? -0.46 + Math.cos(elapsed * 4.8) * 0.16 : -0.24;
      targetHeadRoll += -0.08;
    } else if (pose === 'shrug') {
      // Both arms flared outward with rhythmic double-beat speaking shrug & cheeky head tilt
      const lift = frozen ? 0 : Math.abs(Math.sin(elapsed * 3.0)) * 0.025;
      const shrugBeat = !frozen && isSpeaking ? Math.sin(elapsed * 5.8) : 0;
      lArmX = -0.5 - shrugBeat * 0.1;
      lArmZ = 0.55 + Math.abs(shrugBeat) * 0.1;
      lElbowX = -1.15 - shrugBeat * 0.08;
      lElbowZ = 0.35 + shrugBeat * 0.14;
      rArmX = -0.5 + shrugBeat * 0.08;
      rArmZ = -0.55 - Math.abs(shrugBeat) * 0.1;
      rElbowX = -1.15 + shrugBeat * 0.08;
      rElbowZ = -0.35 - shrugBeat * 0.14;
      torsoPitch = -0.04;
      targetHeadRoll += 0.14;
      pelvisBounceY += lift;
    } else if (pose === 'facepalm') {
      // Right hand raised cleanly in front of brow/forehead (z≈0.39) with slight head bow to avoid clipping
      rArmX = -2.28;
      rArmZ = 0.26;
      rElbowX = -0.05;
      rElbowZ = 0.42;
      lArmX = !frozen && isSpeaking ? 0.12 + Math.sin(elapsed * 5.2) * 0.12 : 0.12;
      lArmZ = 0.16;
      lElbowX = !frozen && isSpeaking ? -0.36 + Math.cos(elapsed * 5.2) * 0.14 : -0.28;
      torsoPitch = 0.12;
      targetHeadPitch += 0.15;
      targetHeadRoll += 0.08;
      if (!frozen && isSpeaking) {
        targetHeadYaw += Math.sin(elapsed * 4.2) * 0.05;
      }
    } else if (pose === 'celebrate') {
      // Both arms flung high & wide outward with happy rhythmic pumping bounce
      const bounce = frozen ? 0.85 : Math.abs(Math.sin(elapsed * 7.2));
      const lPump = !frozen && isSpeaking ? Math.sin(elapsed * 8.4) * 0.16 : 0;
      const rPump = !frozen && isSpeaking ? Math.sin(elapsed * 8.4 + Math.PI * 0.65) * 0.16 : 0;
      lArmX = -2.75 + bounce * 0.12 + lPump;
      lArmZ = 0.42 + bounce * 0.1 + Math.max(0, lPump) * 0.25;
      lElbowX = -0.05 - Math.abs(lPump) * 0.45;
      lElbowZ = 0.06;
      rArmX = -2.75 + bounce * 0.12 + rPump;
      rArmZ = -0.42 - bounce * 0.1 - Math.max(0, rPump) * 0.25;
      rElbowX = -0.05 - Math.abs(rPump) * 0.45;
      rElbowZ = -0.06;
      torsoPitch = -0.08;
      pelvisBounceY += frozen ? 0 : bounce * 0.09;
      lKneeX = 0.04 + (1 - bounce) * 0.1;
      rKneeX = 0.04 + (1 - bounce) * 0.1;
    } else if (pose === 'think') {
      // Right hand near chin (non-clipping), left arm rhythmic gesturing while explaining a "genius" scheme
      const thinkPulse = !frozen && isSpeaking ? Math.sin(elapsed * 4.6) : 0;
      rArmX = -1.4;
      rArmZ = 0.25;
      rElbowX = -1.12 + thinkPulse * 0.06;
      rElbowZ = 0.85;
      lArmX = !frozen && isSpeaking ? -0.44 + Math.sin(elapsed * 5.0) * 0.16 : -0.35;
      lArmZ = 0.22 + (!frozen && isSpeaking ? Math.max(0, Math.cos(elapsed * 5.0)) * 0.08 : 0);
      lElbowX = !frozen && isSpeaking ? -0.95 + Math.cos(elapsed * 5.0) * 0.18 : -0.95;
      lElbowZ = -0.35;
      targetHeadPitch += -0.05;
      targetHeadRoll += -0.15;
    } else if (pose === 'pointing') {
      const jab = !frozen && isSpeaking ? Math.sin(elapsed * 7.2) : 0;
      rArmX = -1.25 + jab * 0.11;
      rArmZ = -0.06;
      rElbowX = -0.22 + (!frozen && isSpeaking ? Math.cos(elapsed * 7.2) * 0.08 : 0);
      lArmX = !frozen && isSpeaking ? 0.1 + Math.sin(elapsed * 4.8) * 0.12 : 0.16;
      lArmZ = 0.16;
      lElbowX = !frozen && isSpeaking ? -0.42 + Math.cos(elapsed * 4.8) * 0.14 : -0.35;
      torsoPitch = 0.1;
    } else if (pose === 'holding_phone') {
      rArmX = -0.75;
      rArmZ = 0.18;
      rElbowX = -0.82;
      lArmX = !frozen && isSpeaking ? -0.06 + Math.sin(elapsed * 4.6) * 0.14 : 0.14;
      lArmZ = 0.16;
      lElbowX = !frozen && isSpeaking ? -0.46 + Math.cos(elapsed * 4.6) * 0.16 : -0.28;
      targetHeadPitch += 0.14;
    } else if (pose === 'crossed_arms') {
      lArmX = -0.75;
      lArmZ = -0.45;
      lElbowX = -0.85;
      rArmX = -0.75;
      rArmZ = 0.45;
      rElbowX = -0.85;
    } else if (pose === 'slumped') {
      torsoPitch = 0.2;
      targetHeadPitch += 0.2;
      lArmX = -0.14;
      rArmX = -0.14;
      lArmZ = 0.08;
      rArmZ = -0.08;
      lElbowX = -0.24;
      rElbowX = -0.24;
      lKneeX = 0.12;
      rKneeX = 0.12;
    } else if (isSpeaking) {
      if (frozen) {
        lArmX = -0.26;
        lArmZ = 0.22;
        lElbowX = -0.62;
        lElbowZ = -0.06;
        rArmX = -0.34;
        rArmZ = -0.22;
        rElbowX = -0.68;
        rElbowZ = 0.06;
      } else {
        lArmX = -0.26 + Math.sin(elapsed * 5.2) * 0.18;
        lArmZ = 0.22 + Math.sin(elapsed * 2.6) * 0.06;
        lElbowX = -0.62 + Math.sin(elapsed * 5.2 + 0.6) * 0.22;
        lElbowZ = -0.06 + Math.cos(elapsed * 3.9) * 0.08;
        rArmX = -0.34 + Math.cos(elapsed * 4.7) * 0.2;
        rArmZ = -0.22 - Math.cos(elapsed * 2.4) * 0.06;
        rElbowX = -0.68 + Math.cos(elapsed * 4.7 + 0.5) * 0.24;
        rElbowZ = 0.06 + Math.sin(elapsed * 3.6) * 0.08;
      }
    } else if (!frozen) {
      lArmX = 0.06 + Math.sin(elapsed * 1.5 + this.root.position.x) * 0.025;
      rArmX = 0.06 - Math.sin(elapsed * 1.5 + this.root.position.x) * 0.025;
    }

    // Expression-driven comedic posture overlays
    if (expression === 'shocked' || expression === 'mindblown') {
      if (pose !== 'slumped' && pose !== 'facepalm') {
        torsoPitch = -0.11;
      }
    } else if (expression === 'angry') {
      if (pose !== 'slumped' && pose !== 'celebrate' && pose !== 'hands_on_head') {
        torsoPitch = Math.max(torsoPitch, pose === 'pointing' ? 0.14 : 0.11);
      }
    } else if (expression === 'laugh') {
      if (pose !== 'slumped' && pose !== 'facepalm') {
        torsoPitch = Math.min(torsoPitch, -0.05);
      }
    } else if (expression === 'cry') {
      if (pose !== 'celebrate' && pose !== 'hands_on_head') {
        torsoPitch = Math.max(torsoPitch, 0.06);
      }
    }

    // Subtle upper-body emphasis bounce while speaking (stopped cleanly when frozen)
    if (!frozen && isSpeaking) {
      const emphasisAmp =
        expression === 'deadpan'
          ? 0.008
          : pose === 'facepalm'
            ? 0.014
            : expression === 'dumb'
              ? 0.022
              : 0.028;
      const emphasisSpeed = expression === 'dumb' ? 2.5 : 8.2;
      torsoPitch += Math.sin(elapsed * emphasisSpeed) * emphasisAmp;
    }

    this.pelvis.position.y = this.baseTorsoY + breath + pelvisBounceY;
    this.phoneProp.visible = pose === 'holding_phone';

    _euler.set(torsoPitch, targetTorsoYaw, 0, 'YXZ');
    _desiredTorsoQuat.setFromEuler(_euler);
    this.torso.quaternion.slerp(_desiredTorsoQuat, torsoSlerpAlpha);

    _euler.set(targetHeadPitch, targetHeadYaw, targetHeadRoll, 'YXZ');
    _desiredHeadQuat.setFromEuler(_euler);
    this.head.quaternion.slerp(_desiredHeadQuat, headSlerpAlpha);

    this.leftShoulder.rotation.x = THREE.MathUtils.lerp(this.leftShoulder.rotation.x, lArmX, limbAlpha);
    this.leftShoulder.rotation.z = THREE.MathUtils.lerp(this.leftShoulder.rotation.z, lArmZ, limbAlpha);
    this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, lElbowX, limbAlpha);
    this.leftElbow.rotation.z = THREE.MathUtils.lerp(this.leftElbow.rotation.z, lElbowZ, limbAlpha);
    this.rightShoulder.rotation.x = THREE.MathUtils.lerp(this.rightShoulder.rotation.x, rArmX, limbAlpha);
    this.rightShoulder.rotation.z = THREE.MathUtils.lerp(this.rightShoulder.rotation.z, rArmZ, limbAlpha);
    this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, rElbowX, limbAlpha);
    this.rightElbow.rotation.z = THREE.MathUtils.lerp(this.rightElbow.rotation.z, rElbowZ, limbAlpha);
    this.leftHip.rotation.x = THREE.MathUtils.lerp(this.leftHip.rotation.x, lLegX, limbAlpha);
    this.rightHip.rotation.x = THREE.MathUtils.lerp(this.rightHip.rotation.x, rLegX, limbAlpha);
    this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, lKneeX, limbAlpha);
    this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, rKneeX, limbAlpha);
  }

  public setNpcBehavior(params: {
    elapsed: number;
    mode: 'walk' | 'phone' | 'chat';
    laneZ: number;
    minX: number;
    maxX: number;
    speed: number;
    phaseOffset: number;
    baseRotationY: number;
    isFrozen?: boolean;
  }): void {
    const {
      elapsed,
      mode,
      laneZ,
      minX,
      maxX,
      speed,
      phaseOffset,
      baseRotationY,
      isFrozen,
    } = params;

    const frozen = Boolean(isFrozen);
    let tEval = elapsed;
    if (frozen) {
      if (this.frozenNpcElapsed === null) {
        this.frozenNpcElapsed =
          this.lastNpcElapsed !== null && Math.abs(elapsed - this.lastNpcElapsed) <= 0.35
            ? this.lastNpcElapsed
            : elapsed;
      }
      tEval = this.frozenNpcElapsed;
    } else {
      this.frozenNpcElapsed = null;
      this.lastNpcElapsed = elapsed;
    }

    const blinkPhase = (tEval + phaseOffset * 1.3) % 4.1;
    this.faceController.redraw('neutral', false, !frozen && blinkPhase > 3.96);

    this.root.scale.set(1, 1, 1);
    this.pelvis.position.x = 0;
    this.pelvis.rotation.z = 0;
    this.torso.rotation.set(0, 0, 0);

    if (mode === 'walk') {
      const span = Math.max(0.5, maxX - minX);
      const t = (tEval * speed + phaseOffset) % (span * 2);
      const forward = t <= span;
      const x = forward ? minX + t : maxX - (t - span);
      this.root.position.set(x, 0, laneZ);
      this.root.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;

      const stride = Math.sin(tEval * speed * 4.8 + phaseOffset);
      this.pelvis.position.y = this.baseTorsoY + Math.abs(stride) * 0.032;
      this.leftHip.rotation.x = stride * 0.5;
      this.rightHip.rotation.x = -stride * 0.5;
      this.leftKnee.rotation.x = Math.max(0, -stride) * 0.45;
      this.rightKnee.rotation.x = Math.max(0, stride) * 0.45;
      this.leftShoulder.rotation.set(-stride * 0.4, 0, 0.08);
      this.rightShoulder.rotation.set(stride * 0.4, 0, -0.08);
      this.leftElbow.rotation.set(-0.35, 0, 0);
      this.rightElbow.rotation.set(-0.35, 0, 0);
      this.phoneProp.visible = false;
      this.head.rotation.set(0, Math.sin(tEval * 0.9 + phaseOffset) * 0.12, 0);
    } else if (mode === 'phone') {
      this.root.rotation.y = baseRotationY;
      this.pelvis.position.y = this.baseTorsoY + Math.sin(tEval * 1.8 + phaseOffset) * 0.012;
      this.rightShoulder.rotation.set(-0.75, 0, 0.18);
      this.rightElbow.rotation.set(-0.82, 0, 0);
      this.leftShoulder.rotation.set(0.12, 0, 0.14);
      this.leftElbow.rotation.set(-0.25, 0, 0);
      this.leftHip.rotation.x = 0;
      this.rightHip.rotation.x = 0;
      this.leftKnee.rotation.x = 0;
      this.rightKnee.rotation.x = 0;
      this.phoneProp.visible = true;
      this.head.rotation.set(0.16 + Math.sin(tEval * 1.5 + phaseOffset) * 0.05, 0, 0);
    } else {
      this.root.rotation.y = baseRotationY;
      this.pelvis.position.y = this.baseTorsoY + Math.sin(tEval * 2.1 + phaseOffset) * 0.014;
      this.leftShoulder.rotation.set(-0.2 + Math.sin(tEval * 2.8 + phaseOffset) * 0.12, 0, 0.18);
      this.leftElbow.rotation.set(-0.48, 0, 0);
      this.rightShoulder.rotation.set(-0.28 + Math.cos(tEval * 2.4 + phaseOffset) * 0.14, 0, -0.18);
      this.rightElbow.rotation.set(-0.55, 0, 0);
      this.leftHip.rotation.x = 0;
      this.rightHip.rotation.x = 0;
      this.leftKnee.rotation.x = 0;
      this.rightKnee.rotation.x = 0;
      this.phoneProp.visible = false;
      this.head.rotation.set(
        Math.sin(tEval * 2.6 + phaseOffset) * 0.08,
        Math.sin(tEval * 1.1 + phaseOffset) * 0.2,
        0,
      );
    }
  }

  public dispose(): void {
    this.faceController.dispose();
  }
}
