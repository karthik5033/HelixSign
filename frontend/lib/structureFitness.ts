/**
 * Structural & geometric fitness metrics proving coordinate watermarking
 * preserves protein stereochemistry and 3D mesh geometry.
 */

import { atomKey, type Atom, type Mesh, type Structure } from "./structureFormats.ts";

export interface RamachandranPoint {
  resSeq: number;
  chainID: string;
  phiOrig: number;
  psiOrig: number;
  phiStamped: number;
  psiStamped: number;
}

export interface ProteinFitnessMetrics {
  kind: "protein";
  rmsdAll: number;
  rmsdCA: number;
  maxDisplacement: number;
  bondLengthMaxDelta: number;
  phiPsiMaxDeltaDeg: number;
  clashCountBefore: number;
  clashCountAfter: number;
  secondaryStructureChanged: number;
  residueCount: number;
  perAtomDisplacement: Float32Array;
  ramachandranPoints: RamachandranPoint[];
  bondLengthDeltas: number[];
}

export interface MeshFitnessMetrics {
  kind: "mesh";
  vertexRmsd: number;
  maxDisplacement: number;
  surfaceAreaBefore: number;
  surfaceAreaAfter: number;
  volumeBefore: number;
  volumeAfter: number;
  maxNormalAngleDeg: number;
  perVertexDisplacement: Float32Array;
}

export type FitnessMetrics = ProteinFitnessMetrics | MeshFitnessMetrics;

export interface FitnessVerdict {
  pass: boolean;
  summary: string;
  details: string[];
}

function isStructure(x: Structure | Mesh): x is Structure {
  return "atoms" in x;
}

function dist(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dihedralDeg(
  p0: { x: number; y: number; z: number },
  p1: { x: number; y: number; z: number },
  p2: { x: number; y: number; z: number },
  p3: { x: number; y: number; z: number },
): number {
  const b0x = p0.x - p1.x, b0y = p0.y - p1.y, b0z = p0.z - p1.z;
  const b1x = p2.x - p1.x, b1y = p2.y - p1.y, b1z = p2.z - p1.z;
  const b2x = p3.x - p2.x, b2y = p3.y - p2.y, b2z = p3.z - p2.z;

  const b1Len = Math.hypot(b1x, b1y, b1z) || 1;
  const ux = b1x / b1Len, uy = b1y / b1Len, uz = b1z / b1Len;

  const dot0 = b0x * ux + b0y * uy + b0z * uz;
  const vx = b0x - dot0 * ux, vy = b0y - dot0 * uy, vz = b0z - dot0 * uz;

  const dot2 = b2x * ux + b2y * uy + b2z * uz;
  const wx = b2x - dot2 * ux, wy = b2y - dot2 * uy, wz = b2z - dot2 * uz;

  const x = vx * wx + vy * wy + vz * wz;
  const cux = uy * vz - uz * vy;
  const cuy = uz * vx - ux * vz;
  const cuz = ux * vy - uy * vx;
  const y = cux * wx + cuy * wy + cuz * wz;

  return (Math.atan2(y, x) * 180) / Math.PI;
}

function angleDeltaDeg(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

type SsClass = "helix" | "sheet" | "coil";

function classifySs(phi: number | null, psi: number | null): SsClass {
  if (phi === null || psi === null) return "coil";
  if (phi >= -140 && phi <= -30 && psi >= -80 && psi <= 10) return "helix";
  if (phi >= -180 && phi <= -60 && (psi >= 80 || psi <= -150)) return "sheet";
  return "coil";
}

function extractBackboneResidues(atoms: Atom[]) {
  const map = new Map<
    string,
    { chainID: string; resSeq: number; N?: Atom; CA?: Atom; C?: Atom }
  >();
  for (const a of atoms) {
    if (a.recordType !== "ATOM") continue;
    if (a.name !== "N" && a.name !== "CA" && a.name !== "C") continue;
    if (a.altLoc && a.altLoc !== "A") continue;
    const rk = `${a.chainID}:${a.resSeq}${a.iCode}`;
    let entry = map.get(rk);
    if (!entry) {
      entry = { chainID: a.chainID, resSeq: a.resSeq };
      map.set(rk, entry);
    }
    if (a.name === "N") entry.N = a;
    if (a.name === "CA") entry.CA = a;
    if (a.name === "C") entry.C = a;
  }
  return Array.from(map.values());
}

function compareProteins(orig: Structure, stamped: Structure): ProteinFitnessMetrics {
  const n = orig.atoms.length;
  const stampedMap = new Map<string, Atom>();
  for (const a of stamped.atoms) {
    stampedMap.set(atomKey(a), a);
  }

  const perAtomDisplacement = new Float32Array(n);
  let sumSqAll = 0;
  let sumSqCA = 0;
  let countCA = 0;
  let maxDisplacement = 0;

  const matchedStamped: Atom[] = [];
  for (let i = 0; i < n; i++) {
    const a = orig.atoms[i];
    const b =
      i < stamped.atoms.length && atomKey(stamped.atoms[i]) === atomKey(a)
        ? stamped.atoms[i]
        : (stampedMap.get(atomKey(a)) ?? a);
    matchedStamped.push(b);

    const d = dist(a, b);
    perAtomDisplacement[i] = d;
    sumSqAll += d * d;
    if (d > maxDisplacement) maxDisplacement = d;
    if (a.name === "CA") {
      sumSqCA += d * d;
      countCA++;
    }
  }

  const rmsdAll = n > 0 ? Math.sqrt(sumSqAll / n) : 0;
  const rmsdCA = countCA > 0 ? Math.sqrt(sumSqCA / countCA) : 0;

  // Heavy atoms for bond & clash checks
  const heavyIdx: number[] = [];
  for (let i = 0; i < n; i++) {
    if (orig.atoms[i].element.trim().toUpperCase() !== "H") {
      heavyIdx.push(i);
    }
  }

  const bondedPairs = new Set<string>();
  const bondLengthDeltas: number[] = [];
  let bondLengthMaxDelta = 0;
  let clashCountBefore = 0;
  let clashCountAfter = 0;

  // 2.5 A spatial hash grid so bond (<1.9 A) & clash (<2.2 A) checks run in O(N) even on 4HHB
  const CELL = 2.5;
  const grid = new Map<string, number[]>();
  for (let ii = 0; ii < heavyIdx.length; ii++) {
    const i = heavyIdx[ii];
    const a = orig.atoms[i];
    const cx = Math.floor(a.x / CELL);
    const cy = Math.floor(a.y / CELL);
    const cz = Math.floor(a.z / CELL);
    const key = `${cx},${cy},${cz}`;
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(i);
  }

  for (let ii = 0; ii < heavyIdx.length; ii++) {
    const i = heavyIdx[ii];
    const ai = orig.atoms[i];
    const bi = matchedStamped[i];
    const cx = Math.floor(ai.x / CELL);
    const cy = Math.floor(ai.y / CELL);
    const cz = Math.floor(ai.z / CELL);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const aj = orig.atoms[j];
            const bj = matchedStamped[j];

            const dOrig = dist(ai, aj);
            const sameRes =
              ai.chainID === aj.chainID && ai.resSeq === aj.resSeq && ai.iCode === aj.iCode;
            const isPeptideCN =
              ai.chainID === aj.chainID &&
              ((ai.name === "C" && aj.name === "N" && aj.resSeq === ai.resSeq + 1) ||
                (ai.name === "N" && aj.name === "C" && ai.resSeq === aj.resSeq + 1));

            if (dOrig > 0 && dOrig < 1.9 && (sameRes || isPeptideCN)) {
              bondedPairs.add(`${i}:${j}`);
              const dStamp = dist(bi, bj);
              const delta = Math.abs(dStamp - dOrig);
              bondLengthDeltas.push(delta);
              if (delta > bondLengthMaxDelta) bondLengthMaxDelta = delta;
              continue;
            }

            if (sameRes && ai.altLoc && aj.altLoc && ai.altLoc !== aj.altLoc) continue;
            if (dOrig < 2.2) clashCountBefore++;
            if (dist(bi, bj) < 2.2) clashCountAfter++;
          }
        }
      }
    }
  }

  // Phi/Psi dihedrals & DSSP-lite secondary structure
  const resOrig = extractBackboneResidues(orig.atoms);
  const resStamp = extractBackboneResidues(matchedStamped);
  const ramachandranPoints: RamachandranPoint[] = [];
  let phiPsiMaxDeltaDeg = 0;
  let secondaryStructureChanged = 0;

  for (let i = 0; i < resOrig.length && i < resStamp.length; i++) {
    const prevO = i > 0 ? resOrig[i - 1] : null;
    const currO = resOrig[i];
    const nextO = i + 1 < resOrig.length ? resOrig[i + 1] : null;

    const prevS = i > 0 ? resStamp[i - 1] : null;
    const currS = resStamp[i];
    const nextS = i + 1 < resStamp.length ? resStamp[i + 1] : null;

    let phiO: number | null = null;
    let phiS: number | null = null;
    if (
      prevO?.C &&
      currO.N &&
      currO.CA &&
      currO.C &&
      prevO.chainID === currO.chainID &&
      dist(prevO.C, currO.N) < 2.2 &&
      prevS?.C &&
      currS.N &&
      currS.CA &&
      currS.C
    ) {
      phiO = dihedralDeg(prevO.C, currO.N, currO.CA, currO.C);
      phiS = dihedralDeg(prevS.C, currS.N, currS.CA, currS.C);
      const d = angleDeltaDeg(phiO, phiS);
      if (d > phiPsiMaxDeltaDeg) phiPsiMaxDeltaDeg = d;
    }

    let psiO: number | null = null;
    let psiS: number | null = null;
    if (
      currO.N &&
      currO.CA &&
      currO.C &&
      nextO?.N &&
      nextO.chainID === currO.chainID &&
      dist(currO.C, nextO.N) < 2.2 &&
      currS.N &&
      currS.CA &&
      currS.C &&
      nextS?.N
    ) {
      psiO = dihedralDeg(currO.N, currO.CA, currO.C, nextO.N);
      psiS = dihedralDeg(currS.N, currS.CA, currS.C, nextS.N);
      const d = angleDeltaDeg(psiO, psiS);
      if (d > phiPsiMaxDeltaDeg) phiPsiMaxDeltaDeg = d;
    }

    if (classifySs(phiO, psiO) !== classifySs(phiS, psiS)) {
      secondaryStructureChanged++;
    }
    if (phiO !== null && psiO !== null && phiS !== null && psiS !== null) {
      ramachandranPoints.push({
        resSeq: currO.resSeq,
        chainID: currO.chainID,
        phiOrig: phiO,
        psiOrig: psiO,
        phiStamped: phiS,
        psiStamped: psiS,
      });
    }
  }

  return {
    kind: "protein",
    rmsdAll,
    rmsdCA,
    maxDisplacement,
    bondLengthMaxDelta,
    phiPsiMaxDeltaDeg,
    clashCountBefore,
    clashCountAfter,
    secondaryStructureChanged,
    residueCount: resOrig.length,
    perAtomDisplacement,
    ramachandranPoints,
    bondLengthDeltas,
  };
}

function meshAreaVolume(mesh: Mesh): { area: number; volume: number; normals: number[][] } {
  const triCount = Math.floor(mesh.faces.length / 3);
  let area = 0;
  let vol6 = 0;
  const normals: number[][] = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = mesh.faces[t * 3] * 3;
    const i1 = mesh.faces[t * 3 + 1] * 3;
    const i2 = mesh.faces[t * 3 + 2] * 3;

    const x0 = mesh.vertices[i0], y0 = mesh.vertices[i0 + 1], z0 = mesh.vertices[i0 + 2];
    const x1 = mesh.vertices[i1], y1 = mesh.vertices[i1 + 1], z1 = mesh.vertices[i1 + 2];
    const x2 = mesh.vertices[i2], y2 = mesh.vertices[i2 + 1], z2 = mesh.vertices[i2 + 2];

    const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
    const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    area += 0.5 * len;
    normals.push(len > 0 ? [nx / len, ny / len, nz / len] : [0, 0, 1]);

    // Signed volume contribution
    const cx = y1 * z2 - z1 * y2;
    const cy = z1 * x2 - x1 * z2;
    const cz = x1 * y2 - y1 * x2;
    vol6 += x0 * cx + y0 * cy + z0 * cz;
  }

  return { area, volume: Math.abs(vol6) / 6, normals };
}

function compareMeshes(orig: Mesh, stamped: Mesh): MeshFitnessMetrics {
  const nVerts = Math.floor(orig.vertices.length / 3);
  const perVertexDisplacement = new Float32Array(nVerts);
  let sumSq = 0;
  let maxDisplacement = 0;

  for (let i = 0; i < nVerts; i++) {
    const b = i * 3;
    const d = Math.hypot(
      stamped.vertices[b] - orig.vertices[b],
      stamped.vertices[b + 1] - orig.vertices[b + 1],
      stamped.vertices[b + 2] - orig.vertices[b + 2],
    );
    perVertexDisplacement[i] = d;
    sumSq += d * d;
    if (d > maxDisplacement) maxDisplacement = d;
  }

  const vertexRmsd = nVerts > 0 ? Math.sqrt(sumSq / nVerts) : 0;
  const gBefore = meshAreaVolume(orig);
  const gAfter = meshAreaVolume(stamped);
  let maxNormalAngleDeg = 0;

  for (let t = 0; t < gBefore.normals.length && t < gAfter.normals.length; t++) {
    const a = gBefore.normals[t];
    const b = gAfter.normals[t];
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const ang = (Math.acos(dot) * 180) / Math.PI;
    if (ang > maxNormalAngleDeg) maxNormalAngleDeg = ang;
  }

  return {
    kind: "mesh",
    vertexRmsd,
    maxDisplacement,
    surfaceAreaBefore: gBefore.area,
    surfaceAreaAfter: gAfter.area,
    volumeBefore: gBefore.volume,
    volumeAfter: gAfter.volume,
    maxNormalAngleDeg,
    perVertexDisplacement,
  };
}

export function compare(original: Structure, stamped: Structure): ProteinFitnessMetrics;
export function compare(original: Mesh, stamped: Mesh): MeshFitnessMetrics;
export function compare(original: Structure | Mesh, stamped: Structure | Mesh): FitnessMetrics;
export function compare(original: Structure | Mesh, stamped: Structure | Mesh): FitnessMetrics {
  if (isStructure(original) && isStructure(stamped)) {
    return compareProteins(original, stamped);
  }
  if (!isStructure(original) && !isStructure(stamped)) {
    return compareMeshes(original, stamped);
  }
  throw new Error("Cannot compare a protein structure against a 3D mesh.");
}

export function fitnessVerdict(metrics: FitnessMetrics): FitnessVerdict {
  if (metrics.kind === "protein") {
    const okRmsd = metrics.rmsdAll < 0.01;
    const okSs = metrics.secondaryStructureChanged === 0;
    const okClash = metrics.clashCountAfter <= metrics.clashCountBefore;
    const okBond = metrics.bondLengthMaxDelta < 0.02;
    const pass = okRmsd && okSs && okClash && okBond;

    return {
      pass,
      summary: pass
        ? `Structural perturbation is negligible (RMSD ${metrics.rmsdAll.toFixed(4)} Å < 0.01 Å, far below typical 1.5–2.5 Å crystallographic resolution).`
        : `Perturbation exceeds threshold (RMSD ${metrics.rmsdAll.toFixed(4)} Å, SS changes: ${metrics.secondaryStructureChanged}, clashes: ${metrics.clashCountBefore} → ${metrics.clashCountAfter}).`,
      details: [
        `All-atom RMSD: ${metrics.rmsdAll.toFixed(5)} Å (Cα: ${metrics.rmsdCA.toFixed(5)} Å)`,
        `Max bond-length delta: ${metrics.bondLengthMaxDelta.toFixed(5)} Å`,
        `Max φ/ψ dihedral delta: ${metrics.phiPsiMaxDeltaDeg.toFixed(3)}°`,
        `Secondary structure changes: ${metrics.secondaryStructureChanged} / ${metrics.residueCount} residues`,
        `Steric clashes (< 2.2 Å): ${metrics.clashCountBefore} → ${metrics.clashCountAfter}`,
      ],
    };
  }

  const okRmsd = metrics.vertexRmsd < 0.01;
  const okNormal = metrics.maxNormalAngleDeg < 5.0;
  const pass = okRmsd && okNormal;
  return {
    pass,
    summary: pass
      ? `Mesh geometry preserved (vertex RMSD ${metrics.vertexRmsd.toFixed(5)}, max normal shift ${metrics.maxNormalAngleDeg.toFixed(3)}°).`
      : `Mesh perturbation exceeds threshold (vertex RMSD ${metrics.vertexRmsd.toFixed(5)}, max normal shift ${metrics.maxNormalAngleDeg.toFixed(3)}°).`,
    details: [
      `Vertex RMSD: ${metrics.vertexRmsd.toFixed(5)} (max: ${metrics.maxDisplacement.toFixed(5)})`,
      `Surface area: ${metrics.surfaceAreaBefore.toFixed(4)} → ${metrics.surfaceAreaAfter.toFixed(4)}`,
      `Volume: ${metrics.volumeBefore.toFixed(4)} → ${metrics.volumeAfter.toFixed(4)}`,
      `Max face-normal angle change: ${metrics.maxNormalAngleDeg.toFixed(3)}°`,
    ],
  };
}
