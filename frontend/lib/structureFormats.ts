/**
 * Pure TypeScript (no DOM) parsers and writers for protein structures (PDB, mmCIF)
 * and 3D meshes (Wavefront OBJ, ASCII STL).
 */

export type StructureFormat = "pdb" | "mmcif" | "obj" | "stl" | "unknown";

export interface Atom {
  recordType: "ATOM" | "HETATM";
  serial: number;
  name: string;
  altLoc: string;
  resName: string;
  chainID: string;
  resSeq: number;
  iCode: string;
  x: number;
  y: number;
  z: number;
  occupancy: number;
  tempFactor: number;
  element: string;
  rawLine?: string;
}

export type StructureEntry =
  | { kind: "raw"; text: string }
  | { kind: "atom"; atomIndex: number }
  | { kind: "mmcif_atom_site" };

export interface Structure {
  sourceFormat: "pdb" | "mmcif";
  atoms: Atom[];
  entries: StructureEntry[];
  eol: "\r\n" | "\n";
  trailingNewline: boolean;
  mmcifColumns?: string[];
}

export type ObjEntry =
  | { kind: "raw"; text: string }
  | { kind: "vertex"; vertexIndex: number }
  | { kind: "face"; faceStart: number; count: number; suffixes?: string[] };

export interface Mesh {
  format: "obj" | "stl";
  vertices: Float64Array;
  faces: Uint32Array;
  solidName?: string;
  normals?: Float64Array;
  entries?: ObjEntry[];
  eol: "\r\n" | "\n";
  trailingNewline: boolean;
}

export function atomKey(atom: Pick<Atom, "chainID" | "resSeq" | "iCode" | "resName" | "name" | "altLoc">): string {
  return `${atom.chainID}:${atom.resSeq}${atom.iCode}:${atom.resName}:${atom.name}:${atom.altLoc}`;
}

export function detectFormat(filename: string, text: string): StructureFormat {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith(".pdb") || lower.endsWith(".ent")) return "pdb";
  if (lower.endsWith(".cif") || lower.endsWith(".mmcif")) return "mmcif";
  if (lower.endsWith(".obj")) return "obj";
  if (lower.endsWith(".stl")) return "stl";

  const head = text.slice(0, 4096);
  if (/_atom_site\./.test(head) || /^\s*data_/m.test(head)) return "mmcif";
  if (/^(ATOM  |HETATM|HEADER|REMARK)/m.test(head)) return "pdb";
  if (/^\s*solid\b/im.test(head) && /\bfacet\s+normal\b/i.test(head)) return "stl";
  if (/^\s*v\s+[-+\deE.]+\s+[-+\deE.]+\s+[-+\deE.]+/m.test(head)) return "obj";
  return "unknown";
}

function detectEol(text: string): { eol: "\r\n" | "\n"; trailingNewline: boolean; lines: string[] } {
  const eol: "\r\n" | "\n" = text.includes("\r\n") ? "\r\n" : "\n";
  const trailingNewline = text.endsWith("\n");
  const normalized = text.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  if (trailingNewline && lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return { eol, trailingNewline, lines };
}

function fmtCoord(n: number): string {
  return n.toFixed(3).padStart(8, " ");
}

function fmtFloat6(n: number): string {
  return n.toFixed(2).padStart(6, " ");
}

function formatPdbAtomName(name: string, element: string): string {
  if (name.length >= 4) return name.slice(0, 4);
  const el = element.trim();
  if (el.length === 2 || name.length === 4) {
    return name.padEnd(4, " ");
  }
  return ` ${name}`.padEnd(4, " ");
}

function formatFreshPdbLine(atom: Atom): string {
  const rec = atom.recordType.padEnd(6, " ");
  const serial = String(atom.serial).slice(-5).padStart(5, " ");
  const name = formatPdbAtomName(atom.name, atom.element);
  const altLoc = (atom.altLoc || " ").slice(0, 1);
  const resName = atom.resName.padStart(3, " ").slice(0, 3);
  const chainID = (atom.chainID || " ").slice(0, 1);
  const resSeq = String(atom.resSeq).slice(-4).padStart(4, " ");
  const iCode = (atom.iCode || " ").slice(0, 1);
  const x = fmtCoord(atom.x);
  const y = fmtCoord(atom.y);
  const z = fmtCoord(atom.z);
  const occ = fmtFloat6(atom.occupancy);
  const tf = fmtFloat6(atom.tempFactor);
  const elem = atom.element.trim().padStart(2, " ").slice(0, 2);
  return `${rec}${serial} ${name}${altLoc}${resName} ${chainID}${resSeq}${iCode}   ${x}${y}${z}${occ}${tf}          ${elem}  `;
}

export function parsePdb(text: string): Structure {
  const { eol, trailingNewline, lines } = detectEol(text);
  const atoms: Atom[] = [];
  const entries: StructureEntry[] = [];

  for (const line of lines) {
    const rec = line.slice(0, 6);
    if (rec === "ATOM  " || rec === "HETATM") {
      const padded = line.padEnd(80, " ");
      const serial = parseInt(padded.slice(6, 11).trim(), 10) || atoms.length + 1;
      const name = padded.slice(12, 16).trim();
      const altLoc = padded.slice(16, 17).trim();
      const resName = padded.slice(17, 20).trim();
      const chainID = padded.slice(21, 22).trim();
      const resSeq = parseInt(padded.slice(22, 26).trim(), 10) || 0;
      const iCode = padded.slice(26, 27).trim();
      const x = parseFloat(padded.slice(30, 38).trim());
      const y = parseFloat(padded.slice(38, 46).trim());
      const z = parseFloat(padded.slice(46, 54).trim());
      const occRaw = padded.slice(54, 60).trim();
      const tfRaw = padded.slice(60, 66).trim();
      const occupancy = occRaw ? parseFloat(occRaw) : 1.0;
      const tempFactor = tfRaw ? parseFloat(tfRaw) : 0.0;
      const element = padded.slice(76, 78).trim() || name.replace(/[^A-Za-z]/g, "").slice(0, 1);

      const atomIndex = atoms.length;
      atoms.push({
        recordType: rec.trim() as "ATOM" | "HETATM",
        serial,
        name,
        altLoc,
        resName,
        chainID,
        resSeq,
        iCode,
        x: Number.isFinite(x) ? x : 0,
        y: Number.isFinite(y) ? y : 0,
        z: Number.isFinite(z) ? z : 0,
        occupancy: Number.isFinite(occupancy) ? occupancy : 1.0,
        tempFactor: Number.isFinite(tempFactor) ? tempFactor : 0.0,
        element,
        rawLine: line,
      });
      entries.push({ kind: "atom", atomIndex });
    } else {
      entries.push({ kind: "raw", text: line });
    }
  }

  return { sourceFormat: "pdb", atoms, entries, eol, trailingNewline };
}

export function writePdb(structure: Structure): string {
  const outLines: string[] = [];

  if (structure.sourceFormat === "pdb") {
    for (const entry of structure.entries) {
      if (entry.kind === "raw") {
        outLines.push(entry.text);
      } else if (entry.kind === "atom") {
        const atom = structure.atoms[entry.atomIndex];
        if (atom.rawLine && atom.rawLine.length >= 54) {
          outLines.push(
            atom.rawLine.slice(0, 30) +
              fmtCoord(atom.x) +
              fmtCoord(atom.y) +
              fmtCoord(atom.z) +
              atom.rawLine.slice(54),
          );
        } else {
          outLines.push(formatFreshPdbLine(atom));
        }
      }
    }
  } else {
    for (const atom of structure.atoms) {
      outLines.push(formatFreshPdbLine(atom));
    }
    outLines.push("END");
  }

  const joined = outLines.join(structure.eol);
  return structure.trailingNewline ? joined + structure.eol : joined;
}

function tokenizeCifLine(line: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    while (i < n && (line[i] === " " || line[i] === "\t")) i++;
    if (i >= n) break;
    if (line[i] === "#") break;
    const ch = line[i];
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      const start = i;
      while (i < n && line[i] !== quote) i++;
      tokens.push(line.slice(start, i));
      if (i < n) i++;
    } else {
      const start = i;
      while (i < n && line[i] !== " " && line[i] !== "\t") i++;
      tokens.push(line.slice(start, i));
    }
  }
  return tokens;
}

function cifClean(val: string | undefined): string {
  if (!val || val === "." || val === "?") return "";
  return val;
}

export function parseMmcif(text: string): Structure {
  const { eol, trailingNewline, lines } = detectEol(text);
  const atoms: Atom[] = [];
  const entries: StructureEntry[] = [];
  let mmcifColumns: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (trimmed === "loop_" && i + 1 < lines.length && lines[i + 1].trim().startsWith("_atom_site.")) {
      i++; // skip loop_
      const cols: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("_atom_site.")) {
        cols.push(lines[i].trim().replace("_atom_site.", ""));
        i++;
      }
      mmcifColumns = cols;
      entries.push({ kind: "mmcif_atom_site" });

      const idx = (name: string, alt?: string) => {
        const a = cols.indexOf(name);
        if (a !== -1) return a;
        return alt ? cols.indexOf(alt) : -1;
      };

      const cGroup = idx("group_PDB");
      const cId = idx("id");
      const cAtom = idx("label_atom_id", "auth_atom_id");
      const cAlt = idx("label_alt_id");
      const cComp = idx("label_comp_id", "auth_comp_id");
      const cChain = idx("auth_asym_id", "label_asym_id");
      const cSeq = idx("auth_seq_id", "label_seq_id");
      const cIns = idx("pdbx_PDB_ins_code");
      const cX = idx("Cartn_x");
      const cY = idx("Cartn_y");
      const cZ = idx("Cartn_z");
      const cOcc = idx("occupancy");
      const cB = idx("B_iso_or_equiv");
      const cElem = idx("type_symbol");

      while (i < lines.length) {
        const rowLine = lines[i];
        const rt = rowLine.trim();
        if (!rt || rt === "#" || rt.startsWith("loop_") || rt.startsWith("_") || rt.startsWith("data_")) {
          break;
        }
        const tok = tokenizeCifLine(rowLine);
        if (tok.length === 0) break;

        const rec = cGroup !== -1 && tok[cGroup] === "HETATM" ? "HETATM" : "ATOM";
        const serial = cId !== -1 ? parseInt(tok[cId], 10) || atoms.length + 1 : atoms.length + 1;
        const name = cAtom !== -1 ? cifClean(tok[cAtom]) : "CA";
        const altLoc = cAlt !== -1 ? cifClean(tok[cAlt]) : "";
        const resName = cComp !== -1 ? cifClean(tok[cComp]) : "UNK";
        const chainID = cChain !== -1 ? cifClean(tok[cChain]) : "A";
        const resSeq = cSeq !== -1 ? parseInt(tok[cSeq], 10) || 0 : 0;
        const iCode = cIns !== -1 ? cifClean(tok[cIns]) : "";
        const x = cX !== -1 ? parseFloat(tok[cX]) : 0;
        const y = cY !== -1 ? parseFloat(tok[cY]) : 0;
        const z = cZ !== -1 ? parseFloat(tok[cZ]) : 0;
        const occupancy = cOcc !== -1 ? parseFloat(tok[cOcc]) : 1.0;
        const tempFactor = cB !== -1 ? parseFloat(tok[cB]) : 0.0;
        const element = cElem !== -1 ? cifClean(tok[cElem]) : "";

        atoms.push({
          recordType: rec,
          serial,
          name,
          altLoc,
          resName,
          chainID,
          resSeq,
          iCode,
          x: Number.isFinite(x) ? x : 0,
          y: Number.isFinite(y) ? y : 0,
          z: Number.isFinite(z) ? z : 0,
          occupancy: Number.isFinite(occupancy) ? occupancy : 1.0,
          tempFactor: Number.isFinite(tempFactor) ? tempFactor : 0.0,
          element,
        });
        i++;
      }
      continue;
    }

    entries.push({ kind: "raw", text: lines[i] });
    i++;
  }

  return { sourceFormat: "mmcif", atoms, entries, eol, trailingNewline, mmcifColumns };
}

const DEFAULT_MMCIF_COLS = [
  "group_PDB",
  "id",
  "type_symbol",
  "label_atom_id",
  "label_alt_id",
  "label_comp_id",
  "label_asym_id",
  "label_seq_id",
  "pdbx_PDB_ins_code",
  "Cartn_x",
  "Cartn_y",
  "Cartn_z",
  "occupancy",
  "B_iso_or_equiv",
  "auth_seq_id",
  "auth_asym_id",
];

function formatMmcifAtomSite(atoms: Atom[]): string[] {
  const lines: string[] = ["loop_"];
  for (const col of DEFAULT_MMCIF_COLS) {
    lines.push(`_atom_site.${col}`);
  }
  for (const a of atoms) {
    const alt = a.altLoc ? a.altLoc : ".";
    const ins = a.iCode ? a.iCode : "?";
    const chain = a.chainID ? a.chainID : ".";
    const elem = a.element ? a.element : "C";
    const atomTok = /\s/.test(a.name) ? `'${a.name}'` : a.name;
    lines.push(
      [
        a.recordType,
        String(a.serial),
        elem,
        atomTok,
        alt,
        a.resName,
        chain,
        String(a.resSeq),
        ins,
        a.x.toFixed(3),
        a.y.toFixed(3),
        a.z.toFixed(3),
        a.occupancy.toFixed(2),
        a.tempFactor.toFixed(2),
        String(a.resSeq),
        chain,
      ].join(" "),
    );
  }
  return lines;
}

export function writeMmcif(structure: Structure): string {
  const outLines: string[] = [];
  let wroteAtomSite = false;

  if (structure.sourceFormat === "mmcif") {
    for (const entry of structure.entries) {
      if (entry.kind === "raw") {
        outLines.push(entry.text);
      } else if (entry.kind === "mmcif_atom_site") {
        outLines.push(...formatMmcifAtomSite(structure.atoms));
        wroteAtomSite = true;
      }
    }
  }

  if (!wroteAtomSite) {
    if (outLines.length === 0) {
      outLines.push("data_helixsign");
      outLines.push("#");
    }
    outLines.push(...formatMmcifAtomSite(structure.atoms));
  }

  const joined = outLines.join(structure.eol);
  return structure.trailingNewline ? joined + structure.eol : joined;
}

export function parseObj(text: string): Mesh {
  const { eol, trailingNewline, lines } = detectEol(text);
  const coords: number[] = [];
  const faceIndices: number[] = [];
  const entries: ObjEntry[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^v\s+/.test(trimmed)) {
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 4) {
        const vertexIndex = coords.length / 3;
        coords.push(parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3]));
        entries.push({ kind: "vertex", vertexIndex });
        continue;
      }
    } else if (/^f\s+/.test(trimmed)) {
      const parts = trimmed.split(/\s+/).slice(1);
      if (parts.length >= 3) {
        const vCount = coords.length / 3;
        const parsedIdx: number[] = [];
        const suffixes: string[] = [];
        for (const p of parts) {
          const slash = p.indexOf("/");
          const rawV = slash === -1 ? p : p.slice(0, slash);
          suffixes.push(slash === -1 ? "" : p.slice(slash));
          const n = parseInt(rawV, 10);
          parsedIdx.push(n < 0 ? vCount + n : n - 1);
        }
        const faceStart = faceIndices.length;
        for (let k = 1; k + 1 < parsedIdx.length; k++) {
          faceIndices.push(parsedIdx[0], parsedIdx[k], parsedIdx[k + 1]);
        }
        entries.push({ kind: "face", faceStart, count: parsedIdx.length, suffixes });
        continue;
      }
    }
    entries.push({ kind: "raw", text: line });
  }

  return {
    format: "obj",
    vertices: new Float64Array(coords),
    faces: new Uint32Array(faceIndices),
    entries,
    eol,
    trailingNewline,
  };
}

export function writeObj(mesh: Mesh): string {
  const outLines: string[] = [];

  if (mesh.entries && mesh.entries.length > 0) {
    for (const entry of mesh.entries) {
      if (entry.kind === "raw") {
        outLines.push(entry.text);
      } else if (entry.kind === "vertex") {
        const i = entry.vertexIndex * 3;
        outLines.push(`v ${mesh.vertices[i]} ${mesh.vertices[i + 1]} ${mesh.vertices[i + 2]}`);
      } else if (entry.kind === "face") {
        const tokens: string[] = [];
        const sfx = entry.suffixes || [];
        if (entry.count === 3) {
          for (let k = 0; k < 3; k++) {
            const vi = mesh.faces[entry.faceStart + k] + 1;
            tokens.push(`${vi}${sfx[k] || ""}`);
          }
        } else {
          // Reconstruct original polygon fan indices
          const tris = entry.count - 2;
          const v0 = mesh.faces[entry.faceStart] + 1;
          tokens.push(`${v0}${sfx[0] || ""}`);
          for (let t = 0; t < tris; t++) {
            const v1 = mesh.faces[entry.faceStart + t * 3 + 1] + 1;
            tokens.push(`${v1}${sfx[t + 1] || ""}`);
          }
          const vLast = mesh.faces[entry.faceStart + (tris - 1) * 3 + 2] + 1;
          tokens.push(`${vLast}${sfx[entry.count - 1] || ""}`);
        }
        outLines.push(`f ${tokens.join(" ")}`);
      }
    }
  } else {
    for (let i = 0; i < mesh.vertices.length; i += 3) {
      outLines.push(`v ${mesh.vertices[i]} ${mesh.vertices[i + 1]} ${mesh.vertices[i + 2]}`);
    }
    for (let i = 0; i < mesh.faces.length; i += 3) {
      outLines.push(`f ${mesh.faces[i] + 1} ${mesh.faces[i + 1] + 1} ${mesh.faces[i + 2] + 1}`);
    }
  }

  const joined = outLines.join(mesh.eol);
  return mesh.trailingNewline ? joined + mesh.eol : joined;
}

export function parseStlAscii(text: string): Mesh {
  const { eol, trailingNewline, lines } = detectEol(text);
  const coords: number[] = [];
  const faceIndices: number[] = [];
  const normals: number[] = [];
  const vertMap = new Map<string, number>();
  let solidName = "mesh";

  for (const line of lines) {
    const trimmed = line.trim();
    const solidMatch = /^solid\s*(.*)$/i.exec(trimmed);
    if (solidMatch && !/^endsolid/i.test(trimmed)) {
      if (solidMatch[1].trim()) solidName = solidMatch[1].trim();
      continue;
    }
    const normMatch = /^facet\s+normal\s+([-+\deE.]+)\s+([-+\deE.]+)\s+([-+\deE.]+)/i.exec(trimmed);
    if (normMatch) {
      normals.push(parseFloat(normMatch[1]), parseFloat(normMatch[2]), parseFloat(normMatch[3]));
      continue;
    }
    const vertMatch = /^vertex\s+([-+\deE.]+)\s+([-+\deE.]+)\s+([-+\deE.]+)/i.exec(trimmed);
    if (vertMatch) {
      const x = parseFloat(vertMatch[1]);
      const y = parseFloat(vertMatch[2]);
      const z = parseFloat(vertMatch[3]);
      const key = `${x},${y},${z}`;
      let idx = vertMap.get(key);
      if (idx === undefined) {
        idx = coords.length / 3;
        coords.push(x, y, z);
        vertMap.set(key, idx);
      }
      faceIndices.push(idx);
    }
  }

  return {
    format: "stl",
    vertices: new Float64Array(coords),
    faces: new Uint32Array(faceIndices),
    solidName,
    normals: new Float64Array(normals),
    eol,
    trailingNewline,
  };
}

export function writeStlAscii(mesh: Mesh): string {
  const name = mesh.solidName || "mesh";
  const outLines: string[] = [`solid ${name}`];
  const triCount = Math.floor(mesh.faces.length / 3);

  for (let t = 0; t < triCount; t++) {
    const i0 = mesh.faces[t * 3] * 3;
    const i1 = mesh.faces[t * 3 + 1] * 3;
    const i2 = mesh.faces[t * 3 + 2] * 3;

    const ux = mesh.vertices[i1] - mesh.vertices[i0];
    const uy = mesh.vertices[i1 + 1] - mesh.vertices[i0 + 1];
    const uz = mesh.vertices[i1 + 2] - mesh.vertices[i0 + 2];
    const vx = mesh.vertices[i2] - mesh.vertices[i0];
    const vy = mesh.vertices[i2 + 1] - mesh.vertices[i0 + 1];
    const vz = mesh.vertices[i2 + 2] - mesh.vertices[i0 + 2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else if (mesh.normals && t * 3 + 2 < mesh.normals.length) {
      nx = mesh.normals[t * 3];
      ny = mesh.normals[t * 3 + 1];
      nz = mesh.normals[t * 3 + 2];
    }

    outLines.push(`  facet normal ${nx} ${ny} ${nz}`);
    outLines.push("    outer loop");
    outLines.push(`      vertex ${mesh.vertices[i0]} ${mesh.vertices[i0 + 1]} ${mesh.vertices[i0 + 2]}`);
    outLines.push(`      vertex ${mesh.vertices[i1]} ${mesh.vertices[i1 + 1]} ${mesh.vertices[i1 + 2]}`);
    outLines.push(`      vertex ${mesh.vertices[i2]} ${mesh.vertices[i2 + 1]} ${mesh.vertices[i2 + 2]}`);
    outLines.push("    endloop");
    outLines.push("  endfacet");
  }

  outLines.push(`endsolid ${name}`);
  const joined = outLines.join(mesh.eol);
  return mesh.trailingNewline ? joined + mesh.eol : joined;
}
