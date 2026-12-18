"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, RefreshCw } from "lucide-react";
import { useTheme } from "@/lib/ThemeContext";
import type { SafetensorsFile } from "@/lib/safetensors";

export type NetworkViewerMode = "weights" | "carriers" | "delta";

interface NetworkViewer3DProps {
  file: SafetensorsFile | null;
  baselineFile?: SafetensorsFile | null;
  touchedIndices?: Set<number>;
  mode?: NetworkViewerMode;
  onModeChange?: (mode: NetworkViewerMode) => void;
  className?: string;
}

interface EdgeMeta {
  tensor: string;
  row: number;
  col: number;
  w: number;
  deltaW: number;
  flatIdx: number;
  p0: [number, number, number];
  p1: [number, number, number];
}

function getOrderedWeightLayers(file: SafetensorsFile) {
  const layers = file.headerOrder
    .filter((n) => file.tensors[n]?.data && file.tensors[n].shape.length === 2)
    .map((n) => ({
      name: n,
      data: file.tensors[n].data!,
      inDim: file.tensors[n].shape[0],
      outDim: file.tensors[n].shape[1],
    }));

  if (layers.length > 1) {
    const dfs = (chain: typeof layers, used: Set<(typeof layers)[number]>): typeof layers | null => {
      if (chain.length === layers.length) return chain;
      const prev = chain[chain.length - 1];
      for (const c of layers) {
        if (!used.has(c) && c.inDim === prev.outDim) {
          used.add(c);
          const res = dfs([...chain, c], used);
          if (res) return res;
          used.delete(c);
        }
      }
      return null;
    };
    for (const s of layers) {
      const res = dfs([s], new Set([s]));
      if (res) return res;
    }
  }
  return layers;
}

function layerPositions(count: number, x: number): [number, number, number][] {
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const spacing = 0.42;
  const pts: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const y = ((rows - 1) / 2 - r) * spacing;
    const z = (c - (cols - 1) / 2) * spacing;
    pts.push([x, y, z]);
  }
  return pts;
}

export function NetworkViewer3D({
  file,
  baselineFile,
  touchedIndices,
  mode = "weights",
  onModeChange,
  className = "",
}: NetworkViewer3DProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const mountRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const lineSegRef = useRef<THREE.LineSegments | null>(null);
  const autoRotateRef = useRef<boolean>(false);
  const fitRef = useRef<{ center: THREE.Vector3; dist: number }>({
    center: new THREE.Vector3(),
    dist: 11.5,
  });

  const [autoRotate, setAutoRotate] = useState(false);
  const [amplification, setAmplification] = useState(25);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    edge: EdgeMeta;
  } | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  const networkData = useMemo(() => {
    if (!file) return null;
    const layers = getOrderedWeightLayers(file);
    if (layers.length === 0) return null;

    // Flat index offsets sorted by tensor name (matching fingerprint.py / modelFingerprint.ts)
    const sortedNames = layers.map((l) => l.name).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const flatOffsets = new Map<string, number>();
    let off = 0;
    for (const n of sortedNames) {
      const t = file.tensors[n];
      flatOffsets.set(n, off);
      off += t.data!.length;
    }

    const xSpacing = 4.2;
    const totalX = layers.length * xSpacing;
    const planeCoords: [number, number, number][][] = [];
    planeCoords.push(layerPositions(layers[0].inDim, -totalX / 2));
    for (let l = 0; l < layers.length; l++) {
      planeCoords.push(layerPositions(layers[l].outDim, -totalX / 2 + (l + 1) * xSpacing));
    }

    const edges: EdgeMeta[] = [];
    const maxEdgesPerLayer = 320;

    for (let l = 0; l < layers.length; l++) {
      const layer = layers[l];
      const baseData = baselineFile?.tensors[layer.name]?.data;
      const layerOffset = flatOffsets.get(layer.name) ?? 0;
      const srcPts = planeCoords[l];
      const dstPts = planeCoords[l + 1];

      // Sample top-|w| edges so rendering stays 60fps
      const candidates: Array<{ r: number; c: number; absW: number }> = [];
      for (let r = 0; r < layer.inDim; r++) {
        for (let c = 0; c < layer.outDim; c++) {
          const idx = r * layer.outDim + c;
          candidates.push({ r, c, absW: Math.abs(layer.data[idx]) });
        }
      }
      candidates.sort((a, b) => b.absW - a.absW);
      const picked = candidates.slice(0, maxEdgesPerLayer);

      for (const { r, c } of picked) {
        const localIdx = r * layer.outDim + c;
        const w = layer.data[localIdx];
        const deltaW = baseData ? w - baseData[localIdx] : 0;
        edges.push({
          tensor: layer.name,
          row: r,
          col: c,
          w,
          deltaW,
          flatIdx: layerOffset + localIdx,
          p0: srcPts[r],
          p1: dstPts[c],
        });
      }
    }

    const neurons = planeCoords.flat();
    return { neurons, edges };
  }, [file, baselineFile]);

  const edgesRef = useRef<EdgeMeta[]>([]);
  useEffect(() => {
    edgesRef.current = networkData?.edges ?? [];
  }, [networkData]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !networkData) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x0b0f17 : 0xf9fafb);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 500);
    cameraRef.current = camera;

    // Frame the whole network: layer count and width both vary per checkpoint,
    // so a fixed camera distance crops wide models into an unreadable tangle.
    const bounds = new THREE.Box3();
    const tmpV = new THREE.Vector3();
    for (const [x, y, z] of networkData.neurons) bounds.expandByPoint(tmpV.set(x, y, z));
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    // A network is long in x and thin in y/z, and the canvas is far wider than
    // it is tall. A bounding-sphere fit obeys the larger radius on both axes and
    // leaves the graph a speck, so fit each axis to its own field of view.
    const fitDist = Math.max(
      3,
      (Math.max(
        size.y / 2 / Math.tan(vFov / 2),
        size.x / 2 / Math.tan(hFov / 2),
      ) +
        size.z / 2) *
        1.05,
    );
    fitRef.current = { center: center.clone(), dist: fitDist };
    // Three-quarter view: straight down -z the layer planes sit edge-on and the
    // graph reads as a flat tangle.
    const VIEW_DIR = new THREE.Vector3(0.34, 0.3, 0.89).normalize();
    camera.position.copy(center).addScaledVector(VIEW_DIR, fitDist);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.copy(center);
    controls.update();
    controlsRef.current = controls;

    scene.fog = new THREE.Fog(scene.background as THREE.Color, fitDist * 0.75, fitDist * 2.1);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(6, 10, 8);
    scene.add(dir);

    // Instanced neuron spheres
    const sphereGeo = new THREE.SphereGeometry(0.1, 12, 10);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0xe5e7eb : 0x1f2937,
      roughness: 0.45,
      metalness: 0.1,
    });
    const inst = new THREE.InstancedMesh(sphereGeo, sphereMat, networkData.neurons.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < networkData.neurons.length; i++) {
      const [x, y, z] = networkData.neurons[i];
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);

    // Connections as LineSegments
    const posArr = new Float32Array(networkData.edges.length * 6);
    const colArr = new Float32Array(networkData.edges.length * 6);
    for (let i = 0; i < networkData.edges.length; i++) {
      const e = networkData.edges[i];
      posArr[i * 6] = e.p0[0];
      posArr[i * 6 + 1] = e.p0[1];
      posArr[i * 6 + 2] = e.p0[2];
      posArr[i * 6 + 3] = e.p1[0];
      posArr[i * 6 + 4] = e.p1[1];
      posArr[i * 6 + 5] = e.p1[2];
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    lineGeo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
    });
    const lineSeg = new THREE.LineSegments(lineGeo, lineMat);
    lineSegRef.current = lineSeg;
    scene.add(lineSeg);

    const raycaster = new THREE.Raycaster();
    raycaster.params.Line.threshold = 0.25;
    const pointer = new THREE.Vector2();

    const onPointerMove = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(lineSeg, false);
      if (hits.length > 0 && hits[0].index !== undefined) {
        const edgeIdx = Math.floor(hits[0].index / 2);
        const edge = edgesRef.current[edgeIdx];
        if (edge) {
          setHoverInfo({
            x: ev.clientX - rect.left,
            y: ev.clientY - rect.top,
            edge,
          });
          return;
        }
      }
      setHoverInfo(null);
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    ro.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 1.2;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      controls.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      lineSegRef.current = null;
    };
  }, [networkData, isDark]);

  // Update edge colours smoothly when mode / amplification / touchedIndices change
  useEffect(() => {
    const lineSeg = lineSegRef.current;
    if (!lineSeg || !networkData) return;
    const colorAttr = lineSeg.geometry.getAttribute("color") as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    const color = new THREE.Color();

    // The edge set is sampled top-|w| first, so without a fade every line is
    // drawn at full strength and the graph reads as one flat tangle. Lerping
    // weak edges toward the background is per-edge alpha that LineBasicMaterial
    // cannot express through a vec3 colour attribute.
    const bg = new THREE.Color(isDark ? 0x0b0f17 : 0xf9fafb);
    let wMax = 0;
    let dMax = 0;
    for (const e of networkData.edges) {
      const a = Math.abs(e.w);
      if (a > wMax) wMax = a;
      const d = Math.abs(e.deltaW);
      if (d > dMax) dMax = d;
    }
    if (wMax === 0) wMax = 1;
    if (dMax === 0) dMax = 1;

    for (let i = 0; i < networkData.edges.length; i++) {
      const e = networkData.edges[i];
      if (mode === "weights") {
        // Diverging blue / orange on the product palette, not a pastel wash.
        color.setHex(e.w >= 0 ? 0x2563eb : 0xf97316);
      } else if (mode === "carriers") {
        if (touchedIndices?.has(e.flatIdx)) {
          color.setHex(0xf97316);
        } else {
          color.setHex(isDark ? 0x334155 : 0xd1d5db);
        }
      } else {
        const scaled = Math.min(1, Math.abs(e.deltaW) * amplification * 8);
        if (scaled < 0.02) color.setHex(isDark ? 0x1e293b : 0xe5e7eb);
        else color.setRGB(0.98, 0.45 * (1 - scaled * 0.7), 0.09);
      }

      if (mode === "weights") {
        color.lerp(bg, 0.7 * (1 - Math.abs(e.w) / wMax));
      } else if (mode === "delta") {
        color.lerp(bg, 0.75 * (1 - Math.min(1, Math.abs(e.deltaW) * amplification * 8)));
      } else if (!touchedIndices?.has(e.flatIdx)) {
        color.lerp(bg, 0.55);
      } else {
        // Every weight in a 2-D tensor ends up a carrier, so a flat orange says
        // nothing. Shade by how much each one actually moved.
        // sqrt ramp: the per-weight shift is long-tailed, so a linear fade
        // leaves all but a handful of edges washed out.
        color.lerp(bg, 0.85 * (1 - Math.sqrt(Math.abs(e.deltaW) / dMax)));
      }

      arr[i * 6] = color.r;
      arr[i * 6 + 1] = color.g;
      arr[i * 6 + 2] = color.b;
      arr[i * 6 + 3] = color.r;
      arr[i * 6 + 4] = color.g;
      arr[i * 6 + 5] = color.b;
    }
    colorAttr.needsUpdate = true;
  }, [networkData, mode, amplification, touchedIndices, isDark]);

  return (
    <div className={`rounded-xl border border-[#e5e7eb] bg-white overflow-hidden ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#e5e7eb] bg-[#fafafa]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["weights", "Weights"],
              ["carriers", "Fingerprint Carriers"],
              ["delta", "Delta |Δw|"],
            ] as Array<[NetworkViewerMode, string]>
          ).map(([m, lbl]) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange?.(m)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                mode === m
                  ? "bg-[#171717] text-white"
                  : "bg-white text-[#6b7280] border border-[#e5e7eb] hover:text-[#171717]"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {mode === "delta" && (
            <label className="flex items-center gap-1.5 text-[11px] text-[#6b7280]">
              <span>Exaggerated scale ×{amplification}</span>
              <input
                type="range"
                min={1}
                max={100}
                value={amplification}
                onChange={(e) => setAmplification(Number(e.target.value))}
                className="w-20 accent-[#f97316]"
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-2 py-1 rounded text-[11px] border flex items-center gap-1 cursor-pointer ${
              autoRotate
                ? "bg-[#fff7ed] border-[#f97316] text-[#ea580c]"
                : "bg-white border-[#e5e7eb] text-[#6b7280]"
            }`}
          >
            <RefreshCw className="w-3 h-3" />
            Auto-rotate
          </button>
          <button
            type="button"
            onClick={() => {
              if (cameraRef.current && controlsRef.current) {
                const { center, dist } = fitRef.current;
                cameraRef.current.position
                  .copy(center)
                  .addScaledVector(new THREE.Vector3(0.34, 0.3, 0.89).normalize(), dist);
                controlsRef.current.target.copy(center);
                controlsRef.current.update();
              }
            }}
            className="px-2 py-1 rounded text-[11px] border border-[#e5e7eb] bg-white text-[#6b7280] hover:text-[#171717] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      <div
        ref={mountRef}
        className="relative w-full h-[360px]"
        role="img"
        aria-label={`Interactive 3D view of the network's layers and weights, ${mode} view. Rotate and zoom with the mouse; the layer table below carries the same figures as text.`}
      >
        {!networkData && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-[#6b7280]">
            Load a safetensors model to inspect the 3D weight graph.
          </div>
        )}
        {hoverInfo && (
          <div
            style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}
            className="pointer-events-none absolute z-10 rounded-md border border-[#e5e7eb] bg-white/95 px-2.5 py-1.5 shadow-sm text-[11px] font-mono text-[#171717]"
          >
            <div className="font-semibold">{hoverInfo.edge.tensor}</div>
            <div>
              [{hoverInfo.edge.row}, {hoverInfo.edge.col}] w={hoverInfo.edge.w.toFixed(5)}
            </div>
            <div className="text-[#f97316]">Δw={hoverInfo.edge.deltaW.toFixed(6)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
