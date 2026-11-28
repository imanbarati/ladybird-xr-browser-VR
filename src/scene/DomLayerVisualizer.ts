import * as THREE from 'three';

import {VIEWPORT_HEIGHT, VIEWPORT_WIDTH} from '../engine/LibGfx.ts';
import type {LayoutBox} from '../types.ts';

const LAYER_COLORS = [
  0x38bdf8, // sky
  0xa78bfa, // violet
  0x34d399, // emerald
  0xfbbf24, // amber
  0xfb7185, // rose
  0x60a5fa, // blue
];

/**
 * XR-native 3D DOM Layer Extrusion Visualizer.
 * Projects the live LibWeb LayoutBox tree as translucent depth-separated glass
 * bounding volumes in front of the spatial browser viewport.
 */
export class DomLayerVisualizer extends THREE.Group {
  private readonly unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private readonly unitEdgesGeo = new THREE.EdgesGeometry(this.unitPlaneGeo);
  private readonly dynamicMaterials: THREE.Material[] = [];
  private active = false;
  private depthProgress = 0;

  constructor() {
    super();
    this.name = '3D DOM Layer Extrusion';
    this.visible = false;
    this.xb = {pointerEvents: 'none'};
  }

  public setEnabled(enabled: boolean): void {
    this.active = enabled;
    if (enabled) this.visible = true;
  }

  public rebuild(
    layoutRoot: LayoutBox | null,
    scrollY: number,
    viewportWorldWidth: number,
    viewportWorldHeight: number,
    selectedNodeId: number | null,
  ): void {
    this.clearLayers();
    if (!layoutRoot) return;

    const maxLayers = 42;
    let count = 0;

    const traverse = (box: LayoutBox) => {
      if (count >= maxLayers) return;

      const screenTop = box.y - scrollY;
      const screenBottom = screenTop + box.height;
      const clippedTop = Math.max(0, screenTop);
      const clippedBottom = Math.min(VIEWPORT_HEIGHT, screenBottom);
      const visibleH = clippedBottom - clippedTop;

      if (box.node.type === 'element' && box.depth >= 2 && visibleH > 16 && box.width > 40) {
        const w = (box.width / VIEWPORT_WIDTH) * viewportWorldWidth;
        const h = (visibleH / VIEWPORT_HEIGHT) * viewportWorldHeight;
        const cx = ((box.x + box.width * 0.5) / VIEWPORT_WIDTH - 0.5) * viewportWorldWidth;
        const cy = (0.5 - (clippedTop + visibleH * 0.5) / VIEWPORT_HEIGHT) * viewportWorldHeight;
        const baseZ = Math.min(8, box.depth - 1) * 0.018;

        const isSelected = selectedNodeId === box.node.id;
        const color = isSelected ? 0xff3b5c : LAYER_COLORS[box.depth % LAYER_COLORS.length];

        const fillMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: isSelected ? 0.24 : 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const edgeMat = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: isSelected ? 0.95 : 0.65,
        });
        this.dynamicMaterials.push(fillMat, edgeMat);

        const group = new THREE.Group();
        group.position.set(cx, cy, baseZ);
        group.scale.set(w, h, 1);
        group.userData.targetZ = baseZ;
        group.xb = {pointerEvents: 'none'};

        const plane = new THREE.Mesh(this.unitPlaneGeo, fillMat);
        plane.xb = {pointerEvents: 'none'};
        const edges = new THREE.LineSegments(this.unitEdgesGeo, edgeMat);
        edges.xb = {pointerEvents: 'none'};
        group.add(plane, edges);

        this.add(group);
        count++;
      }

      for (const child of box.children) {
        traverse(child);
      }
    };

    traverse(layoutRoot);
    this.applyDepthScale();
  }

  public update(dt: number): void {
    const target = this.active ? 1 : 0;
    if (Math.abs(this.depthProgress - target) < 0.002) {
      this.depthProgress = target;
      if (!this.active) this.visible = false;
      return;
    }
    this.depthProgress = THREE.MathUtils.damp(this.depthProgress, target, 8, dt);
    this.applyDepthScale();
  }

  private applyDepthScale(): void {
    for (const child of this.children) {
      const tz = (child.userData.targetZ as number | undefined) ?? 0.02;
      child.position.z = tz * this.depthProgress;
    }
  }

  private clearLayers(): void {
    while (this.children.length > 0) {
      this.remove(this.children[0]);
    }
    for (const mat of this.dynamicMaterials) {
      mat.dispose();
    }
    this.dynamicMaterials.length = 0;
  }

  public dispose(): void {
    this.clearLayers();
    this.unitPlaneGeo.dispose();
    this.unitEdgesGeo.dispose();
  }
}
