import * as THREE from 'three';
import type { RoomType } from '../types/drama';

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
  const darker = base.clone().multiplyScalar(0.84);
  const lighter = base.clone().lerp(new THREE.Color('#ffffff'), 0.12);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (roomType === 'bedroom' || roomType === 'cafe') {
    // Stylized wooden planks
    const plankCount = 8;
    const plankH = size / plankCount;
    for (let i = 0; i < plankCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? `#${base.getHexString()}` : `#${lighter.getHexString()}`;
      ctx.fillRect(0, i * plankH, size, plankH - 3);
      ctx.fillStyle = `#${darker.getHexString()}`;
      ctx.fillRect(0, (i + 1) * plankH - 3, size, 3);
      bCtx.fillStyle = '#404040';
      bCtx.fillRect(0, (i + 1) * plankH - 3, size, 3);

      // Subtle staggered seam
      const seamX = ((i * 173 + 64) % (size - 80)) + 40;
      ctx.fillRect(seamX, i * plankH, 3, plankH);
      bCtx.fillRect(seamX, i * plankH, 3, plankH);
    }
  } else if (roomType === 'street') {
    // Sidewalk & asphalt tiles
    const grid = 4;
    const step = size / grid;
    for (let x = 0; x < grid; x++) {
      for (let y = 0; y < grid; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? `#${base.getHexString()}` : `#${darker.getHexString()}`;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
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
    // Classroom / Hallway checkered low-poly tiles
    const grid = 4;
    const step = size / grid;
    for (let x = 0; x < grid; x++) {
      for (let y = 0; y < grid; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? `#${base.getHexString()}` : `#${lighter.getHexString()}`;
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

  const base = new THREE.Color(baseHex);
  const accent = base.clone().multiplyScalar(0.92);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical paneling for stylized architectural depth
  ctx.fillStyle = `#${accent.getHexString()}`;
  for (let x = 0; x < size; x += 64) {
    ctx.fillRect(x, 0, 3, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}
