import * as THREE from 'three';
import * as xb from 'xrblocks';

/**
 * Composite 3D procedural Ladybird mascot figurine (10+ sculpted parts)
 * floating beside the spatial browser window. Click/pinch to spin & toggle 3D DOM Layers.
 */
export class LadybirdMascot extends xb.Script {
  private readonly bodyGroup = new THREE.Group();
  private readonly ringMesh: THREE.Mesh;
  private readonly shellMat: THREE.MeshPhysicalMaterial;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private elapsed = 0;
  private spinBoost = 0;
  private hovered = false;
  private activeGlow = false;
  private readonly baseY: number;
  private readonly onActivate: () => void;

  constructor(basePosition: THREE.Vector3, onActivate: () => void) {
    super();
    this.name = 'Ladybird 3D Mascot';
    this.position.copy(basePosition);
    this.baseY = basePosition.y;
    this.onActivate = onActivate;

    // Materials with clear roughness/metalness contrast
    this.shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xd92638,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x161922,
      roughness: 0.42,
      metalness: 0.15,
    });
    const spotMat = new THREE.MeshStandardMaterial({
      color: 0x0f1218,
      roughness: 0.55,
      metalness: 0.05,
    });
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.9,
      emissive: new THREE.Color(0x3b0a14),
      emissiveIntensity: 0.35,
    });
    const antennaMat = new THREE.MeshStandardMaterial({
      color: 0x2a3142,
      roughness: 0.35,
      metalness: 0.5,
    });
    this.materials.push(this.shellMat, obsidianMat, spotMat, eyeMat, ringMat, antennaMat);

    // 1. Sculpted underside baseplate
    const underGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.014, 32);
    this.geometries.push(underGeo);
    const underMesh = new THREE.Mesh(underGeo, obsidianMat);
    underMesh.position.y = -0.004;
    this.bodyGroup.add(underMesh);

    // 2. Crimson elytra dome (upper hemisphere scaled into organic beetle carapace)
    const domeGeo = new THREE.SphereGeometry(0.056, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.54);
    this.geometries.push(domeGeo);
    const domeMesh = new THREE.Mesh(domeGeo, this.shellMat);
    domeMesh.scale.set(0.92, 0.85, 1.12);
    domeMesh.position.set(0, 0.002, 0.004);
    domeMesh.castShadow = true;
    this.bodyGroup.add(domeMesh);

    // 3. Center elytra wing seam ridge
    const seamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.048, -0.02),
      new THREE.Vector3(0, 0.049, 0.015),
      new THREE.Vector3(0, 0.032, 0.052),
      new THREE.Vector3(0, 0.005, 0.065),
    ]);
    const seamGeo = new THREE.TubeGeometry(seamCurve, 20, 0.0022, 8, false);
    this.geometries.push(seamGeo);
    const seamMesh = new THREE.Mesh(seamGeo, spotMat);
    this.bodyGroup.add(seamMesh);

    // 4. Matte black pronotum (thorax shield)
    const pronotumGeo = new THREE.SphereGeometry(0.038, 24, 18);
    this.geometries.push(pronotumGeo);
    const pronotum = new THREE.Mesh(pronotumGeo, obsidianMat);
    pronotum.scale.set(1.06, 0.68, 0.72);
    pronotum.position.set(0, 0.022, -0.044);
    this.bodyGroup.add(pronotum);

    // 5. Head sphere
    const headGeo = new THREE.SphereGeometry(0.022, 20, 16);
    this.geometries.push(headGeo);
    const head = new THREE.Mesh(headGeo, obsidianMat);
    head.position.set(0, 0.016, -0.07);
    this.bodyGroup.add(head);

    // 6. Glossy eyes (2 parts)
    const eyeGeo = new THREE.SphereGeometry(0.006, 14, 12);
    this.geometries.push(eyeGeo);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.012, 0.022, -0.086);
      this.bodyGroup.add(eye);
    }

    // 7. Curved TubeGeometry antennae (2 parts)
    for (const side of [-1, 1]) {
      const antCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.009, 0.024, -0.082),
        new THREE.Vector3(side * 0.022, 0.04, -0.098),
        new THREE.Vector3(side * 0.032, 0.036, -0.106),
      ]);
      const antGeo = new THREE.TubeGeometry(antCurve, 12, 0.002, 8, false);
      this.geometries.push(antGeo);
      const ant = new THREE.Mesh(antGeo, antennaMat);
      this.bodyGroup.add(ant);
    }

    // 8. Raised characteristic wing spots (6 symmetrical spots)
    const spotGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.005, 18);
    this.geometries.push(spotGeo);
    const spotCoords: Array<[number, number, number, number, number]> = [
      [-0.024, 0.042, -0.004, 0.25, 0.45],
      [0.024, 0.042, -0.004, 0.25, -0.45],
      [-0.033, 0.031, 0.028, 0.45, 0.65],
      [0.033, 0.031, 0.028, 0.45, -0.65],
      [-0.017, 0.026, 0.048, 0.85, 0.35],
      [0.017, 0.026, 0.048, 0.85, -0.35],
    ];
    for (const [sx, sy, sz, rx, rz] of spotCoords) {
      const spot = new THREE.Mesh(spotGeo, spotMat);
      spot.position.set(sx, sy, sz);
      spot.rotation.set(rx, 0, rz);
      this.bodyGroup.add(spot);
    }

    // Tilt mascot playfully toward the viewer
    this.bodyGroup.rotation.set(0.32, Math.PI * 0.82, 0);
    this.add(this.bodyGroup);

    // 9. Brushed metallic orbital hover pedestal ring
    const ringGeo = new THREE.TorusGeometry(0.076, 0.0055, 16, 48);
    this.geometries.push(ringGeo);
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.rotation.x = Math.PI / 2;
    this.ringMesh.position.y = -0.024;
    this.add(this.ringMesh);
  }

  public setActiveGlow(active: boolean): void {
    this.activeGlow = active;
    const mat = this.ringMesh.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(active ? 0x38bdf8 : 0x5c1020);
    mat.emissiveIntensity = active ? 0.9 : 0.35;
  }

  public onHoverEnter(event: xb.HoverEvent): void {
    this.hovered = true;
    event.stopPropagation();
  }

  public onHoverExit(event: xb.HoverEvent): void {
    this.hovered = false;
    event.stopPropagation();
  }

  public onObjectSelectStart(event: xb.SelectEvent): void {
    this.spinBoost = 10.0;
    this.onActivate();
    event.stopPropagation();
  }

  public update(): void {
    const dt = Math.min(0.05, xb.getDeltaTime());
    this.elapsed += dt;

    this.position.y = this.baseY + Math.sin(this.elapsed * 2.1) * 0.014;
    this.bodyGroup.rotation.y += (0.45 + this.spinBoost) * dt;
    this.spinBoost = THREE.MathUtils.damp(this.spinBoost, 0, 4.5, dt);

    const targetScale = this.hovered ? 1.12 : 1.0;
    const nextScale = THREE.MathUtils.damp(this.scale.x, targetScale, 8, dt);
    this.scale.setScalar(nextScale);

    this.ringMesh.rotation.z = this.elapsed * (this.activeGlow ? 1.8 : 0.6);
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
