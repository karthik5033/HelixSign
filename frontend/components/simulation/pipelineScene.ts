import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { SIM } from "./simulationData";
import { GC_WINDOWS, WARDEN } from "./stegoData";
import type { DecodeAttempt } from "./stegoKeys";

/*
 * Imperative three.js scene for /simulation. Every stage of the stamping pipeline is a
 * "station" laid out along +x; the camera glides between them. Each station is drawn as a
 * pure function of its progress p (0 = not reached, 1 = done), so stepping backwards,
 * jumping, and reduced motion all fall out of the same code path.
 */

export const STEP_COUNT = 11;

const INK = "#171717";
const MUTED = "#6b7280";
const FAINT = "#a3a3a3";
const ACCENT = "#f97316";
const ACCENT_SOFT = "#fdba74";

const BASE_COLOR: Record<string, string> = { A: "#f97316", T: "#fdba74", G: "#262626", C: "#b8b8b8" };
const COMPLEMENT: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };

const STATION_X = [0, 16, 32, 48, 64, 84, 84, 84, 112, 138, 164];
/** One track dot per distinct station. */
const DOT_X = [...new Set(STATION_X)];
// Seconds for each station's build animation; the codon swap and the read get the most time.
const STEP_DURATION = [2.4, 2.6, 2.4, 2.6, 3.4, 5.2, 2.6, 4.6, 5.0, 3.4, 4.2];

interface View {
  target: [number, number, number];
  fitW: number;
  fitH: number;
  yaw: number;
  elev: number;
  /** The helix is too long for narrow canvases: frame part of it and pan left to right. */
  panX?: boolean;
}

const VIEWS: View[] = [
  { target: [0, 0, 0], fitW: 11.5, fitH: 6.2, yaw: -0.22, elev: 0.14 },
  { target: [16, 0.3, 0], fitW: 10.5, fitH: 6, yaw: 0.18, elev: 0.16 },
  { target: [31.4, 0, 0], fitW: 11.8, fitH: 5.6, yaw: -0.1, elev: 0.12 },
  { target: [48, 0.2, 0], fitW: 9.6, fitH: 5.4, yaw: 0.24, elev: 0.2 },
  { target: [64, 0, 0], fitW: 12, fitH: 11.4, yaw: 0, elev: 0.04 },
  { target: [84, 0.3, 0], fitW: 21, fitH: 7.4, yaw: 0, elev: 0.08, panX: true },
  { target: [84, 0.2, 0], fitW: 22, fitH: 9.6, yaw: 0.3, elev: 0.32, panX: true },
  { target: [84, -0.2, 0], fitW: 21, fitH: 8.4, yaw: -0.08, elev: 0.06, panX: true },
  { target: [112, 0.3, 0], fitW: 23, fitH: 9.6, yaw: 0.1, elev: 0.08 },
  { target: [138, 0.6, 0], fitW: 21.5, fitH: 9, yaw: -0.12, elev: 0.08 },
  { target: [164, 0.2, 0], fitW: 21.5, fitH: 10.6, yaw: 0.06, elev: 0.05 },
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Progress of the i-th of n items when the whole group runs over p, each item taking `span`. */
const stagger = (p: number, i: number, n: number, span = 0.35) =>
  clamp01((p - (i / Math.max(1, n - 1)) * (1 - span)) / span);

interface LabelOptions {
  size?: number;
  color?: string;
  bg?: string;
  border?: string;
  mono?: boolean;
  weight?: number;
}

type Updater = (ps: number[], t: number) => void;

export class PipelineScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  private container: HTMLElement;
  private reducedMotion: boolean;
  private fonts: { sans: string; mono: string };
  private updaters: Updater[] = [];
  private step = 0;
  private stepStart = 0;
  private clock = new THREE.Clock();
  private frame = 0;
  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private camFromPos = new THREE.Vector3();
  private camFromTarget = new THREE.Vector3();
  private pointer = new THREE.Vector2();
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private trackDots: THREE.Mesh[] = [];
  private stationRoots: THREE.Group[] = [];
  private keyCmp: { own: DecodeAttempt; other: DecodeAttempt; otherKey: string; version: number } | null = null;

  private mats = {
    paper: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0 }),
    ink: new THREE.MeshStandardMaterial({ color: "#262626", roughness: 0.5, metalness: 0 }),
    accent: new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.42, metalness: 0 }),
    zero: new THREE.MeshStandardMaterial({ color: "#e7e5e4", roughness: 0.6, metalness: 0 }),
    strand: new THREE.MeshStandardMaterial({ color: "#d4d4d4", roughness: 0.4, metalness: 0.05 }),
    line: new THREE.LineBasicMaterial({ color: "#d4d4d4", transparent: true }),
    base: Object.fromEntries(
      Object.entries(BASE_COLOR).map(([b, c]) => [b, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })]),
    ) as Record<string, THREE.MeshStandardMaterial>,
  };

  constructor(container: HTMLElement, reducedMotion: boolean) {
    this.container = container;
    this.reducedMotion = reducedMotion;
    // next/font renames families, so read the generated names from the CSS variables.
    const css = getComputedStyle(document.body);
    this.fonts = {
      sans: `${css.getPropertyValue("--font-inter").trim() || "Inter"}, ui-sans-serif, system-ui, sans-serif`,
      mono: `${css.getPropertyValue("--font-jetbrains-mono").trim() || "JetBrains Mono"}, ui-monospace, SFMono-Regular, Menlo, monospace`,
    };

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color("#fafafa");
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#e7e5e4", 1.9));
    const key = new THREE.DirectionalLight("#ffffff", 1.7);
    key.position.set(6, 10, 9);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight("#fff1e6", 0.6);
    rim.position.set(-8, -4, -6);
    this.scene.add(rim);

    this.buildTrack();
    this.buildIdentity(STATION_X[0]);
    this.buildPayload(STATION_X[1]);
    this.buildEcc(STATION_X[2]);
    this.buildBits(STATION_X[3]);
    this.buildCarriers(STATION_X[4]);
    this.buildHelix(STATION_X[5]);
    this.buildKeyLayout(STATION_X[8]);
    this.buildStealth(STATION_X[9]);
    this.buildKeyCompare(STATION_X[10]);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.snapCamera();

    container.addEventListener("pointermove", this.onPointer);
    container.addEventListener("pointerleave", this.onPointerLeave);
    this.frame = requestAnimationFrame(this.tick);
  }

  setStep(step: number) {
    if (step === this.step) return;
    this.step = step;
    this.stepStart = this.clock.getElapsedTime();
    this.camFromPos.copy(this.camPos);
    this.camFromTarget.copy(this.camTarget);
  }

  /** Real decode attempts (stegoKeys.attemptDecode) for the owner-vs-outsider station. */
  setKeyComparison(own: DecodeAttempt, other: DecodeAttempt, otherKey: string) {
    this.keyCmp = { own, other, otherKey, version: (this.keyCmp?.version ?? 0) + 1 };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.container.removeEventListener("pointermove", this.onPointer);
    this.container.removeEventListener("pointerleave", this.onPointerLeave);
    this.scene.traverse((obj) => {
      const o = obj as THREE.Mesh & THREE.Sprite;
      o.geometry?.dispose();
      const materials = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of materials) {
        (m as THREE.SpriteMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------- loop

  private onPointer = (e: PointerEvent) => {
    const r = this.container.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  };

  private onPointerLeave = () => this.pointer.set(0, 0);

  private progresses(t: number): number[] {
    const local = this.reducedMotion ? 1 : clamp01((t - this.stepStart) / STEP_DURATION[this.step]);
    return Array.from({ length: STEP_COUNT }, (_, s) => (s < this.step ? 1 : s === this.step ? local : 0));
  }

  private viewFor(ps: number[]) {
    const v = VIEWS[this.step];
    const aspect = this.camera.aspect;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // Narrow canvases frame part of the helix and pan across it instead of shrinking it unreadably.
    const fitW = v.panX ? THREE.MathUtils.clamp(15 * aspect, 9.5, v.fitW) : v.fitW;
    // 1.18: breathing room so edge labels and the yawed near corners stay in frame.
    const dist = 1.18 * Math.max(fitW / (2 * tanHalf * aspect), v.fitH / (2 * tanHalf));
    const target = new THREE.Vector3(...v.target);
    const span = (v.fitW - fitW) / 2;
    if (span > 0) target.x += THREE.MathUtils.lerp(-span, span, easeInOut(ps[this.step]));
    const pos = new THREE.Vector3(
      Math.sin(v.yaw) * Math.cos(v.elev),
      Math.sin(v.elev),
      Math.cos(v.yaw) * Math.cos(v.elev),
    )
      .multiplyScalar(dist)
      .add(target);
    return { pos, target };
  }

  private snapCamera() {
    const { pos, target } = this.viewFor(this.progresses(this.clock.getElapsedTime()));
    this.camPos.copy(pos);
    this.camTarget.copy(target);
    this.camFromPos.copy(pos);
    this.camFromTarget.copy(target);
  }

  private tick = () => {
    if (this.disposed) return;
    const t = this.clock.getElapsedTime();
    const ps = this.progresses(t);
    for (const u of this.updaters) u(ps, t);

    const { pos, target } = this.viewFor(ps);
    if (this.reducedMotion) {
      this.camPos.copy(pos);
      this.camTarget.copy(target);
    } else {
      // Time-based (not frame-based) so the camera always lands, even when rAF is throttled.
      const k = easeInOut(clamp01((t - this.stepStart) / 1.8));
      this.camPos.lerpVectors(this.camFromPos, pos, k);
      this.camTarget.lerpVectors(this.camFromTarget, target, k);
    }
    this.camera.position.copy(this.camPos);
    if (!this.reducedMotion) {
      this.camera.position.x += this.pointer.x * 0.5;
      this.camera.position.y -= this.pointer.y * 0.35;
    }
    this.camera.lookAt(this.camTarget);
    // Labels draw on top of everything, so stations far from the camera are hidden outright.
    for (const r of this.stationRoots) r.visible = Math.abs(r.position.x - this.camTarget.x) < 15;

    this.trackDots.forEach((d, i) => {
      (d.material as THREE.MeshStandardMaterial).color.set(i === DOT_X.indexOf(STATION_X[this.step]) ? ACCENT : "#d4d4d4");
    });

    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

  private resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- helpers

  private label(text: string, o: LabelOptions = {}): THREE.Sprite {
    const { size = 0.3, color = INK, bg, border, mono = false, weight = 600 } = o;
    const px = 96;
    const font = `${weight} ${px}px ${mono ? this.fonts.mono : this.fonts.sans}`;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.font = font;
    const boxed = Boolean(bg || border);
    const padX = boxed ? px * 0.55 : px * 0.08;
    const w = Math.ceil(ctx.measureText(text).width + padX * 2);
    const h = Math.ceil(px * (boxed ? 1.75 : 1.3));
    canvas.width = w;
    canvas.height = h;
    ctx.font = font;
    if (boxed) {
      const r = h / 2;
      ctx.beginPath();
      ctx.roundRect(3, 3, w - 6, h - 6, r - 3);
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fill();
      }
      if (border) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = border;
        ctx.stroke();
      }
    }
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h / 2 + px * 0.05);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false });
    const sprite = new THREE.Sprite(mat);
    const worldH = (size * h) / px;
    sprite.scale.set((worldH * w) / h, worldH, 1);
    sprite.renderOrder = 10;
    return sprite;
  }

  private cube(size: number, material: THREE.Material) {
    return new THREE.Mesh(new RoundedBoxGeometry(size, size, size, 3, size * 0.14), material);
  }

  /** A byte as a rounded cube with its hex value printed in front. */
  private byteCube(hex: string, kind: "paper" | "accent" | "ink", size = 0.82) {
    const group = new THREE.Group();
    group.add(this.cube(size, this.mats[kind]));
    const text = this.label(hex, { size: 0.3, mono: true, color: kind === "paper" ? INK : "#ffffff", weight: 600 });
    text.position.set(0, 0, size / 2 + 0.02);
    group.add(text);
    return group;
  }

  private line(points: THREE.Vector3[], color = "#d4d4d4") {
    const mat = new THREE.LineBasicMaterial({ color, transparent: true });
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), mat);
  }

  private fade(obj: THREE.Object3D, opacity: number) {
    obj.visible = opacity > 0.001;
    obj.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !Array.isArray(m)) {
        m.transparent = true;
        m.opacity = opacity;
      }
    });
  }

  private cylinderBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 10), material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }

  // ---------------------------------------------------------------- stations

  private buildTrack() {
    const y = -4.4;
    this.scene.add(this.line([new THREE.Vector3(-8, y, 0), new THREE.Vector3(178, y, 0)], "#e5e5e5"));
    for (const x of DOT_X) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 16, 16),
        new THREE.MeshStandardMaterial({ color: "#d4d4d4", roughness: 0.5 }),
      );
      dot.position.set(x, y, 0);
      this.scene.add(dot);
      this.trackDots.push(dot);
    }
  }

  /** Step 1: owner / project / batch names become three uint16 registry codes. */
  private buildIdentity(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    const rows = [
      { kind: "owner", name: SIM.names.owner, bytes: SIM.payloadHex.slice(0, 2) },
      { kind: "project", name: SIM.names.project, bytes: SIM.payloadHex.slice(2, 4) },
      { kind: "batch", name: SIM.names.batch, bytes: SIM.payloadHex.slice(4, 6) },
    ];
    const items: { cubes: THREE.Group[]; link: THREE.Line; home: THREE.Vector3[] }[] = [];
    rows.forEach((row, i) => {
      const y = 1.5 - i * 1.5;
      const card = new THREE.Mesh(new RoundedBoxGeometry(3.6, 1.05, 0.16, 3, 0.08), this.mats.paper);
      card.position.set(-2.7, y, 0);
      root.add(card);
      const kind = this.label(row.kind, { size: 0.2, color: MUTED, weight: 500 });
      kind.position.set(-2.7, y + 0.22, 0.12);
      root.add(kind);
      const name = this.label(row.name, { size: 0.34, weight: 600 });
      name.position.set(-2.7, y - 0.13, 0.12);
      root.add(name);

      const home = [new THREE.Vector3(1.55, y, 0), new THREE.Vector3(2.5, y, 0)];
      const cubes = row.bytes.map((hex, j) => {
        const c = this.byteCube(hex, "paper");
        c.position.copy(home[j]);
        root.add(c);
        return c;
      });
      const link = this.line([new THREE.Vector3(-0.85, y, 0), new THREE.Vector3(1.05, y, 0)], "#d4d4d4");
      root.add(link);
      items.push({ cubes, link, home });
    });
    const note = this.label("SHA-256(kind:name), first 16 bits", { size: 0.22, color: MUTED, weight: 500 });
    note.position.set(0, -3.0, 0);
    root.add(note);

    this.updaters.push((ps, t) => {
      const p = ps[0];
      items.forEach((item, i) => {
        item.cubes.forEach((c, j) => {
          const q = easeOut(stagger(p, i * 2 + j, 6, 0.4));
          c.position.lerpVectors(new THREE.Vector3(-2.7, item.home[j].y, 0), item.home[j], q);
          c.scale.setScalar(Math.max(0.001, q));
          if (!this.reducedMotion) c.rotation.y = Math.sin(t * 0.8 + i + j) * 0.12 * q;
        });
        this.fade(item.link, easeOut(stagger(p, i, 3, 0.5)));
      });
      this.fade(note, easeOut(clamp01(p * 2 - 1)));
    });
  }

  /** Step 2: six code bytes plus a 16-bit truncated HMAC make the 8-byte payload. */
  private buildPayload(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    const xs = SIM.payloadHex.map((_, i) => -3.85 + i * 1.1);
    const cubes = SIM.payloadHex.map((hex, i) => {
      const c = this.byteCube(hex, i < 6 ? "paper" : "accent");
      c.position.set(xs[i], -0.2, 0);
      root.add(c);
      return c;
    });
    ["owner", "project", "batch", "MAC"].forEach((text, i) => {
      const l = this.label(text, { size: 0.21, color: i === 3 ? ACCENT : MUTED, weight: 500 });
      l.position.set((xs[i * 2] + xs[i * 2 + 1]) / 2, -1.05, 0);
      root.add(l);
    });

    const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 16, 48), this.mats.ink.clone());
    keyRing.position.set((xs[0] + xs[5]) / 2, 1.85, 0);
    root.add(keyRing);
    const keyLabel = this.label("per-owner key = HKDF(master, owner)", { size: 0.22, color: MUTED, weight: 500 });
    keyLabel.position.set((xs[0] + xs[5]) / 2, 2.6, 0);
    root.add(keyLabel);
    const beam = this.line(
      [keyRing.position.clone().add(new THREE.Vector3(0.5, 0, 0)), new THREE.Vector3((xs[6] + xs[7]) / 2, 0.35, 0)],
      ACCENT,
    );
    root.add(beam);
    const macLabel = this.label(`HMAC-SHA256 → 0x${SIM.payloadHex[6]}${SIM.payloadHex[7]}`, {
      size: 0.22,
      color: ACCENT,
      weight: 600,
    });
    macLabel.position.set((xs[6] + xs[7]) / 2, 1.3, 0);
    root.add(macLabel);

    this.updaters.push((ps, t) => {
      const p = ps[1];
      const keyIn = easeOut(clamp01(p / 0.35));
      this.fade(keyRing, keyIn);
      this.fade(keyLabel, keyIn);
      if (!this.reducedMotion) keyRing.rotation.y = t * 1.2;
      this.fade(beam, easeOut(clamp01((p - 0.3) / 0.3)));
      this.fade(macLabel, easeOut(clamp01((p - 0.45) / 0.3)));
      cubes.forEach((c, i) => {
        const q = i < 6 ? 1 : easeOut(clamp01((p - 0.5 - (i - 6) * 0.12) / 0.3));
        c.scale.setScalar(Math.max(0.001, q));
        c.position.y = -0.2 + (i >= 6 ? (1 - q) * 1.2 : 0);
      });
    });
  }

  /** Step 3: Reed–Solomon appends 8 parity bytes, giving a 16-byte codeword. */
  private buildEcc(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    const xs = Array.from({ length: 8 }, (_, i) => -3.6 + i * 1.03);
    const parity: THREE.Group[] = [];
    SIM.codewordHex.forEach((hex, i) => {
      const isParity = i >= 8;
      const c = this.byteCube(hex, isParity ? "ink" : i >= 6 ? "accent" : "paper", 0.78);
      c.position.set(xs[i % 8], isParity ? -0.85 : 0.75, 0);
      root.add(c);
      if (isParity) parity.push(c);
    });
    const dataLabel = this.label("data", { size: 0.21, color: MUTED, weight: 500 });
    dataLabel.position.set(-4.75, 0.75, 0);
    const parityLabel = this.label("parity", { size: 0.21, color: MUTED, weight: 500 });
    parityLabel.position.set(-4.85, -0.85, 0);
    const note = this.label("Reed–Solomon over GF(2⁸): repairs up to 4 damaged bytes", {
      size: 0.21,
      color: MUTED,
      weight: 500,
    });
    note.position.set(0, -2.15, 0);
    root.add(dataLabel, parityLabel, note);

    this.updaters.push((ps, t) => {
      const p = ps[2];
      parity.forEach((c, i) => {
        const q = easeOut(stagger(p, i, 8, 0.4));
        c.scale.setScalar(Math.max(0.001, q));
        c.position.y = -0.85 - (1 - q) * 0.9;
        if (!this.reducedMotion) c.rotation.x = (1 - q) * -1.4 + Math.sin(t + i) * 0.04;
      });
      this.fade(parityLabel, easeOut(clamp01(p / 0.3)));
      this.fade(note, easeOut(clamp01((p - 0.55) / 0.3)));
    });
  }

  /** Step 4: the codeword unpacks MSB-first into a 16 × 8 field of bits. */
  private buildBits(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    const geo = new RoundedBoxGeometry(0.34, 0.34, 0.34, 2, 0.06);
    const step = 0.5;
    const bits: { mesh: THREE.Mesh; col: number; one: boolean }[] = [];
    for (let i = 0; i < 128; i += 1) {
      const col = Math.floor(i / 8);
      const row = i % 8;
      const one = SIM.bits[i] === "1";
      const mesh = new THREE.Mesh(geo, one ? this.mats.accent : this.mats.zero);
      mesh.position.set((col - 7.5) * step, (3.5 - row) * step, 0);
      root.add(mesh);
      bits.push({ mesh, col, one });
    }
    const heads = SIM.codewordHex.map((hex, col) => {
      const l = this.label(hex, { size: 0.19, mono: true, color: col >= 8 ? INK : MUTED, weight: 500 });
      l.position.set((col - 7.5) * step, 2.3, 0);
      root.add(l);
      return l;
    });
    const note = this.label("bit i is read from byte ⌊i/8⌋, most significant bit first", {
      size: 0.2,
      color: MUTED,
      weight: 500,
    });
    note.position.set(0, -2.45, 0);
    root.add(note);

    this.updaters.push((ps, t) => {
      const p = ps[3];
      for (const b of bits) {
        const q = easeOut(stagger(p, b.col, 16, 0.3));
        b.mesh.scale.setScalar(Math.max(0.001, q));
        const lift = b.one ? 0.22 : 0;
        const wave = this.reducedMotion || !b.one ? 0 : Math.sin(t * 1.6 - b.col * 0.45) * 0.05;
        b.mesh.position.z = lift * q + wave;
      }
      heads.forEach((h, col) => this.fade(h, easeOut(stagger(p, col, 16, 0.3))));
      this.fade(note, easeOut(clamp01((p - 0.6) / 0.3)));
    });
  }

  /** Step 5: eligible codons around the gene, lit in their keyed (shuffled) bit order. */
  private buildCarriers(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    const n = SIM.codonCount;
    const radius = 4.3;
    const rank = new Map<number, number>(SIM.positions.map((pos, k) => [pos, k]));
    const tiles = new THREE.InstancedMesh(
      new RoundedBoxGeometry(0.11, 0.36, 0.11, 1, 0.03),
      new THREE.MeshStandardMaterial({ roughness: 0.5 }),
      n,
    );
    root.add(tiles);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const angleOf = (i: number) => Math.PI / 2 - (i / n) * Math.PI * 2;

    const center = this.label(`${SIM.eligibleCodons} of ${n}`, { size: 0.72, weight: 600 });
    center.position.set(0, 0.35, 0);
    const centerSub = this.label("codons can carry a bit", { size: 0.24, color: MUTED, weight: 500 });
    centerSub.position.set(0, -0.35, 0);
    const keyNote = this.label("order: HMAC-DRBG seeded by HKDF(master, length)", {
      size: 0.2,
      color: MUTED,
      weight: 500,
    });
    keyNote.position.set(0, -0.95, 0);
    root.add(center, centerSub, keyNote);

    const firstBits = SIM.positions.slice(0, 6).map((pos, k) => {
      const a = angleOf(pos);
      const tag = this.label(`bit ${k}`, { size: 0.2, color: ACCENT, weight: 600, mono: true });
      tag.position.set(Math.cos(a) * (radius + 0.85), Math.sin(a) * (radius + 0.85), 0);
      const spoke = this.line(
        [
          new THREE.Vector3(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0),
          new THREE.Vector3(Math.cos(a) * (radius - 0.35), Math.sin(a) * (radius - 0.35), 0),
        ],
        ACCENT_SOFT,
      );
      root.add(tag, spoke);
      return { tag, spoke, k };
    });

    const eligibleColor = new THREE.Color("#d6d3d1");
    const ineligibleColor = new THREE.Color("#efefef");
    const firstCopy = new THREE.Color(ACCENT);
    const secondCopy = new THREE.Color(ACCENT_SOFT);

    this.updaters.push((ps, t) => {
      const p = ps[4];
      const appear = easeOut(clamp01(p / 0.25));
      for (let i = 0; i < n; i += 1) {
        const eligible = SIM.eligibility[i] === "1";
        const k = rank.get(i);
        const lit = k === undefined ? 0 : easeOut(clamp01((p - 0.2 - (k / SIM.eligibleCodons) * 0.65) / 0.12));
        const a = angleOf(i);
        const sway = this.reducedMotion ? 0 : Math.sin(t * 0.5) * 0.02;
        const len = (eligible ? 1 : 0.45) * (1 + lit * 0.9);
        const r = radius + (len - 1) * 0.18;
        dummy.position.set(Math.cos(a + sway) * r, Math.sin(a + sway) * r, 0);
        dummy.rotation.set(0, 0, a + sway - Math.PI / 2);
        dummy.scale.set(appear, len * appear + 0.0001, appear);
        dummy.updateMatrix();
        tiles.setMatrixAt(i, dummy.matrix);
        if (!eligible) color.copy(ineligibleColor);
        else color.copy(eligibleColor).lerp(k !== undefined && k < 128 ? firstCopy : secondCopy, lit);
        tiles.setColorAt(i, color);
      }
      tiles.instanceMatrix.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
      this.fade(center, appear);
      this.fade(centerSub, appear);
      this.fade(keyNote, easeOut(clamp01((p - 0.3) / 0.3)));
      for (const f of firstBits) {
        const q = easeOut(clamp01((p - 0.2 - (f.k / SIM.eligibleCodons) * 0.65) / 0.15));
        this.fade(f.tag, q);
        this.fade(f.spoke, q * 0.9);
      }
    });
  }

  /** Steps 6–8 share one double helix: codon swap, stamped construct, verification read. */
  private buildHelix(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    const codons = SIM.windowCodons;
    const bpCount = codons.length * 3;
    const rise = 0.3;
    const radius = 1.05;
    const twist = 0.6;
    const startX = -((bpCount - 1) * rise) / 2;
    const groove = 2.3;

    const strandA: THREE.Vector3[] = [];
    const strandB: THREE.Vector3[] = [];
    for (let i = -2; i < bpCount + 2; i += 0.25) {
      const x = startX + i * rise;
      const th = i * twist;
      strandA.push(new THREE.Vector3(x, Math.cos(th) * radius, Math.sin(th) * radius));
      strandB.push(new THREE.Vector3(x, Math.cos(th + groove) * radius, Math.sin(th + groove) * radius));
    }
    for (const pts of [strandA, strandB]) {
      root.add(
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 0.075, 10), this.mats.strand),
      );
    }

    interface Rung {
      a: THREE.Mesh;
      b: THREE.Mesh;
      from: string;
      to: string;
    }
    interface CodonView {
      x: number;
      rungs: Rung[];
      changed: boolean;
      carrier: boolean;
      ring?: THREE.Mesh;
      before: THREE.Sprite;
      after?: THREE.Sprite;
      bit?: THREE.Sprite;
      order: number;
    }
    const views: CodonView[] = [];
    let changedCount = 0;

    codons.forEach((c, ci) => {
      const rungs: Rung[] = [];
      for (let j = 0; j < 3; j += 1) {
        const i = ci * 3 + j;
        const x = startX + i * rise;
        const th = i * twist;
        const pa = new THREE.Vector3(x, Math.cos(th) * radius, Math.sin(th) * radius);
        const pb = new THREE.Vector3(x, Math.cos(th + groove) * radius, Math.sin(th + groove) * radius);
        const mid = pa.clone().lerp(pb, 0.5);
        const a = this.cylinderBetween(pa, mid, 0.07, this.mats.base[c.from[j]]);
        const b = this.cylinderBetween(pb, mid, 0.07, this.mats.base[COMPLEMENT[c.from[j]]]);
        root.add(a, b);
        rungs.push({ a, b, from: c.from[j], to: c.to[j] });
      }
      const x = startX + (ci * 3 + 1) * rise;
      const changed = c.from !== c.to;
      const carrier = c.bitIndex !== null;
      const high = ci % 2 === 0 ? 1.75 : 2.4;

      const before = this.label(c.from, {
        size: 0.24,
        mono: true,
        weight: carrier ? 600 : 500,
        color: carrier ? INK : FAINT,
      });
      before.position.set(x, high, 0);
      root.add(before);

      const aa = this.label(c.aminoAcid, { size: 0.22, mono: true, weight: 500, color: MUTED });
      aa.position.set(x, -1.65, 0);
      root.add(aa);

      const view: CodonView = { x, rungs, changed, carrier, before, order: changed ? changedCount++ : -1 };
      if (carrier) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.42, changed ? 0.03 : 0.018, 8, 64),
          new THREE.MeshStandardMaterial({ color: changed ? ACCENT : "#d4d4d4", roughness: 0.4 }),
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.x = x;
        root.add(ring);
        view.ring = ring;
        view.bit = this.label(String(c.bit), { size: 0.3, mono: true, weight: 700, color: c.bit === 1 ? ACCENT : INK });
        view.bit.position.set(x, -2.3, 0);
        root.add(view.bit);
      }
      if (changed) {
        view.after = this.label(`${c.from}→${c.to}`, { size: 0.24, mono: true, weight: 600, color: ACCENT });
        view.after.position.set(x, high, 0);
        root.add(view.after);
      }
      views.push(view);
    });

    const proteinLabel = this.label("protein", { size: 0.2, color: MUTED, weight: 500 });
    proteinLabel.position.set(startX - 1.4, -1.65, 0);
    const bitsLabel = this.label("bits read", { size: 0.2, color: MUTED, weight: 500 });
    bitsLabel.position.set(startX - 1.5, -2.3, 0);
    root.add(proteinLabel, bitsLabel);

    const stats = [
      `${SIM.mutations} of ${SIM.codonCount} codons rewritten`,
      `GC ${SIM.gcBefore}% → ${SIM.gcAfter}%`,
      "protein 100% identical",
      `SHA-256 ${SIM.stampedHash.slice(0, 10)}…`,
    ].map((text, i) => {
      const s = this.label(text, { size: 0.24, weight: 600, bg: "#ffffff", border: "#e5e5e5" });
      s.position.set(-7.2 + i * 4.8, 3.55, 0);
      root.add(s);
      return s;
    });

    const scanner = new THREE.Group();
    const scanRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.62, 0.06, 12, 72),
      new THREE.MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.35, roughness: 0.3 }),
    );
    const scanDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.6, 64),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }),
    );
    scanner.add(scanRing, scanDisc);
    scanner.rotation.y = Math.PI / 2;
    root.add(scanner);
    const d = SIM.decoded;
    const hex16 = (v: number) => `0x${v.toString(16).toUpperCase().padStart(4, "0")}`;
    const badge = this.label(
      `MAC valid: owner ${hex16(d.ownerCode)}, project ${hex16(d.projectCode)}, batch ${hex16(d.batchCode)}`,
      { size: 0.26, weight: 600, color: "#ffffff", bg: ACCENT },
    );
    badge.position.set(0, 3.55, 0);
    root.add(badge);

    const scanStart = startX - 0.9;
    const scanEnd = -startX + 0.9;

    this.updaters.push((ps, t) => {
      const [p5, p6, p7] = [ps[5], ps[6], ps[7]];
      const swapP = clamp01(p5 / 0.92);
      const scanX = THREE.MathUtils.lerp(scanStart, scanEnd, easeInOut(clamp01(p7 / 0.85)));

      for (const v of views) {
        // Each changed codon flips in turn: rungs collapse, recolor, regrow.
        const local = v.changed ? clamp01((swapP - (v.order / Math.max(1, changedCount)) * 0.65) / 0.35) : 0;
        const showNew = local >= 0.5;
        const squash = v.changed ? Math.max(0.02, Math.abs(1 - 2 * local)) : 1;
        for (const r of v.rungs) {
          if (r.from === r.to) continue;
          const base = showNew ? r.to : r.from;
          r.a.material = this.mats.base[base];
          r.b.material = this.mats.base[COMPLEMENT[base]];
          r.a.scale.set(1, squash, 1);
          r.b.scale.set(1, squash, 1);
        }
        if (v.ring) {
          const ringIn = v.changed ? easeOut(clamp01(local * 2)) : easeOut(clamp01(p5 / 0.3));
          this.fade(v.ring, ringIn * (v.changed ? 1 : 0.9));
          const pulse = v.changed && !this.reducedMotion ? 1 + Math.sin(t * 2 + v.x) * 0.03 * p6 : 1;
          v.ring.scale.setScalar(pulse);
        }
        if (v.after) {
          this.fade(v.after, showNew ? 1 : 0);
          this.fade(v.before, showNew ? 0 : 1);
        }
        if (v.bit) this.fade(v.bit, p7 > 0 && scanX > v.x ? 1 : 0);
      }

      const statsIn = easeOut(p6) * (1 - easeOut(clamp01(p7 / 0.15)));
      stats.forEach((s, i) => {
        this.fade(s, statsIn * easeOut(stagger(p6, i, 4, 0.5)));
        s.position.y = 3.55 + (1 - easeOut(stagger(p6, i, 4, 0.5))) * -0.4;
      });

      this.fade(bitsLabel, easeOut(clamp01(p7 / 0.2)));
      this.fade(scanner, p7 > 0 && p7 < 1 ? 1 - easeOut(clamp01((p7 - 0.85) / 0.15)) : 0);
      scanner.position.x = scanX;
      const badgeIn = easeOut(clamp01((p7 - 0.85) / 0.15));
      this.fade(badge, badgeIn);
    });
  }

  // ---------------------------------------------------------------- hiding stations (steps 9–11)

  private station(x0: number) {
    const root = new THREE.Group();
    root.position.x = x0;
    this.scene.add(root);
    this.stationRoots.push(root);
    return root;
  }

  /** The whole sfGFP gene as a double helix, one instanced rung per codon, recoloured per codon each frame. */
  private geneHelix(parent: THREE.Object3D, y: number) {
    const n = SIM.codonCount;
    const rise = 0.08;
    const radius = 0.8;
    const twist = 0.42;
    const groove = 2.3;
    const startX = -((n - 1) * rise) / 2;
    const at = (i: number, off = 0) => {
      const th = i * twist + off;
      return new THREE.Vector3(startX + i * rise, y + Math.cos(th) * radius, Math.sin(th) * radius);
    };
    const strandMat = this.mats.strand.clone();
    for (const off of [0, groove]) {
      const pts: THREE.Vector3[] = [];
      for (let i = -1.5; i <= n + 0.5; i += 0.25) pts.push(at(i, off));
      parent.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1000, 0.045, 8), strandMat));
    }
    const rungs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.055, 0.055, 1, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.45 }),
      n,
    );
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color("#efefef");
    for (let i = 0; i < n; i += 1) {
      const a = at(i);
      const dir = at(i, groove).sub(a);
      dummy.position.copy(a).addScaledVector(dir, 0.5);
      dummy.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      dummy.scale.set(1, dir.length(), 1);
      dummy.updateMatrix();
      rungs.setMatrixAt(i, dummy.matrix);
      rungs.setColorAt(i, color);
    }
    parent.add(rungs);
    return {
      startX,
      xOf: (i: number) => startX + i * rise,
      paint: (colorOf: (i: number) => THREE.Color) => {
        for (let i = 0; i < n; i += 1) rungs.setColorAt(i, colorOf(i));
        if (rungs.instanceColor) rungs.instanceColor.needsUpdate = true;
      },
    };
  }

  private readonly C = {
    off: new THREE.Color("#f1f1f1"),
    idle: new THREE.Color("#cdcdcd"),
    accent: new THREE.Color(ACCENT),
    soft: new THREE.Color(ACCENT_SOFT),
    ink: new THREE.Color("#262626"),
  };

  /** Step 9: master key → HKDF → HMAC-DRBG → shuffle decides which codons carry which bit. */
  private buildKeyLayout(x0: number) {
    const root = this.station(x0);
    const helix = this.geneHelix(root, -1.1);
    const rank = new Map<number, number>(SIM.positions.map((pos, k) => [pos, k]));

    const chainY = 3.25;
    const chain = [
      "master key (secret)",
      `HKDF(CARRIER_SALT, HKDF_INFO|${SIM.sequenceLength})`,
      "HMAC-DRBG stream",
      `Fisher–Yates over ${SIM.eligibleCodons} codons`,
    ].map((text, i) => {
      const l = this.label(text, { size: 0.24, weight: 600, mono: i === 1, bg: i === 0 ? INK : "#ffffff", border: i === 0 ? undefined : "#e5e5e5", color: i === 0 ? "#ffffff" : INK });
      l.position.set(-7.5 + i * 5.2, chainY, 0);
      root.add(l);
      return l;
    });
    const arrows = [0, 1, 2].map((i) => {
      const a = this.line([new THREE.Vector3(-7.5 + i * 5.2 + 1.55, chainY, 0), new THREE.Vector3(-7.5 + (i + 1) * 5.2 - 2.2, chainY, 0)], ACCENT);
      root.add(a);
      return a;
    });
    const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 16, 48), this.mats.ink.clone());
    keyRing.position.set(-10.2, chainY, 0);
    root.add(keyRing);

    const tags = SIM.positions.slice(0, 4).map((pos, k) => {
      const x = helix.xOf(pos);
      const tag = this.label(`bit ${k} → codon ${pos}`, { size: 0.19, mono: true, weight: 600, color: ACCENT });
      tag.position.set(x, 1.55 + (k % 2) * 0.42, 0);
      const stem = this.line([new THREE.Vector3(x, 1.35 + (k % 2) * 0.42, 0), new THREE.Vector3(x, -0.2, 0)], ACCENT_SOFT);
      root.add(tag, stem);
      return { tag, stem, k };
    });
    const note = this.label("lit in key order: bits 0–127 orange, the repeated copy light orange, grey = can't carry", {
      size: 0.2,
      color: MUTED,
      weight: 500,
    });
    note.position.set(0, -2.75, 0);
    root.add(note);

    const color = new THREE.Color();
    this.updaters.push((ps, t) => {
      const p = ps[8];
      chain.forEach((l, i) => this.fade(l, easeOut(stagger(clamp01(p / 0.4), i, 4, 0.4))));
      arrows.forEach((a, i) => this.fade(a, easeOut(stagger(clamp01(p / 0.4), i + 1, 4, 0.4))));
      this.fade(keyRing, easeOut(clamp01(p / 0.15)));
      if (!this.reducedMotion) keyRing.rotation.y = t * 1.2;
      const lit = (k: number) => easeOut(clamp01((p - 0.35 - (k / SIM.eligibleCodons) * 0.55) / 0.08));
      helix.paint((i) => {
        if (SIM.eligibility[i] !== "1") return this.C.off;
        const k = rank.get(i)!;
        return color.copy(this.C.idle).lerp(k < 128 ? this.C.accent : this.C.soft, lit(k));
      });
      for (const g of tags) {
        const q = lit(g.k);
        this.fade(g.tag, q);
        this.fade(g.stem, q);
      }
      this.fade(note, easeOut(clamp01((p - 0.6) / 0.3)));
    });
  }

  /** Step 10: does the stamp still look like a natural gene? GC per window, and how well a trained warden can tell. */
  private buildStealth(x0: number) {
    const root = this.station(x0);
    const base = -2.0;
    const scale = 4.3;
    const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.04);
    const bars: { mesh: THREE.Mesh; h: number; i: number }[] = [];
    const bar = (x: number, h: number, mat: THREE.Material, w: number, i: number) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(w, h, w);
      mesh.position.set(x, base + h / 2, 0);
      root.add(mesh);
      bars.push({ mesh, h, i });
    };
    const greyMat = new THREE.MeshStandardMaterial({ color: "#cfcfcf", roughness: 0.5 });
    GC_WINDOWS.forEach((w, i) => {
      const x = -9.2 + i * 0.86;
      bar(x - 0.17, (w.before / 100) * scale, greyMat, 0.3, i);
      bar(x + 0.17, (w.after / 100) * scale, this.mats.accent, 0.3, i);
    });
    const gcTitle = this.label("GC % per 24-codon window", { size: 0.26, weight: 600 });
    gcTitle.position.set(-5.3, 3.75, 0);
    const gcLegend = this.label(`grey original ${SIM.gcBefore}%  ·  orange stamped ${SIM.gcAfter}%`, { size: 0.2, color: MUTED, weight: 500 });
    gcLegend.position.set(-5.3, 3.2, 0);
    root.add(gcTitle, gcLegend);

    const aucTitle = this.label("informed-warden AUC, k-mer detector", { size: 0.26, weight: 600 });
    aucTitle.position.set(5.4, 3.75, 0);
    const aucSub = this.label("no GAN: NMC is a masked-codon Transformer host model", { size: 0.2, color: MUTED, weight: 500 });
    aucSub.position.set(5.4, 3.2, 0);
    root.add(aucTitle, aucSub);
    const tone: Record<string, THREE.Material> = {
      helixsign: this.mats.ink,
      dpe_neural: this.mats.accent,
    };
    const valueLabels = WARDEN.map((w, i) => {
      const x = 2.0 + i * 1.38;
      bar(x, w.kmer * scale, tone[w.scheme] ?? greyMat, 0.62, i + GC_WINDOWS.length);
      const name = this.label(w.short, { size: 0.17, color: w.scheme === "dpe_neural" ? ACCENT : MUTED, weight: 500 });
      name.position.set(x, base - 0.35 - (i % 2) * 0.32, 0);
      const val = this.label(w.kmer.toFixed(3), { size: 0.17, mono: true, weight: 600 });
      val.position.set(x, base + w.kmer * scale + 0.3, 0);
      root.add(name, val);
      return val;
    });
    const chance = this.line([new THREE.Vector3(1.4, base + 0.5 * scale, 0), new THREE.Vector3(9.55, base + 0.5 * scale, 0)], ACCENT);
    const chanceLabel = this.label("0.5 = can't tell", { size: 0.17, color: ACCENT, weight: 600 });
    chanceLabel.position.set(10.4, base + 0.5 * scale, 0);
    root.add(chance, chanceLabel);
    const total = GC_WINDOWS.length + WARDEN.length;

    this.updaters.push((ps) => {
      const p = ps[9];
      for (const b of bars) {
        const q = easeOut(stagger(p, b.i, total, 0.35));
        b.mesh.scale.y = Math.max(0.001, b.h * q);
        b.mesh.position.y = base + (b.h * q) / 2;
      }
      valueLabels.forEach((v, i) => this.fade(v, easeOut(stagger(p, i + GC_WINDOWS.length, total, 0.35))));
      const late = easeOut(clamp01((p - 0.55) / 0.3));
      this.fade(chance, late);
      this.fade(chanceLabel, late);
    });
  }

  /** Step 11: the owner's key reads the true carriers and the MAC holds; an outsider's key reads noise. */
  private buildKeyCompare(x0: number) {
    const root = this.station(x0);
    const rows = [
      { y: 2.0, helix: this.geneHelix(root, 2.0) },
      { y: -2.2, helix: this.geneHelix(root, -2.2) },
    ];
    const dyn = new THREE.Group();
    root.add(dyn);
    let built = 0;
    let labels: THREE.Sprite[] = [];
    const truth = new Map<number, number>(SIM.positions.slice(0, 64).map((pos, k) => [pos, k]));
    const color = new THREE.Color();

    const rebuild = () => {
      const cmp = this.keyCmp!;
      for (const l of labels) {
        l.material.map?.dispose();
        l.material.dispose();
        dyn.remove(l);
      }
      const hex16 = (v: number) => `0x${v.toString(16).toUpperCase().padStart(4, "0")}`;
      const shown = cmp.otherKey.length > 22 ? `${cmp.otherKey.slice(0, 20)}…` : cmp.otherKey;
      labels = [
        this.label("owner key 1111…1111", { size: 0.24, weight: 600 }),
        this.label(cmp.own.macValid ? `MAC ${hex16(cmp.own.mac)} = ${hex16(cmp.own.expectedMac)} · verified ${SIM.names.owner}` : "MAC fails", {
          size: 0.24, weight: 600, color: "#ffffff", bg: cmp.own.macValid ? ACCENT : INK,
        }),
        this.label(`outsider key “${shown}”`, { size: 0.24, weight: 600 }),
        this.label(
          cmp.other.macValid
            ? `MAC ${hex16(cmp.other.mac)} = ${hex16(cmp.other.expectedMac)} · verified ${SIM.names.owner}`
            : `MAC ${hex16(cmp.other.mac)} ≠ ${hex16(cmp.other.expectedMac)} · not verified`,
          { size: 0.24, weight: 600, color: "#ffffff", bg: cmp.other.macValid ? ACCENT : INK },
        ),
      ];
      labels[0].position.set(-6.4, rows[0].y + 1.5, 0);
      labels[1].position.set(4.4, rows[0].y + 1.5, 0);
      labels[2].position.set(-6.4, rows[1].y + 1.5, 0);
      labels[3].position.set(4.4, rows[1].y + 1.5, 0);
      dyn.add(...labels);
      built = cmp.version;
    };

    this.updaters.push((ps) => {
      const p = ps[10];
      const cmp = this.keyCmp;
      if (cmp && cmp.version !== built) rebuild();
      const reads = cmp ? [cmp.own.positions.slice(0, 64), cmp.other.positions.slice(0, 64)] : [[], []];
      rows.forEach((row, r) => {
        const order = new Map<number, number>(reads[r].map((pos, k) => [pos, k]));
        row.helix.paint((i) => {
          if (SIM.eligibility[i] !== "1") return this.C.off;
          const k = order.get(i);
          if (k === undefined) return this.C.idle;
          const q = easeOut(clamp01((p - 0.1 - (k / 64) * 0.6) / 0.1));
          const onTruth = truth.get(i) === k;
          return color.copy(this.C.idle).lerp(onTruth ? this.C.accent : this.C.ink, q);
        });
      });
      labels.forEach((l, i) => this.fade(l, i % 2 === 0 ? easeOut(clamp01(p / 0.2)) : easeOut(clamp01((p - 0.75) / 0.2))));
    });
  }
}
