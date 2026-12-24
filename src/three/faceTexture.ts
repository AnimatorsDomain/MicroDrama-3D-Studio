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

    // Base skin background with balanced Pixar-like edge contour (prevents white blowout under grayscale contrast)
    ctx.fillStyle = this.skinColor;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(256, 224, 52, 256, 256, 295);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
    glow.addColorStop(0.62, 'rgba(0, 0, 0, 0.02)');
    glow.addColorStop(1, 'rgba(24, 10, 6, 0.18)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Warm rosy cheeks (stronger on heightened comedy expressions)
    const cheekAlpha =
      expression === 'laugh' || expression === 'wink' || expression === 'cry'
        ? 0.36
        : expression === 'sweating' ||
            expression === 'shocked' ||
            expression === 'smug' ||
            expression === 'mindblown' ||
            expression === 'dumb'
          ? 0.24
          : 0.13;
    ctx.fillStyle = `rgba(244, 63, 94, ${cheekAlpha})`;
    ctx.beginPath();
    ctx.ellipse(122, 298, 44, 22, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(390, 298, 44, 22, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Subtle cartoon cheek highlight dashes on upbeat comedy beats
    if (expression === 'laugh' || expression === 'wink') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const cx of [112, 130, 382, 400]) {
        ctx.beginPath();
        ctx.moveTo(cx - 5, 294);
        ctx.lineTo(cx + 3, 304);
        ctx.stroke();
      }
    }

    // Subtle nose bridge shadow under 3D nose nub
    ctx.fillStyle = 'rgba(24, 10, 6, 0.13)';
    ctx.beginPath();
    ctx.ellipse(256, 294, 25, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waterfall tears & glossy cheek tear puddles behind squeezed eyes for cry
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
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 12.5;
      ctx.lineCap = 'round';
      for (const cx of [174, 338]) {
        const dir = cx < 256 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(cx - 34, 224);
        ctx.quadraticCurveTo(cx, 246, cx + 34, 224);
        ctx.stroke();

        // Crisp outer blink lash flick
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(cx + dir * 32, 224);
        ctx.lineTo(cx + dir * 42, 216);
        ctx.stroke();
        ctx.lineWidth = 12.5;
      }
    } else {
      this.drawEyes(ctx, expression);
    }

    // Draw eyebrows
    this.drawBrows(ctx, expression);

    // Draw mouth
    this.drawMouth(ctx, expression, mouthOpen);

    // Bold comic/anime throbbing cross-vein near upper temple for angry
    if (expression === 'angry') {
      ctx.save();
      const vx = 406;
      const vy = 114;
      ctx.lineCap = 'round';
      const arcs: Array<[number, number, number, number]> = [
        [-13, -13, 0.08, 1.48],
        [13, -13, 1.66, 3.06],
        [13, 13, 3.22, 4.64],
        [-13, 13, 4.78, 6.2],
      ];

      // Outer dark comic ink outline so cross-vein pops in grayscale AND wide shots
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 12;
      for (const [dx, dy, a1, a2] of arcs) {
        ctx.beginPath();
        ctx.arc(vx + dx, vy + dy, 13.5, a1, a2);
        ctx.stroke();
      }

      // Vivid red inner cross-vein core
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 6.5;
      for (const [dx, dy, a1, a2] of arcs) {
        ctx.beginPath();
        ctx.arc(vx + dx, vy + dy, 13.5, a1, a2);
        ctx.stroke();
      }

      // Tiny throbbing comic stress ticks around cross-vein
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 6.5;
      for (const [x1, y1, x2, y2] of [
        [vx - 26, vy - 26, vx - 34, vy - 34],
        [vx + 26, vy - 26, vx + 34, vy - 34],
        [vx + 26, vy + 26, vx + 34, vy + 34],
        [vx - 26, vy + 26, vx - 34, vy + 34],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 3;
      for (const [x1, y1, x2, y2] of [
        [vx - 26, vy - 26, vx - 34, vy - 34],
        [vx + 26, vy - 26, vx + 34, vy - 34],
        [vx + 26, vy + 26, vx + 34, vy + 34],
        [vx - 26, vy + 26, vx - 34, vy + 34],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Shiny bright dual sweat drops near upper temple for sweating / stressed beats
    if (expression === 'sweating') {
      const drawSweatDrop = (sx: number, sy: number, w: number, h: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + w * 1.4, sy + h * 0.62, sx + w, sy + h);
        ctx.arc(sx, sy + h, w, 0, Math.PI, false);
        ctx.quadraticCurveTo(sx - w * 1.4, sy + h * 0.62, sx, sy);
        ctx.closePath();

        const dropGrad = ctx.createLinearGradient(sx, sy, sx, sy + h + w);
        dropGrad.addColorStop(0, '#e0f2fe');
        dropGrad.addColorStop(0.45, '#38bdf8');
        dropGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = dropGrad;
        ctx.fill();

        ctx.strokeStyle = '#0c4a6e';
        ctx.lineWidth = 4.5;
        ctx.stroke();

        // Crisp bright specular gloss pill + dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(sx - w * 0.34, sy + h * 0.9, w * 0.24, w * 0.52, -0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx + w * 0.32, sy + h + w * 0.38, w * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      drawSweatDrop(414, 102, 20, 74);
      drawSweatDrop(450, 166, 11, 38);
    }

    // Joyful laugh tears at outer eye corners
    if (expression === 'laugh') {
      ctx.save();
      for (const dir of [-1, 1]) {
        const tx = dir < 0 ? 110 : 402;
        const ty = 228;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(dir * 0.52);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0c4a6e';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.quadraticCurveTo(17, 4, 13, 17);
        ctx.arc(0, 17, 13, 0, Math.PI, false);
        ctx.quadraticCurveTo(-17, 4, 0, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-4, 14, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Twin spinning comic shock bursts / sparks near brows for mindblown
    if (expression === 'mindblown') {
      this.drawShockBurst(ctx, 88, 112, 30, -0.35);
      this.drawShockBurst(ctx, 424, 112, 30, 0.35);
    }

    // Subtle playful comic star spark near upper brow on dumb
    if (expression === 'dumb') {
      this.drawFourPointStar(ctx, 94, 128, 14, 5, '#fde047', '#09090b');
    }

    this.texture.needsUpdate = true;
  }

  private drawFourPointStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    outerR: number,
    innerR: number,
    fillColor: string,
    strokeColor?: string,
  ): void {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawShockBurst(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    spinTilt: number,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spinTilt);

    // Spinning comic motion arcs around the burst
    ctx.lineCap = 'round';
    for (const [startA, endA] of [
      [0.2, 1.35],
      [Math.PI + 0.2, Math.PI + 1.35],
    ]) {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 11, startA, endA);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 11, startA, endA);
      ctx.stroke();
    }

    // Sharp 8-point comic starburst polygon
    const points = 8;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? radius : radius * 0.42;
      const a = (i * Math.PI) / points;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const burstGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, radius);
    burstGrad.addColorStop(0, '#fef08a');
    burstGrad.addColorStop(0.55, '#fde047');
    burstGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = burstGrad;
    ctx.fill();

    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Bright center spark
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCryTears(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const cx of [174, 338]) {
      const topY = 236;
      const bottomY = 458;
      const topW = 24;
      const botW = 36;
      const side = cx < 256 ? -1 : 1;

      // Flowing cyan waterfall stream with dark contrast border
      ctx.beginPath();
      ctx.moveTo(cx - topW, topY);
      ctx.bezierCurveTo(
        cx - topW - 10,
        topY + 80,
        cx - botW + 6,
        topY + 145,
        cx - botW,
        bottomY,
      );
      ctx.quadraticCurveTo(cx, bottomY + 18, cx + botW, bottomY);
      ctx.bezierCurveTo(
        cx + botW - 6,
        topY + 145,
        cx + topW + 10,
        topY + 80,
        cx + topW,
        topY,
      );
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
      grad.addColorStop(0, '#bae6fd');
      grad.addColorStop(0.45, '#38bdf8');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Shimmering glossy white highlight ribbons
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx - 9, topY + 18);
      ctx.quadraticCurveTo(cx - 15, topY + 95, cx - 10, topY + 178);
      ctx.stroke();

      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx + 10, topY + 46);
      ctx.quadraticCurveTo(cx + 14, topY + 125, cx + 11, topY + 198);
      ctx.stroke();

      // Glossy oval shimmer dots along stream
      ctx.fillStyle = '#ffffff';
      for (const [ox, oy, rx, ry] of [
        [cx - 11, topY + 196, 3.5, 8],
        [cx + 11, topY + 26, 3, 6],
      ]) {
        ctx.beginPath();
        ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy cheek tear puddle at stream base
      ctx.fillStyle = '#7dd3fc';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(cx + side * 6, bottomY + 12, 48, 15, side * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx - 10 + side * 6, bottomY + 9, 17, 4.5, side * 0.08, 0, Math.PI * 2);
      ctx.fill();

      // Splashing cheek droplets & outer cheek mini-puddles
      for (const [ox, oy, rx, ry] of [
        [side * 44, 286, 8, 6.5],
        [side * 52, 336, 9, 6],
        [side * 46, 386, 6, 4.5],
      ]) {
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#0c4a6e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx + ox, oy, rx, ry, side * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + ox - 2, oy - 1.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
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
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, 36, 44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp upper lid crease for extra 9:16 pop
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.35)';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(cx, eyeY - 4, 34, 46, 0, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();

        // Colored iris with dark outer limbal ring + tiny shocked pupil
        ctx.fillStyle = this.irisColor;
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, eyeY + 2, 16.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx, eyeY + 2, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 5.5, eyeY - 5.5, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (expression === 'mindblown') {
      for (const cx of [leftX, rightX]) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, 40, 48, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.save();
        ctx.clip();

        // Concentric hypnotic rings + bold spiral coil pupil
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
        ctx.lineWidth = 4.5;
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
        ctx.arc(cx, eyeY + 1, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY, 40, 48, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 12, eyeY - 14, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    if (expression === 'dumb') {
      // Uneven googly eyes with mismatched pupils & bold sparkle catches
      const specs = [
        { cx: leftX, cy: eyeY - 6, rx: 37, ry: 44, px: 13, py: 11, pr: 12.5, ir: 21, star: true },
        { cx: rightX, cy: eyeY + 9, rx: 29, ry: 33, px: 9, py: -10, pr: 7, ir: 14, star: false },
      ];
      for (const s of specs) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.save();
        ctx.clip();

        ctx.fillStyle = this.irisColor;
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.cx + s.px, s.cy + s.py, s.ir, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(s.cx + s.px, s.cy + s.py, s.pr, 0, Math.PI * 2);
        ctx.fill();

        // Bold sparkle catchlights
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.cx + s.px - 5, s.cy + s.py - 6, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(s.cx + s.px + 6, s.cy + s.py + 5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        if (s.star) {
          this.drawFourPointStar(ctx, s.cx - 14, s.cy - 16, 10, 3.2, '#ffffff');
        }
        ctx.restore();

        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    if (expression === 'laugh') {
      // Happy bold ^ ^ arched eyes with thick comic ink & corner smile ticks
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 15;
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
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 15;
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
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(cx, eyeY + 7, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx, eyeY + 7, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 4, eyeY + 3, 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Subtle shadow band below flat heavy eyelid
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.fillRect(cx - 38, eyeY + 2, 76, 8);

        // Heavy flat top eyelid cover
        ctx.fillStyle = this.skinColor;
        ctx.fillRect(cx - 38, eyeY - 28, 76, 30);
        ctx.restore();

        // Lower eye border + thick flat tired upper eyelid
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY + 4, 31, 25, 0, Math.PI * 0.02, Math.PI * 0.98);
        ctx.stroke();

        ctx.lineWidth = 11.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 36, eyeY + 1);
        ctx.lineTo(cx + 36, eyeY + 1);
        ctx.stroke();

        // Tired under-eye crease
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.45)';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(cx - 22, eyeY + 38);
        ctx.quadraticCurveTo(cx, eyeY + 45, cx + 22, eyeY + 38);
        ctx.stroke();
      }
      return;
    }

    const eyeRx = 31;
    const eyeRy = expression === 'smug' ? 29 : expression === 'sad' ? 33 : 37;

    const eyesToDraw = expression === 'wink' ? [leftX] : [leftX, rightX];
    for (const cx of eyesToDraw) {
      const outerDir = cx < 256 ? -1 : 1;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.save();
      ctx.clip();

      // Iris with dark limbal border
      ctx.fillStyle = this.irisColor;
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, eyeY + 2, 19.5, 23.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupil
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.ellipse(cx, eyeY + 2, 11.5, 14.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pixar-style soft upper-sclera lid shadow inside eye clip
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.fillRect(cx - eyeRx - 4, eyeY - eyeRy - 2, (eyeRx + 4) * 2, 16);

      // Dual glossy catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 8, eyeY - 10, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 9, eyeY + 10, 4, 0, Math.PI * 2);
      ctx.fill();

      if (expression === 'smug') {
        // Half-lidded top eyelid cover + subtle lid shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
        ctx.fillRect(cx - 38, eyeY - 15, 76, 8);
        ctx.fillStyle = this.skinColor;
        ctx.fillRect(cx - 38, eyeY - 42, 76, 28);
      } else if (expression === 'angry') {
        // Sharp angled furious upper-lid cut
        ctx.fillStyle = this.skinColor;
        ctx.beginPath();
        ctx.moveTo(cx - 38, eyeY - 42);
        ctx.lineTo(cx + 38, eyeY - 42);
        ctx.lineTo(cx + 38, outerDir > 0 ? eyeY - 22 : eyeY - 6);
        ctx.lineTo(cx - 38, outerDir > 0 ? eyeY - 6 : eyeY - 22);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Crisp eye border
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(cx, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp thicker dark upper eyelash / lid line + comic outer wing
      ctx.strokeStyle = '#09090b';
      ctx.lineCap = 'round';
      if (expression === 'smug') {
        ctx.lineWidth = 10.5;
        ctx.beginPath();
        ctx.moveTo(cx - 35, eyeY - 14);
        ctx.lineTo(cx + 35, eyeY - 14);
        ctx.stroke();
      } else if (expression === 'angry') {
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(cx - 34, outerDir > 0 ? eyeY - 6 : eyeY - 22);
        ctx.lineTo(cx + 34, outerDir > 0 ? eyeY - 22 : eyeY - 6);
        ctx.stroke();
      } else {
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.ellipse(cx, eyeY - 2, eyeRx + 2, eyeRy - 1, 0, Math.PI * 1.06, Math.PI * 1.94);
        ctx.stroke();

        // Crisp subtle comic outer eyelash flick
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(cx + outerDir * (eyeRx - 1), eyeY - 9);
        ctx.lineTo(cx + outerDir * (eyeRx + 9), eyeY - 17);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (expression === 'wink') {
      // Playful < wink chevron on right eye
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 14.5;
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
    ctx.strokeStyle = '#09090b';
    ctx.lineCap = 'round';
    ctx.lineWidth = 14.5;

    if (expression === 'angry') {
      ctx.lineWidth = 15.5;
      ctx.beginPath();
      ctx.moveTo(126, 150);
      ctx.lineTo(214, 186);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(386, 150);
      ctx.lineTo(298, 186);
      ctx.stroke();

      // Furrowed center frown creases
      ctx.lineWidth = 6.5;
      for (const fx of [242, 270]) {
        ctx.beginPath();
        ctx.moveTo(fx, 166);
        ctx.lineTo(fx, 188);
        ctx.stroke();
      }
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
      ctx.moveTo(134, 146);
      ctx.quadraticCurveTo(176, 118, 214, 146);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(298, 146);
      ctx.quadraticCurveTo(336, 118, 378, 146);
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
      ctx.moveTo(130, 144);
      ctx.quadraticCurveTo(172, 116, 214, 150);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(300, 180);
      ctx.lineTo(378, 168);
      ctx.stroke();
    } else if (expression === 'deadpan') {
      ctx.lineWidth = 13.5;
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
    ctx.strokeStyle = '#09090b';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawClippedMouthInterior = (
      x: number,
      y: number,
      halfW: number,
      topH: number,
      botH: number,
      options?: {
        hasLowerTeeth?: boolean;
        toothDepth?: number;
        tongueOffsetX?: number;
      },
    ) => {
      const toothDepth = options?.toothDepth ?? 18;
      const tongueOffsetX = options?.tongueOffsetX ?? 0;

      // Upper teeth strip with crisp subtle underside shadow
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - halfW - 6, y - topH - 4, (halfW + 6) * 2, toothDepth + 4);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.fillRect(x - halfW - 6, y - topH + toothDepth - 3, (halfW + 6) * 2, 3.5);

      if (options?.hasLowerTeeth) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - halfW - 6, y + botH - 13, (halfW + 6) * 2, 17);
      }

      // Clipped pink tongue + glistening specular tongue highlight
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(
        x + tongueOffsetX,
        y + botH * 0.56,
        halfW * 0.58,
        Math.max(12, botH * 0.42),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(
        x + tongueOffsetX,
        y + botH * 0.56,
        halfW * 0.58,
        Math.max(12, botH * 0.42),
        0,
        Math.PI * 1.08,
        Math.PI * 1.92,
      );
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 228, 230, 0.85)';
      ctx.beginPath();
      ctx.ellipse(
        x + tongueOffsetX - halfW * 0.12,
        y + botH * 0.38,
        halfW * 0.24,
        4.5,
        -0.12,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    };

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

      ctx.fillStyle = '#3b0707';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawClippedMouthInterior(mx, topY + depth * 0.44, halfW, depth * 0.44, depth * 0.48, {
        toothDepth: 20,
      });
      ctx.restore();

      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9.5;
      ctx.stroke();
      ctx.restore();
    };

    const drawDrool = (dx: number, dy: number, len: number) => {
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(dx - 7, dy);
      ctx.lineTo(dx - 9, dy + len - 6);
      ctx.arc(dx, dy + len - 6, 9, Math.PI, 0, true);
      ctx.lineTo(dx + 7, dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dx - 3, dy + len - 8, 3.2, 0, Math.PI * 2);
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
      ctx.fillStyle = '#3b0707';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawClippedMouthInterior(mx, my + 12, rx, ry, ry, {
        hasLowerTeeth: true,
        toothDepth: 17,
      });
      ctx.restore();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9.5;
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
      ctx.fillStyle = '#3b0707';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawClippedMouthInterior(mx, (topY + botY) * 0.5, halfW, (botY - topY) * 0.5, (botY - topY) * 0.5, {
        toothDepth: 18,
      });
      ctx.restore();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9.5;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expression === 'dumb') {
      if (mouthOpen) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(mx + 4, my + 12, 46, 36, 0.08, 0, Math.PI * 2);
        ctx.fillStyle = '#3b0707';
        ctx.fill();
        ctx.save();
        ctx.clip();
        // Goofy off-center single tooth + glistening tongue tip inside open mouth
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mx - 28, my - 24, 34, 18);
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.ellipse(mx + 14, my + 32, 27, 21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe4e6';
        ctx.beginPath();
        ctx.ellipse(mx + 10, my + 24, 11, 5, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.restore();
        drawDrool(mx + 34, my + 34, 30);
        return;
      }

      // Derpy lopsided smile + sticking-out glistening pink tongue + drool drop
      ctx.save();
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(mx + 4, my + 12);
      ctx.quadraticCurveTo(mx + 14, my + 60, mx + 35, my + 49);
      ctx.quadraticCurveTo(mx + 49, my + 36, mx + 34, my + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tongue center crease
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(mx + 20, my + 14);
      ctx.quadraticCurveTo(mx + 24, my + 32, mx + 26, my + 40);
      ctx.stroke();

      // Glistening tongue tip highlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(mx + 31, my + 37, 4.5, 8.5, 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(mx - 50, my - 2);
      ctx.quadraticCurveTo(mx + 2, my + 24, mx + 52, my - 4);
      ctx.stroke();
      ctx.restore();

      drawDrool(mx - 34, my + 14, 34);
      return;
    }

    if (expression === 'wink' || (expression === 'smug' && mouthOpen)) {
      // Cheeky asymmetric grin (closed or talking) with strictly clipped teeth + tongue
      const depth = mouthOpen ? 54 : 44;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mx - 44, my + 4);
      ctx.quadraticCurveTo(mx + 4, my + 8, mx + 52, my - 12);
      ctx.bezierCurveTo(mx + 48, my + depth, mx - 24, my + depth + 4, mx - 44, my + 4);
      ctx.closePath();
      ctx.fillStyle = '#3b0707';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawClippedMouthInterior(mx + 4, my + 14, 48, 22, depth * 0.62, {
        toothDepth: 19,
        tongueOffsetX: 10,
      });
      ctx.restore();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expression === 'deadpan') {
      if (mouthOpen) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(mx - 36, my - 6, 72, 28, 10);
        ctx.fillStyle = '#3b0707';
        ctx.fill();
        ctx.save();
        ctx.clip();
        drawClippedMouthInterior(mx, my + 8, 36, 14, 14, { toothDepth: 11 });
        ctx.restore();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8.5;
        ctx.stroke();
        ctx.restore();
        return;
      }
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(mx - 42, my + 8);
      ctx.lineTo(mx + 42, my + 8);
      ctx.stroke();
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(mx + 44, my + 2);
      ctx.lineTo(mx + 44, my + 14);
      ctx.stroke();
      return;
    }

    if (mouthOpen) {
      const openW = expression === 'shocked' ? 40 : 48;
      const openH = expression === 'shocked' ? 42 : 34;

      ctx.save();
      ctx.beginPath();
      if (expression === 'angry') {
        ctx.roundRect(mx - openW, my - 18, openW * 2, openH + 14, 16);
      } else if (expression === 'sad' || expression === 'sweating') {
        ctx.moveTo(mx - openW, my + 24);
        ctx.quadraticCurveTo(mx, my - 26, mx + openW, my + 24);
        ctx.quadraticCurveTo(mx, my + 38, mx - openW, my + 24);
        ctx.closePath();
      } else {
        ctx.ellipse(mx, my + 4, openW, openH, 0, 0, Math.PI * 2);
      }

      ctx.fillStyle = '#3b0707';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawClippedMouthInterior(
        mx,
        expression === 'angry' ? my + 6 : my + 4,
        openW,
        openH,
        openH,
        {
          hasLowerTeeth: expression === 'angry' || expression === 'shocked',
          toothDepth: expression === 'angry' ? 16 : 14,
        },
      );
      ctx.restore();

      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.lineWidth = 10.5;
    if (expression === 'angry') {
      ctx.beginPath();
      ctx.moveTo(mx - 48, my + 14);
      ctx.quadraticCurveTo(mx, my - 16, mx + 48, my + 14);
      ctx.stroke();
    } else if (expression === 'sad') {
      ctx.beginPath();
      ctx.moveTo(mx - 42, my + 18);
      ctx.quadraticCurveTo(mx, my - 10, mx + 42, my + 18);
      ctx.stroke();
    } else if (expression === 'sweating') {
      // Quivering stressed grimace
      ctx.beginPath();
      ctx.moveTo(mx - 42, my + 14);
      ctx.bezierCurveTo(mx - 16, my - 2, mx - 4, my + 18, mx, my + 6);
      ctx.bezierCurveTo(mx + 6, my - 4, mx + 20, my + 18, mx + 42, my + 12);
      ctx.stroke();
    } else if (expression === 'shocked') {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(mx, my + 8, 22, 27, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#3b0707';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(mx, my + 26, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9.5;
      ctx.stroke();
      ctx.restore();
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
