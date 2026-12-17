#!/usr/bin/env node
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, "..", "public", "samples", "structures");
mkdirSync(OUT_DIR, { recursive: true });

function buildIcosphere(subdivisions = 3) {
  const t = (1 + Math.sqrt(5)) / 2;
  const verts = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });

  let faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const midpointCache = new Map();
  const midpoint = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (midpointCache.has(key)) return midpointCache.get(key);
    const va = verts[a];
    const vb = verts[b];
    const mx = (va[0] + vb[0]) / 2;
    const my = (va[1] + vb[1]) / 2;
    const mz = (va[2] + vb[2]) / 2;
    const l = Math.hypot(mx, my, mz);
    const idx = verts.length;
    verts.push([mx / l, my / l, mz / l]);
    midpointCache.set(key, idx);
    return idx;
  };

  for (let s = 0; s < subdivisions; s++) {
    const next = [];
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }

  return { verts, faces };
}

function buildTorus(majorSegs = 24, minorSegs = 16, R = 2.0, r = 0.65) {
  const verts = [];
  for (let i = 0; i < majorSegs; i++) {
    const u = (i / majorSegs) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    for (let j = 0; j < minorSegs; j++) {
      const v = (j / minorSegs) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const x = (R + r * cv) * cu;
      const y = (R + r * cv) * su;
      const z = r * sv;
      verts.push([x, y, z]);
    }
  }
  const faces = [];
  for (let i = 0; i < majorSegs; i++) {
    const iNext = (i + 1) % majorSegs;
    for (let j = 0; j < minorSegs; j++) {
      const jNext = (j + 1) % minorSegs;
      const a = i * minorSegs + j;
      const b = iNext * minorSegs + j;
      const c = iNext * minorSegs + jNext;
      const d = i * minorSegs + jNext;
      faces.push([a, b, c], [a, c, d]);
    }
  }
  return { verts, faces };
}

const ico = buildIcosphere(3);
const objLines = [
  "# Procedural Icosphere (subdivision 3)",
  "o icosphere_sub3",
  ...ico.verts.map(([x, y, z]) => `v ${Number(x.toFixed(6))} ${Number(y.toFixed(6))} ${Number(z.toFixed(6))}`),
  ...ico.faces.map(([a, b, c]) => `f ${a + 1} ${b + 1} ${c + 1}`),
];
writeFileSync(join(OUT_DIR, "icosphere.obj"), objLines.join("\n") + "\n", "utf8");

const torus = buildTorus(24, 16, 2.0, 0.65);
const stlLines = ["solid torus"];
for (const [ia, ib, ic] of torus.faces) {
  const va = torus.verts[ia];
  const vb = torus.verts[ib];
  const vc = torus.verts[ic];
  const ux = vb[0] - va[0], uy = vb[1] - va[1], uz = vb[2] - va[2];
  const vx = vc[0] - va[0], vy = vc[1] - va[1], vz = vc[2] - va[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  stlLines.push(`  facet normal ${nx.toFixed(6)} ${ny.toFixed(6)} ${nz.toFixed(6)}`);
  stlLines.push("    outer loop");
  for (const p of [va, vb, vc]) {
    stlLines.push(`      vertex ${p[0].toFixed(6)} ${p[1].toFixed(6)} ${p[2].toFixed(6)}`);
  }
  stlLines.push("    endloop");
  stlLines.push("  endfacet");
}
stlLines.push("endsolid torus");
writeFileSync(join(OUT_DIR, "torus.stl"), stlLines.join("\n") + "\n", "utf8");

console.log(`icosphere.obj: ${ico.verts.length} vertices, ${ico.faces.length} faces`);
console.log(`torus.stl: ${torus.verts.length} vertices, ${torus.faces.length} faces`);
