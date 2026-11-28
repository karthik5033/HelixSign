"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const CARRIER_LOCI = [
  {
    bpIndex: 4,
    pos: 14,
    wt: "GAG",
    st: "GAA",
    aa: "Glutamate (E)",
    tag: "Owner ID Byte 1",
    story: "Swaps 1 wobble base so the gene stores your lab ID while producing the exact same protein.",
  },
  {
    bpIndex: 8,
    pos: 28,
    wt: "CTG",
    st: "CTA",
    aa: "Leucine (L)",
    tag: "Project Byte 2",
    story: "Preserves host codon frequency so screening tools cannot tell it apart from natural DNA.",
  },
  {
    bpIndex: 12,
    pos: 42,
    wt: "GTG",
    st: "GTA",
    aa: "Valine (V)",
    tag: "ECC Parity 0xA4",
    story: "Reed-Solomon parity lets you recover the watermark even if 5% of the DNA mutates.",
  },
  {
    bpIndex: 16,
    pos: 58,
    wt: "GCG",
    st: "GCA",
    aa: "Alanine (A)",
    tag: "Batch Checksum",
    story: "Verifies sample authenticity from sequencing reads in under a second.",
  },
];

export function RealisticDnaModel() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const selectedRef = useRef<number>(0);

  useEffect(() => {
    selectedRef.current = selectedIdx;
  }, [selectedIdx]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 460;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 13.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Studio 3-point lighting for crisp white-background molecular rendering
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(6, 10, 10);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf3f4f6, 0.7);
    fillLight.position.set(-8, -4, 6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffe4de, 0.6);
    rimLight.position.set(0, 6, -10);
    scene.add(rimLight);

    // B-DNA Group (tilted slightly for natural 3D perspective)
    const dnaGroup = new THREE.Group();
    dnaGroup.rotation.z = -0.22;
    scene.add(dnaGroup);

    const numPairs = 22;
    const radius = 1.45;
    const risePerBp = 0.42;
    const twistPerBp = (34.3 * Math.PI) / 180; // Real B-DNA 34.3 deg twist
    const grooveOffset = 2.35; // Asymmetric major/minor groove angle

    const strand1Pts: THREE.Vector3[] = [];
    const strand2Pts: THREE.Vector3[] = [];

    const phosphateMat1 = new THREE.MeshStandardMaterial({
      color: 0x171717,
      roughness: 0.28,
      metalness: 0.15,
    });
    const phosphateMat2 = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.32,
      metalness: 0.1,
    });
    const baseNeutralMatA = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.35,
      metalness: 0.05,
    });
    const baseNeutralMatB = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.35,
      metalness: 0.05,
    });
    const carrierMat = new THREE.MeshStandardMaterial({
      color: 0xe87a64,
      roughness: 0.25,
      metalness: 0.1,
      emissive: 0xe87a64,
      emissiveIntensity: 0.15,
    });
    const carrierSelectedMat = new THREE.MeshStandardMaterial({
      color: 0xd96852,
      roughness: 0.2,
      metalness: 0.15,
      emissive: 0xe87a64,
      emissiveIntensity: 0.35,
    });

    const sphereGeo = new THREE.SphereGeometry(0.16, 20, 20);
    const carrierMap = new Map<number, number>();
    CARRIER_LOCI.forEach((c, idx) => carrierMap.set(c.bpIndex, idx));

    const carrierMeshes: Array<{ idx: number; meshes: THREE.Mesh[] }> = [];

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

      // Phosphate backbone spheres
      const s1 = new THREE.Mesh(sphereGeo, isCarrier ? carrierMat : phosphateMat1);
      s1.position.copy(p1);
      dnaGroup.add(s1);

      const s2 = new THREE.Mesh(sphereGeo, isCarrier ? carrierMat : phosphateMat2);
      s2.position.copy(p2);
      dnaGroup.add(s2);

      // Two-half nucleotide base pair rung with central H-bond gap
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const dist = dir.length();
      const halfLen = dist * 0.44;
      const rungGeo = new THREE.CylinderGeometry(isCarrier ? 0.085 : 0.065, isCarrier ? 0.085 : 0.065, halfLen, 14);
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
        carrierMeshes.push({ idx: carrierIdx, meshes: [s1, s2, m1, m2] });
      }
    }

    // Smooth sugar-phosphate backbone tubes
    const curve1 = new THREE.CatmullRomCurve3(strand1Pts);
    const curve2 = new THREE.CatmullRomCurve3(strand2Pts);
    const tube1 = new THREE.Mesh(
      new THREE.TubeGeometry(curve1, 100, 0.075, 12, false),
      phosphateMat1
    );
    const tube2 = new THREE.Mesh(
      new THREE.TubeGeometry(curve2, 100, 0.075, 12, false),
      phosphateMat2
    );
    dnaGroup.add(tube1, tube2);

    // Drag to rotate interaction
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let rotVelY = 0.006;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      dnaGroup.rotation.y += dx * 0.01;
      dnaGroup.rotation.x = Math.max(-0.5, Math.min(0.5, dnaGroup.rotation.x + dy * 0.005));
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isDragging) {
        dnaGroup.rotation.y += rotVelY;
      }
      // Highlight active selected carrier locus
      for (const item of carrierMeshes) {
        const mat = item.idx === selectedRef.current ? carrierSelectedMat : carrierMat;
        for (const m of item.meshes) {
          if (m.material !== mat) m.material = mat;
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
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
    };
  }, []);

  const active = CARRIER_LOCI[selectedIdx];

  return (
    <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
      {/* Left: Realistic 3D B-DNA Stage */}
      <div className="lg:col-span-6 relative rounded-xl border border-[#e5e7eb] bg-[#fafafa] overflow-hidden">
        <div
          ref={mountRef}
          className="w-full h-[340px] cursor-grab active:cursor-grabbing"
          title="Drag to rotate 3D DNA molecule"
        />
        <div className="px-4 py-2.5 border-t border-[#e5e7eb] bg-[#ffffff] flex items-center justify-between text-[11px] text-[#6b7280]">
          <span>Drag to inspect 3D B-DNA double helix</span>
          <span className="font-mono text-[#e87a64] font-medium">Coral rungs = watermarked codons</span>
        </div>
      </div>

      {/* Right: Product Story & Interactive Carrier Codon Proof */}
      <div className="lg:col-span-6 space-y-4">
        <div>
          <span className="text-xs font-medium text-[#e87a64] block mb-1">
            How It Works
          </span>
          <h3 className="text-lg font-semibold text-[#171717] tracking-tight">
            Your ownership ID lives inside redundant DNA letters
          </h3>
          <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
            Multiple codons encode the exact same amino acid. HelixSign swaps a few wobble bases to store your cryptographic lab ID — so the organism behaves identically, while you can prove ownership from any sequenced sample.
          </p>
        </div>

        {/* Selectable Carrier Loci */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CARRIER_LOCI.map((locus, idx) => (
            <button
              key={locus.pos}
              onClick={() => setSelectedIdx(idx)}
              className={`p-2.5 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                selectedIdx === idx
                  ? "border-[#171717] bg-[#ffffff]"
                  : "border-[#e5e7eb] bg-[#fafafa] hover:bg-[#ffffff]"
              }`}
            >
              <span className="text-[10px] font-mono text-[#6b7280] block">Codon #{locus.pos}</span>
              <span className="text-xs font-mono font-semibold text-[#171717] mt-0.5 block">
                {locus.wt} → <span className="text-[#e87a64]">{locus.st}</span>
              </span>
            </button>
          ))}
        </div>

        {/* Active Locus Explanation Card */}
        <div className="p-4 rounded-xl border border-[#e5e7eb] bg-[#fafafa] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#171717]">
              {active.tag} · {active.aa}
            </span>
            <span className="font-mono text-[11px] text-[#6b7280] bg-[#ffffff] border border-[#e5e7eb] px-2 py-0.5 rounded">
              Protein Match: 100%
            </span>
          </div>
          <p className="text-xs text-[#6b7280] leading-relaxed">{active.story}</p>
        </div>
      </div>
    </div>
  );
}
