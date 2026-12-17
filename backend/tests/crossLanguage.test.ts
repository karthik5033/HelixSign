import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bytesToBits } from '@/core/payload';
import { codonUsageTable, eligibleCodonIndices } from '@/core/codons';
import { embedCodeword, extractSoftBits } from '@/core/embed';

// Stamps one gene through the TypeScript embedder and the Python ML embedder
// (genestamp_ml.embed.embed_bits) and checks they write and read identical bits.
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const mlDir = `${repoRoot}ml`;
const PY_EMBED = `
import json, sys
from genestamp_ml.bio import load_codon_usage
from genestamp_ml.embed import embed_bits
req = json.load(sys.stdin)
stamped, _ = embed_bits(req["sequence"], req["bits"], req["positions"], load_codon_usage())
print(json.dumps({"stamped": stamped}))
`;

const python = ['python3', 'python'].find(
  (cmd) => spawnSync(cmd, ['-c', 'import genestamp_ml.embed'], { cwd: mlDir }).status === 0,
);

function pythonEmbed(sequence: string, bits: number[], positions: number[]): string {
  const result = spawnSync(python!, ['-c', PY_EMBED], {
    cwd: mlDir,
    input: JSON.stringify({ sequence, bits, positions }),
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(result.stderr);
  return JSON.parse(result.stdout).stamped;
}

const fasta = readFileSync(`${repoRoot}test_sequences/02_pGLO_sfGFP_superfolder.fasta`, 'utf8');
const sequence = fasta
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('>'))
  .join('')
  .toUpperCase();

describe('codon ranking is shared between TypeScript and Python', () => {
  it('uses 18 eligible amino acids, Glycine included', () => {
    const eligible = Object.entries(codonUsageTable()).filter(
      ([aa, codons]) => aa !== '*' && codons.length >= 2,
    );
    expect(eligible.map(([aa]) => aa)).toContain('G');
    expect(eligible).toHaveLength(18);
  });

  it.skipIf(!python)('stamps and extracts identical bits in both languages', () => {
    const positions = eligibleCodonIndices(sequence);
    expect(positions.length).toBeGreaterThanOrEqual(128);
    const codeword = Uint8Array.from({ length: 16 }, (_, i) => (i * 37 + 11) & 0xff);
    const codewordBits = bytesToBits(codeword);
    const bits = positions.map((_, i) => codewordBits[i % codewordBits.length]);

    const tsStamped = embedCodeword(sequence, codeword, positions).stampedSequence;
    const pyStamped = pythonEmbed(sequence, bits, positions);
    expect(pyStamped).toBe(tsStamped);

    const readBack = extractSoftBits(pyStamped, positions).estimates.map(Math.round);
    expect(readBack).toEqual(bits);
  });
});
