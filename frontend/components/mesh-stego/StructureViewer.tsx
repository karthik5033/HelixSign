"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, Grid3x3 } from "lucide-react";
import { useTheme } from "@/lib/ThemeContext";
import { atomKey, type Mesh, type Structure } from "@/lib/structureFormats";

export type ViewerMode = "structure" | "carriers" | "displacement heatmap" | "overlay";

export interface StructureViewerProps {
  structure?: Structure | null;
  mesh?: Mesh | null;
  comparison?: Structure | Mesh | null;
  carrierKeys?: Set<string> | string[];
  missingCarrierKeys?: Set<string> | string[];
  carrierFoundColor?: string;
  /** Which payload bit each carrier holds, so the carriers view shows the bits. */
  carrierBits?: Map<string, 0 | 1>;
  perAtomDisplacement?: Float32Array | null;
  mode?: ViewerMode;
  onModeChange?: (mode: ViewerMode) => void;
  className?: string;
}

const MODES: ViewerMode[] = ["structure", "carriers", "displacement heatmap", "overlay"];

const CPK_COLORS: Record<string, string> = {
  C: "#52525b",
  N: "#2563eb",
  O: "#dc2626",
  S: "#eab308",
  P: "#f97316",
  H: "#d4d4d8",
  FE: "#b45309",
  ZN: "#6366f1",
  MG: "#16a34a",
  CA: "#14b8a6",
};

const CHAIN_COLORS = ["#f97316", "#2563eb", "#10b981", "#8b5cf6", "#ec4899", "#06b6d4"];

function heatmapColor(t: number, out: THREE.Color): THREE.Color {
  const x = Math.max(0, Math.min(1, t));
  if (x < 0.33) {
    return out.set("#2563eb").lerp(new THREE.Color("#10b981"), x / 0.33);
  }
  if (x < 0.66) {
    return out.set("#10b981").lerp(new THREE.Color("#f59e0b"), (x - 0.33) / 0.33);
  }
  return out.set("#f59e0b").lerp(new THREE.Color("#ef4444"), (x - 0.66) / 0.34);
}

function isStructure(x: Structure | Mesh): x is Structure {
  return "atoms" in x;
}

function inferFastBonds(structure: Structure): [number, number][] {
  const bonds: [number, number][] = [];
  const byResidue = new Map<string, number[]>();
  const cByRes = new Map<string, number>();
  const nByRes = new Map<string, number>();

  for (let i = 0; i < structure.atoms.length; i++) {
    const a = structure.atoms[i];
    if (a.element.trim().toUpperCase() === "H") continue;
    const rk = `${a.chainID}:${a.resSeq}${a.iCode}`;
    let list = byResidue.get(rk);
    if (!list) {
      list = [];
      byResidue.set(rk, list);
    }
    list.push(i);
    if (a.name === "C" && !cByRes.has(rk)) cByRes.set(rk, i);
    if (a.name === "N" && !nByRes.has(rk)) nByRes.set(rk, i);
  }

  for (const idxs of byResidue.values()) {
    for (let i = 0; i < idxs.length; i++) {
      const a = structure.atoms[idxs[i]];
      for (let j = i + 1; j < idxs.length; j++) {
        const b = structure.atoms[idxs[j]];
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (d > 0.1 && d < 1.9) {
          bonds.push([idxs[i], idxs[j]]);
        }
      }
    }
  }

  // Consecutive peptide C-N bonds
  for (let i = 0; i < structure.atoms.length; i++) {
    const a = structure.atoms[i];
    if (a.name !== "C") continue;
    const nextN = nByRes.get(`${a.chainID}:${a.resSeq + 1}`);
    if (nextN !== undefined) {
      const b = structure.atoms[nextN];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d > 0.1 && d < 1.9) bonds.push([i, nextN]);
    }
  }

  return bonds;
}

export function StructureViewer({
  structure,
  mesh,
  comparison,
  carrierKeys,
  missingCarrierKeys,
  carrierFoundColor,
  carrierBits,
  perAtomDisplacement,
  mode: controlledMode,
  onModeChange,
  className = "",
}: StructureViewerProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const mountRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const fitRef = useRef<{ center: THREE.Vector3; dist: number }>({
    center: new THREE.Vector3(),
    dist: 20,
  });

  const [internalMode, setInternalMode] = useState<ViewerMode>("structure");
  const mode = controlledMode ?? internalMode;
  const setMode = (m: ViewerMode) => {
    setInternalMode(m);
    onModeChange?.(m);
  };

  const [amplification, setAmplification] = useState<number>(500);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    label: string;
    disp: number;
    isCarrier: boolean;
  } | null>(null);

  const carrierSet = useMemo(() => {
    if (!carrierKeys) return new Set<string>();
    return carrierKeys instanceof Set ? carrierKeys : new Set(carrierKeys);
  }, [carrierKeys]);

  const missingSet = useMemo(() => {
    if (!missingCarrierKeys) return new Set<string>();
    return missingCarrierKeys instanceof Set ? missingCarrierKeys : new Set(missingCarrierKeys);
  }, [missingCarrierKeys]);

  const maxDisp = useMemo(() => {
    if (!perAtomDisplacement || perAtomDisplacement.length === 0) return 0.006;
    let m = 0;
    for (let i = 0; i < perAtomDisplacement.length; i++) {
      if (perAtomDisplacement[i] > m) m = perAtomDisplacement[i];
    }
    return m > 0 ? m : 0.006;
  }, [perAtomDisplacement]);

  const resetCamera = () => {
    const cam = cameraRef.current;
    const ctrls = controlsRef.current;
    if (!cam || !ctrls) return;
    const { center, dist } = fitRef.current;
    cam.position.set(center.x, center.y, center.z + dist);
    ctrls.target.copy(center);
    ctrls.update();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? "#0f172a" : "#fafafa");

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 2000);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const dir1 = new THREE.DirectionalLight(0xffffff, 1.1);
    dir1.position.set(1, 1.5, 1);
    scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0xffe8d2, 0.5);
    dir2.position.set(-1, -1, -0.5);
    scene.add(dir2);

    const root = new THREE.Group();
    scene.add(root);

    let pickMesh: THREE.InstancedMesh | null = null;
    const itemLabels: { key: string; disp: number; isCarrier: boolean }[] = [];

    const bounds = new THREE.Box3();
    const tmpColor = new THREE.Color();
    const tmpMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);

    if (structure && structure.atoms.length > 0) {
      const atoms = structure.atoms;
      const compAtoms =
        comparison && isStructure(comparison) ? comparison.atoms : null;

      const positions: [number, number, number][] = new Array(atoms.length);
      for (let i = 0; i < atoms.length; i++) {
        const a = atoms[i];
        let x = a.x;
        let y = a.y;
        let z = a.z;
        if (mode === "overlay" && compAtoms && i < compAtoms.length) {
          const b = compAtoms[i];
          x = a.x + (b.x - a.x) * amplification;
          y = a.y + (b.y - a.y) * amplification;
          z = a.z + (b.z - a.z) * amplification;
        }
        positions[i] = [x, y, z];
        bounds.expandByPoint(tmpPos.set(x, y, z));
      }

      // Atom spheres via InstancedMesh
      const sphereGeo = new THREE.SphereGeometry(0.32, 10, 8);
      const sphereMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 });
      const atomMesh = new THREE.InstancedMesh(sphereGeo, sphereMat, atoms.length);
      pickMesh = atomMesh;

      for (let i = 0; i < atoms.length; i++) {
        const a = atoms[i];
        const key = atomKey(a);
        const isCar = carrierSet.has(key);
        const disp = perAtomDisplacement && i < perAtomDisplacement.length ? perAtomDisplacement[i] : 0;
        itemLabels.push({ key, disp, isCarrier: isCar });

        const [px, py, pz] = positions[i];
        const s = mode === "carriers" ? (isCar ? 1.3 : 0.55) : 1.0;
        tmpPos.set(px, py, pz);
        tmpScale.set(s, s, s);
        tmpQuat.identity();
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        atomMesh.setMatrixAt(i, tmpMat);

        if (mode === "carriers") {
          const bit = carrierBits?.get(key);
          tmpColor.set(
            missingSet.has(key)
              ? "#ef4444"
              : isCar
                ? (carrierFoundColor ??
                  // Nearly every heavy atom is a carrier, so one flat colour
                  // says nothing; split them by the bit each one holds.
                  (bit === undefined ? "#f97316" : bit === 1 ? "#f97316" : "#2563eb"))
                : isDark
                  ? "#334155"
                  : "#d4d4d8",
          );
        } else if (mode === "displacement heatmap") {
          heatmapColor(disp / maxDisp, tmpColor);
        } else if (mode === "overlay") {
          tmpColor.set(disp > 0 ? "#f97316" : isDark ? "#475569" : "#9ca3af");
        } else {
          const el = a.element.trim().toUpperCase();
          tmpColor.set(CPK_COLORS[el] ?? "#6b7280");
        }
        atomMesh.setColorAt(i, tmpColor);
      }
      atomMesh.instanceMatrix.needsUpdate = true;
      if (atomMesh.instanceColor) atomMesh.instanceColor.needsUpdate = true;
      root.add(atomMesh);

      // Bonds via InstancedMesh
      const bonds = inferFastBonds(structure);
      if (bonds.length > 0) {
        const cylGeo = new THREE.CylinderGeometry(0.09, 0.09, 1, 6);
        const cylMat = new THREE.MeshStandardMaterial({
          color: isDark ? "#475569" : "#cbd5e1",
          roughness: 0.6,
          transparent: mode === "carriers",
          opacity: mode === "carriers" ? 0.35 : 0.85,
        });
        const bondMesh = new THREE.InstancedMesh(cylGeo, cylMat, bonds.length);
        const pA = new THREE.Vector3();
        const pB = new THREE.Vector3();
        const dir = new THREE.Vector3();
        for (let b = 0; b < bonds.length; b++) {
          const [i0, i1] = bonds[b];
          pA.set(...positions[i0]);
          pB.set(...positions[i1]);
          dir.subVectors(pB, pA);
          const len = dir.length();
          if (len > 1e-4) {
            tmpPos.addVectors(pA, pB).multiplyScalar(0.5);
            tmpQuat.setFromUnitVectors(upVec, dir.normalize());
            tmpScale.set(1, len, 1);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          } else {
            tmpMat.makeScale(0, 0, 0);
          }
          bondMesh.setMatrixAt(b, tmpMat);
        }
        bondMesh.instanceMatrix.needsUpdate = true;
        root.add(bondMesh);
      }

      // Smooth backbone tube per chain through CA atoms
      const caByChain = new Map<string, THREE.Vector3[]>();
      for (let i = 0; i < atoms.length; i++) {
        const a = atoms[i];
        if (a.name === "CA" && a.recordType === "ATOM" && (!a.altLoc || a.altLoc === "A")) {
          let pts = caByChain.get(a.chainID);
          if (!pts) {
            pts = [];
            caByChain.set(a.chainID, pts);
          }
          pts.push(new THREE.Vector3(...positions[i]));
        }
      }
      let cIdx = 0;
      for (const pts of caByChain.values()) {
        if (pts.length >= 2) {
          const curve = new THREE.CatmullRomCurve3(pts);
          const tubeGeo = new THREE.TubeGeometry(curve, Math.min(600, pts.length * 3), 0.18, 8, false);
          const tubeMat = new THREE.MeshStandardMaterial({
            // The chain palette starts on the carrier orange, which would hide
            // the highlighted atoms in the modes that use it.
            color:
              mode === "carriers" || mode === "displacement heatmap"
                ? isDark
                  ? "#475569"
                  : "#94a3b8"
                : CHAIN_COLORS[cIdx % CHAIN_COLORS.length],
            roughness: 0.45,
            transparent: mode === "carriers" || mode === "displacement heatmap",
            opacity: mode === "carriers" || mode === "displacement heatmap" ? 0.6 : 0.85,
          });
          root.add(new THREE.Mesh(tubeGeo, tubeMat));
        }
        cIdx++;
      }

      // Ghost original wireframe/points in overlay mode
      if (mode === "overlay" && compAtoms) {
        const ghostGeo = new THREE.BufferGeometry();
        const ghostPos = new Float32Array(atoms.length * 3);
        for (let i = 0; i < atoms.length; i++) {
          ghostPos[i * 3] = atoms[i].x;
          ghostPos[i * 3 + 1] = atoms[i].y;
          ghostPos[i * 3 + 2] = atoms[i].z;
        }
        ghostGeo.setAttribute("position", new THREE.BufferAttribute(ghostPos, 3));
        const ghostPts = new THREE.Points(
          ghostGeo,
          new THREE.PointsMaterial({ color: isDark ? "#94a3b8" : "#64748b", size: 0.14, transparent: true, opacity: 0.45 }),
        );
        root.add(ghostPts);
      }
    } else if (mesh && mesh.vertices.length > 0) {
      const nVerts = Math.floor(mesh.vertices.length / 3);
      const compVerts =
        comparison && !isStructure(comparison) ? comparison.vertices : null;
      const posArr = new Float32Array(mesh.vertices.length);

      for (let i = 0; i < nVerts; i++) {
        const b = i * 3;
        let x = mesh.vertices[b];
        let y = mesh.vertices[b + 1];
        let z = mesh.vertices[b + 2];
        if (mode === "overlay" && compVerts && b + 2 < compVerts.length) {
          x += (compVerts[b] - x) * amplification;
          y += (compVerts[b + 1] - y) * amplification;
          z += (compVerts[b + 2] - z) * amplification;
        }
        posArr[b] = x;
        posArr[b + 1] = y;
        posArr[b + 2] = z;
        bounds.expandByPoint(tmpPos.set(x, y, z));
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.faces), 1));
      geo.computeVertexNormals();

      const surfMat = new THREE.MeshStandardMaterial({
        color: isDark ? "#94a3b8" : "#e5e7eb",
        roughness: 0.45,
        metalness: 0.1,
        wireframe,
        side: THREE.DoubleSide,
      });
      root.add(new THREE.Mesh(geo, surfMat));

      // Vertex InstancedMesh for carrier/heatmap/overlay inspection & hover raycast
      const bs = bounds.getBoundingSphere(new THREE.Sphere());
      const vRad = Math.max(0.015, bs.radius * 0.018);
      const vGeo = new THREE.SphereGeometry(vRad, 8, 6);
      const vMat = new THREE.MeshStandardMaterial({ roughness: 0.35 });
      const vMesh = new THREE.InstancedMesh(vGeo, vMat, nVerts);
      pickMesh = vMesh;

      for (let i = 0; i < nVerts; i++) {
        const key = String(i);
        const isCar = carrierSet.has(key);
        const disp = perAtomDisplacement && i < perAtomDisplacement.length ? perAtomDisplacement[i] : 0;
        itemLabels.push({ key: `vertex #${i}`, disp, isCarrier: isCar });

        tmpPos.set(posArr[i * 3], posArr[i * 3 + 1], posArr[i * 3 + 2]);
        const s = mode === "carriers" && isCar ? 1.5 : mode === "structure" ? 0.5 : 1.0;
        tmpScale.set(s, s, s);
        tmpQuat.identity();
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        vMesh.setMatrixAt(i, tmpMat);

        if (mode === "carriers") {
          tmpColor.set(missingSet.has(key) ? "#ef4444" : isCar ? (carrierFoundColor ?? "#f97316") : "#94a3b8");
        } else if (mode === "displacement heatmap") {
          heatmapColor(disp / maxDisp, tmpColor);
        } else if (mode === "overlay") {
          tmpColor.set(disp > 0 ? "#f97316" : "#94a3b8");
        } else {
          tmpColor.set("#64748b");
        }
        vMesh.setColorAt(i, tmpColor);
      }
      vMesh.instanceMatrix.needsUpdate = true;
      if (vMesh.instanceColor) vMesh.instanceColor.needsUpdate = true;
      root.add(vMesh);
    }

    // Fit camera to bounding sphere
    if (!bounds.isEmpty()) {
      // Fit the box per axis. getBoundingSphere circumscribes the box, so its
      // radius is up to sqrt(3) times the half-extent that actually has to fit
      // and the structure ends up a speck in the middle of the canvas.
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      const fitDist = Math.max(
        2,
        (Math.max(size.y / 2 / Math.tan(vFov / 2), size.x / 2 / Math.tan(hFov / 2)) +
          size.z / 2) *
          1.08,
      );
      fitRef.current = { center: center.clone(), dist: fitDist };
      camera.position.set(center.x, center.y, center.z + fitDist);
      controls.target.copy(center);
      controls.update();
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerMove = (e: PointerEvent) => {
      if (!pickMesh) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(pickMesh, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const meta = itemLabels[hits[0].instanceId];
        if (meta) {
          setHoverInfo({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            label: meta.key,
            disp: meta.disp,
            isCarrier: meta.isCarrier,
          });
          return;
        }
      }
      setHoverInfo(null);
    };
    const onPointerLeave = () => setHoverInfo(null);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    let rafId = 0;
    let disposed = false;
    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      controls.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose?.();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [structure, mesh, comparison, carrierSet, missingSet, carrierFoundColor, carrierBits, perAtomDisplacement, mode, amplification, wireframe, isDark, maxDisp]);

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        isDark ? "border-[#1e293b] bg-[#0f172a] text-slate-100" : "border-[#e5e7eb] bg-[#fafafa] text-[#171717]"
      } ${className}`}
    >
      {/* Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b ${
          isDark ? "border-[#1e293b] bg-[#0f172a]" : "border-[#e5e7eb] bg-white"
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                mode === m
                  ? "bg-[#171717] text-white"
                  : isDark
                  ? "text-slate-300 hover:bg-slate-800"
                  : "text-[#6b7280] hover:bg-[#f4f4f5] hover:text-[#171717]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {mesh && (
            <button
              type="button"
              onClick={() => setWireframe((w) => !w)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                wireframe
                  ? "border-[#f97316] bg-[#fff7ed] text-[#c2410c]"
                  : "border-[#e5e7eb] text-[#6b7280] hover:text-[#171717]"
              }`}
            >
              <Grid3x3 className="w-3 h-3" />
              Wireframe
            </button>
          )}
          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#e5e7eb] text-[11px] font-medium text-[#6b7280] hover:text-[#171717] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset View
          </button>
        </div>
      </div>

      {/* Mode-specific sub-bar */}
      {mode === "overlay" && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2 border-b text-[11px] ${
            isDark ? "border-[#1e293b] bg-slate-900/60" : "border-[#e5e7eb] bg-[#fff7ed]"
          }`}
        >
          <span className="font-medium text-[#c2410c]">
            Exaggerated overlay (×{amplification} displacement scale — visual amplification only)
          </span>
          <label className="flex items-center gap-2 font-mono">
            <span>×1</span>
            <input
              type="range"
              min={1}
              max={5000}
              step={10}
              value={amplification}
              onChange={(e) => setAmplification(Number(e.target.value))}
              className="w-32 accent-[#f97316]"
            />
            <span>×5000</span>
          </label>
        </div>
      )}

      {mode === "carriers" && carrierBits && carrierBits.size > 0 && (
        <div
          className={`flex flex-wrap items-center gap-4 px-3 py-1.5 border-b text-[11px] ${
            isDark ? "border-[#1e293b]" : "border-[#e5e7eb] bg-white"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#f97316]" />
            carrier holding a 1
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
            carrier holding a 0
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#6b7280]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#d4d4d8]" />
            not a carrier
          </span>
          <span className="ml-auto font-mono text-[#6b7280]">{carrierBits.size} carriers</span>
        </div>
      )}

      {mode === "displacement heatmap" && (
        <div
          className={`flex items-center justify-between gap-3 px-3 py-1.5 border-b text-[11px] font-mono ${
            isDark ? "border-[#1e293b]" : "border-[#e5e7eb] bg-white"
          }`}
        >
          <span>0.000 Å</span>
          <div className="flex-1 h-2 rounded-full bg-gradient-to-r from-[#2563eb] via-[#10b981] via-[#f59e0b] to-[#ef4444]" />
          <span>{maxDisp.toFixed(4)} Å</span>
        </div>
      )}

      {/* 3D Canvas */}
      <div className="relative h-[380px] w-full">
        <div
          ref={mountRef}
          className="h-full w-full"
          role="img"
          aria-label={`Interactive 3D ${structure ? `structure of ${structure.atoms.length} atoms` : "mesh"}, ${mode} view. Rotate and zoom with the mouse; the panels beside this canvas carry the same figures as text.`}
        />
        {hoverInfo && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-[#e5e7eb] bg-white/95 px-2.5 py-1.5 text-[11px] shadow-sm text-[#171717]"
            style={{ left: Math.min(hoverInfo.x + 12, 460), top: Math.max(8, hoverInfo.y - 12) }}
          >
            <div className="font-mono font-semibold">{hoverInfo.label}</div>
            <div className="text-[#6b7280] font-mono">
              Δ {hoverInfo.disp.toFixed(4)} Å {hoverInfo.isCarrier ? "· Carrier" : ""}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
