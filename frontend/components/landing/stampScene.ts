import * as THREE from "three";

/**
 * The B-DNA stage for the stamping simulation.
 *
 * React owns the clock and the pipeline state; this class only draws a frame.
 * Everything it needs about the construct is handed to it once, in `Construct`.
 */

export interface SceneCodon {
  /** Codon index inside the construct. */
  index: number;
  wt: string;
  st: string;
  /** Bit order position, or -1 when this codon carries nothing. */
  bitIndex: number;
  bit: 0 | 1;
  aminoAcid: string;
}

export interface Construct {
  /** The window of codons actually drawn. */
  codons: SceneCodon[];
}

export interface Frame {
  /** Codon the camera tracks, in window coordinates; fractional is fine. */
  focus: number;
  /** Carriers revealed by the keyed permutation, in bit order (stage: key). */
  revealed: number;
  /** Bits written so far, in bit order (stage: embed). */
  written: number;
  /** Read-back sweep head, in bit order (stage: verify). */
  scanned: number;
  /** Codon indices damaged by the attack. */
  damaged: ReadonlySet<number>;
  /** 0 = wildtype palette, 1 = carriers lit. */
  lit: number;
  /** Camera pull-back for the overview shots. */
  wide: number;
}

const RISE = 0.36;
const RADIUS = 1.32;
const TWIST = (34.3 * Math.PI) / 180;
const GROOVE = 2.35;

const COL = {
  A: new THREE.Color("#0b8c76"),
  C: new THREE.Color("#6f90ea"),
  G: new THREE.Color("#2f5bd6"),
  T: new THREE.Color("#45bda9"),
};
const GREY = new THREE.Color("#cdcdd3");
const BACKBONE_A = new THREE.Color("#2a2a2e");
const BACKBONE_B = new THREE.Color("#9a9aa2");
const CORAL = new THREE.Color("#f97316");
const CORAL_HOT = new THREE.Color("#fb8c3c");
const DANGER = new THREE.Color("#dc2626");
const SCAN = new THREE.Color("#0ea5e9");

const baseColor = (b: string) => COL[b as keyof typeof COL] ?? GREY;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class StampScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly group = new THREE.Group();
  private readonly container: HTMLElement;

  private readonly codons: SceneCodon[];
  private readonly bpCount: number;
  /** Per base pair: window position of its codon. */
  private readonly bpCodon: Int32Array;

  private readonly rods: THREE.InstancedMesh;
  private readonly knobs: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly pulses: THREE.InstancedMesh;

  /** Per codon: time the bit landed, for the flip + flash animation. */
  private readonly writtenAt: Float32Array;
  private readonly revealedAt: Float32Array;
  private readonly flip: Float32Array;

  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly p1 = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();

  private camX = 0;
  private camDist = 24;
  private spin = 0;
  private clockT = 0;
  private disposed = false;

  constructor(container: HTMLElement, construct: Construct) {
    this.container = container;
    this.codons = construct.codons;
    const n = this.codons.length;
    this.bpCount = n * 3;
    this.bpCodon = new Int32Array(this.bpCount);
    for (let i = 0; i < this.bpCount; i++) this.bpCodon[i] = Math.floor(i / 3);
    this.writtenAt = new Float32Array(n).fill(-1);
    this.revealedAt = new Float32Array(n).fill(-1);
    this.flip = new Float32Array(n);

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 460;

    this.camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 400);
    this.camera.position.set(0, 0.2, 24);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.replaceChildren(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(0xfafafa, 20, 58);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(5, 9, 11);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xf2f2f4, 0.8);
    fill.position.set(-8, -5, 5);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffe8d2, 0.7);
    rim.position.set(0, 4, -10);
    this.scene.add(rim);
    this.scene.add(this.group);

    // --- base-pair rods: two half rungs per base pair ---
    const rodGeo = new THREE.CylinderGeometry(0.072, 0.072, 1, 12);
    rodGeo.translate(0, 0.5, 0); // grow from the backbone outward
    this.rods = new THREE.InstancedMesh(
      rodGeo,
      new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.08, vertexColors: false }),
      this.bpCount * 2,
    );
    this.rods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.rods);

    // --- backbone knobs ---
    this.knobs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.115, 14, 12),
      new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.14 }),
      this.bpCount * 2,
    );
    this.knobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.knobs);

    // --- carrier beacons, one per codon ---
    this.rings = new THREE.InstancedMesh(
      new THREE.TorusGeometry(1.78, 0.022, 8, 48),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 }),
      n,
    );
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.rings);

    // --- bit pulses dropping into a carrier ---
    this.pulses = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 }),
      24,
    );
    this.pulses.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.pulses);

    this.buildBackbone();
    this.layout();
  }

  /** World position of one strand at base-pair i. */
  private strand(i: number, second: boolean, out: THREE.Vector3): THREE.Vector3 {
    const theta = i * TWIST + (second ? GROOVE : 0);
    return out.set((i - (this.bpCount - 1) / 2) * RISE, Math.cos(theta) * RADIUS, Math.sin(theta) * RADIUS);
  }

  private buildBackbone() {
    for (const second of [false, true]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < this.bpCount; i++) pts.push(this.strand(i, second, new THREE.Vector3()));
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), this.bpCount * 2, 0.055, 9, false),
        new THREE.MeshStandardMaterial({
          color: second ? BACKBONE_B : BACKBONE_A,
          roughness: 0.32,
          metalness: 0.16,
        }),
      );
      this.group.add(tube);
    }
  }

  /** Static transforms: rods, knobs and ring placement never move. */
  private layout() {
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    for (let i = 0; i < this.bpCount; i++) {
      this.strand(i, false, this.p1);
      this.strand(i, true, this.p2);
      dir.subVectors(this.p2, this.p1);
      const span = dir.length();
      dir.normalize();

      quat.setFromUnitVectors(up, dir);
      this.dummy.position.copy(this.p1);
      this.dummy.quaternion.copy(quat);
      this.dummy.scale.set(1, span * 0.46, 1);
      this.dummy.updateMatrix();
      this.rods.setMatrixAt(i * 2, this.dummy.matrix);

      quat.setFromUnitVectors(up, dir.clone().negate());
      this.dummy.position.copy(this.p2);
      this.dummy.quaternion.copy(quat);
      this.dummy.scale.set(1, span * 0.46, 1);
      this.dummy.updateMatrix();
      this.rods.setMatrixAt(i * 2 + 1, this.dummy.matrix);

      this.dummy.scale.set(1, 1, 1);
      this.dummy.quaternion.identity();
      this.dummy.position.copy(this.p1);
      this.dummy.updateMatrix();
      this.knobs.setMatrixAt(i * 2, this.dummy.matrix);
      this.dummy.position.copy(this.p2);
      this.dummy.updateMatrix();
      this.knobs.setMatrixAt(i * 2 + 1, this.dummy.matrix);
    }
    this.rods.instanceMatrix.needsUpdate = true;
    this.knobs.instanceMatrix.needsUpdate = true;
  }

  /** Center x of a codon in the window. */
  private codonX(windowIndex: number) {
    return (windowIndex * 3 + 1 - (this.bpCount - 1) / 2) * RISE;
  }

  render(frame: Frame, dt: number) {
    if (this.disposed) return;
    this.clockT += dt;
    const t = this.clockT;
    const n = this.codons.length;

    // Track reveal/write events so each codon can animate on its own clock.
    for (let c = 0; c < n; c++) {
      const codon = this.codons[c];
      if (codon.bitIndex < 0) continue;
      if (this.revealedAt[c] < 0 && codon.bitIndex < frame.revealed) this.revealedAt[c] = t;
      if (this.writtenAt[c] < 0 && codon.bitIndex < frame.written) this.writtenAt[c] = t;
      if (codon.bitIndex >= frame.revealed) this.revealedAt[c] = -1;
      if (codon.bitIndex >= frame.written) this.writtenAt[c] = -1;
      const target = this.writtenAt[c] >= 0 ? clamp01((t - this.writtenAt[c]) / 0.55) : 0;
      this.flip[c] = target;
    }

    // --- camera ---
    const focusX = this.codonX(Math.max(0, Math.min(n - 1, frame.focus)));
    this.camX = lerp(this.camX, focusX, 1 - Math.pow(0.22, dt));
    const wantDist = lerp(11.5, 27, frame.wide);
    this.camDist = lerp(this.camDist, wantDist, 1 - Math.pow(0.28, dt));
    this.spin += dt * 0.045;
    this.camera.position.set(
      this.camX + Math.sin(this.spin) * 1.6,
      0.25 + Math.cos(this.spin * 0.7) * 0.6,
      this.camDist,
    );
    this.camera.lookAt(this.camX, 0, 0);

    // --- per base-pair colour ---
    for (let i = 0; i < this.bpCount; i++) {
      const c = this.bpCodon[i];
      const codon = this.codons[c];
      const slot = i % 3;
      const flip = this.flip[c];
      const shown = flip > 0.5 ? codon.st[slot] : codon.wt[slot];
      const changing = codon.wt[slot] !== codon.st[slot];

      this.tint.copy(baseColor(shown));
      const carrier = codon.bitIndex >= 0;
      const revealed = this.revealedAt[c] >= 0;
      const written = this.writtenAt[c] >= 0;
      const damaged = frame.damaged.has(codon.index);
      const scanning = carrier && codon.bitIndex < frame.scanned && codon.bitIndex > frame.scanned - 18;

      if (!carrier || !frame.lit) {
        this.tint.lerp(GREY, carrier ? 0 : 0.55 * frame.lit);
      }
      // A brief coral sweep as the key reveals a site, then a lasting tint only
      // where the wobble base really changed.
      if (revealed) {
        const sweep = Math.max(0, 1 - (t - this.revealedAt[c]) / 1.8);
        if (sweep > 0) this.tint.lerp(CORAL, 0.45 * sweep);
      }
      if (written && changing) {
        const age = t - this.writtenAt[c];
        this.tint.lerp(CORAL_HOT, 0.3 + Math.max(0, 1.0 - age) * 0.6);
      }
      if (scanning) this.tint.lerp(SCAN, 0.6);
      if (damaged) this.tint.lerp(DANGER, 0.75);

      const settle = written && changing ? 1 + Math.max(0, 0.9 - (t - this.writtenAt[c])) * 1.1 : 1;
      this.rods.setColorAt(i * 2, this.tint);
      this.rods.setColorAt(i * 2 + 1, this.tint);
      this.knobs.setColorAt(i * 2, damaged ? this.tint : this.tint.clone().lerp(BACKBONE_A, 0.55));
      this.knobs.setColorAt(i * 2 + 1, damaged ? this.tint : this.tint.clone().lerp(BACKBONE_B, 0.55));

      if (settle !== 1) {
        this.strand(i, false, this.p1);
        this.strand(i, true, this.p2);
        const dir = this.p2.clone().sub(this.p1);
        const span = dir.length();
        dir.normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        this.dummy.position.copy(this.p1);
        this.dummy.quaternion.copy(quat);
        this.dummy.scale.set(settle, span * 0.46, settle);
        this.dummy.updateMatrix();
        this.rods.setMatrixAt(i * 2, this.dummy.matrix);
        this.rods.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.rods.instanceColor) this.rods.instanceColor.needsUpdate = true;
    if (this.knobs.instanceColor) this.knobs.instanceColor.needsUpdate = true;

    // --- carrier beacons: a ring only while a site is being revealed, written or damaged ---
    for (let c = 0; c < n; c++) {
      const codon = this.codons[c];
      const damaged = frame.damaged.has(codon.index);
      const age = this.writtenAt[c] >= 0
        ? t - this.writtenAt[c]
        : this.revealedAt[c] >= 0
          ? t - this.revealedAt[c]
          : Infinity;
      const recent = clamp01(1 - age / 1.8);
      const strength = damaged ? 1 : codon.bitIndex >= 0 ? recent : 0;

      this.dummy.position.set(this.codonX(c), 0, 0);
      this.dummy.rotation.set(0, Math.PI / 2, t * 0.5 + c);
      this.dummy.scale.setScalar(strength > 0.01 ? lerp(1.18, 0.9, strength) * (damaged ? 0.92 : 1) : 0.0001);
      this.dummy.updateMatrix();
      this.rings.setMatrixAt(c, this.dummy.matrix);
      this.tint.copy(damaged ? DANGER : CORAL_HOT).lerp(new THREE.Color("#fafafa"), damaged ? 0 : 1 - strength);
      this.rings.setColorAt(c, this.tint);
    }
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;

    // --- bit pulses: the most recent writes falling into place ---
    let slot = 0;
    for (let c = 0; c < n && slot < 24; c++) {
      if (this.writtenAt[c] < 0) continue;
      const age = t - this.writtenAt[c];
      if (age > 0.8) continue;
      const k = clamp01(age / 0.8);
      const drop = (1 - k) * (1 - k);
      this.dummy.position.set(this.codonX(c), 4.2 * drop, 0);
      this.dummy.scale.setScalar(0.3 + (1 - k) * 1.1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.pulses.setMatrixAt(slot, this.dummy.matrix);
      this.pulses.setColorAt(slot, this.codons[c].bit ? CORAL : CORAL_HOT);
      slot++;
    }
    for (let i = slot; i < 24; i++) {
      this.dummy.position.set(0, 0, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.pulses.setMatrixAt(i, this.dummy.matrix);
    }
    this.pulses.instanceMatrix.needsUpdate = true;
    if (this.pulses.instanceColor) this.pulses.instanceColor.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);
  }

  /** Screen position of a codon, for anchoring HTML labels. */
  project(windowIndex: number): { x: number; y: number } {
    const v = new THREE.Vector3(this.codonX(windowIndex), 0.9, 0).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.container.clientWidth,
      y: (-v.y * 0.5 + 0.5) * this.container.clientHeight,
    };
  }

  resize() {
    const w = this.container.clientWidth || 900;
    const h = this.container.clientHeight || 460;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.disposed = true;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    });
    this.renderer.dispose();
  }
}
