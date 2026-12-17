import * as THREE from "three";
import { BASE_CHARS, type Step } from "@/lib/naturalDna";

/** Everything the scene needs, all computed by lib/naturalDna from the user's real file. */
export interface SimData {
  bases: Uint8Array;
  steps: Step[];
  orig: Uint8Array; // first 128 bytes of the file
  white: Uint8Array; // the same 128 bytes after keyed whitening
  expDi: Float64Array; // model's dinucleotide frequencies
  natDi: Float64Array; // observed in the encoded sequence
  naiveDi: Float64Array; // observed with the naive 2-bit mapping
}

export const STAGE_DUR = [7, 7, 8, 24, 9, 10, 10] as const;
export const STAGE_START = STAGE_DUR.map((_, i) => STAGE_DUR.slice(0, i).reduce((a, b) => a + b, 0));
export const TOTAL = STAGE_DUR.reduce((a, b) => a + b, 0);

export const BASE_HEX = ["#0f8f7d", "#7a9cf0", "#2f5bd6", "#5bbfb0"]; // A C G T: teal = A/T, blue = G/C
const BASE_COL = BASE_HEX.map((h) => new THREE.Color(h));
const ACCENT = new THREE.Color("#f97316");
const NAIVE_TINT = new THREE.Color("#d2ab7a");
const INK_LO = new THREE.Color("#d9d5d0");
const INK_HI = new THREE.Color("#2b2723");

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const expoOut = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- layout (world units) ----
const A_X = 0; // byte skyline
const B_X = 30; // dinucleotide grids
const NAIVE_X = 43;
const HX = 80; // helix origin
const RISE = 0.42;
const RAD = 1.5;
const TWIST = (2 * Math.PI) / 10.5;
const PAIR_OFF = 2.4; // second strand offset, leaves a minor groove
const MAX_SHOW = 240; // bases drawn in 3D
const NB = 128;
const BAR_H = 4.2;
const DI_K = 25.6; // uniform dinucleotide (1/16) -> height 1.6

export interface Frame {
  stage: number;
  u: number;
  lt: number;
  shown: number; // bases visible on the helix
  paired: number;
  step: Step | null;
  stepFrac: number;
}

interface Pose { p: THREE.Vector3; l: THREE.Vector3 }
const pose = (px: number, py: number, pz: number, lx: number, ly: number, lz: number): Pose => ({
  p: new THREE.Vector3(px, py, pz),
  l: new THREE.Vector3(lx, ly, lz),
});

export class DnaScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.1, 600);
  private data: SimData | null = null;
  private D = 0; // displayed bases
  private labelRoot: HTMLElement;
  private labelPool = new Map<string, HTMLDivElement>();
  private reduced: boolean;

  private bars!: THREE.InstancedMesh;
  private di!: THREE.InstancedMesh;
  private diNaive!: THREE.InstancedMesh;
  private ghost: THREE.LineSegments[] = [];
  private ghostNaive: THREE.LineSegments[] = [];
  private uniformPlane!: THREE.Mesh;

  private s1!: THREE.InstancedMesh;
  private s2!: THREE.InstancedMesh;
  private bb1!: THREE.InstancedMesh;
  private bb2!: THREE.InstancedMesh;
  private r1!: THREE.InstancedMesh;
  private r2!: THREE.InstancedMesh;
  private flyer!: THREE.Mesh;
  private scanner!: THREE.Mesh;
  private wheel!: THREE.Mesh;
  private wheelCtx!: CanvasRenderingContext2D;
  private wheelTex!: THREE.CanvasTexture;
  private lastWheelKey = "";

  private dummy = new THREE.Object3D();
  private col = new THREE.Color();
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(canvas: HTMLCanvasElement, labelRoot: HTMLElement) {
    this.labelRoot = labelRoot;
    this.reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0xf6f4f1);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.background = new THREE.Color(0xf6f4f1);
    this.scene.fog = new THREE.Fog(0xf6f4f1, 40, 150);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2ca, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-8, 14, 12);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0xfff1e6, 0.9);
    rim.position.set(10, 4, -10);
    this.scene.add(rim);

    this.buildBars();
    this.buildGrids();
    this.buildHelix();
    this.buildWheel();
    this.buildPads();
  }

  // ---------- construction ----------

  private mat(extra: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.02, ...extra });
  }

  private pad(x: number, w: number, d: number) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, "rgba(60,48,36,0.16)");
    gr.addColorStop(1, "rgba(60,48,36,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, -0.02, 0);
    this.scene.add(m);
  }

  private buildPads() {
    this.pad(A_X, 24, 16);
    this.pad(B_X, 18, 14);
    this.pad(NAIVE_X, 14, 14);
  }

  private buildBars() {
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 1, 0.82), this.mat(), NB);
    this.bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NB * 3), 3);
    this.bars.frustumCulled = false;
    this.scene.add(this.bars);
  }

  private gridPos(i: number, ox: number): [number, number] {
    const a = i >> 2;
    const b = i & 3;
    return [ox + (b - 1.5) * 2.3, (a - 1.5) * 2.3];
  }

  private buildGrids() {
    const mk = () => {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1, 1.7), this.mat({ roughness: 0.5 }), 16);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3);
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    this.di = mk();
    this.diNaive = mk();
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const lm = () => new THREE.LineBasicMaterial({ color: 0x1c1917, transparent: true, opacity: 0 });
    for (let i = 0; i < 16; i++) {
      const a = new THREE.LineSegments(edges, lm());
      const b = new THREE.LineSegments(edges, lm());
      this.scene.add(a, b);
      this.ghost.push(a);
      this.ghostNaive.push(b);
    }
    // the level that a uniform (random) sequence would reach: 1/16 per dinucleotide
    this.uniformPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 10.4),
      new THREE.MeshBasicMaterial({ color: 0x1c1917, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.uniformPlane.rotation.x = -Math.PI / 2;
    this.uniformPlane.position.set(B_X, 1.6, 0);
    this.scene.add(this.uniformPlane);
  }

  private buildHelix() {
    const n = MAX_SHOW;
    const sph = new THREE.SphereGeometry(0.36, 18, 14);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
    const inst = (g: THREE.BufferGeometry, count: number, mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(g, mat, count);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      m.frustumCulled = false;
      m.count = count;
      this.scene.add(m);
      return m;
    };
    this.s1 = inst(sph, n, this.mat({ roughness: 0.4 }));
    this.s2 = inst(sph, n, this.mat({ roughness: 0.4 }));
    this.bb1 = inst(cyl, n, this.mat({ color: 0xffffff, roughness: 0.7 }));
    this.bb2 = inst(cyl, n, this.mat({ color: 0xffffff, roughness: 0.7 }));
    this.r1 = inst(cyl, n, this.mat({ roughness: 0.6 }));
    this.r2 = inst(cyl, n, this.mat({ roughness: 0.6 }));
    const fm = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), this.mat({ roughness: 0.3, emissive: 0x000000 }));
    fm.visible = false;
    this.flyer = fm;
    this.scene.add(fm);

    const tor = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.05, 10, 64),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9 }),
    );
    tor.rotation.y = Math.PI / 2; // ring axis along x
    tor.visible = false;
    this.scanner = tor;
    this.scene.add(tor);
  }

  private buildWheel() {
    const S = 720;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    this.wheelCtx = c.getContext("2d")!;
    this.wheelTex = new THREE.CanvasTexture(c);
    this.wheelTex.colorSpace = THREE.SRGBColorSpace;
    this.wheelTex.anisotropy = 4;
    this.wheel = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 5.4),
      new THREE.MeshBasicMaterial({ map: this.wheelTex, transparent: true, depthTest: false, depthWrite: false, fog: false }),
    );
    this.wheel.renderOrder = 10;
    this.wheel.visible = false;
    this.scene.add(this.wheel);
  }

  // ---------- data ----------

  setData(d: SimData) {
    this.data = d;
    this.D = Math.min(MAX_SHOW, d.bases.length);
    const D = this.D;
    this.s1.count = this.s2.count = this.r1.count = this.r2.count = D;
    this.bb1.count = this.bb2.count = Math.max(0, D - 1);
    const grey = new THREE.Color("#b9b2a9");
    for (let i = 0; i < D; i++) {
      const b = d.bases[i];
      this.s1.setColorAt(i, BASE_COL[b]);
      this.s2.setColorAt(i, BASE_COL[3 - b]);
      this.r1.setColorAt(i, BASE_COL[b]);
      this.r2.setColorAt(i, BASE_COL[3 - b]);
      if (i < D - 1) {
        this.bb1.setColorAt(i, grey);
        this.bb2.setColorAt(i, grey);
      }
    }
    for (const m of [this.s1, this.s2, this.r1, this.r2, this.bb1, this.bb2]) m.instanceColor!.needsUpdate = true;
    this.lastWheelKey = "";
  }

  private node(strand: 0 | 1, i: number, out: THREE.Vector3) {
    const a = i * TWIST + (strand ? PAIR_OFF : 0);
    return out.set(HX + i * RISE, RAD * Math.cos(a), RAD * Math.sin(a));
  }

  private place(m: THREE.InstancedMesh, i: number, a: THREE.Vector3, b: THREE.Vector3, radius: number, s: number) {
    const d = this.dummy;
    if (s <= 0.001) {
      d.position.copy(a);
      d.scale.setScalar(0.0001);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      return;
    }
    this.v2.subVectors(b, a);
    const len = this.v2.length();
    d.position.copy(a).addScaledVector(this.v2, 0.5 * s);
    this.q.setFromUnitVectors(this.up, this.v2.normalize());
    d.quaternion.copy(this.q);
    d.scale.set(radius, len * s, radius);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    d.quaternion.identity();
  }

  // ---------- per-frame ----------

  private hex = (c: THREE.Color, v: number, flash: number) => {
    c.copy(INK_LO).lerp(INK_HI, v / 255).lerp(ACCENT, flash);
    return c;
  };

  private updateBars(stage: number, u: number, lt: number) {
    const d = this.data!;
    const dm = this.dummy;
    for (let i = 0; i < NB; i++) {
      const o = d.orig[i] ?? 0;
      const w = d.white[i] ?? 0;
      let val = o;
      let flash = 0;
      let rise = 1;
      if (stage === 0) rise = expoOut(clamp((lt - i * 0.012) / 1.3));
      else if (stage === 1) {
        const p = inOut(clamp(u * 1.7 - (i / (NB - 1)) * 0.7));
        val = lerp(o, w, p);
        flash = Math.sin(Math.PI * p) * 0.9;
      } else if (stage >= 2 && stage < 6) val = w;
      else if (stage === 6) {
        const u2 = clamp((u - 0.5) / 0.5);
        const p = 1 - inOut(clamp(u2 * 1.7 - (i / (NB - 1)) * 0.7));
        val = lerp(o, w, p);
        flash = u2 > 0 ? Math.sin(Math.PI * p) * 0.9 : 0;
      }
      const h = Math.max(0.02, (0.12 + (val / 255) * BAR_H) * rise);
      dm.position.set(A_X + ((i % 16) - 7.5) * 0.98, h / 2, (Math.floor(i / 16) - 3.5) * 0.98);
      dm.scale.set(1, h, 1);
      dm.updateMatrix();
      this.bars.setMatrixAt(i, dm.matrix);
      this.bars.setColorAt(i, this.hex(this.col, val, flash));
    }
    this.bars.instanceMatrix.needsUpdate = true;
    this.bars.instanceColor!.needsUpdate = true;
  }

  private diColor(i: number, glow: number, c: THREE.Color) {
    const a = i >> 2;
    const b = i & 3;
    const gc = (a === 1 || a === 2 ? 1 : 0) + (b === 1 || b === 2 ? 1 : 0);
    c.set(gc === 0 ? "#5bbfb0" : gc === 1 ? "#8aa8c8" : "#2f5bd6").lerp(ACCENT, glow);
  }

  private updateGrids(stage: number, u: number, lt: number) {
    const d = this.data!;
    const dm = this.dummy;
    // natural grid: model fingerprint (stage 2) -> observed (stage 5)
    const rise2 = stage < 2 ? 0 : stage === 2 ? 1 : 1;
    const cgGlow = stage === 2 ? sstep(0.42, 0.55, u) * (1 - sstep(0.9, 1, u)) : stage === 5 ? sstep(0.1, 0.2, u) * 0.6 : 0;
    for (let i = 0; i < 16; i++) {
      const rise = stage < 2 ? 0 : stage === 2 ? expoOut(clamp((lt - 0.4 - i * 0.07) / 1.6)) : 1;
      const mix = stage === 5 ? sstep(0.05, 0.5, u - i * 0.01) : stage > 5 ? 1 : 0;
      const val = lerp(d.expDi[i], d.natDi[i], mix) * DI_K * rise * rise2;
      const h = Math.max(0.03, val);
      const [x, z] = this.gridPos(i, B_X);
      dm.position.set(x, h / 2, z);
      dm.scale.set(1, h, 1);
      dm.updateMatrix();
      this.di.setMatrixAt(i, dm.matrix);
      this.diColor(i, i === 6 ? cgGlow : 0, this.col);
      this.di.setColorAt(i, this.col);
      // ghost outline of the model's expectation
      const gh = this.ghost[i];
      const gh_h = Math.max(0.03, d.expDi[i] * DI_K);
      gh.position.set(x, gh_h / 2, z);
      gh.scale.set(1.78, gh_h, 1.78);
      (gh.material as THREE.LineBasicMaterial).opacity = stage === 5 ? 0.55 * sstep(0, 0.12, u) : stage > 5 ? 0.3 : 0;
      // naive grid
      const nrise = stage === 5 ? expoOut(clamp((u - 0.5 - i * 0.012) / 0.2)) : stage > 5 ? 1 : 0;
      const nh = Math.max(0.03, d.naiveDi[i] * DI_K * nrise);
      const [nx, nz] = this.gridPos(i, NAIVE_X);
      dm.position.set(nx, nh / 2, nz);
      dm.scale.set(1, nh, 1);
      dm.updateMatrix();
      this.diNaive.setMatrixAt(i, dm.matrix);
      this.col.copy(NAIVE_TINT);
      this.diNaive.setColorAt(i, this.col);
      const gn = this.ghostNaive[i];
      gn.position.set(nx, gh_h / 2, nz);
      gn.scale.set(1.78, gh_h, 1.78);
      (gn.material as THREE.LineBasicMaterial).opacity = stage === 5 ? 0.5 * sstep(0.5, 0.62, u) : stage > 5 ? 0.3 : 0;
    }
    this.di.instanceMatrix.needsUpdate = true;
    this.di.instanceColor!.needsUpdate = true;
    this.diNaive.instanceMatrix.needsUpdate = true;
    this.diNaive.instanceColor!.needsUpdate = true;
    (this.uniformPlane.material as THREE.MeshBasicMaterial).opacity = stage === 2 ? 0.08 * sstep(0.15, 0.3, u) : 0;
  }

  private updateHelix(r1: number, r2: number, glowIdx: number, glow: number) {
    const d = this.data!;
    const D = this.D;
    const a = this.v;
    const b = new THREE.Vector3();
    const dm = this.dummy;
    for (let i = 0; i < D; i++) {
      const s1 = expoOut(clamp(r1 - i));
      const s2 = expoOut(clamp(r2 - i));
      this.node(0, i, a);
      dm.position.copy(a);
      dm.scale.setScalar(Math.max(0.0001, s1));
      dm.updateMatrix();
      this.s1.setMatrixAt(i, dm.matrix);
      if (i === glowIdx) this.s1.setColorAt(i, this.col.copy(BASE_COL[d.bases[i]]).lerp(ACCENT, glow));
      else this.s1.setColorAt(i, BASE_COL[d.bases[i]]);
      this.node(1, i, b);
      dm.position.copy(b);
      dm.scale.setScalar(Math.max(0.0001, s2));
      dm.updateMatrix();
      this.s2.setMatrixAt(i, dm.matrix);
      // rung halves meet in the axis
      const mid = this.v2.set(HX + i * RISE, 0, 0);
      const m1 = mid.clone();
      this.place(this.r1, i, a.clone(), m1, 0.09, Math.min(s1, s2));
      this.place(this.r2, i, b.clone(), m1, 0.09, Math.min(s1, s2));
      if (i < D - 1) {
        const a2 = this.node(0, i + 1, new THREE.Vector3());
        const b2 = this.node(1, i + 1, new THREE.Vector3());
        this.node(0, i, a);
        this.node(1, i, b);
        this.place(this.bb1, i, a, a2, 0.07, expoOut(clamp(r1 - i - 1)));
        this.place(this.bb2, i, b, b2, 0.07, expoOut(clamp(r2 - i - 1)));
      }
    }
    for (const m of [this.s1, this.s2, this.r1, this.r2, this.bb1, this.bb2]) m.instanceMatrix.needsUpdate = true;
    this.s1.instanceColor!.needsUpdate = true;
  }

  // ---------- the wheel ----------

  private drawWheel(st: Step, needle: number, hi: number, alpha: number) {
    const g = this.wheelCtx;
    const S = g.canvas.width;
    g.clearRect(0, 0, S, S);
    g.globalAlpha = alpha;
    const cx = S / 2;
    const cy = S / 2;
    const R = S * 0.36;
    const r = S * 0.235;
    // soft plate
    g.fillStyle = "rgba(255,255,255,0.88)";
    g.beginPath();
    g.arc(cx, cy, R + S * 0.07, 0, Math.PI * 2);
    g.fill();
    let a0 = -Math.PI / 2;
    for (let b = 0; b < 4; b++) {
      const p = st.probs[b];
      if (p <= 0) continue;
      const a1 = a0 + p * Math.PI * 2;
      const gap = Math.min(0.025, (a1 - a0) / 4);
      g.beginPath();
      g.arc(cx, cy, R, a0 + gap, a1 - gap);
      g.arc(cx, cy, r, a1 - gap, a0 + gap, true);
      g.closePath();
      g.fillStyle = BASE_HEX[b];
      g.fill();
      if (b === st.base && hi > 0) {
        g.lineWidth = 7 * hi;
        g.strokeStyle = "#f97316";
        g.stroke();
      }
      const mid = (a0 + a1) / 2;
      const lr = R + S * 0.095;
      g.fillStyle = b === st.base && hi > 0.5 ? "#c2410c" : "#292524";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `700 ${Math.round(S * 0.045)}px ui-sans-serif, system-ui, sans-serif`;
      g.fillText(BASE_CHARS[b], cx + Math.cos(mid) * lr, cy + Math.sin(mid) * lr - S * 0.012);
      g.font = `500 ${Math.round(S * 0.027)}px ui-monospace, monospace`;
      g.fillStyle = "#57534e";
      g.fillText(`${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`, cx + Math.cos(mid) * lr, cy + Math.sin(mid) * lr + S * 0.026);
      a0 = a1;
    }
    // needle
    g.strokeStyle = "#f97316";
    g.fillStyle = "#f97316";
    g.lineWidth = 7;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(needle) * (R + 10), cy + Math.sin(needle) * (R + 10));
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, 11, 0, Math.PI * 2);
    g.fill();
    // context chips in the hub
    const chips = st.ctx.padStart(5, " ");
    const cw = S * 0.048;
    g.font = `700 ${Math.round(S * 0.03)}px ui-monospace, monospace`;
    for (let i = 0; i < 5; i++) {
      const ch = chips[i];
      if (ch === " ") continue;
      const x = cx + (i - 2) * cw * 1.12;
      const y = cy + S * 0.095;
      g.fillStyle = BASE_HEX[BASE_CHARS.indexOf(ch as "A")];
      g.globalAlpha = alpha * (0.45 + 0.55 * (i / 4));
      g.beginPath();
      g.roundRect(x - cw / 2, y - cw / 2, cw, cw, 5);
      g.fill();
      g.globalAlpha = alpha;
      g.fillStyle = "#fff";
      g.fillText(ch, x, y + 1);
    }
    g.fillStyle = "#78716c";
    g.font = `500 ${Math.round(S * 0.024)}px ui-sans-serif, system-ui, sans-serif`;
    g.fillText("context", cx, cy + S * 0.155);
    g.globalAlpha = 1;
    this.wheelTex.needsUpdate = true;
  }

  // ---------- labels ----------

  private labelsTouched = new Set<string>();
  private label(key: string, p: THREE.Vector3, html: string, cls = "", alpha = 1) {
    let el = this.labelPool.get(key);
    if (!el) {
      el = document.createElement("div");
      el.className = "dna-label";
      this.labelRoot.appendChild(el);
      this.labelPool.set(key, el);
    }
    this.labelsTouched.add(key);
    if (el.dataset.h !== html) {
      el.innerHTML = html;
      el.dataset.h = html;
    }
    if (el.dataset.c !== cls) {
      el.className = `dna-label ${cls}`;
      el.dataset.c = cls;
    }
    const q = p.clone().project(this.camera);
    const w = this.labelRoot.clientWidth;
    const h = this.labelRoot.clientHeight;
    const vis = q.z < 1 && alpha > 0.02;
    el.style.opacity = vis ? String(alpha) : "0";
    el.style.transform = `translate(-50%,-50%) translate(${((q.x + 1) / 2) * w}px,${((1 - q.y) / 2) * h}px)`;
  }

  private flushLabels() {
    for (const [k, el] of this.labelPool) if (!this.labelsTouched.has(k)) el.style.opacity = "0";
    this.labelsTouched.clear();
  }

  // ---------- camera ----------

  private poseFor(stage: number, u: number, lt: number, r1: number, r2: number): Pose {
    const D = this.D;
    const len = D * RISE;
    switch (stage) {
      case 0: return pose(lerp(-2, 1.5, u), lerp(9.5, 8.6, u), lerp(16.5, 15.2, u), 0, 1.5, 0);
      case 1: return pose(lerp(1.5, 4.5, u), lerp(8.6, 8.2, u), lerp(15.2, 14.6, u), 0, 1.6, 0);
      case 2: return pose(lerp(27, 33, u), lerp(7.2, 6.4, u), lerp(12.5, 11.8, u), B_X, 1.2, 0.4);
      case 3: {
        const x = HX + r1 * RISE;
        const out = sstep(0.78, 1, u);
        const lx = x + 0.9 - out * Math.min(12, len * 0.12);
        return pose(lx - 0.3, lerp(3.4, 6, out), lerp(10.5, 22, out), lx, lerp(1.9, 0.6, out), 0);
      }
      case 4: {
        const x = HX + Math.min(r2, D) * RISE;
        const out = sstep(0.72, 1, u);
        const cx = lerp(x, HX + len / 2, out);
        return pose(cx - 1, lerp(3.6, 7, out), lerp(13, 20 + Math.min(34, len * 0.3), out), cx + 1.5, lerp(0.4, 0, out), 0);
      }
      case 5: return pose(lerp(33.5, 36.5, u), lerp(9, 8, u), lerp(19.5, 19, u), 35.8, 1.1, 0.4);
      default: {
        // read back: scan the helix, then fly to the bytes
        const scan = clamp(u / 0.45);
        const x = HX + len * scan;
        const a = pose(x + 1, 3.6, 10.5, x + 1.5, 0.6, 0);
        const b = pose(3, 9.2, 15.2, 0, 1.6, 0);
        const t = inOut(sstep(0.4, 0.62, u));
        return { p: a.p.clone().lerp(b.p, t), l: a.l.clone().lerp(b.l, t) };
      }
    }
  }

  // ---------- main ----------

  size(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // keep the subject framed on portrait screens
    this.camera.fov = w / h < 1 ? 52 : 36;
    this.camera.updateProjectionMatrix();
  }

  render(t: number): Frame {
    const d = this.data;
    const tt = clamp(t, 0, TOTAL - 1e-4);
    let stage = 0;
    while (stage < 6 && tt >= STAGE_START[stage + 1]) stage++;
    const lt = tt - STAGE_START[stage];
    const u = lt / STAGE_DUR[stage];
    const frame: Frame = { stage, u, lt, shown: 0, paired: 0, step: null, stepFrac: 0 };
    if (!d) {
      this.renderer.render(this.scene, this.camera);
      return frame;
    }
    const D = this.D;
    const nsteps = d.steps.length;

    // --- strand reveal as a pure function of time ---
    let r1 = 0;
    let k = -1;
    let f = 0;
    if (stage > 3) r1 = D;
    else if (stage === 3) {
      const A = Math.min(6, nsteps);
      const tA = A * 2.4;
      const tB = nsteps > A ? 3.2 : 0;
      if (lt < tA) {
        k = Math.floor(lt / 2.4);
        f = (lt - k * 2.4) / 2.4;
        r1 = k + sstep(0.76, 0.93, f);
      } else if (lt < tA + tB) {
        const j = ((lt - tA) / tB) * (nsteps - A);
        k = A + Math.min(nsteps - A - 1, Math.floor(j));
        f = j - Math.floor(j);
        r1 = k + f;
      } else {
        const c = clamp((lt - tA - tB) / (STAGE_DUR[3] - tA - tB - 1.2));
        r1 = lerp(nsteps, D, inOut(c));
        if (D <= nsteps) r1 = D;
      }
    }
    let r2 = 0;
    if (stage === 4) r2 = D * inOut(clamp(u / 0.78));
    else if (stage > 4) r2 = D;
    frame.shown = Math.floor(r1);
    frame.paired = Math.floor(r2);

    // --- stages ---
    this.updateBars(stage, u, lt);
    this.updateGrids(stage, u, lt);
    this.diNaive.visible = stage >= 5;

    const fastFwd = stage === 3 && k >= Math.min(6, nsteps);
    const step = stage === 3 && k >= 0 ? d.steps[k] : null;
    frame.step = step;
    frame.stepFrac = f;
    const glowIdx = stage === 3 && k >= 0 && !fastFwd ? k : -1;
    this.updateHelix(r1, r2, glowIdx, 1 - sstep(0.93, 1, f));

    // wheel + flyer
    if (step && !(stage === 3 && lt > STAGE_DUR[3])) {
      const tipX = HX + k * RISE;
      this.wheel.visible = true;
      this.wheel.position.set(tipX + 0.4, 4.3, 0);
      this.wheel.quaternion.copy(this.camera.quaternion);
      const target = -Math.PI / 2 + (step.slot / 4096) * Math.PI * 2;
      const prev = k > 0 ? -Math.PI / 2 + (d.steps[k - 1].slot / 4096) * Math.PI * 2 : -Math.PI / 2;
      let needle: number;
      let hi = 0;
      if (fastFwd) needle = target;
      else {
        const sw = expoOut(clamp((f - 0.12) / 0.5));
        needle = lerp(prev + (this.reduced ? 0 : Math.PI * 2), target, sw);
        hi = sstep(0.62, 0.74, f) * (1 - sstep(0.92, 1, f));
      }
      const fade = sstep(0, 0.1, f) * (fastFwd ? 1 : 1 - sstep(0.96, 1, f) * 0.0);
      const key = `${k}|${Math.round(needle * 40)}|${Math.round(hi * 10)}`;
      if (key !== this.lastWheelKey) {
        this.drawWheel(step, needle, hi, fastFwd ? 1 : Math.max(0.0, 0.35 + 0.65 * fade));
        this.lastWheelKey = key;
      }
      // chosen base flies from the wheel to the strand
      if (!fastFwd && f > 0.55 && f < 0.93) {
        const ft = sstep(0.55, 0.93, f);
        const tip = this.node(0, k, new THREE.Vector3());
        let acc = 0;
        for (let q = 0; q < step.base; q++) acc += step.probs[q];
        const midA = -Math.PI / 2 + (acc + step.probs[step.base] / 2) * Math.PI * 2;
        const startP = this.v2.set(tipX + 0.4 + Math.cos(midA) * 1.6, 4.3 - Math.sin(midA) * 1.6, 0.4);
        this.flyer.visible = true;
        const p = startP.clone().lerp(tip, ft);
        p.y += Math.sin(Math.PI * ft) * 0.9;
        this.flyer.position.copy(p);
        (this.flyer.material as THREE.MeshStandardMaterial).color.copy(BASE_COL[step.base]).lerp(ACCENT, 0.5 * (1 - ft));
        this.flyer.scale.setScalar(1.15 - 0.15 * ft);
      } else this.flyer.visible = false;
    } else {
      this.wheel.visible = false;
      this.flyer.visible = false;
    }

    // scanner (read-back)
    if (stage === 6 && u < 0.45) {
      this.scanner.visible = true;
      const s = clamp(u / 0.45);
      this.scanner.position.set(HX + (D * RISE) * s, 0, 0);
    } else this.scanner.visible = false;

    // --- labels ---
    this.labels(stage, u, lt, r1, r2);
    this.flushLabels();

    // --- camera: blend from the previous stage's last pose ---
    const cur = this.poseFor(stage, u, lt, r1, r2);
    const trT = Math.min(1.7, STAGE_DUR[stage] * 0.4);
    if (stage > 0 && lt < trT) {
      const pr = this.poseFor(stage - 1, 1, STAGE_DUR[stage - 1], stage - 1 === 3 ? D : r1, stage - 1 === 4 ? D : r2);
      const w = inOut(clamp(lt / trT));
      this.camera.position.copy(pr.p).lerp(cur.p, w);
      this.v.copy(pr.l).lerp(cur.l, w);
    } else {
      this.camera.position.copy(cur.p);
      this.v.copy(cur.l);
    }
    // back off on narrow canvases so the subject stays inside the frame
    const away = 1.22 * Math.max(1, Math.sqrt(1.75 / this.camera.aspect));
    this.camera.position.sub(this.v).multiplyScalar(away).add(this.v);
    this.camera.lookAt(this.v);
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
    return frame;
  }

  private labels(stage: number, u: number, lt: number, r1: number, r2: number) {
    const d = this.data!;
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    if (stage <= 1 || stage === 6) {
      const a = stage === 0 ? sstep(0.3, 0.5, u) : stage === 1 ? 1 - sstep(0.85, 1, u) : sstep(0.7, 0.8, u);
      if (stage !== 6 || u > 0.62) {
        this.label("bytes", P(A_X, -0.9, 5.8), stage === 0 || (stage === 6) ? "128 of your bytes, one bar per byte, height = value" : "bytes after keyed whitening: flat and random", "", a);
      }
    }
    if (stage === 2 || stage === 5) {
      const lead = stage === 2 ? sstep(0.2, 0.3, u) : sstep(0.05, 0.15, u);
      for (let i = 0; i < 16; i++) {
        const [x, z] = this.gridPos(i, B_X);
        this.label(`di${i}`, P(x, Math.max(d.expDi[i], d.natDi[i]) * DI_K + 0.55, z), BASE_CHARS[i >> 2] + BASE_CHARS[i & 3], i === 6 ? "dna-label--hot" : "dna-label--quiet", lead);
      }
      if (stage === 2) {
        this.label("uni", P(B_X + 5.6, 1.6, 4.4), "random DNA would reach this level", "dna-label--quiet", sstep(0.25, 0.4, u));
        const [cx, cz] = this.gridPos(6, B_X);
        this.label("cg", P(cx + 0.6, 4.6, cz), `CG is rare here: ${(d.expDi[6] * 16).toFixed(2)}× random`, "dna-label--hot", sstep(0.5, 0.62, u) * (1 - sstep(0.92, 1, u)));
      }
      if (stage === 5) {
        this.label("nat", P(B_X, 5.4, 0), "natural encoding", "dna-label--title", sstep(0.1, 0.2, u));
        this.label("naive", P(NAIVE_X, 5.4, 0), "naive 2-bit mapping", "dna-label--title dna-label--warn", sstep(0.52, 0.62, u));
        this.label("ghost", P(B_X, 0.1, 6.2), "outline = what a real genome profile expects", "dna-label--quiet", sstep(0.15, 0.25, u));
      }
    }
    if (stage === 4) {
      const x = HX + Math.min(r2, this.D - 1) * RISE;
      const a = sstep(0.05, 0.15, u) * (1 - sstep(0.7, 0.8, u));
      this.label("pairAT", P(x, 2.5, 0), "A pairs with T: 2 hydrogen bonds", "dna-label--quiet", a);
      this.label("pairGC", P(x, -2.5, 0), "G pairs with C: 3 hydrogen bonds", "dna-label--quiet", a);
    }
    if (stage === 6 && u < 0.45) {
      this.label("scan", P(HX + this.D * RISE * clamp(u / 0.45), 3.4, 0), "reading the strand back", "dna-label--hot", 1);
    }
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose?.();
    });
    for (const el of this.labelPool.values()) el.remove();
    this.labelPool.clear();
  }
}
