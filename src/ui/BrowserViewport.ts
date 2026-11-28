import * as THREE from 'three';
import * as xb from 'xrblocks';

import {VIEWPORT_HEIGHT, VIEWPORT_WIDTH} from '../engine/LibGfx.ts';

export interface ViewportCallbacks {
  onPointerMove: (x: number, y: number) => void;
  onPointerLeave: () => void;
  onClick: (x: number, y: number) => void;
  onDragScroll: (deltaY: number) => void;
}

/**
 * Interactive spatial browser viewport mounted inside the Ladybird UICard.
 * Converts XR Blocks ray/pointer UV hits directly into LibWeb document coordinates.
 */
export class BrowserViewport extends xb.UIImage {
  private readonly callbacks: ViewportCallbacks;
  private pressing = false;
  private pressStartX = 0;
  private pressStartY = 0;
  private lastDragY = 0;
  private didDragScroll = false;

  constructor(texture: THREE.Texture, callbacks: ViewportCallbacks) {
    super({
      src: texture,
      ariaLabel: 'Ladybird LibWeb browser viewport',
      style: {
        width: '100%',
        height: 540,
        objectFit: 'fill',
        borderRadius: 12,
        backgroundColor: '#0e131d',
      },
    });
    this.name = 'Ladybird Viewport';
    this.callbacks = callbacks;
  }

  private uvToCanvas(event: xb.HoverEvent | xb.SelectEvent | xb.SelectEndEvent): {x: number; y: number} | null {
    const uv = event.intersection?.uv;
    if (!uv) return null;
    const x = THREE.MathUtils.clamp(uv.x, 0, 1) * VIEWPORT_WIDTH;
    const y = (1 - THREE.MathUtils.clamp(uv.y, 0, 1)) * VIEWPORT_HEIGHT;
    return {x, y};
  }

  public onHoverEnter(event: xb.HoverEvent): void {
    const pos = this.uvToCanvas(event);
    if (pos) this.callbacks.onPointerMove(pos.x, pos.y);
    event.stopPropagation();
  }

  public onHovering(event: xb.HoverEvent): void {
    const pos = this.uvToCanvas(event);
    if (!pos) return;
    this.callbacks.onPointerMove(pos.x, pos.y);

    if (this.pressing) {
      const dy = pos.y - this.lastDragY;
      if (Math.abs(pos.y - this.pressStartY) > 14) {
        this.didDragScroll = true;
      }
      if (this.didDragScroll && Math.abs(dy) > 0.5) {
        this.callbacks.onDragScroll(-dy * 1.35);
      }
      this.lastDragY = pos.y;
    }
    event.stopPropagation();
  }

  public onHoverExit(event: xb.HoverEvent): void {
    this.pressing = false;
    this.didDragScroll = false;
    this.callbacks.onPointerLeave();
    event.stopPropagation();
  }

  public onObjectSelectStart(event: xb.SelectEvent): void {
    const pos = this.uvToCanvas(event);
    if (pos) {
      this.pressing = true;
      this.pressStartX = pos.x;
      this.pressStartY = pos.y;
      this.lastDragY = pos.y;
      this.didDragScroll = false;
      this.callbacks.onPointerMove(pos.x, pos.y);
    }
    event.stopPropagation();
  }

  public onObjectSelectEnd(event: xb.SelectEndEvent): void {
    const pos = this.uvToCanvas(event);
    const wasDragging = this.didDragScroll;
    this.pressing = false;
    this.didDragScroll = false;

    if (event.completed && !wasDragging) {
      const clickX = pos ? pos.x : this.pressStartX;
      const clickY = pos ? pos.y : this.pressStartY;
      this.callbacks.onClick(clickX, clickY);
    }
    event.stopPropagation();
  }
}
