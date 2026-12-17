"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";

type ViewMode = "watermark" | "diff" | "xray";
type BaseCode = "A" | "T" | "G" | "C";

interface CarrierLocus {
  bpIndex: number;
  pos: number;
  wt: string;
  st: string;
  wobbleFrom: BaseCode;
  wobbleTo: BaseCode;
  complementFrom: BaseCode;
  complementTo: BaseCode;
  synonyms: string[];
  byteHex: string;
  aa: string;
  tag: string;
  metric: string;
  story: string;
}

const CARRIER_LOCI: CarrierLocus[] = [
  {
    bpIndex: 4,
    pos: 14,
    wt: "GAG",
    st: "GAA",
    wobbleFrom: "G",
    wobbleTo: "A",
    complementFrom: "C",
    complementTo: "T",
    synonyms: ["GAG", "GAA"],
    byteHex: "0x7E",
    aa: "Glutamate (Glu / E)",
    tag: "Owner ID Byte 1",
    metric: "CAI 1.000",
    story:
      "Swaps only the 3rd wobble base (G → A) so the gene stores your cryptographic lab ID while translating to the exact same Glutamate residue.",
  },
  {
    bpIndex: 8,
    pos: 28,
    wt: "CTG",
    st: "CTA",
    wobbleFrom: "G",
    wobbleTo: "A",
    complementFrom: "C",
    complementTo: "T",
    synonyms: ["CTG", "CTC", "CTA", "CTT", "TTG", "TTA"],
    byteHex: "0x3B",
    aa: "Leucine (Leu / L)",
    tag: "Project Byte 2",
    metric: "Host Matched",
    story:
      "The distribution-preserving embedder (DPE) samples synonymous carrier codons to match native E. coli codon statistics while preserving 100% protein identity.",
  },
  {
    bpIndex: 12,
    pos: 42,
    wt: "GTG",
    st: "GTA",
    wobbleFrom: "G",
    wobbleTo: "A",
    complementFrom: "C",
    complementTo: "T",
    synonyms: ["GTG", "GTC", "GTA", "GTT"],
    byteHex: "0xA4",
    aa: "Valine (Val / V)",
    tag: "ECC Parity 0xA4",
    metric: "t = 4 symbols",
    story:
      "Reed-Solomon RS(16,8) Galois Field parity corrects a bounded number of symbol errors. At a 5% base mutation rate, 92.9% of raw bits survive to the decoder (measured in silico, before ECC).",
  },
  {
    bpIndex: 16,
    pos: 58,
    wt: "GCG",
    st: "GCA",
    wobbleFrom: "G",
    wobbleTo: "A",
    complementFrom: "C",
    complementTo: "T",
    synonyms: ["GCG", "GCC", "GCA", "GCT"],
    byteHex: "0x19",
    aa: "Alanine (Ala / A)",
    tag: "Batch Checksum",
    metric: "< 1s Verify",
    story:
      "Acts as an integrity anchor in the registry, letting forensic verification trace leaked or cloned constructs in under one second.",
  },
];

// Deterministic background B-DNA sequence for non-carrier base pairs
const BG_BASES: Array<[BaseCode, BaseCode]> = [
  ["A", "T"],
  ["G", "C"],
  ["C", "G"],
  ["T", "A"],
  ["G", "C"],
  ["A", "T"],
  ["T", "A"],
  ["C", "G"],
];

function isPurine(base: BaseCode): boolean {
  return base === "A" || base === "G";
}

function hBondCount(base: BaseCode): number {
  return base === "G" || base === "C" ? 3 : 2;
}

export function RealisticDnaModel() {
  const mountRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showPopup, setShowPopup] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>("watermark");
  const [showWildtype, setShowWildtype] = useState<boolean>(false);

  const selectedRef = useRef<number>(0);
  const hoveredRef = useRef<number | null>(null);
  const showPopupRef = useRef<boolean>(false);
  const viewModeRef = useRef<ViewMode>("watermark");
  const showWildtypeRef = useRef<boolean>(false);

  const focusTriggerRef = useRef<((idx: number) => void) | null>(null);

  useEffect(() => {
    selectedRef.current = selectedIdx;
  }, [selectedIdx]);

  useEffect(() => {
    hoveredRef.current = hoveredIdx;
  }, [hoveredIdx]);

  useEffect(() => {
    showPopupRef.current = showPopup;
  }, [showPopup]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    showWildtypeRef.current = showWildtype;
  }, [showWildtype]);

  const handleSelectLocus = (idx: number, openPopup = true) => {
    setSelectedIdx(idx);
    if (openPopup) setShowPopup(true);
    focusTriggerRef.current?.(idx);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 380;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    const defaultCamZ = 14.2;
    camera.position.set(0, 0.1, defaultCamZ);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Studio lighting tuned for crisp light-mode molecular contrast
    const ambient = new THREE.AmbientLight(0xffffff, 1.0);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(6, 10, 10);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf4f4f5, 0.85);
    fillLight.position.set(-8, -4, 6);
    scene.add(fillLight);

    const coralRimLight = new THREE.DirectionalLight(0xffedd5, 0.9);
    coralRimLight.position.set(0, 5, -10);
    scene.add(coralRimLight);

    // B-DNA Group
    const dnaGroup = new THREE.Group();
    dnaGroup.rotation.z = -0.18;
    scene.add(dnaGroup);

    const numPairs = 22;
    const radius = 1.46;
    const risePerBp = 0.42;
    const twistPerBp = (34.3 * Math.PI) / 180;
    const grooveOffset = 2.35; // Asymmetric major/minor groove angle

    const strand1Pts: THREE.Vector3[] = [];
    const strand2Pts: THREE.Vector3[] = [];

    // Materials
    const phosphateMat1 = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.28,
      metalness: 0.18,
    });
    const phosphateMat2 = new THREE.MeshStandardMaterial({
      color: 0x71717a,
      roughness: 0.32,
      metalness: 0.12,
    });
    const sugarMat1 = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      roughness: 0.35,
      metalness: 0.1,
    });
    const sugarMat2 = new THREE.MeshStandardMaterial({
      color: 0xa1a1aa,
      roughness: 0.35,
      metalness: 0.08,
    });
    const purineNeutralMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.36,
      metalness: 0.06,
      transparent: true,
      opacity: 1,
    });
    const pyrimidineNeutralMat = new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      roughness: 0.38,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    });
    const hBondNeutralMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.1,
      transparent: true,
      opacity: 0.65,
    });
    const hBondCarrierMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });

    const carrierMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.22,
      metalness: 0.12,
      emissive: 0xf97316,
      emissiveIntensity: 0.22,
    });
    const carrierSelectedMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.16,
      metalness: 0.16,
      emissive: 0xf97316,
      emissiveIntensity: 0.65,
    });
    const carrierWildtypeMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.22,
      metalness: 0.12,
      emissive: 0x0284c7,
      emissiveIntensity: 0.32,
    });
    const carrierRingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const pulseDotMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
    });

    // Shared geometries
    const phosphateGeo = new THREE.SphereGeometry(0.135, 20, 20);
    const carrierPhosphateGeo = new THREE.SphereGeometry(0.17, 24, 24);
    const sugarGeo = new THREE.IcosahedronGeometry(0.088, 0); // Pentose-like facet
    const hBondGeo = new THREE.SphereGeometry(0.026, 10, 10);
    const ringGeo = new THREE.RingGeometry(0.24, 0.295, 32);
    const hitGeo = new THREE.SphereGeometry(0.38, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const carrierMap = new Map<number, number>();
    CARRIER_LOCI.forEach((c, idx) => carrierMap.set(c.bpIndex, idx));

    const carrierMeshes: Array<{
      idx: number;
      anchor: THREE.Object3D;
      theta: number;
      meshes: THREE.Mesh[];
      wobbleNodes: THREE.Mesh[];
      hBondsGroup: THREE.Group;
      orbitalRing: THREE.Mesh;
      p1: THREE.Vector3;
      p2: THREE.Vector3;
    }> = [];

    const neutralBaseMeshes: THREE.Mesh[] = [];
    const neutralHBondMeshes: THREE.Mesh[] = [];
    const clickableMeshes: THREE.Mesh[] = [];
    const carrierAnchors: THREE.Vector3[] = [];

    const upVec = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < numPairs; i++) {
      const y = (i - (numPairs - 1) / 2) * risePerBp;
      const theta1 = i * twistPerBp;
      const theta2 = theta1 + grooveOffset;

      const p1 = new THREE.Vector3(Math.cos(theta1) * radius, y, Math.sin(theta1) * radius);
      const p2 = new THREE.Vector3(Math.cos(theta2) * radius, y, Math.sin(theta2) * radius);
      strand1Pts.push(p1);
      strand2Pts.push(p2);

      const carrierIdx = carrierMap.get(i);
      const isCarrier = carrierIdx !== undefined;
      const carrierData = isCarrier ? CARRIER_LOCI[carrierIdx] : null;

      // Base pair identity (purine is longer than pyrimidine)
      const [base1, base2] = carrierData
        ? [carrierData.wobbleTo, carrierData.complementTo]
        : BG_BASES[i % BG_BASES.length];
      const base1Purine = isPurine(base1);
      const bonds = hBondCount(base1);

      // Outer phosphate spheres
      const s1 = new THREE.Mesh(
        isCarrier ? carrierPhosphateGeo : phosphateGeo,
        isCarrier ? carrierMat : phosphateMat1
      );
      s1.position.copy(p1);
      dnaGroup.add(s1);

      const s2 = new THREE.Mesh(
        isCarrier ? carrierPhosphateGeo : phosphateGeo,
        isCarrier ? carrierMat : phosphateMat2
      );
      s2.position.copy(p2);
      dnaGroup.add(s2);

      // Deoxyribose sugar nodes inset slightly toward the helix axis
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const dist = dir.length();
      const dirNorm = dir.clone().normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(upVec, dirNorm);

      const sugar1Pos = p1.clone().addScaledVector(dir, 0.11);
      const sugar2Pos = p1.clone().addScaledVector(dir, 0.89);
      const sg1 = new THREE.Mesh(sugarGeo, isCarrier ? carrierMat : sugarMat1);
      sg1.position.copy(sugar1Pos);
      sg1.quaternion.copy(quat);
      dnaGroup.add(sg1);

      const sg2 = new THREE.Mesh(sugarGeo, isCarrier ? carrierMat : sugarMat2);
      sg2.position.copy(sugar2Pos);
      sg2.quaternion.copy(quat);
      dnaGroup.add(sg2);

      // Asymmetric Purine (0.44 * dist) vs Pyrimidine (0.28 * dist) base rods
      const len1 = base1Purine ? dist * 0.43 : dist * 0.29;
      const len2 = base1Purine ? dist * 0.29 : dist * 0.43;
      const rungRadius = isCarrier ? 0.082 : 0.052;

      const geo1 = new THREE.CylinderGeometry(rungRadius * 0.88, rungRadius, len1, 14);
      const geo2 = new THREE.CylinderGeometry(rungRadius, rungRadius * 0.88, len2, 14);

      const m1 = new THREE.Mesh(
        geo1,
        isCarrier ? carrierMat : base1Purine ? purineNeutralMat : pyrimidineNeutralMat
      );
      m1.position.copy(sugar1Pos).addScaledVector(dirNorm, len1 * 0.5);
      m1.quaternion.copy(quat);
      dnaGroup.add(m1);

      const m2 = new THREE.Mesh(
        geo2,
        isCarrier ? carrierMat : base1Purine ? pyrimidineNeutralMat : purineNeutralMat
      );
      m2.position.copy(sugar2Pos).addScaledVector(dirNorm, -len2 * 0.5);
      m2.quaternion.copy(quat);
      dnaGroup.add(m2);

      if (!isCarrier) {
        neutralBaseMeshes.push(m1, m2, sg1, sg2);
      }

      // Hydrogen bond dots in the Watson-Crick pairing gap
      const gapCenterFrac = base1Purine ? 0.56 : 0.44;
      const gapPos = p1.clone().addScaledVector(dir, gapCenterFrac);
      const perp = new THREE.Vector3(-dirNorm.z, 0, dirNorm.x).normalize();

      const hBondsGroup = new THREE.Group();
      hBondsGroup.position.copy(gapPos);
      const offsets = bonds === 3 ? [-0.065, 0, 0.065] : [-0.04, 0.04];
      offsets.forEach((off) => {
        const dot = new THREE.Mesh(hBondGeo, isCarrier ? hBondCarrierMat : hBondNeutralMat);
        dot.position.copy(perp).multiplyScalar(off);
        dot.position.y += off * 0.35;
        hBondsGroup.add(dot);
        if (!isCarrier) neutralHBondMeshes.push(dot);
      });
      dnaGroup.add(hBondsGroup);

      if (isCarrier && carrierIdx !== undefined) {
        const anchor = new THREE.Object3D();
        anchor.position.copy(p1).addScaledVector(dir, 0.5);
        dnaGroup.add(anchor);
        carrierAnchors.push(anchor.position.clone());

        // Orbital beacon ring around the carrier midpoint
        const orbitalRing = new THREE.Mesh(ringGeo, carrierRingMat.clone());
        orbitalRing.position.copy(anchor.position);
        dnaGroup.add(orbitalRing);

        const groupMeshes = [s1, s2, sg1, sg2, m1, m2];
        groupMeshes.forEach((m) => {
          m.userData.carrierIdx = carrierIdx;
          clickableMeshes.push(m);
        });

        [p1, anchor.position, p2].forEach((pos) => {
          const hitMesh = new THREE.Mesh(hitGeo, hitMat);
          hitMesh.position.copy(pos);
          hitMesh.userData.carrierIdx = carrierIdx;
          dnaGroup.add(hitMesh);
          clickableMeshes.push(hitMesh);
        });

        carrierMeshes.push({
          idx: carrierIdx,
          anchor,
          theta: (theta1 + theta2) * 0.5,
          meshes: groupMeshes,
          wobbleNodes: [s1, m1],
          hBondsGroup,
          orbitalRing,
          p1: p1.clone(),
          p2: p2.clone(),
        });
      }
    }

    // Smooth sugar-phosphate backbone tubes
    const curve1 = new THREE.CatmullRomCurve3(strand1Pts);
    const curve2 = new THREE.CatmullRomCurve3(strand2Pts);
    const tube1 = new THREE.Mesh(new THREE.TubeGeometry(curve1, 120, 0.064, 12, false), phosphateMat1);
    const tube2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, 120, 0.064, 12, false), phosphateMat2);
    dnaGroup.add(tube1, tube2);

    // X-Ray mode: helical constellation laser spline connecting the 4 HKDF carrier loci
    const carrierCurve = new THREE.CatmullRomCurve3(carrierAnchors);
    const carrierLaserMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.0,
    });
    const carrierLaserTube = new THREE.Mesh(
      new THREE.TubeGeometry(carrierCurve, 64, 0.025, 8, false),
      carrierLaserMat
    );
    dnaGroup.add(carrierLaserTube);

    // Animated cryptographic data pulses flowing along backbone strand 1
    const pulseGeo = new THREE.SphereGeometry(0.085, 12, 12);
    const pulseDots = [0, 0.33, 0.66].map((offset) => {
      const mesh = new THREE.Mesh(pulseGeo, pulseDotMat);
      dnaGroup.add(mesh);
      return { mesh, t: offset };
    });

    // Camera focus & reset triggers
    let targetRotY: number | null = null;
    let targetCamZ = defaultCamZ;

    focusTriggerRef.current = (idx: number) => {
      const targetItem = carrierMeshes.find((c) => c.idx === idx);
      if (!targetItem) return;
      const desired = -targetItem.theta + Math.PI * 0.5;
      const current = dnaGroup.rotation.y;
      const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
      targetRotY = current + delta;
    };

    // Pointer drag + wheel zoom + raycast click interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;
    const idleRotVelY = 0.004;

    const getHitCarrier = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0 && typeof hits[0].object.userData.carrierIdx === "number") {
        return hits[0].object.userData.carrierIdx;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      prevX = e.clientX;
      prevY = e.clientY;
      targetRotY = null;
    };

    const onDragMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      dragDistance += Math.hypot(dx, dy);
      dnaGroup.rotation.y += dx * 0.01;
      dnaGroup.rotation.x = Math.max(-0.5, Math.min(0.5, dnaGroup.rotation.x + dy * 0.005));
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onCanvasHover = (e: PointerEvent) => {
      if (isDragging) return;
      const hit = getHitCarrier(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit !== null ? "pointer" : "grab";
      if (hoveredRef.current !== hit) {
        setHoveredIdx(hit);
      }
    };

    const onPointerLeave = () => {
      if (hoveredRef.current !== null) {
        setHoveredIdx(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 6) {
        const hit = getHitCarrier(e.clientX, e.clientY);
        if (hit !== null) {
          setSelectedIdx(hit);
          setShowPopup(true);
          focusTriggerRef.current?.(hit);
        } else {
          setShowPopup(false);
        }
      }
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCamZ = Math.max(9.0, Math.min(18.5, targetCamZ + e.deltaY * 0.006));
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onCanvasHover);
    dom.addEventListener("pointerleave", onPointerLeave);
    dom.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", onPointerUp);

    const tmpVec = new THREE.Vector3();
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (!isDragging) {
        if (targetRotY !== null) {
          const diff = targetRotY - dnaGroup.rotation.y;
          dnaGroup.rotation.y += diff * 0.12;
          if (Math.abs(diff) < 0.004) {
            dnaGroup.rotation.y = targetRotY;
            targetRotY = null;
          }
        } else {
          dnaGroup.rotation.y += idleRotVelY;
        }
      }

      // Smooth zoom interpolation
      camera.position.z += (targetCamZ - camera.position.z) * 0.12;

      const mode = viewModeRef.current;
      const isWt = mode === "diff" && showWildtypeRef.current;

      // Update X-ray vs solid neutral base opacity
      const targetNeutralOpacity = mode === "xray" ? 0.16 : 1.0;
      purineNeutralMat.opacity += (targetNeutralOpacity - purineNeutralMat.opacity) * 0.12;
      pyrimidineNeutralMat.opacity += (targetNeutralOpacity - pyrimidineNeutralMat.opacity) * 0.12;
      hBondNeutralMat.opacity += ((mode === "xray" ? 0.1 : 0.65) - hBondNeutralMat.opacity) * 0.12;

      // X-ray carrier constellation laser
      const targetLaserOpacity = mode === "xray" ? 0.65 : 0.0;
      carrierLaserMat.opacity += (targetLaserOpacity - carrierLaserMat.opacity) * 0.12;

      // Backbone cryptographic data pulses
      pulseDots.forEach((p) => {
        p.t = (p.t + 0.0032) % 1;
        p.mesh.visible = mode !== "diff";
        if (p.mesh.visible) {
          curve1.getPointAt(p.t, p.mesh.position);
          const s = 0.8 + Math.sin(elapsed * 6 + p.t * 10) * 0.25;
          p.mesh.scale.setScalar(s);
        }
      });

      const w = container.clientWidth || 460;
      const h = container.clientHeight || 380;
      const activeBallIdx = hoveredRef.current !== null ? hoveredRef.current : selectedRef.current;

      for (const item of carrierMeshes) {
        const isHighlighted = item.idx === activeBallIdx;
        const baseMat = isWt
          ? carrierWildtypeMat
          : isHighlighted
            ? carrierSelectedMat
            : carrierMat;

        const pulse = isHighlighted ? 1.2 + Math.sin(elapsed * 4.5) * 0.06 : 1.0;

        for (const m of item.meshes) {
          if (m.material !== baseMat) m.material = baseMat;
          m.scale.lerp(new THREE.Vector3(pulse, 1, pulse), 0.15);
        }

        // Orbital beacon ring faces camera and pulses on active locus
        item.orbitalRing.lookAt(camera.position);
        const ringMat = item.orbitalRing.material as THREE.MeshBasicMaterial;
        ringMat.color.setHex(isWt ? 0x0ea5e9 : 0xf97316);
        const targetRingOpacity = isHighlighted ? 0.65 + Math.sin(elapsed * 4) * 0.25 : 0.0;
        ringMat.opacity += (targetRingOpacity - ringMat.opacity) * 0.15;
        const ringScale = isHighlighted ? 1.0 + Math.sin(elapsed * 3) * 0.14 : 0.7;
        item.orbitalRing.scale.setScalar(ringScale);

        if (isHighlighted && popupRef.current) {
          item.anchor.getWorldPosition(tmpVec);
          tmpVec.project(camera);
          const rawX = (tmpVec.x * 0.5 + 0.5) * w;
          const rawY = (-tmpVec.y * 0.5 + 0.5) * h;
          const placeLeft = rawX > w * 0.55;
          const clampedX = Math.max(16, Math.min(w - 16, rawX + (placeLeft ? -22 : 22)));
          const clampedY = Math.max(66, Math.min(h - 62, rawY));
          popupRef.current.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(${placeLeft ? "-100%" : "0%"}, -50%)`;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 460;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onCanvasHover);
      dom.removeEventListener("pointerleave", onPointerLeave);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointermove", onDragMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
  }, []);

  const active = CARRIER_LOCI[selectedIdx];
  const popupLocus = CARRIER_LOCI[hoveredIdx !== null ? hoveredIdx : selectedIdx];
  const isShowingWt = viewMode === "diff" && showWildtype;

  return (
    <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      {/* Left: Interactive 3D B-DNA Stage */}
      <div className="lg:col-span-6 relative rounded-xl border border-[#e5e7eb] bg-[#fafafa] overflow-hidden">
        {/* Top-left strand orientation badge */}
        <div className="absolute top-3 left-3 z-20 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-[#ffffff]/90 backdrop-blur border border-[#e5e7eb] text-[10px] font-mono text-[#171717]">
            5&apos; → 3&apos; B-DNA
          </span>
        </div>

        {/* Bottom-left Mode Switcher Pill Bar */}
        <div className="absolute bottom-12 left-3 z-20 flex items-center gap-1 p-1 rounded-lg bg-[#ffffff]/92 backdrop-blur border border-[#e5e7eb] shadow-xs">
          {(
            [
              { id: "watermark", label: "Watermark" },
              { id: "diff", label: "WT ↔ Stamp" },
              { id: "xray", label: "X-Ray" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                viewMode === m.id
                  ? "bg-[#171717] text-[#ffffff]"
                  : "text-[#6b7280] hover:text-[#171717]"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Diff mode toggle button (bottom-right of canvas) */}
        {viewMode === "diff" && (
          <button
            type="button"
            onClick={() => setShowWildtype((w) => !w)}
            className={`absolute bottom-12 right-3 z-20 px-2.5 py-1 rounded-lg border text-[10px] font-mono font-medium transition-colors cursor-pointer shadow-xs ${
              isShowingWt
                ? "bg-[#f0f9ff] border-[#0ea5e9] text-[#0369a1]"
                : "bg-[#fff7ed] border-[#f97316] text-[#c2410c]"
            }`}
          >
            {isShowingWt ? "Showing: Wildtype (Click to Stamp)" : "Showing: Stamped (Click for WT)"}
          </button>
        )}

        {/* Three.js Canvas Mount */}
        <div
          ref={mountRef}
          className="w-full h-[380px] cursor-grab active:cursor-grabbing"
          title="Drag to rotate · Scroll to zoom · Click any coral codon"
        />

        {/* Single Hover/Click Popup Anchored Beside Active Carrier Node */}
        <div
          ref={popupRef}
          className={`absolute top-0 left-0 z-30 w-56 p-2.5 rounded-xl bg-[#ffffff]/96 backdrop-blur border shadow-md text-left transition-opacity duration-200 ${
            isShowingWt ? "border-[#0ea5e9]" : "border-[#f97316]"
          } ${
            hoveredIdx !== null || showPopup ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className={`font-semibold ${isShowingWt ? "text-[#0284c7]" : "text-[#f97316]"}`}>
              Codon #{popupLocus.pos}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[#6b7280]">{popupLocus.byteHex}</span>
              {showPopup && hoveredIdx === null && (
                <button
                  type="button"
                  onClick={() => setShowPopup(false)}
                  className="text-[#6b7280] hover:text-[#171717] cursor-pointer"
                  aria-label="Close codon popup"
                >
                  ×
                </button>
              )}
            </div>
          </div>
          <div className="text-xs font-mono font-semibold text-[#171717] mt-1">
            {popupLocus.wt} →{" "}
            <span className={isShowingWt ? "text-[#0284c7]" : "text-[#f97316]"}>{popupLocus.st}</span>
            <span className="font-sans font-normal text-[#6b7280] ml-1.5">
              ({popupLocus.aa.split(" ")[0]})
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[#6b7280]">
            <span>
              {isShowingWt
                ? `${popupLocus.wobbleFrom}≡${popupLocus.complementFrom} (3 H-bonds)`
                : `${popupLocus.wobbleTo}=${popupLocus.complementTo} (2 H-bonds)`}
            </span>
            <span className="text-[#16a34a] font-medium">ΔAA = 0</span>
          </div>
          <p className="text-[10px] text-[#6b7280] mt-1 leading-snug">
            {popupLocus.tag} · {popupLocus.metric}
          </p>
        </div>

        {/* Bottom Legend & Selected Summary */}
        <div className="px-4 py-2.5 border-t border-[#e5e7eb] bg-[#ffffff] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b7280]">
          <div className="flex items-center gap-3">
            <span>
              Selected: <strong className="font-mono text-[#171717]">Codon #{active.pos}</strong>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono">
              <span className="inline-block w-2 h-2 rounded-full bg-[#f97316]" /> Carrier
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono">
              <span className="inline-block w-2 h-2 rounded-full bg-[#94a3b8]" /> H-Bonds
            </span>
          </div>
          <span className="font-mono text-[#f97316] font-medium">
            Payload {active.byteHex} · {active.metric}
          </span>
        </div>
      </div>

      {/* Right: Product Value & How HelixSign Engineers Provenance */}
      <div className="lg:col-span-6 space-y-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#f97316] block mb-1">
            Synonymous Steganography · How It&apos;s Built
          </span>
          <h3 className="text-lg font-semibold text-[#171717] tracking-tight">
            Cryptographic IP ownership, engineered into the wobble base
          </h3>
          <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
            HelixSign embeds a signed 64-bit provenance payload (Owner · Project · Batch · MAC) across HKDF-keyed 3rd-position wobble bases, protected by Reed-Solomon <span className="font-mono text-[#171717]">RS(16,8)</span> over GF(256) and sampled by a distribution-preserving embedder (DPE) to match native <span className="italic">E. coli</span> codon statistics.
          </p>
        </div>

        {/* Selectable Carrier Loci */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CARRIER_LOCI.map((locus, idx) => (
            <button
              key={locus.pos}
              type="button"
              onClick={() => handleSelectLocus(idx)}
              className={`p-2.5 rounded-lg border text-left transition-all duration-150 cursor-pointer ${
                selectedIdx === idx
                  ? "border-[#171717] bg-[#ffffff] shadow-xs"
                  : "border-[#e5e7eb] bg-[#fafafa] hover:bg-[#ffffff]"
              }`}
            >
              <span className="text-[10px] font-mono text-[#6b7280] block">Codon #{locus.pos}</span>
              <span className="text-xs font-mono font-semibold text-[#171717] mt-0.5 block whitespace-nowrap">
                {locus.wt} → <span className="text-[#f97316]">{locus.st}</span>
              </span>
            </button>
          ))}
        </div>

        {/* Active Locus Detailed Explanation Card */}
        <div className="p-4 rounded-xl border border-[#e5e7eb] bg-[#fafafa] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#171717]">
              {active.tag} · {active.aa}
            </span>
            <span className="font-mono text-[11px] text-[#16a34a] bg-[#f0fdf4] border border-[#bbf7d0] px-2 py-0.5 rounded whitespace-nowrap">
              Protein Match: 100%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
            <div className="p-2 rounded-lg bg-[#ffffff] border border-[#e5e7eb]">
              <span className="text-[#6b7280] block text-[10px]">Wobble Edit</span>
              <span className="text-[#171717] font-semibold">
                {active.wt.slice(0, 2)}
                <span className="text-[#6b7280]">{active.wobbleFrom}</span> → {active.st.slice(0, 2)}
                <span className="text-[#f97316]">{active.wobbleTo}</span>
              </span>
            </div>
            <div className="p-2 rounded-lg bg-[#ffffff] border border-[#e5e7eb]">
              <span className="text-[#6b7280] block text-[10px]">Encoded Byte</span>
              <span className="text-[#f97316] font-semibold">{active.byteHex}</span>
            </div>
            <div className="p-2 rounded-lg bg-[#ffffff] border border-[#e5e7eb]">
              <span className="text-[#6b7280] block text-[10px]">Host Fitness</span>
              <span className="text-[#171717] font-semibold">{active.metric}</span>
            </div>
          </div>

          {/* Synonymous Degeneracy Manifold Strip */}
          <div className="p-2.5 rounded-lg bg-[#ffffff] border border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono text-[#6b7280]">
              Synonymous Manifold ({active.aa.split(" ")[0]}):
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {active.synonyms.map((codon) => {
                const isWtCodon = codon === active.wt;
                const isStCodon = codon === active.st;
                return (
                  <span
                    key={codon}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                      isStCodon
                        ? "bg-[#fff7ed] border-[#f97316] text-[#f97316] font-semibold"
                        : isWtCodon
                          ? "bg-[#f4f4f5] border-[#171717] text-[#171717] font-semibold"
                          : "bg-[#fafafa] border-[#e5e7eb] text-[#9ca3af]"
                    }`}
                  >
                    {codon}
                    {isWtCodon ? " (WT)" : isStCodon ? " (Stamp)" : ""}
                  </span>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-[#6b7280] leading-relaxed">{active.story}</p>
        </div>

        {/* Direct Product Conversion Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Link
            href="/stamp"
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs font-medium transition-colors"
          >
            Stamp a Construct →
          </Link>
          <Link
            href="/verify"
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#e5e7eb] bg-[#ffffff] hover:bg-[#fafafa] text-[#171717] text-xs font-medium transition-colors"
          >
            Verify &amp; Trace Sample
          </Link>
        </div>
      </div>
    </div>
  );
}
