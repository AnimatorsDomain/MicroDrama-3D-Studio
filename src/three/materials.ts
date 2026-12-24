import * as THREE from 'three';
import type { RoomType } from '../types/drama';

export type PosterKind =
  | 'no_running'
  | 'win_10k'
  | 'gaming_pixel'
  | 'gaming_boss'
  | 'cork_notes'
  | 'cafe_special';

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTextures(
  roomType: RoomType,
  baseHex: string,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  const darker = base.clone().multiplyScalar(0.8);
  const slightlyDarker = base.clone().multiplyScalar(0.91);
  const lighter = base.clone().lerp(new THREE.Color('#ffffff'), 0.07);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (roomType === 'bedroom' || roomType === 'cafe') {
    // Stylized wooden planks with warm grain highlights
    const plankCount = 8;
    const plankH = size / plankCount;
    for (let i = 0; i < plankCount; i++) {
      ctx.fillStyle =
        i % 3 === 0
          ? `#${base.getHexString()}`
          : i % 3 === 1
            ? `#${lighter.getHexString()}`
            : `#${slightlyDarker.getHexString()}`;
      ctx.fillRect(0, i * plankH, size, plankH - 3);

      // Subtle stylized wood grain strokes
      ctx.fillStyle = `#${darker.getHexString()}`;
      ctx.globalAlpha = 0.28;
      ctx.fillRect((i * 89) % 240, i * plankH + plankH * 0.3, 180, 2);
      ctx.fillRect(((i * 157 + 120) % 260), i * plankH + plankH * 0.68, 140, 2);
      ctx.globalAlpha = 1;

      ctx.fillStyle = `#${darker.getHexString()}`;
      ctx.fillRect(0, (i + 1) * plankH - 3, size, 3);
      bCtx.fillStyle = '#404040';
      bCtx.fillRect(0, (i + 1) * plankH - 3, size, 3);

      // Staggered plank end seam
      const seamX = ((i * 173 + 64) % (size - 80)) + 40;
      ctx.fillRect(seamX, i * plankH, 3, plankH);
      bCtx.fillRect(seamX, i * plankH, 3, plankH);
    }
  } else if (roomType === 'street') {
    // Crisp dark urban asphalt & sidewalk pavers so yellow/white road markings pop
    const grid = 4;
    const step = size / grid;
    for (let x = 0; x < grid; x++) {
      for (let y = 0; y < grid; y++) {
        ctx.fillStyle =
          (x + y) % 2 === 0
            ? `#${slightlyDarker.getHexString()}`
            : `#${darker.getHexString()}`;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
    // Asphalt speckle aggregate
    for (let i = 0; i < 180; i++) {
      const px = (i * 137 + 19) % size;
      const py = (i * 251 + 43) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.22)';
      ctx.fillRect(px, py, 3, 3);
    }
    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 6;
    for (let i = 0; i <= grid; i++) {
      bCtx.beginPath();
      bCtx.moveTo(i * step, 0);
      bCtx.lineTo(i * step, size);
      bCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, i * step);
      bCtx.lineTo(size, i * step);
      bCtx.stroke();
    }
  } else {
    // Classroom / Hallway checkered linoleum tiles (balanced luminance to avoid white clip)
    const grid = 4;
    const step = size / grid;
    for (let x = 0; x < grid; x++) {
      for (let y = 0; y < grid; y++) {
        ctx.fillStyle =
          (x + y) % 2 === 0
            ? `#${slightlyDarker.getHexString()}`
            : `#${lighter.getHexString()}`;
        ctx.fillRect(x * step, y * step, step, step);
        ctx.strokeStyle = `#${darker.getHexString()}`;
        ctx.lineWidth = 3;
        ctx.strokeRect(x * step, y * step, step, step);
        bCtx.strokeStyle = '#484848';
        bCtx.lineWidth = 4;
        bCtx.strokeRect(x * step, y * step, step, step);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createWallTexture(
  baseHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(baseHex).multiplyScalar(0.92);
  const panelAlt = base.clone().multiplyScalar(0.95);
  const seam = base.clone().multiplyScalar(0.8);
  const highlight = base.clone().lerp(new THREE.Color('#ffffff'), 0.06);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Stylized architectural paneling that tiles cleanly horizontally & vertically
  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    if (i % 2 === 1) {
      ctx.fillStyle = `#${panelAlt.getHexString()}`;
      ctx.fillRect(x + 3, 0, 58, size);
    }
    ctx.fillStyle = `#${seam.getHexString()}`;
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = `#${highlight.getHexString()}`;
    ctx.fillRect(x + 3, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createChalkboardTexture(
  variant: 'classroom' | 'cafe' = 'classroom',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  if (variant === 'cafe') {
    return createMenuBoardTexture(maxAnisotropy);
  }

  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Matte green slate gradient + chalk dust smudges
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.45, 60, W * 0.5, H * 0.5, W * 0.62);
  grad.addColorStop(0, '#166534');
  grad.addColorStop(0.7, '#14532d');
  grad.addColorStop(1, '#0b361d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse(
      (i * 193 + 90) % W,
      (i * 127 + 60) % H,
      85,
      28,
      (i % 4) * 0.35,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Top chalk banner
  ctx.fillStyle = '#fde047';
  ctx.font = '900 44px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POP QUIZ TODAY!!', W * 0.5, 62);

  // Chalk underline
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W * 0.28, 94);
  ctx.quadraticCurveTo(W * 0.5, 102, W * 0.72, 92);
  ctx.stroke();

  // Left-upper big comedy math: "2 + 2 = 5??"
  ctx.save();
  ctx.translate(W * 0.25, 215);
  ctx.rotate(-0.04);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 84px "Comic Sans MS", "Trebuchet MS", sans-serif';
  ctx.fillText('2 + 2 = 5??', 0, 0);

  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-175, 56);
  ctx.quadraticCurveTo(-40, 68, 175, 50);
  ctx.stroke();
  ctx.restore();

  // Right side funny Roblox square-head stick doodle + "X = PIZZA"
  ctx.save();
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 7;
  ctx.strokeRect(W * 0.72, 138, 86, 86);
  // Derpy eyes on chalk stick figure
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(W * 0.745, 172, 7, 0, Math.PI * 2);
  ctx.arc(W * 0.785, 180, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W * 0.765, 206, 12, 0, Math.PI, false);
  ctx.stroke();
  // Stick body
  ctx.beginPath();
  ctx.moveTo(W * 0.763, 224);
  ctx.lineTo(W * 0.763, 305);
  ctx.moveTo(W * 0.715, 260);
  ctx.lineTo(W * 0.81, 245);
  ctx.stroke();

  ctx.fillStyle = '#86efac';
  ctx.font = '800 42px "Comic Sans MS", "Trebuchet MS", sans-serif';
  ctx.fillText('X = PIZZA', W * 0.76, 355);
  ctx.restore();

  // Bottom left playful chalk rule
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NO TALKING!', 68, 355);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('KEVIN SCORE: 0/10', 68, 412);

  // Border frame groove
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createPosterTexture(
  kind: PosterKind | string,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  if (kind === 'cork_notes') {
    const W = 768;
    const H = 512;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Warm cork grain background
    ctx.fillStyle = '#b4692e';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 450; i++) {
      const px = (i * 149 + 23) % W;
      const py = (i * 223 + 17) % H;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 53, 15, 0.25)' : 'rgba(245, 158, 11, 0.16)';
      ctx.fillRect(px, py, 5, 4);
    }

    const notes = [
      { x: 46, y: 42, w: 190, h: 175, rot: -0.06, bg: '#fef08a', title: 'QUIZ FRI!', body: 'STUDY!!' },
      { x: 280, y: 55, w: 205, h: 165, rot: 0.04, bg: '#fda4af', title: 'NO PHONES', body: 'VANCE RULE' },
      { x: 525, y: 40, w: 195, h: 175, rot: -0.04, bg: '#93c5fd', title: 'PIZZA DAY', body: 'FREE?!' },
      { x: 95, y: 270, w: 215, h: 185, rot: 0.05, bg: '#86efac', title: 'LOST BRAIN', body: 'CALL KEVIN' },
      { x: 410, y: 265, w: 245, h: 190, rot: -0.03, bg: '#e9d5ff', title: 'HALL PASS', body: 'DO NOT LOSE' },
    ];
    for (const n of notes) {
      ctx.save();
      ctx.translate(n.x + n.w / 2, n.y + n.h / 2);
      ctx.rotate(n.rot);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(-n.w / 2 + 6, -n.h / 2 + 8, n.w, n.h);
      ctx.fillStyle = n.bg;
      ctx.fillRect(-n.w / 2, -n.h / 2, n.w, n.h);
      ctx.fillStyle = '#18181b';
      ctx.font = '900 30px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n.title, 0, -14);
      ctx.font = '700 24px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#dc2626';
      ctx.fillText(n.body, 0, 32);
      // Red tack
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -n.h / 2 + 18, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return finalizeCanvasTexture(canvas, maxAnisotropy);
  }

  const W = 512;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'no_running') {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 18;
    ctx.strokeRect(12, 12, W - 24, H - 24);

    // Top hazard bar
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(24, 24, W - 48, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 66px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WARNING!', W / 2, 84);

    // Red prohibition circle + blocky running Roblox character silhouette
    ctx.save();
    ctx.translate(W / 2, 305);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-26, -72, 46, 44); // head
    ctx.fillRect(-30, -24, 48, 56); // torso
    ctx.save();
    ctx.rotate(-0.45);
    ctx.fillRect(-10, 26, 22, 54);
    ctx.restore();
    ctx.save();
    ctx.rotate(0.55);
    ctx.fillRect(6, 18, 22, 54);
    ctx.restore();
    // Red circle & slash
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(0, 0, 116, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-82, -82);
    ctx.lineTo(82, 82);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#18181b';
    ctx.font = '900 58px "Arial Black", Impact, sans-serif';
    ctx.fillText('NO RUNNING!', W / 2, 500);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '800 28px "Trebuchet MS", sans-serif';
    ctx.fillText('DETENTION FOR SPEEDING', W / 2, 566);
  } else if (kind === 'win_10k') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#065f46');
    grad.addColorStop(1, '#022c22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Comic starburst rays
    ctx.save();
    ctx.translate(W / 2, 310);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-32, -360);
      ctx.lineTo(32, -360);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 16;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 66px "Arial Black", Impact, sans-serif';
    ctx.fillText('WIN', W / 2, 108);

    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 12;
    ctx.font = '900 94px "Arial Black", Impact, sans-serif';
    ctx.strokeText('$10,000?', W / 2, 224);
    ctx.fillText('$10,000?', W / 2, 224);

    // Cash bill cartoon stack
    ctx.save();
    ctx.translate(W / 2, 355);
    ctx.rotate(-0.08);
    drawRoundedRect(ctx, -118, -56, 236, 112, 14);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#14532d';
    ctx.stroke();
    ctx.fillStyle = '#dcfce7';
    ctx.font = '900 64px "Arial Black", sans-serif';
    ctx.fillText('$$$', 0, 4);
    ctx.restore();

    ctx.fillStyle = '#ef4444';
    drawRoundedRect(ctx, 48, 476, W - 96, 102, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px "Arial Black", sans-serif';
    ctx.fillText('60 SEC RULE!', W / 2, 528);
  } else if (kind === 'gaming_pixel') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.55, '#581c87');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Synthwave sun + cyan horizon grid
    const sunGrad = ctx.createLinearGradient(0, 150, 0, 380);
    sunGrad.addColorStop(0, '#fde047');
    sunGrad.addColorStop(1, '#ec4899');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(W / 2, 275, 130, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2e1065';
    for (let y = 265; y < 405; y += 26) {
      ctx.fillRect(100, y, 312, 9);
    }

    // Neon grid
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    for (let y = 410; y <= 620; y += 34) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(W - 20, y);
      ctx.stroke();
    }
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * 24, 410);
      ctx.lineTo(W / 2 + i * 85, 620);
      ctx.stroke();
    }

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, W - 24, H - 24);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px "Arial Black", Impact, sans-serif';
    ctx.fillText('LEVEL 99', W / 2, 94);
    ctx.fillStyle = '#22d3ee';
    ctx.font = '900 50px "Arial Black", Impact, sans-serif';
    ctx.fillText('BOSS MODE', W / 2, 540);
  } else if (kind === 'gaming_boss') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);

    // Bold diagonal orange/rose racing stripes
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(280, 0);
    ctx.lineTo(0, 340);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W - 280, H);
    ctx.lineTo(W, H - 340);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 14;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    // Gamepad silhouette
    ctx.save();
    ctx.translate(W / 2, 290);
    drawRoundedRect(ctx, -128, -62, 256, 124, 52);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    // D-pad + colorful face buttons
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-78, -10, 44, 18);
    ctx.fillRect(-65, -23, 18, 44);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(62, 20, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(88, -4, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(62, -26, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 58px "Arial Black", Impact, sans-serif';
    ctx.fillText('BLOX', W / 2, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px "Arial Black", Impact, sans-serif';
    ctx.fillText('ROYALE', W / 2, 466);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 34px "Arial Black", sans-serif';
    ctx.fillText('1V1 ME BRO!', W / 2, 545);
  } else {
    // Cozy cafe / default poster
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 16;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.fillStyle = '#92400e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px "Arial Black", sans-serif';
    ctx.fillText('FRESH', W / 2, 130);
    ctx.fillStyle = '#d97706';
    ctx.font = '900 66px "Arial Black", sans-serif';
    ctx.fillText('DONUTS', W / 2, 230);
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.arc(W / 2, 380, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(W / 2, 380, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.font = '900 40px "Arial Black", sans-serif';
    ctx.fillText('$500 GOLD', W / 2, 540);
  }

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createDoorWarningTexture(
  text = 'DO NOT OPEN',
  variant: 'danger' | 'exit' = 'danger',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const W = 512;
  const H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const isExit = variant === 'exit' || text.trim().toUpperCase() === 'EXIT';

  if (isExit) {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, W, H);
    drawRoundedRect(ctx, 14, 14, W - 28, H - 28, 16);
    const g = ctx.createLinearGradient(0, 14, 0, H - 14);
    g.addColorStop(0, '#dc2626');
    g.addColorStop(1, '#991b1b');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 108px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.toUpperCase(), W / 2, H / 2 + 4);
  } else {
    // Glowing red "DO NOT OPEN" plaque with hazard chevron stripes
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, W, H);

    // Top & bottom yellow-black hazard trim
    ctx.fillStyle = '#facc15';
    ctx.fillRect(8, 8, W - 16, 22);
    ctx.fillRect(8, H - 30, W - 16, 22);
    ctx.fillStyle = '#18181b';
    for (let x = -20; x < W + 20; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x + 20, 8);
      ctx.lineTo(x + 8, 30);
      ctx.lineTo(x - 12, 30);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, H - 30);
      ctx.lineTo(x + 20, H - 30);
      ctx.lineTo(x + 8, H - 8);
      ctx.lineTo(x - 12, H - 8);
      ctx.closePath();
      ctx.fill();
    }

    const plateGrad = ctx.createLinearGradient(0, 34, 0, H - 34);
    plateGrad.addColorStop(0, '#dc2626');
    plateGrad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = plateGrad;
    ctx.fillRect(14, 34, W - 28, H - 68);

    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 38, W - 36, H - 76);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 8;
    ctx.font = '900 58px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = text.toUpperCase();
    ctx.strokeText(label, W / 2, H / 2 + 2);
    ctx.fillText(label, W / 2, H / 2 + 2);
  }

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createMenuBoardTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, W, H);

  // Subtle warm chalk dust sheen
  const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 50, W * 0.5, H * 0.5, W * 0.58);
  g.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Glowing golden chalk border
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 18);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Header "JAVA BLITZ"
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = '900 72px "Arial Black", Impact, sans-serif';
  ctx.fillText('JAVA BLITZ', W * 0.5, 82);

  // Divider line
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(90, 134);
  ctx.lineTo(W - 90, 134);
  ctx.stroke();

  // Overpriced Roblox menu items
  const items = [
    { name: 'LATTE', price: '$49', y: 205, color: '#4ade80' },
    { name: 'ICED MOCHA', price: '$99', y: 282, color: '#38bdf8' },
    { name: 'GOLD DONUT', price: '$500', y: 359, color: '#facc15' },
  ];
  for (const item of items) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 50px "Trebuchet MS", "Arial Black", sans-serif';
    ctx.fillText(item.name, 96, item.y);

    ctx.textAlign = 'right';
    ctx.fillStyle = item.color;
    ctx.font = '900 56px "Arial Black", sans-serif';
    ctx.fillText(item.price, W - 96, item.y);
  }

  // Highlight badge for "$49 LATTE"
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fb7185';
  ctx.font = '900 34px "Arial Black", sans-serif';
  ctx.fillText('★ $49 LATTE SPECIAL · NO REFUNDS! ★', W * 0.5, 444);

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createNeonSignTexture(
  text = 'OPEN',
  accentHex = '#ec4899',
  sublabel = '',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, W, H);

  // Outer neon tube border
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 28);
  ctx.save();
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Main glowing neon lettering
  const label = text.toUpperCase();
  const mainY = sublabel ? H * 0.44 : H * 0.52;
  const fontSize = label.length > 7 ? 74 : 96;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fontSize}px "Arial Black", Impact, sans-serif`;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 24;
  ctx.fillStyle = accentHex;
  ctx.fillText(label, W / 2, mainY);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, W / 2, mainY);
  ctx.restore();

  if (sublabel) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 32px "Arial Black", sans-serif';
    ctx.fillText(sublabel.toUpperCase(), W / 2, H * 0.78);
  }

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createClockFaceTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(c, c, c - 10, 0, Math.PI * 2);
  ctx.stroke();

  // 12 hour tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rOuter = c - 20;
    const rInner = i % 3 === 0 ? c - 42 : c - 32;
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * rInner, c - Math.cos(a) * rInner);
    ctx.lineTo(c + Math.sin(a) * rOuter, c - Math.cos(a) * rOuter);
    ctx.stroke();
  }

  ctx.fillStyle = '#18181b';
  ctx.font = '900 28px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('12', c, 54);
  ctx.fillText('3', size - 54, c);
  ctx.fillText('6', c, size - 54);
  ctx.fillText('9', 54, c);

  // Hands (8:00 / 10:10 iconic silhouette)
  ctx.strokeStyle = '#18181b';
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(c - 44, c - 28);
  ctx.stroke();

  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(c + 58, c - 38);
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(c, c, 9, 0, Math.PI * 2);
  ctx.fill();

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createAwningStripeTexture(
  primaryHex: string,
  secondaryHex = '#f1f5f9',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const stripes = 8;
  const sw = W / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
    ctx.fillRect(i * sw, 0, sw + 1, H);
  }

  // Subtle fabric shadow edge at bottom
  const shade = ctx.createLinearGradient(0, H * 0.72, 0, H);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}

export function createThermostatTexture(
  tempLabel = '72°F',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const W = 256;
  const H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, W, H);
  drawRoundedRect(ctx, 16, 16, W - 32, H - 32, 16);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 58px "Arial Black", sans-serif';
  ctx.fillText(tempLabel, W / 2, H * 0.44);

  ctx.fillStyle = '#ef4444';
  ctx.font = '900 22px "Arial Black", sans-serif';
  ctx.fillText('DO NOT TOUCH!', W / 2, H * 0.78);

  return finalizeCanvasTexture(canvas, maxAnisotropy);
}
