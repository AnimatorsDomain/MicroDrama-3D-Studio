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

  public getState(): {
    expression: ExpressionType;
    mouthOpen: boolean;
    isBlinking: boolean;
  } {
    return {
      expression: this.lastExpression ?? 'neutral',
      mouthOpen: this.lastMouthOpen ?? false,
      isBlinking: this.lastBlinking ?? false,
    };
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
      expression === 'laugh' || expression === 'wink' || expression === 'cry'
        ? 0.34
        : expression === 'sweating' ||
            expression === 'shocked' ||
            expression === 'smug' ||
            expression === 'mindblown'
          ? 0.24
          : 0.11;
    ctx.fillStyle = `rgba(244, 63, 94, ${cheekAlpha})`;
    ctx.beginPath();
    ctx.ellipse(122, 298, 44, 22, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(390, 298, 44, 22, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Subtle nose bridge shadow under 3D nose nub
    ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
    ctx.beginPath();
    ctx.ellipse(256, 294, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waterfall tears behind/below squeezed eyes for cry
    if (expression === 'cry') {
      this.drawCryTears(ctx);
    }

    // Draw eyes (skip auto-blink on strongly stylized eye shapes)
    const skipBlink =
      expression === 'shocked' ||
      expression === 'mindblown' ||
      expression === 'laugh' ||
      expression === 'cry' ||
      expression === 'wink' ||
      expression === 'dumb';
    if (isBlinking && !skipBlink) {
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

    // Joyful laugh tears at outer eye corners
    if (expression === 'laugh') {
      ctx.save();
      for (const dir of [-1, 1]) {
        const tx = dir < 0 ? 112 : 400;
        const ty = 228;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(dir * 0.52);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.quadraticCurveTo(16, 4, 12, 16);
        ctx.arc(0, 16, 12, 0, Math.PI, false);
        ctx.quadraticCurveTo(-16, 4, 0, -18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(-4, 14, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Subtle comic shock burst ticks on upper temples for mindblown
    if (expression === 'mindblown') {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const [x1, y1, x2, y2] of [
        [72, 104, 102, 128],
        [58, 152, 92, 160],
        [440, 104, 410, 128],
        [454, 152, 420, 160],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    this.texture.needsUpdate = true;
  }

  private drawCryTears(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const cx of [174, 338]) {
      const topY = 236;
      const bottomY = 468;
      const topW = 24;
      const botW = 36;

      // Flowing cyan waterfall stream
      ctx.beginPath();
      ctx.moveTo(cx - topW, topY);
      ctx.bezierCurveTo(
        cx - topW - 10,
        topY + 80,
        cx - botW + 6,
        topY + 150,
        cx - botW,
        bottomY,
      );
      ctx.lineTo(cx + botW, bottomY);
      ctx.bezierCurveTo(
        cx + botW - 6,
        topY + 150,
        cx + topW + 10,
        topY + 80,
        cx + topW,
        topY,
      );
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
      grad.addColorStop(0, '#7dd3fc');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0.85)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Glossy vertical white highlight ribbons
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 8, topY + 18);
      ctx.quadraticCurveTo(cx - 14, topY + 95, cx - 10, topY + 178);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + 9, topY + 52);
      ctx.quadraticCurveTo(cx + 13, topY + 130, cx + 11, topY + 206);
      ctx.stroke();

      // Splashing cheek droplets
      const side = cx < 256 ? -1 : 1;
      for (const [ox, oy, r] of [
        [side * 38, 286, 6],
        [side * 46, 338, 4.5],
      ]) {
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx + ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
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

    if (expression === 'mindblown') {
      for (const cx of [leftX, rightX]) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, 42, 50, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.save();
        ctx.clip();

        // Concentric hypnotic rings + spiral coil pupil
        for (const [r, color] of [
          [34, '#09090b'],
          [26, '#e0f2fe'],
          [18, '#09090b'],
          [11, '#ffffff'],
        ] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(cx, eyeY + 1, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const maxTheta = Math.PI * 4.5;
        for (let t = 0; t <= maxTheta; t += 0.2) {
          const r = 1.8 * t;
          const sx = cx + Math.cos(t) * r;
          const sy = eyeY + 1 + Math.sin(t) * r;
          if (t === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx, eyeY + 1, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, 42, 50, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 12, eyeY - 14, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    if (expression === 'dumb') {
      // Uneven googly crossed eyes
      const specs = [
        { cx: leftX, cy: eyeY - 6, rx: 38, ry: 44, px: 13, py: 10, pr: 11, ir: 19 },
        { cx: rightX, cy: eyeY + 8, rx: 29, ry: 33, px: -10, py: -8, pr: 9, ir: 15 },
      ];
      for (const s of specs) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = this.irisColor;
        ctx.beginPath();
        ctx.arc(s.cx + s.px, s.cy + s.py, s.ir, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(s.cx + s.px, s.cy + s.py, s.pr, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.cx + s.px - 4, s.cy + s.py - 5, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (expression === 'laugh') {
      // Happy bold ^ ^ arched eyes
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const cx of [leftX, rightX]) {
        ctx.beginPath();
        ctx.moveTo(cx - 34, eyeY + 14);
        ctx.quadraticCurveTo(cx, eyeY - 40, cx + 34, eyeY + 14);
        ctx.stroke();
      }
      return;
    }

    if (expression === 'cry') {
      // Tightly squeezed > < chevrons
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 13.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(leftX - 34, eyeY - 26);
      ctx.lineTo(leftX + 28, eyeY + 2);
      ctx.lineTo(leftX - 34, eyeY + 30);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rightX + 34, eyeY - 26);
      ctx.lineTo(rightX - 28, eyeY + 2);
      ctx.lineTo(rightX + 34, eyeY + 30);
      ctx.stroke();
      return;
    }

    if (expression === 'deadpan') {
      for (const cx of [leftX, rightX]) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, eyeY + 4, 31, 25, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.clip();

        ctx.fillStyle = this.irisColor;
        ctx.beginPath();
        ctx.arc(cx, eyeY + 6, 15, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx, eyeY + 6, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 4, eyeY + 2, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Heavy flat top eyelid cover
        ctx.fillStyle = this.skinColor;
        ctx.fillRect(cx - 38, eyeY - 28, 76, 30);
        ctx.restore();

        // Lower eye border + thick flat tired upper eyelid
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY + 4, 31, 25, 0, Math.PI * 0.02, Math.PI * 0.98);
        ctx.stroke();

        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 36, eyeY + 1);
        ctx.lineTo(cx + 36, eyeY + 1);
        ctx.stroke();

        // Tired under-eye crease
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.34)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - 22, eyeY + 38);
        ctx.quadraticCurveTo(cx, eyeY + 44, cx + 22, eyeY + 38);
        ctx.stroke();
      }
      return;
    }

    const eyeRx = 30;
    const eyeRy = expression === 'smug' ? 28 : expression === 'sad' ? 32 : 36;

    const eyesToDraw = expression === 'wink' ? [leftX] : [leftX, rightX];
    for (const cx of eyesToDraw) {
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

    if (expression === 'wink') {
      // Playful < wink chevron on right eye
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(rightX + 34, eyeY - 22);
      ctx.lineTo(rightX - 28, eyeY + 2);
      ctx.lineTo(rightX + 34, eyeY + 26);
      ctx.stroke();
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
    } else if (expression === 'sad' || expression === 'sweating' || expression === 'cry') {
      ctx.beginPath();
      ctx.moveTo(132, 178);
      ctx.quadraticCurveTo(176, 168, 210, expression === 'cry' ? 136 : 148);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(380, 178);
      ctx.quadraticCurveTo(336, 168, 302, expression === 'cry' ? 136 : 148);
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
    } else if (expression === 'mindblown') {
      // Ultra-high shocked arches
      ctx.beginPath();
      ctx.moveTo(124, 128);
      ctx.quadraticCurveTo(174, 86, 220, 130);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(292, 130);
      ctx.quadraticCurveTo(338, 86, 388, 128);
      ctx.stroke();
    } else if (expression === 'laugh') {
      ctx.beginPath();
      ctx.moveTo(132, 150);
      ctx.quadraticCurveTo(174, 122, 214, 148);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(298, 148);
      ctx.quadraticCurveTo(338, 122, 380, 150);
      ctx.stroke();
    } else if (expression === 'dumb') {
      // Lopsided derpy brows
      ctx.beginPath();
      ctx.moveTo(130, 146);
      ctx.quadraticCurveTo(172, 118, 214, 150);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(300, 180);
      ctx.lineTo(378, 168);
      ctx.stroke();
    } else if (expression === 'deadpan') {
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(132, 180);
      ctx.lineTo(214, 180);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(298, 180);
      ctx.lineTo(380, 180);
      ctx.stroke();
    } else if (expression === 'wink') {
      ctx.beginPath();
      ctx.moveTo(132, 152);
      ctx.quadraticCurveTo(174, 126, 214, 152);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(298, 168);
      ctx.quadraticCurveTo(338, 156, 378, 170);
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

    // Shared helper for crisp clipped laugh D-mouth
    const drawDMouth = (halfW: number, topY: number, depth: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mx - halfW, topY);
      ctx.quadraticCurveTo(mx, topY + 6, mx + halfW, topY);
      ctx.bezierCurveTo(
        mx + halfW + 4,
        topY + depth * 0.92,
        mx - halfW - 4,
        topY + depth * 0.92,
        mx - halfW,
        topY,
      );
      ctx.closePath();

      ctx.fillStyle = '#450a0a';
      ctx.fill();
      ctx.save();
      ctx.clip();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - halfW - 4, topY - 4, (halfW + 4) * 2, 22);

      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx, topY + depth * 0.72, halfW * 0.62, depth * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
    };

    const drawDrool = (dx: number, dy: number, len: number) => {
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(dx - 7, dy);
      ctx.lineTo(dx - 9, dy + len - 6);
      ctx.arc(dx, dy + len - 6, 9, Math.PI, 0, true);
      ctx.lineTo(dx + 7, dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(dx - 3, dy + len - 8, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    if (expression === 'laugh') {
      if (mouthOpen) drawDMouth(66, my - 22, 92);
      else drawDMouth(60, my - 18, 78);
      return;
    }

    if (expression === 'mindblown') {
      const rx = mouthOpen ? 50 : 42;
      const ry = mouthOpen ? 56 : 48;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(mx, my + 12, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#450a0a';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - rx, my + 12 - ry, rx * 2, 18);
      ctx.fillRect(mx - rx, my + 12 + ry - 15, rx * 2, 16);
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx, my + 24, rx * 0.56, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expression === 'cry') {
      const topY = mouthOpen ? my - 20 : my - 14;
      const botY = mouthOpen ? my + 62 : my + 48;
      const halfW = mouthOpen ? 60 : 54;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mx - halfW, botY - 8);
      ctx.quadraticCurveTo(mx - halfW * 0.55, topY, mx, topY);
      ctx.quadraticCurveTo(mx + halfW * 0.55, topY, mx + halfW, botY - 8);
      ctx.quadraticCurveTo(mx, botY + 12, mx - halfW, botY - 8);
      ctx.closePath();
      ctx.fillStyle = '#450a0a';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - halfW, topY - 4, halfW * 2, 19);
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx, botY - 4, halfW * 0.55, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expression === 'dumb') {
      if (mouthOpen) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(mx + 4, my + 12, 46, 34, 0.08, 0, Math.PI * 2);
        ctx.fillStyle = '#450a0a';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mx - 28, my - 24, 34, 18);
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.ellipse(mx + 14, my + 32, 26, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 8.5;
        ctx.stroke();
        ctx.restore();
        drawDrool(mx + 34, my + 34, 30);
        return;
      }

      // Derpy lopsided smile + sticking-out pink tongue + drool drop
      ctx.save();
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(mx + 4, my + 12);
      ctx.quadraticCurveTo(mx + 14, my + 58, mx + 34, my + 48);
      ctx.quadraticCurveTo(mx + 48, my + 36, mx + 34, my + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mx + 20, my + 14);
      ctx.quadraticCurveTo(mx + 24, my + 32, mx + 26, my + 40);
      ctx.stroke();

      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(mx - 50, my - 2);
      ctx.quadraticCurveTo(mx + 2, my + 24, mx + 52, my - 4);
      ctx.stroke();
      ctx.restore();

      drawDrool(mx - 34, my + 14, 34);
      return;
    }

    if (expression === 'wink' && !mouthOpen) {
      // Cheeky asymmetric grin with clipped teeth + playful pink tongue
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mx - 44, my + 4);
      ctx.quadraticCurveTo(mx + 4, my + 8, mx + 52, my - 12);
      ctx.bezierCurveTo(mx + 48, my + 46, mx - 24, my + 50, mx - 44, my + 4);
      ctx.closePath();
      ctx.fillStyle = '#450a0a';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - 46, my - 14, 102, 22);
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx + 14, my + 32, 24, 16, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expression === 'deadpan') {
      if (mouthOpen) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(mx - 36, my - 6, 72, 28, 10);
        ctx.fillStyle = '#450a0a';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mx - 34, my - 6, 68, 9);
        ctx.restore();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 7.5;
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(mx - 42, my + 8);
      ctx.lineTo(mx + 42, my + 8);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(mx + 44, my + 2);
      ctx.lineTo(mx + 44, my + 14);
      ctx.stroke();
      return;
    }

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
