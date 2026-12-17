import * as THREE from 'three';
import type { ExpressionType } from '../types/drama';

/**
 * Generates and updates a 512x512 crisp, layered 2D cartoon face texture
 * mapped strictly onto the +Z face plate of a character's sculpted head.
 */
export class FaceTextureController {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private skinColor: string;
  private irisColor: string;
  private lastExpression: ExpressionType | null = null;
  private lastMouthOpen: boolean | null = null;
  private lastBlinking: boolean | null = null;

  constructor(skinColor: string, irisColor = '#3b2f2f') {
    this.skinColor = skinColor;
    this.irisColor = irisColor;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;

    this.redraw('neutral', false, false);
  }

  public redraw(
    expression: ExpressionType,
    mouthOpen: boolean,
    isBlinking = false,
  ): void {
    if (
      this.lastExpression === expression &&
      this.lastMouthOpen === mouthOpen &&
      this.lastBlinking === isBlinking
    ) {
      return;
    }
    this.lastExpression = expression;
    this.lastMouthOpen = mouthOpen;
    this.lastBlinking = isBlinking;

    const ctx = this.ctx;
    const W = 512;
    const H = 512;

    // Base skin background with subtle radial facial lighting gradient
    ctx.fillStyle = this.skinColor;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(256, 220, 40, 256, 256, 290);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    glow.addColorStop(0.7, 'rgba(255, 255, 255, 0)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft blush on cheeks (stronger during heightened emotions)
    const cheekAlpha =
      expression === 'sweating' || expression === 'shocked' || expression === 'smug' ? 0.24 : 0.11;
    ctx.fillStyle = `rgba(244, 63, 94, ${cheekAlpha})`;
    ctx.beginPath();
    ctx.ellipse(122, 298, 42, 20, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(390, 298, 42, 20, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Subtle nose bridge shadow under 3D nose nub
    ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
    ctx.beginPath();
    ctx.ellipse(256, 294, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw eyes
    if (isBlinking && expression !== 'shocked') {
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      for (const cx of [174, 338]) {
        ctx.beginPath();
        ctx.moveTo(cx - 32, 224);
        ctx.quadraticCurveTo(cx, 244, cx + 32, 224);
        ctx.stroke();
      }
    } else {
      this.drawEyes(ctx, expression);
    }

    // Draw eyebrows
    this.drawBrows(ctx, expression);

    // Draw mouth
    this.drawMouth(ctx, expression, mouthOpen);

    // Comic forehead mark for angry
    if (expression === 'angry') {
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (const [dx, dy, a1, a2] of [
        [-10, -10, 0.1, 1.4],
        [10, -10, 1.7, 3.0],
        [10, 10, 3.2, 4.6],
        [-10, 10, 4.8, 6.1],
      ]) {
        ctx.beginPath();
        ctx.arc(410 + dx, 118 + dy, 12, a1, a2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Sweat drop detail for sweating / stressed beats
    if (expression === 'sweating') {
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(418, 108);
      ctx.quadraticCurveTo(448, 158, 438, 182);
      ctx.arc(418, 182, 20, 0, Math.PI, false);
      ctx.quadraticCurveTo(388, 158, 418, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.ellipse(411, 172, 5, 10, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }

  private drawEyes(ctx: CanvasRenderingContext2D, expression: ExpressionType): void {
    const leftX = 174;
    const rightX = 338;
    const eyeY = 224;

    if (expression === 'shocked') {
      for (const cx of [leftX, rightX]) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, 36, 44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Colored iris ring + tiny shocked pupil
        ctx.fillStyle = this.irisColor;
        ctx.beginPath();
        ctx.arc(cx, eyeY + 2, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx, eyeY + 2, 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 5, eyeY - 5, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const eyeRx = 30;
    const eyeRy = expression === 'smug' ? 28 : expression === 'sad' ? 32 : 36;

    for (const cx of [leftX, rightX]) {
      // Crisp sclera almond/oval
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(cx, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Iris
      ctx.fillStyle = this.irisColor;
      ctx.beginPath();
      ctx.ellipse(cx, eyeY + 2, 19, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.ellipse(cx, eyeY + 2, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Upper lash line accent
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(cx, eyeY - 2, eyeRx + 1, eyeRy - 2, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      // Dual glossy catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 8, eyeY - 10, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 9, eyeY + 10, 3.8, 0, Math.PI * 2);
      ctx.fill();

      if (expression === 'smug') {
        // Half-lidded top eyelid cover
        ctx.fillStyle = this.skinColor;
        ctx.fillRect(cx - 36, eyeY - 40, 72, 26);
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx - 32, eyeY - 14);
        ctx.lineTo(cx + 32, eyeY - 14);
        ctx.stroke();
      }
    }
  }

  private drawBrows(ctx: CanvasRenderingContext2D, expression: ExpressionType): void {
    ctx.strokeStyle = '#18181b';
    ctx.lineCap = 'round';
    ctx.lineWidth = 13;

    if (expression === 'angry') {
      ctx.beginPath();
      ctx.moveTo(128, 152);
      ctx.lineTo(212, 186);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(384, 152);
      ctx.lineTo(300, 186);
      ctx.stroke();
    } else if (expression === 'sad' || expression === 'sweating') {
      ctx.beginPath();
      ctx.moveTo(132, 178);
      ctx.quadraticCurveTo(176, 168, 210, 148);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(380, 178);
      ctx.quadraticCurveTo(336, 168, 302, 148);
      ctx.stroke();
    } else if (expression === 'shocked') {
      ctx.beginPath();
      ctx.moveTo(134, 148);
      ctx.quadraticCurveTo(176, 120, 214, 148);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(298, 148);
      ctx.quadraticCurveTo(336, 120, 378, 148);
      ctx.stroke();
    } else if (expression === 'smug') {
      ctx.beginPath();
      ctx.moveTo(136, 174);
      ctx.lineTo(212, 174);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(298, 164);
      ctx.quadraticCurveTo(338, 138, 378, 160);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(138, 166);
      ctx.quadraticCurveTo(174, 154, 210, 166);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(302, 166);
      ctx.quadraticCurveTo(338, 154, 374, 166);
      ctx.stroke();
    }
  }

  private drawMouth(
    ctx: CanvasRenderingContext2D,
    expression: ExpressionType,
    mouthOpen: boolean,
  ): void {
    const mx = 256;
    const my = 354;
    ctx.strokeStyle = '#18181b';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (mouthOpen) {
      const openW = expression === 'shocked' ? 40 : 48;
      const openH = expression === 'shocked' ? 42 : 34;

      ctx.fillStyle = '#450a0a';
      ctx.lineWidth = 8;
      ctx.beginPath();
      if (expression === 'angry') {
        ctx.roundRect(mx - openW, my - 18, openW * 2, openH + 8, 14);
      } else {
        ctx.ellipse(mx, my + 4, openW, openH, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx, my + openH * 0.54, openW * 0.56, openH * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(mx - openW * 0.66, my - openH * 0.56, openW * 1.32, 12, 4);
      ctx.fill();
      return;
    }

    ctx.lineWidth = 10;
    if (expression === 'angry') {
      ctx.beginPath();
      ctx.moveTo(mx - 48, my + 14);
      ctx.quadraticCurveTo(mx, my - 16, mx + 48, my + 14);
      ctx.stroke();
    } else if (expression === 'sad' || expression === 'sweating') {
      ctx.beginPath();
      ctx.moveTo(mx - 42, my + 16);
      ctx.quadraticCurveTo(mx, my - 10, mx + 42, my + 16);
      ctx.stroke();
    } else if (expression === 'shocked') {
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(mx, my + 8, 22, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expression === 'smug') {
      ctx.beginPath();
      ctx.moveTo(mx - 34, my + 8);
      ctx.quadraticCurveTo(mx + 14, my + 24, mx + 52, my - 12);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(mx - 44, my - 2);
      ctx.quadraticCurveTo(mx, my + 26, mx + 44, my - 2);
      ctx.stroke();
    }
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
