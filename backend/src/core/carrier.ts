import { createHmacDrbg, deriveCarrierKey, getMasterKey, shuffleInPlace } from './crypto';
import { ECC_CODEWORD_BITS } from './ecc';
import { eligibleCodonIndices } from './codons';

export class CapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CapacityError';
  }
}

export interface CarrierLayout {
  /** Codon indices in bit order. Every eligible codon is used; the codeword repeats modulo 128. */
  positions: number[];
  /** Number of complete 128-bit codeword copies. */
  tiles: number;
  /** Number of eligible codons in the reference sequence. */
  eligibleCodons: number;
  /** Total bits of payload capacity (eligible codons). */
  capacityBits: number;
}

/**
 * Deterministically choose carrier codons.
 *
 * The eligible codon set is computed from the reference sequence (the wildtype
 * or the stamped construct). The permutation is seeded from the master secret
 * and construct length, so the verifier can reproduce it while the client never
 * sees the key or the positions.
 *
 * Every eligible codon is used. The 128-bit codeword repeats modulo 128, so a
 * partial final copy still contributes redundancy to the first bits.
 */
export interface CarrierLayoutOptions {
  /** Minimum codon index (e.g., 15 to protect the 5' 45-nt translation ramp). */
  minCodonPos?: number;
  /** Minimum codon spacing between adjacent carriers (e.g., 2 to avoid dicodon breaks). */
  minGap?: number;
}

export function buildCarrierLayout(
  referenceSequence: string,
  masterKey: Buffer = getMasterKey(),
  options?: CarrierLayoutOptions,
): CarrierLayout {
  const minCodonPos = options?.minCodonPos ?? 0;
  const minGap = options?.minGap ?? 1;
  const rawEligible = eligibleCodonIndices(referenceSequence);
  const eligible = minCodonPos > 0
    ? rawEligible.filter((idx) => idx >= minCodonPos)
    : rawEligible;

  const key = deriveCarrierKey(masterKey, referenceSequence.length);
  const prng = createHmacDrbg(key);
  const shuffled = shuffleInPlace([...eligible], prng);

  let positions = shuffled;
  if (minGap > 1) {
    const spaced: number[] = [];
    for (const pos of shuffled) {
      if (spaced.every((c) => Math.abs(pos - c) >= minGap)) {
        spaced.push(pos);
      }
    }
    positions = spaced;
  }

  const capacityBits = positions.length;
  const tiles = Math.floor(capacityBits / ECC_CODEWORD_BITS);

  if (tiles < 1) {
    throw new CapacityError(
      `Sequence has ${capacityBits} eligible codons but at least ${ECC_CODEWORD_BITS} are required for one Reed-Solomon tile`,
    );
  }

  return {
    positions,
    tiles,
    eligibleCodons: eligible.length,
    capacityBits,
  };
}

/** Split a flat list of bit positions into tiles of 128. */
export function tilePositions(positions: readonly number[]): number[][] {
  const tiles: number[][] = [];
  for (let i = 0; i < positions.length; i += ECC_CODEWORD_BITS) {
    tiles.push(positions.slice(i, i + ECC_CODEWORD_BITS));
  }
  return tiles;
}
