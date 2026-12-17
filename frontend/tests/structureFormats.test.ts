/**
 * Round-trip and format tests for lib/structureFormats.ts.
 * Run: npm run test:structure
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  atomKey,
  detectFormat,
  parseMmcif,
  parseObj,
  parsePdb,
  parseStlAscii,
  writeMmcif,
  writeObj,
  writePdb,
  writeStlAscii,
} from "../lib/structureFormats.ts";
import { SAMPLE_STRUCTURES } from "../lib/sampleStructures.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL", msg);
  }
};

const PDB_SAMPLE = [
  "HEADER    TEST PROTEIN                            01-JAN-26   1TST              ",
  "REMARK   1 INLINE ROUND-TRIP TEST                                               ",
  "ATOM      1  N   ALA A   1      11.104  13.207  -4.512  1.00 20.00           N  ",
  "ATOM      2  CA AALA A   1      12.345  -0.125   5.678  0.50 18.50           C  ",
  "ATOM      3  CA BALA A   1      12.400  -0.100   5.700  0.50 18.50           C  ",
  "TER       4      ALA A   1                                                      ",
  "HETATM    5  O   HOH A 101     -10.250   4.000   0.000  1.00 35.10           O  ",
  "CONECT    1    2                                                                ",
  "END                                                                             ",
].join("\n") + "\n";

// 1. Exact byte-for-byte PDB round-trip
const pdbParsed = parsePdb(PDB_SAMPLE);
ok(pdbParsed.atoms.length === 4, "pdbParsed has 4 atoms (ATOM + HETATM)");
ok(pdbParsed.atoms[1].altLoc === "A", "altLoc A parsed");
ok(pdbParsed.atoms[2].altLoc === "B", "altLoc B parsed");
ok(pdbParsed.atoms[3].recordType === "HETATM", "HETATM parsed");
ok(pdbParsed.atoms[3].x === -10.25, "negative coord parsed");
ok(writePdb(pdbParsed) === PDB_SAMPLE, "PDB exact byte-for-byte round-trip");

// 2. atomKey stability independent of serial/order
ok(
  atomKey(pdbParsed.atoms[1]) === "A:1:ALA:CA:A",
  `atomKey format (${atomKey(pdbParsed.atoms[1])})`,
);
const reordered = { ...pdbParsed.atoms[1], serial: 999 };
ok(atomKey(reordered) === atomKey(pdbParsed.atoms[1]), "atomKey independent of serial");

// 3. PDB -> mmCIF -> PDB coordinate equality
const cifText = writeMmcif(pdbParsed);
ok(detectFormat("test.cif", cifText) === "mmcif", "detectFormat mmcif");
const cifParsed = parseMmcif(cifText);
ok(cifParsed.atoms.length === pdbParsed.atoms.length, "mmCIF atom count matches PDB");
const pdbFromCif = parsePdb(writePdb(cifParsed));
for (let i = 0; i < pdbParsed.atoms.length; i++) {
  const a = pdbParsed.atoms[i];
  const b = pdbFromCif.atoms[i];
  ok(
    Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6,
    `PDB->mmCIF->PDB coord equality atom ${i}`,
  );
  ok(atomKey(a) === atomKey(b), `PDB->mmCIF->PDB atomKey equality atom ${i}`);
}

// 4. OBJ round-trip
const OBJ_SAMPLE = [
  "# Simple tetrahedron",
  "o tetra",
  "v 0 0 0",
  "v 1.5 -2.25 0",
  "v 0 1 0",
  "v 0 0 1",
  "f 1 2 3",
  "f 1 3 4",
].join("\n") + "\n";

ok(detectFormat("shape.obj", OBJ_SAMPLE) === "obj", "detectFormat obj");
const objMesh = parseObj(OBJ_SAMPLE);
ok(objMesh.vertices.length === 12, "OBJ 4 vertices -> 12 floats");
ok(objMesh.faces.length === 6, "OBJ 2 faces -> 6 indices");
ok(writeObj(objMesh) === OBJ_SAMPLE, "OBJ exact round-trip");

// 5. ASCII STL round-trip
const STL_SAMPLE = [
  "solid tri",
  "  facet normal 0 0 1",
  "    outer loop",
  "      vertex 0 0 0",
  "      vertex 1 0 0",
  "      vertex 0 1 0",
  "    endloop",
  "  endfacet",
  "endsolid tri",
].join("\n") + "\n";

ok(detectFormat("tri.stl", STL_SAMPLE) === "stl", "detectFormat stl");
const stlMesh = parseStlAscii(STL_SAMPLE);
ok(stlMesh.vertices.length === 9, "STL 3 unique vertices");
ok(stlMesh.faces.length === 3, "STL 1 triangle");
const stlOut = writeStlAscii(stlMesh);
const stlReparsed = parseStlAscii(stlOut);
ok(stlReparsed.vertices.length === stlMesh.vertices.length, "STL reparsed vertex count");
ok(
  Array.from(stlReparsed.vertices).every((v, idx) => Math.abs(v - stlMesh.vertices[idx]) < 1e-9),
  "STL vertex coordinate round-trip",
);

// 6. Real RCSB & procedural sample files on disk
const __testDir = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__testDir, "..", "public");
for (const sample of SAMPLE_STRUCTURES) {
  const rel = sample.file.replace(/^\//, "");
  const text = readFileSync(join(PUBLIC_DIR, rel), "utf8");
  ok(detectFormat(sample.file, text) === sample.format, `detectFormat ${sample.id}`);
  if (sample.format === "pdb") {
    const s = parsePdb(text);
    ok(s.atoms.length === sample.atomOrVertexCount, `${sample.id} atom count`);
    ok(writePdb(s) === text, `${sample.id} exact PDB round-trip`);
  } else if (sample.format === "mmcif") {
    const s = parseMmcif(text);
    ok(s.atoms.length === sample.atomOrVertexCount, `${sample.id} atom count`);
  } else if (sample.format === "obj") {
    const m = parseObj(text);
    ok(m.vertices.length / 3 === sample.atomOrVertexCount, `${sample.id} vertex count`);
    ok(writeObj(m) === text, `${sample.id} exact OBJ round-trip`);
  } else if (sample.format === "stl") {
    const m = parseStlAscii(text);
    ok(m.vertices.length / 3 === sample.atomOrVertexCount, `${sample.id} vertex count`);
  }
}

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("structureFormats.test.ts: all checks passed");
