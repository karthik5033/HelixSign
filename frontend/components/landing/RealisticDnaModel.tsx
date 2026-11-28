"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const CARRIER_LOCI = [
  {
    bpIndex: 4,
    pos: 14,
    wt: "GAG",
    st: "GAA",
    wobbleFrom: "G",
    wobbleTo: "A",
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
    byteHex: "0x3B",
    aa: "Leucine (Leu / L)",
    tag: "Project Byte 2",
    metric: "Host Matched",
    story:
      "WGAN-GP realism refinement preserves natural E. coli k-mer frequencies so biosecurity 1D-CNN & XGBoost detectors score it like wild-type DNA.",
  },
  {
    bpIndex: 12,
    pos: 42,
    wt: "GTG",
    st: "GTA",
    wobbleFrom: "G",
    wobbleTo: "A",
    byteHex: "0xA4",
    aa: "Valine (Val / V)",
    tag: "ECC Parity 0xA4",
    metric: "t = 4 symbols",
    story:
      "Reed-Solomon RS(16,8) Galois Field parity allows full watermark recovery even if up to 5% of bases suffer sequencing errors or mutations.",
  },
  {
    bpIndex: 16,
    pos: 58,
    wt: "GCG",
    st: "GCA",
    wobbleFrom: "G",
    wobbleTo: "A",
    byteHex: "0x19",
    aa: "Alanine (Ala / A)",
    tag: "Batch Checksum",
    metric: "< 1s Verify",
    story:
      "Acts as an integrity anchor in the registry, letting forensic verification trace leaked or cloned constructs in under one second.",
  },
] as const;

export function RealisticDnaModel() {
  const mountRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showPopup, setShowPopup] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const selectedRef = useRef<number>(0);
  const hoveredRef = useRef<number | null>(null);
  const showPopupRef = useRef<boolean>(false);
  const pausedRef = useRef<boolean>(false);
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
    pausedRef.current = isPaused;
  }, [isPaused]);

  const handleSelectLocus = (idx: number, openPopup = true) => {
    setSelectedIdx(idx);
    if (openPopup) setShowPopup(true);
    focusTriggerRef.current?.(idx);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 13.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Clean studio lighting tuned for light Notus surface
    const ambient = new THREE.AmbientLight(0xffffff, 1.05);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(6, 10, 10);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf4f4f5, 0.8);
    fillLight.position.set(-8, -4, 6);
    scene.add(fillLight);

    const coralRimLight = new THREE.DirectionalLight(0xffedd5, 0.75);
    coralRimLight.position.set(0, 5, -10);
    scene.add(coralRimLight);

    // B-DNA Group
    const dnaGroup = new THREE.Group();
    dnaGroup.rotation.z = -0.2;
    scene.add(dnaGroup);

    const numPairs = 22;
    const radius = 1.42;
    const risePerBp = 0.42;
    const twistPerBp = (34.3 * Math.PI) / 180;
    const grooveOffset = 2.35;

    const strand1Pts: THREE.Vector3[] = [];
    const strand2Pts: THREE.Vector3[] = [];

    // App-matched palette: warm zinc/slate strands + coral carrier accents
    const phosphateMat1 = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      roughness: 0.32,
      metalness: 0.12,
    });
    const phosphateMat2 = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.36,
      metalness: 0.08,
    });
    const baseNeutralMatA = new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      roughness: 0.38,
      metalness: 0.04,
    });
    const baseNeutralMatB = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.38,
      metalness: 0.04,
    });
    const carrierMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.25,
      metalness: 0.08,
      emissive: 0xf97316,
      emissiveIntensity: 0.18,
    });
    const carrierSelectedMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.18,
      metalness: 0.12,
      emissive: 0xf97316,
      emissiveIntensity: 0.48,
    });

    const sphereGeo = new THREE.SphereGeometry(0.145, 22, 22);
    const carrierSphereGeo = new THREE.SphereGeometry(0.185, 24, 24);
    const carrierMap = new Map<number, number>();
    CARRIER_LOCI.forEach((c, idx) => carrierMap.set(c.bpIndex, idx));

    const carrierMeshes: Array<{
      idx: number;
      anchor: THREE.Object3D;
      theta: number;
      meshes: THREE.Mesh[];
    }> = [];
    const clickableMeshes: THREE.Mesh[] = [];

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

      const s1 = new THREE.Mesh(isCarrier ? carrierSphereGeo : sphereGeo, isCarrier ? carrierMat : phosphateMat1);
      s1.position.copy(p1);
      dnaGroup.add(s1);

      const s2 = new THREE.Mesh(isCarrier ? carrierSphereGeo : sphereGeo, isCarrier ? carrierMat : phosphateMat2);
      s2.position.copy(p2);
      dnaGroup.add(s2);

      const dir = new THREE.Vector3().subVectors(p2, p1);
      const dist = dir.length();
      const halfLen = dist * 0.44;
      const rungRadius = isCarrier ? 0.088 : 0.058;
      const rungGeo = new THREE.CylinderGeometry(rungRadius, rungRadius, halfLen, 14);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());

      const m1 = new THREE.Mesh(rungGeo, isCarrier ? carrierMat : baseNeutralMatA);
      m1.position.copy(p1).addScaledVector(dir, 0.24);
      m1.quaternion.copy(quat);
      dnaGroup.add(m1);

      const m2 = new THREE.Mesh(rungGeo, isCarrier ? carrierMat : baseNeutralMatB);
      m2.position.copy(p1).addScaledVector(dir, 0.76);
      m2.quaternion.copy(quat);
      dnaGroup.add(m2);

      if (isCarrier && carrierIdx !== undefined) {
        // Midpoint anchor for smooth floating callout projection
        const anchor = new THREE.Object3D();
        anchor.position.copy(p1).addScaledVector(dir, 0.5);
        dnaGroup.add(anchor);

        const groupMeshes = [s1, s2, m1, m2];
        groupMeshes.forEach((m) => {
          m.userData.carrierIdx = carrierIdx;
          clickableMeshes.push(m);
        });

        // Generous invisible raycast hit spheres for effortless hover/click targeting
        const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
        const hitGeo = new THREE.SphereGeometry(0.36, 12, 12);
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
        });
      }
    }

    // Smooth sugar-phosphate backbone tubes
    const curve1 = new THREE.CatmullRomCurve3(strand1Pts);
    const curve2 = new THREE.CatmullRomCurve3(strand2Pts);
    const tube1 = new THREE.Mesh(new THREE.TubeGeometry(curve1, 100, 0.068, 12, false), phosphateMat1);
    const tube2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, 100, 0.068, 12, false), phosphateMat2);
    dnaGroup.add(tube1, tube2);

    // Smooth camera/rotation focus target when clicking a locus
    let targetRotY: number | null = null;
    focusTriggerRef.current = (idx: number) => {
      const targetItem = carrierMeshes.find((c) => c.idx === idx);
      if (!targetItem) return;
      // Rotate helix so the selected carrier rung faces the front camera smoothly
      const desired = -targetItem.theta + Math.PI * 0.5;
      const current = dnaGroup.rotation.y;
      const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
      targetRotY = current + delta;
    };

    // Pointer drag + raycast click interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;
    const idleRotVelY = 0.0042;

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
      dnaGroup.rotation.x = Math.max(-0.45, Math.min(0.45, dnaGroup.rotation.x + dy * 0.005));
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

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onCanvasHover);
    dom.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", onPointerUp);

    const tmpVec = new THREE.Vector3();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);

      if (!isDragging) {
        if (targetRotY !== null) {
          const diff = targetRotY - dnaGroup.rotation.y;
          dnaGroup.rotation.y += diff * 0.12;
          if (Math.abs(diff) < 0.004) {
            dnaGroup.rotation.y = targetRotY;
            targetRotY = null;
          }
        } else if (!pausedRef.current) {
          dnaGroup.rotation.y += idleRotVelY;
        }
      }

      const w = container.clientWidth || 460;
      const h = container.clientHeight || 360;
      const activeBallIdx = hoveredRef.current !== null ? hoveredRef.current : selectedRef.current;

      // Highlight hovered/selected orange ball & smoothly position single popup beside that ball
      for (const item of carrierMeshes) {
        const isHighlighted = item.idx === activeBallIdx;
        const mat = isHighlighted ? carrierSelectedMat : carrierMat;
        const targetScale = isHighlighted ? 1.2 : 1.0;
        for (const m of item.meshes) {
          if (m.material !== mat) m.material = mat;
          m.scale.lerp(new THREE.Vector3(targetScale, 1, targetScale), 0.15);
        }

        if (isHighlighted && popupRef.current) {
          item.anchor.getWorldPosition(tmpVec);
          tmpVec.project(camera);
          const rawX = (tmpVec.x * 0.5 + 0.5) * w;
          const rawY = (-tmpVec.y * 0.5 + 0.5) * h;
          const placeLeft = rawX > w * 0.55;
          const clampedX = Math.max(16, Math.min(w - 16, rawX + (placeLeft ? -20 : 20)));
          const clampedY = Math.max(58, Math.min(h - 52, rawY));
          popupRef.current.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(${placeLeft ? "-100%" : "0%"}, -50%)`;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 460;
      const h = container.clientHeight || 360;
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
      window.removeEventListener("pointermove", onDragMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
  }, []);

  const active = CARRIER_LOCI[selectedIdx];
  const popupLocus = CARRIER_LOCI[hoveredIdx !== null ? hoveredIdx : selectedIdx];

  return (
    <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      {/* Left: Interactive 3D B-DNA Stage with Floating Callouts */}
      <div className="lg:col-span-6 relative rounded-xl border border-[#e5e7eb] bg-[#fafafa] overflow-hidden">
        {/* Top-left strand & orientation badge */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-[#ffffff]/90 backdrop-blur border border-[#e5e7eb] text-[10px] font-mono text-[#171717]">
            5&apos; → 3&apos; B-DNA
          </span>
          <span className="px-2 py-0.5 rounded-md bg-[#fff7ed]/95 border border-[#f97316]/30 text-[10px] font-mono text-[#f97316]">
            Hover or click an orange node
          </span>
        </div>

        {/* Top-right Pause / Spin control */}
        <button
          type="button"
          onClick={() => setIsPaused((p) => !p)}
          className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-md bg-[#ffffff]/90 hover:bg-[#ffffff] border border-[#e5e7eb] text-[10px] font-mono text-[#6b7280] hover:text-[#171717] transition-colors cursor-pointer"
        >
          {isPaused ? "Resume Spin" : "Pause Spin"}
        </button>

        {/* Three.js Canvas Mount */}
        <div
          ref={mountRef}
          className="w-full h-[350px] cursor-grab active:cursor-grabbing"
          title="Drag to rotate or click any coral codon"
        />

        {/* Single Hover/Click Popup Anchored Beside the Active Orange Ball */}
        <div
          ref={popupRef}
          className={`absolute top-0 left-0 z-30 w-52 p-2.5 rounded-xl bg-[#ffffff]/96 backdrop-blur border border-[#f97316] shadow-md text-left transition-opacity duration-200 ${
            hoveredIdx !== null || showPopup ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className="font-semibold text-[#f97316]">Codon #{popupLocus.pos}</span>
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
            {popupLocus.wt} → <span className="text-[#f97316]">{popupLocus.st}</span>
            <span className="font-sans font-normal text-[#6b7280] ml-1.5">({popupLocus.aa.split(" ")[0]})</span>
          </div>
          <p className="text-[10px] text-[#6b7280] mt-1 leading-snug">
            {popupLocus.tag} · {popupLocus.metric}
          </p>
        </div>

        {/* Bottom-left live selected overlay */}
        <div className="px-4 py-2.5 border-t border-[#e5e7eb] bg-[#ffffff] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b7280]">
          <span>
            Selected: <strong className="font-mono text-[#171717]">Codon #{active.pos}</strong> ({active.aa.split(" ")[0]})
          </span>
          <span className="font-mono text-[#f97316] font-medium">
            Payload {active.byteHex} · {active.metric}
          </span>
        </div>
      </div>

      {/* Right: Product Story & Interactive Carrier Codon Proof */}
      <div className="lg:col-span-6 space-y-4">
        <div>
          <span className="text-xs font-medium text-[#f97316] block mb-1">
            Interactive Codon Map
          </span>
          <h3 className="text-lg font-semibold text-[#171717] tracking-tight">
            Your ownership ID lives inside redundant DNA letters
          </h3>
          <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
            Click any coral node on the 3D helix or select a carrier codon below. HelixSign swaps only the 3rd wobble base so the translated protein stays 100% identical.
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
            <span className="font-mono text-[11px] text-[#171717] bg-[#ffffff] border border-[#e5e7eb] px-2 py-0.5 rounded whitespace-nowrap">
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

          <p className="text-xs text-[#6b7280] leading-relaxed">{active.story}</p>
        </div>
      </div>
    </div>
  );
}
