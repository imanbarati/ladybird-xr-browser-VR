import * as THREE from 'three';

import type {HitRegion, LayoutBox, PageState} from '../types.ts';

export const VIEWPORT_WIDTH = 1280;
export const VIEWPORT_HEIGHT = 760;

export interface PaintOptions {
  scrollY: number;
  contentHeight: number;
  hoveredRegion: HitRegion | null;
  pointerCanvasPos: {x: number; y: number} | null;
  showLayoutBoxes: boolean;
  selectedNodeId: number | null;
  pageState: PageState;
  loading: boolean;
  timeSec: number;
}

export class LibGfxPainter {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(maxAnisotropy = 4) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = VIEWPORT_WIDTH;
    this.canvas.height = VIEWPORT_HEIGHT;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('LibGfx failed to acquire 2D rasterizer context.');
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  }

  public paint(layoutRoot: LayoutBox | null, options: PaintOptions): number {
    const t0 = performance.now();
    const ctx = this.ctx;
    ctx.save();

    const rootBg = layoutRoot?.node.style.backgroundColor;
    ctx.fillStyle = rootBg && rootBg !== 'transparent' ? rootBg : '#0e131d';
    ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

    if (layoutRoot) {
      ctx.save();
      ctx.translate(0, -options.scrollY);
      this.paintBox(ctx, layoutRoot, options);
      if (options.showLayoutBoxes) {
        this.paintLayoutOverlay(ctx, layoutRoot, options.selectedNodeId);
      } else if (options.selectedNodeId !== null) {
        this.paintSelectedNodeOnly(ctx, layoutRoot, options.selectedNodeId);
      }
      ctx.restore();
    }

    this.paintScrollbar(ctx, options.scrollY, options.contentHeight);

    if (options.loading) {
      this.paintLoadingBar(ctx, options.timeSec);
    }

    if (options.pointerCanvasPos) {
      this.paintPointerCursor(
        ctx,
        options.pointerCanvasPos.x,
        options.pointerCanvasPos.y,
        Boolean(options.hoveredRegion),
      );
    }

    ctx.restore();
    this.texture.needsUpdate = true;
    return Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
  }

  private paintBox(ctx: CanvasRenderingContext2D, box: LayoutBox, options: PaintOptions): void {
    const s = box.node.style;
    const isHovered = options.hoveredRegion?.box === box;

    // Cull boxes completely outside vertical viewport
    const screenTop = box.y - options.scrollY;
    const screenBottom = screenTop + box.height;
    if (screenBottom < -40 || screenTop > VIEWPORT_HEIGHT + 40) {
      return;
    }

    // Background fill / gradient
    const hasBg = s.backgroundColor && s.backgroundColor !== 'transparent';
    if (hasBg || s.backgroundGradient || isHovered) {
      ctx.save();
      this.roundRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
      if (s.backgroundGradient) {
        const grad = ctx.createLinearGradient(box.x, box.y, box.x + box.width, box.y + box.height);
        grad.addColorStop(0, s.backgroundGradient[0]);
        grad.addColorStop(1, s.backgroundGradient[1]);
        ctx.fillStyle = grad;
        ctx.fill();
      } else if (hasBg) {
        ctx.fillStyle = s.backgroundColor;
        ctx.fill();
      }
      if (isHovered) {
        ctx.fillStyle =
          box.interactive?.kind === 'button'
            ? 'rgba(255, 255, 255, 0.16)'
            : 'rgba(107, 179, 255, 0.14)';
        ctx.fill();
      }
      ctx.restore();
    }

    // Border stroke
    if (s.borderWidth > 0 && s.borderColor !== 'transparent') {
      ctx.save();
      this.roundRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
      ctx.strokeStyle = isHovered ? '#ff6b7a' : s.borderColor;
      ctx.lineWidth = isHovered ? Math.max(2, s.borderWidth) : s.borderWidth;
      ctx.stroke();
      ctx.restore();
    } else if (isHovered && box.interactive?.kind === 'button') {
      ctx.save();
      this.roundRectPath(ctx, box.x, box.y, box.width, box.height, s.borderRadius);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Custom procedural LibGfx vector widgets (Acid2, WPT chart, Architecture diagram, Hero Emblem)
    if (box.widget) {
      this.paintWidget(ctx, box, options);
    }

    // Text runs
    if (box.lines.length > 0) {
      ctx.save();
      ctx.textBaseline = 'alphabetic';
      for (const line of box.lines) {
        ctx.font = line.font;
        ctx.fillStyle = isHovered && box.interactive?.kind === 'link' ? '#9fd0ff' : line.color;
        ctx.fillText(line.text, line.x, line.y);
        if (line.underline || (isHovered && box.interactive?.kind === 'link')) {
          ctx.beginPath();
          ctx.moveTo(line.x, line.y + 3);
          ctx.lineTo(line.x + line.width, line.y + 3);
          ctx.strokeStyle = ctx.fillStyle;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    for (const child of box.children) {
      this.paintBox(ctx, child, options);
    }
  }

  private paintWidget(ctx: CanvasRenderingContext2D, box: LayoutBox, options: PaintOptions): void {
    const {contentX: x, contentY: y, contentWidth: w, contentHeight: h} = box;
    ctx.save();
    this.roundRectPath(ctx, x, y, w, h, 14);
    ctx.clip();

    switch (box.widget) {
      case 'ladybird-emblem':
        this.drawLadybirdBanner(ctx, x, y, w, h, options.timeSec);
        break;
      case 'acid2':
        this.drawAcid2Test(ctx, x, y, w, h, options.pageState.acidVerified);
        break;
      case 'wpt':
        this.drawWptChart(ctx, x, y, w, h, options.pageState.wptRunCount);
        break;
      case 'arch':
        this.drawArchitectureDiagram(ctx, x, y, w, h, options.timeSec);
        break;
      default:
        break;
    }

    ctx.restore();
  }

  private drawLadybirdBanner(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    timeSec: number,
  ): void {
    const bg = ctx.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, '#1d1018');
    bg.addColorStop(0.55, '#2b1320');
    bg.addColorStop(1, '#121a2d');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);

    // Subtle geometric grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let gx = x; gx < x + w; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let gy = y; gy < y + h; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }

    // Vector Ladybug mascot on left
    const cx = x + 115;
    const cy = y + h * 0.52 + Math.sin(timeSec * 1.8) * 3;
    const r = 54;

    // Soft halo
    const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, r * 1.85);
    halo.addColorStop(0, 'rgba(229, 57, 75, 0.45)');
    halo.addColorStop(1, 'rgba(229, 57, 75, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.85, 0, Math.PI * 2);
    ctx.fill();

    // Antennae
    ctx.strokeStyle = '#d0d7e6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - r * 0.85);
    ctx.quadraticCurveTo(cx - 28, cy - r * 1.25, cx - 36, cy - r * 1.12);
    ctx.moveTo(cx + 12, cy - r * 0.85);
    ctx.quadraticCurveTo(cx + 28, cy - r * 1.25, cx + 36, cy - r * 1.12);
    ctx.stroke();

    // Head
    ctx.fillStyle = '#181c24';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.65, r * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Shell (Crimson elytra)
    const shellGrad = ctx.createRadialGradient(cx - 18, cy - 16, 6, cx, cy, r);
    shellGrad.addColorStop(0, '#ff6370');
    shellGrad.addColorStop(0.6, '#d92638');
    shellGrad.addColorStop(1, '#8c1020');
    ctx.fillStyle = shellGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, r * 0.92, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    // Center wing seam
    ctx.strokeStyle = '#14171f';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.45);
    ctx.lineTo(cx, cy + r * 1.02);
    ctx.stroke();

    // Pronotum collar
    ctx.fillStyle = '#14171f';
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.45, r * 0.62, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Characteristic spots
    const spots = [
      [-22, -4, 10],
      [22, -4, 10],
      [-28, 26, 9],
      [28, 26, 9],
      [-14, 42, 7],
      [14, 42, 7],
    ];
    ctx.fillStyle = '#14171f';
    for (const [sx, sy, sr] of spots) {
      ctx.beginPath();
      ctx.arc(cx + sx, cy + sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(cx - 20, cy - 12, 11, 22, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Banner copy
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 38px "Google Sans", Inter, sans-serif';
    ctx.fillText('Ladybird Browser', x + 204, y + h * 0.42);

    ctx.fillStyle = '#f8a5b0';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText('TRULY INDEPENDENT WEB ENGINE  •  PORTED TO XR BLOCKS', x + 206, y + h * 0.62);

    ctx.fillStyle = '#b9c6df';
    ctx.font = '400 16px "Google Sans", Inter, sans-serif';
    ctx.fillText('LibWeb HTML/CSS Layout  •  LibGfx 2D Painter  •  LibJS Sandbox  •  Multi-Process Tabs', x + 206, y + h * 0.8);
  }

  private drawAcid2Test(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    verified: boolean,
  ): void {
    // Classic clean white Acid2 reference background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, h);

    // Classic "Hello World!" header above face
    ctx.fillStyle = '#000000';
    ctx.font = '700 22px sans-serif';
    ctx.fillText('Hello World!', x + 40, y + 42);

    const cx = x + w * 0.5;
    const cy = y + h * 0.56;
    const u = 12; // Acid2 pixel block unit

    // Yellow face disc/octagon
    ctx.fillStyle = '#ffff00';
    ctx.fillRect(cx - 6 * u, cy - 6 * u, 12 * u, 12 * u);

    // Black border outline & hair
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - 6 * u, cy - 7 * u, 12 * u, u); // top hair
    ctx.fillRect(cx - 7 * u, cy - 6 * u, u, 12 * u); // left cheek border
    ctx.fillRect(cx + 6 * u, cy - 6 * u, u, 12 * u); // right cheek border
    ctx.fillRect(cx - 6 * u, cy + 6 * u, 12 * u, u); // chin border

    // Eyes (black outline + cyan iris + white specular)
    const drawEye = (ex: number, ey: number) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(ex - u, ey - u, 3 * u, 3 * u);
      ctx.fillStyle = '#00aaff';
      ctx.fillRect(ex - u * 0.5, ey - u * 0.5, 2 * u, 2 * u);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ex - u * 0.25, ey - u * 0.25, u * 0.8, u * 0.8);
    };
    drawEye(cx - 3.5 * u, cy - 2.5 * u);
    drawEye(cx + 1.5 * u, cy - 2.5 * u);

    // Nose (classic Acid2 black block)
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - 0.5 * u, cy, u, 1.5 * u);

    // Smile
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - 3 * u, cy + 3 * u, 6 * u, u);
    ctx.fillRect(cx - 4 * u, cy + 2 * u, u, u);
    ctx.fillRect(cx + 3 * u, cy + 2 * u, u, u);

    // Verification badge
    ctx.fillStyle = verified ? '#16a34a' : '#2563eb';
    this.roundRectPath(ctx, x + w - 260, y + 18, 236, 36, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(verified ? '✓ PIXEL MATCH: PASS' : 'ACID2 RENDER READY', x + w - 242, y + 41);
  }

  private drawWptChart(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    runCount: number,
  ): void {
    ctx.fillStyle = '#111827';
    ctx.fillRect(x, y, w, h);

    const suites = [
      {name: 'HTML5 Parser & Tokenizer', pct: 94.6, color: '#38bdf8'},
      {name: 'CSS Selectors & Cascade', pct: 92.1, color: '#a78bfa'},
      {name: 'DOM Core & Events', pct: 95.8, color: '#34d399'},
      {name: 'ECMA-262 / Test262 (LibJS)', pct: 97.4, color: '#fbbf24'},
      {name: 'URL & Fetch (LibURL/HTTP)', pct: 96.2, color: '#fb7185'},
    ];

    const boost = Math.min(1.5, runCount * 0.3);
    const padX = 28;
    const rowH = Math.floor((h - 36) / suites.length);

    suites.forEach((suite, idx) => {
      const ry = y + 22 + idx * rowH;
      const pct = Math.min(99.8, Number((suite.pct + boost).toFixed(1)));
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '600 15px "Google Sans", Inter, sans-serif';
      ctx.fillText(suite.name, x + padX, ry + 14);

      ctx.fillStyle = suite.color;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(`${pct.toFixed(1)}%`, x + w - padX - 64, ry + 14);

      const barY = ry + 22;
      const barW = w - padX * 2;
      ctx.fillStyle = '#1f2937';
      this.roundRectPath(ctx, x + padX, barY, barW, 12, 6);
      ctx.fill();

      ctx.fillStyle = suite.color;
      this.roundRectPath(ctx, x + padX, barY, barW * (pct / 100), 12, 6);
      ctx.fill();
    });
  }

  private drawArchitectureDiagram(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    timeSec: number,
  ): void {
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(x, y, w, h);

    const nodes = [
      {title: 'Ladybird UI', sub: 'XR Blocks Chrome', rx: 0.04, ry: 0.16, rw: 0.22, rh: 0.68, col: '#d93848'},
      {title: 'WebContent', sub: 'LibWeb + LibJS + LibGfx', rx: 0.35, ry: 0.12, rw: 0.3, rh: 0.76, col: '#3b82f6'},
      {title: 'RequestServer', sub: 'HTTP/TLS + about:', rx: 0.74, ry: 0.12, rw: 0.22, rh: 0.33, col: '#10b981'},
      {title: 'ImageDecoder', sub: 'Sandboxed Raster', rx: 0.74, ry: 0.55, rw: 0.22, rh: 0.33, col: '#a855f7'},
    ];

    // IPC flow arrows
    const drawLink = (x1: number, y1: number, x2: number, y2: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Animated IPC packet dot
      const t = (timeSec * 0.55) % 1;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
    };

    drawLink(x + w * 0.26, y + h * 0.5, x + w * 0.35, y + h * 0.5, '#f87171');
    drawLink(x + w * 0.65, y + h * 0.32, x + w * 0.74, y + h * 0.28, '#34d399');
    drawLink(x + w * 0.65, y + h * 0.68, x + w * 0.74, y + h * 0.72, '#c084fc');

    for (const n of nodes) {
      const nx = x + w * n.rx;
      const ny = y + h * n.ry;
      const nw = w * n.rw;
      const nh = h * n.rh;

      ctx.fillStyle = '#151e31';
      this.roundRectPath(ctx, nx, ny, nw, nh, 12);
      ctx.fill();
      ctx.strokeStyle = n.col;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = n.col;
      this.roundRectPath(ctx, nx, ny, nw, 8, 4);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px "Google Sans", Inter, sans-serif';
      ctx.fillText(n.title, nx + 16, ny + nh * 0.45);

      ctx.fillStyle = '#9fb0cc';
      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillText(n.sub, nx + 16, ny + nh * 0.68);
    }
  }

  private paintLayoutOverlay(
    ctx: CanvasRenderingContext2D,
    box: LayoutBox,
    selectedNodeId: number | null,
  ): void {
    const isSelected = selectedNodeId === box.node.id;
    const depthColors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185'];
    const color = isSelected ? '#ff3b5c' : depthColors[box.depth % depthColors.length];

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? 3 : 1.2;
    ctx.setLineDash(isSelected ? [] : [5, 3]);
    ctx.strokeRect(box.x, box.y, box.width, box.height);

    if (isSelected) {
      ctx.fillStyle = 'rgba(255, 59, 92, 0.16)';
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.fillRect(box.contentX, box.contentY, box.contentWidth, box.contentHeight);
    }

    if (box.width > 90 && box.height > 24 && box.node.type === 'element') {
      const label = `<${box.node.tag}> ${Math.round(box.width)}×${Math.round(box.height)}`;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = isSelected ? '#ff3b5c' : 'rgba(12, 18, 32, 0.85)';
      ctx.fillRect(box.x, Math.max(0, box.y - 16), tw, 16);
      ctx.fillStyle = isSelected ? '#ffffff' : color;
      ctx.fillText(label, box.x + 5, Math.max(12, box.y - 4));
    }
    ctx.restore();

    for (const child of box.children) {
      this.paintLayoutOverlay(ctx, child, selectedNodeId);
    }
  }

  private paintSelectedNodeOnly(
    ctx: CanvasRenderingContext2D,
    box: LayoutBox,
    selectedNodeId: number,
  ): void {
    if (box.node.id === selectedNodeId) {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(box.x, box.y, box.width, box.height);

      const cls = box.node.classes.length ? `.${box.node.classes[0]}` : '';
      const badge = `<${box.node.tag}${cls}>  ${Math.round(box.width)} × ${Math.round(box.height)} px`;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      const bw = ctx.measureText(badge).width + 16;
      ctx.fillStyle = '#0284c7';
      this.roundRectPath(ctx, box.x, Math.max(4, box.y - 24), bw, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(badge, box.x + 8, Math.max(19, box.y - 9));
      ctx.restore();
      return;
    }
    for (const child of box.children) {
      this.paintSelectedNodeOnly(ctx, child, selectedNodeId);
    }
  }

  private paintScrollbar(
    ctx: CanvasRenderingContext2D,
    scrollY: number,
    contentHeight: number,
  ): void {
    if (contentHeight <= VIEWPORT_HEIGHT + 4) return;
    const trackX = VIEWPORT_WIDTH - 12;
    const trackY = 10;
    const trackH = VIEWPORT_HEIGHT - 20;
    const thumbH = Math.max(44, (VIEWPORT_HEIGHT / contentHeight) * trackH);
    const maxScroll = Math.max(1, contentHeight - VIEWPORT_HEIGHT);
    const ratio = Math.min(1, Math.max(0, scrollY / maxScroll));
    const thumbY = trackY + ratio * (trackH - thumbH);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    this.roundRectPath(ctx, trackX, trackY, 7, trackH, 4);
    ctx.fill();

    ctx.fillStyle = 'rgba(217, 56, 72, 0.85)';
    this.roundRectPath(ctx, trackX, thumbY, 7, thumbH, 4);
    ctx.fill();
    ctx.restore();
  }

  private paintLoadingBar(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const progress = ((timeSec * 1.4) % 1) * VIEWPORT_WIDTH;
    ctx.save();
    ctx.fillStyle = '#e5394b';
    ctx.fillRect(0, 0, Math.max(120, progress), 4);
    ctx.restore();
  }

  private paintPointerCursor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    interactive: boolean,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, interactive ? 10 : 6, 0, Math.PI * 2);
    ctx.fillStyle = interactive ? 'rgba(229, 57, 75, 0.28)' : 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = interactive ? '#ff6b7a' : '#ffffff';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  private roundRectPath(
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
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
