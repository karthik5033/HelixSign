/**
 * Deterministic, seeded attack suite and robustness matrix for protein structures
 * and 3D meshes watermarked by lib/meshStego.ts.
 */

import {
  atomKey,
  parseMmcif,
  parsePdb,
  writeMmcif,
  writePdb,
  type Mesh,
  type Structure,
} from "./structureFormats.ts";
import {
  DEFAULT_QIM_DELTA,
  embed,
  rmsdAfterSuperposition,
  verify,
  type Point3,
  type VerifyVerdict,
} from "./meshStego.ts";

function isStructure(x: Structure | Mesh): x is Structure {
  return "atoms" in x;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function cloneInput<T extends Structure | Mesh>(input: T): T {
  if (isStructure(input)) {
    return {
      ...input,
      atoms: input.atoms.map((a) => ({ ...a })),
      entries: input.entries.map((e) => ({ ...e })),
    } as T;
  }
  return {
    ...input,
    vertices: new Float64Array(input.vertices),
    faces: new Uint32Array(input.faces),
    normals: input.normals ? new Float64Array(input.normals) : undefined,
    entries: input.entries ? input.entries.map((e) => ({ ...e })) : undefined,
  } as T;
}

function randomRotationMatrix(rng: () => number): [Point3, Point3, Point3] {
  // Uniform random unit quaternion -> proper 3x3 rotation matrix
  const u1 = rng();
  const u2 = rng() * 2 * Math.PI;
  const u3 = rng() * 2 * Math.PI;
  const sq1 = Math.sqrt(1 - u1);
  const sq2 = Math.sqrt(u1);
  const w = sq1 * Math.sin(u2);
  const x = sq1 * Math.cos(u2);
  const y = sq2 * Math.sin(u3);
  const z = sq2 * Math.cos(u3);

  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

export function rigidTransform<T extends Structure | Mesh>(input: T, seed = 42): T {
  const rng = mulberry32(seed);
  const R = randomRotationMatrix(rng);
  const t: Point3 = [(rng() - 0.5) * 40, (rng() - 0.5) * 40, (rng() - 0.5) * 40];
  const out = cloneInput(input);

  if (isStructure(out)) {
    for (const a of out.atoms) {
      const x = a.x, y = a.y, z = a.z;
      a.x = R[0][0] * x + R[0][1] * y + R[0][2] * z + t[0];
      a.y = R[1][0] * x + R[1][1] * y + R[1][2] * z + t[1];
      a.z = R[2][0] * x + R[2][1] * y + R[2][2] * z + t[2];
    }
  } else {
    for (let i = 0; i < out.vertices.length; i += 3) {
      const x = out.vertices[i], y = out.vertices[i + 1], z = out.vertices[i + 2];
      out.vertices[i] = R[0][0] * x + R[0][1] * y + R[0][2] * z + t[0];
      out.vertices[i + 1] = R[1][0] * x + R[1][1] * y + R[1][2] * z + t[1];
      out.vertices[i + 2] = R[2][0] * x + R[2][1] * y + R[2][2] * z + t[2];
    }
  }
  return out as T;
}

export function gaussianNoise<T extends Structure | Mesh>(input: T, sigma: number, seed = 101): T {
  const rng = mulberry32(seed);
  const out = cloneInput(input);
  if (isStructure(out)) {
    for (const a of out.atoms) {
      a.x += gaussian(rng) * sigma;
      a.y += gaussian(rng) * sigma;
      a.z += gaussian(rng) * sigma;
    }
  } else {
    for (let i = 0; i < out.vertices.length; i++) {
      out.vertices[i] += gaussian(rng) * sigma;
    }
  }
  return out as T;
}

export function roundDecimals<T extends Structure | Mesh>(input: T, decimals = 2): T {
  const factor = Math.pow(10, decimals);
  const rnd = (v: number) => Math.round(v * factor) / factor;
  const out = cloneInput(input);
  if (isStructure(out)) {
    for (const a of out.atoms) {
      a.x = rnd(a.x);
      a.y = rnd(a.y);
      a.z = rnd(a.z);
    }
  } else {
    for (let i = 0; i < out.vertices.length; i++) {
      out.vertices[i] = rnd(out.vertices[i]);
    }
  }
  return out as T;
}

export function cropChains(structure: Structure, keepChains: string[]): Structure {
  const keep = new Set(keepChains);
  const atoms = structure.atoms.filter((a) => keep.has(a.chainID)).map((a) => ({ ...a }));
  return {
    ...structure,
    atoms,
    entries: atoms.map((_, idx) => ({ kind: "atom", atomIndex: idx })),
  };
}

export function cropFraction<T extends Structure | Mesh>(input: T, fraction: number, seed = 202): T {
  const rng = mulberry32(seed);
  if (isStructure(input)) {
    const atoms = input.atoms.filter(() => rng() >= fraction).map((a) => ({ ...a }));
    return {
      ...input,
      atoms,
      entries: atoms.map((_, idx) => ({ kind: "atom", atomIndex: idx })),
    } as T;
  }

  const nVerts = Math.floor(input.vertices.length / 3);
  const keepMap = new Int32Array(nVerts).fill(-1);
  const keptCoords: number[] = [];
  for (let i = 0; i < nVerts; i++) {
    if (rng() >= fraction) {
      keepMap[i] = keptCoords.length / 3;
      keptCoords.push(input.vertices[i * 3], input.vertices[i * 3 + 1], input.vertices[i * 3 + 2]);
    }
  }
  const keptFaces: number[] = [];
  for (let t = 0; t + 2 < input.faces.length; t += 3) {
    const a = keepMap[input.faces[t]];
    const b = keepMap[input.faces[t + 1]];
    const c = keepMap[input.faces[t + 2]];
    if (a !== -1 && b !== -1 && c !== -1) {
      keptFaces.push(a, b, c);
    }
  }
  return {
    ...input,
    vertices: new Float64Array(keptCoords),
    faces: new Uint32Array(keptFaces),
    entries: undefined,
  } as T;
}

export function shuffleOrder<T extends Structure | Mesh>(input: T, seed = 303): T {
  const rng = mulberry32(seed);
  if (isStructure(input)) {
    const atoms = input.atoms.map((a) => ({ ...a }));
    for (let i = atoms.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = atoms[i];
      atoms[i] = atoms[j];
      atoms[j] = tmp;
    }
    return {
      ...input,
      atoms,
      entries: atoms.map((_, idx) => ({ kind: "atom", atomIndex: idx })),
    } as T;
  }

  // Shuffle faces order (shuffling vertex indices breaks key=index unless tracked; shuffle faces)
  const out = cloneInput(input as Mesh);
  const triCount = Math.floor(out.faces.length / 3);
  for (let i = triCount - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    for (let k = 0; k < 3; k++) {
      const tmp = out.faces[i * 3 + k];
      out.faces[i * 3 + k] = out.faces[j * 3 + k];
      out.faces[j * 3 + k] = tmp;
    }
  }
  return out as T;
}

export function convertFormat(structure: Structure): Structure {
  if (structure.sourceFormat === "pdb") {
    return parsePdb(writePdb(parseMmcif(writeMmcif(structure))));
  }
  return parseMmcif(writeMmcif(parsePdb(writePdb(structure))));
}

export function renumberSerials(structure: Structure, start = 100): Structure {
  const out = cloneInput(structure);
  for (let i = 0; i < out.atoms.length; i++) {
    out.atoms[i].serial = start + i;
    out.atoms[i].rawLine = undefined;
  }
  return out;
}

export function stripHeaders(structure: Structure): Structure {
  const atoms = structure.atoms.map((a) => ({ ...a }));
  return {
    ...structure,
    atoms,
    entries: [
      ...atoms.map((_, idx) => ({ kind: "atom" as const, atomIndex: idx })),
      { kind: "raw" as const, text: "END" },
    ],
  };
}

export async function reEmbedWithOtherKey<T extends Structure | Mesh>(
  input: T,
  attackerOpts: { owner: string; secret: string; delta?: number },
): Promise<T> {
  const res = await embed(input, {
    owner: attackerOpts.owner,
    secret: attackerOpts.secret,
    delta: attackerOpts.delta,
    timestampMin: 29430001,
  });
  return res.stamped;
}

export function meshDecimate(mesh: Mesh, fraction: number, seed = 404): Mesh {
  const rng = mulberry32(seed);
  const nVerts = Math.floor(mesh.vertices.length / 3);
  const remap = new Int32Array(nVerts);
  for (let i = 0; i < nVerts; i++) remap[i] = i;

  for (let i = 1; i < nVerts; i++) {
    if (rng() < fraction) {
      remap[i] = Math.floor(rng() * i);
    }
  }

  const outVerts = new Float64Array(mesh.vertices);
  const outFaces: number[] = [];
  for (let t = 0; t + 2 < mesh.faces.length; t += 3) {
    const a = remap[mesh.faces[t]];
    const b = remap[mesh.faces[t + 1]];
    const c = remap[mesh.faces[t + 2]];
    if (a !== b && b !== c && a !== c) {
      outFaces.push(a, b, c);
    }
  }

  return {
    ...mesh,
    vertices: outVerts,
    faces: new Uint32Array(outFaces),
    entries: undefined,
  };
}

function matchedRmsd(a: Structure | Mesh, b: Structure | Mesh, superpose = false): number {
  if (isStructure(a) && isStructure(b)) {
    const bMap = new Map<string, Point3>();
    for (const at of b.atoms) bMap.set(atomKey(at), [at.x, at.y, at.z]);
    const P: Point3[] = [];
    const Q: Point3[] = [];
    for (const at of a.atoms) {
      const bp = bMap.get(atomKey(at));
      if (bp) {
        P.push(bp);
        Q.push([at.x, at.y, at.z]);
      }
    }
    if (P.length === 0) return 0;
    if (superpose && P.length >= 3) return rmsdAfterSuperposition(P, Q);
    let sumSq = 0;
    for (let i = 0; i < P.length; i++) {
      const dx = P[i][0] - Q[i][0], dy = P[i][1] - Q[i][1], dz = P[i][2] - Q[i][2];
      sumSq += dx * dx + dy * dy + dz * dz;
    }
    return Math.sqrt(sumSq / P.length);
  }
  if (!isStructure(a) && !isStructure(b)) {
    const n = Math.min(a.vertices.length, b.vertices.length) / 3;
    if (n === 0) return 0;
    if (superpose && n >= 3) {
      const P: Point3[] = [];
      const Q: Point3[] = [];
      for (let i = 0; i < n; i++) {
        P.push([b.vertices[i * 3], b.vertices[i * 3 + 1], b.vertices[i * 3 + 2]]);
        Q.push([a.vertices[i * 3], a.vertices[i * 3 + 1], a.vertices[i * 3 + 2]]);
      }
      return rmsdAfterSuperposition(P, Q);
    }
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const dx = a.vertices[i * 3] - b.vertices[i * 3];
      const dy = a.vertices[i * 3 + 1] - b.vertices[i * 3 + 1];
      const dz = a.vertices[i * 3 + 2] - b.vertices[i * 3 + 2];
      sumSq += dx * dx + dy * dy + dz * dz;
    }
    return Math.sqrt(sumSq / n);
  }
  return 0;
}

export interface AttackMatrixRow {
  attack: string;
  params: string;
  mode: "blind" | "aligned";
  verdict: VerifyVerdict;
  bitErrorRate: number;
  confidence: number;
  rmsdOfAttack: number;
  reason: string;
  attacked: Structure | Mesh;
}

function describeAttackOutcome(
  attack: string,
  params: string,
  verdict: VerifyVerdict,
  rawReason: string,
  delta: number,
): string {
  if (verdict === "VERIFIED") return rawReason;
  if (attack === "roundDecimals") {
    return `Rounding to 0.01 Å erases a ${delta.toFixed(3)} Å QIM lattice (Δ/4 = ${(delta / 4).toFixed(4)} Å < 0.005 Å).`;
  }
  if (attack === "gaussianNoise") {
    return `Coordinate noise (${params}) pushes carriers across the ${(delta / 2).toFixed(3)} Å QIM decision boundary.`;
  }
  if (attack === "reEmbedWithOtherKey") {
    return "Overwriting with another key shifts carrier coordinates and breaks the original MAC.";
  }
  if (attack === "cropFraction" || attack === "cropChains") {
    return "Too many carrier sites were deleted to reconstruct the 96-bit payload.";
  }
  return rawReason;
}

export async function runAttackMatrix(
  stamped: Structure | Mesh,
  original: Structure | Mesh,
  options: { owner: string; secret: string; delta?: number },
): Promise<AttackMatrixRow[]> {
  const delta = options.delta ?? DEFAULT_QIM_DELTA;
  const rows: AttackMatrixRow[] = [];

  const evalAttack = async (
    attack: string,
    params: string,
    attacked: Structure | Mesh,
    useRef: boolean,
    superposeRmsd = false,
  ) => {
    const res = await verify(attacked, {
      owner: options.owner,
      secret: options.secret,
      delta,
      reference: useRef ? original : undefined,
    });
    rows.push({
      attack,
      params,
      mode: res.mode,
      verdict: res.verdict,
      bitErrorRate: res.bitErrorRate,
      confidence: res.confidence,
      rmsdOfAttack: matchedRmsd(stamped, attacked, superposeRmsd),
      reason: describeAttackOutcome(attack, params, res.verdict, res.reason, delta),
      attacked,
    });
  };

  await evalAttack("rigidTransform", "random R+t", rigidTransform(stamped, 42), true, true);
  await evalAttack("roundDecimals", "decimals=2 (0.01 A)", roundDecimals(stamped, 2), false);
  await evalAttack("shuffleOrder", "seeded Fisher-Yates", shuffleOrder(stamped, 303), false);

  if (isStructure(stamped)) {
    const chains = Array.from(new Set(stamped.atoms.map((a) => a.chainID)));
    await evalAttack("cropChains", `keep=[${chains[0]}]`, cropChains(stamped, [chains[0]]), true);
    await evalAttack("convertFormat", "PDB <-> mmCIF", convertFormat(stamped), false);
    await evalAttack("renumberSerials", "start=100", renumberSerials(stamped, 100), false);
    await evalAttack("stripHeaders", "atoms + END only", stripHeaders(stamped), false);
  } else {
    await evalAttack("meshDecimate", "fraction=0.1", meshDecimate(stamped, 0.1, 404), true);
  }

  const overwritten = await reEmbedWithOtherKey(stamped, {
    owner: "Attacker Lab",
    secret: "attacker-overwrite-key",
    delta,
  });
  await evalAttack("reEmbedWithOtherKey", "different owner & secret", overwritten, false);

  for (const sigma of [0.0005, 0.001, 0.002, 0.003, 0.005, 0.01]) {
    await evalAttack("gaussianNoise", `sigma=${sigma}`, gaussianNoise(stamped, sigma, 101), false);
  }

  for (const frac of [0.05, 0.1, 0.2, 0.3, 0.5]) {
    await evalAttack("cropFraction", `p=${frac}`, cropFraction(stamped, frac, 202), true);
  }

  return rows;
}
