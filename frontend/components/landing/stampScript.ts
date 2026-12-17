/**
 * The narration for the stamping simulation.
 *
 * Each beat is one idea, held long enough to read. `stage` groups beats into the
 * seven chapters shown on the transport bar; `pin` attaches a label to a codon
 * in the 3D scene while the beat is on screen.
 */

export const STAGES = [
  { id: "wildtype", label: "The gene" },
  { id: "key", label: "The key" },
  { id: "payload", label: "The message" },
  { id: "ecc", label: "Insurance" },
  { id: "embed", label: "Writing it in" },
  { id: "verify", label: "Reading it back" },
  { id: "attack", label: "Damage" },
] as const;

/** Where a label should sit: on the carrier being worked on, or on damage. */
export type PinTarget = "carrier" | "damaged" | "none";

export interface Beat {
  stage: number;
  dur: number;
  title: string;
  text: string;
  pin?: { at: PinTarget; label: string };
}

export const BEATS: Beat[] = [
  // ---- 1. The gene --------------------------------------------------------
  {
    stage: 0,
    dur: 7,
    title: "This is a real gene",
    text: "A coding sequence of DNA, written as a double helix. The rungs between the two strands are the letters — A, C, G and T — and the cell reads them three at a time.",
    pin: { at: "carrier", label: "one rung = one DNA letter" },
  },
  {
    stage: 0,
    dur: 7,
    title: "Three letters make one word",
    text: "Each group of three letters is a codon, and every codon tells the cell to add one amino acid to the protein it is building. This gene is {codons} codons long.",
    pin: { at: "carrier", label: "three rungs = one codon" },
  },
  {
    stage: 0,
    dur: 8,
    title: "The language has synonyms",
    text: "There are 61 codons but only 20 amino acids, so most amino acids can be spelled more than one way. GTG and GTA are different DNA, and both mean valine. The protein cannot tell them apart.",
  },
  {
    stage: 0,
    dur: 7,
    title: "That spare choice is the hiding place",
    text: "Every codon with a second spelling can hold one bit of hidden information: spelling A means 0, spelling B means 1. In this gene, {carriers} of the {codons} codons have that spare choice.",
  },

  // ---- 2. The key ---------------------------------------------------------
  {
    stage: 1,
    dur: 7,
    title: "A secret key chooses the order",
    text: "The lab's key goes through HKDF-SHA256, a standard key-derivation function, to seed a shuffle. That shuffle decides which codon holds bit 0, which holds bit 1, and so on down the gene.",
  },
  {
    stage: 1,
    dur: 8,
    title: "The sites light up in key order",
    text: "Watch the order: it jumps around the gene instead of running left to right. Anyone who copies the construct sees ordinary codons. Only the key says which codon is carrying which bit.",
    pin: { at: "carrier", label: "picked by the key" },
  },
  {
    stage: 1,
    dur: 7,
    title: "The same key reads it back later",
    text: "Nothing about the chosen sites is stored in the DNA itself. A verifier re-derives exactly the same order from the key alone, years later, from a sequenced sample.",
  },

  // ---- 3. The message -----------------------------------------------------
  {
    stage: 2,
    dur: 7,
    title: "What actually gets written",
    text: "Three numbers: which lab owns this, which project it belongs to, and which batch it came from. Two bytes each, so six bytes in total.",
  },
  {
    stage: 2,
    dur: 8,
    title: "Plus a seal that cannot be forged",
    text: "Two more bytes hold a truncated HMAC — a short tag computed from those six bytes with a key only the owner has. Change the owner number and the tag stops matching, so a forged stamp fails the check.",
  },
  {
    stage: 2,
    dur: 6,
    title: "Eight bytes, sixty-four bits",
    text: "That is the whole payload. Every square in the grid on the right is one bit of it, filling in as it is packed.",
  },

  // ---- 4. Insurance -------------------------------------------------------
  {
    stage: 3,
    dur: 7,
    title: "DNA gets damaged",
    text: "Cells mutate, PCR makes mistakes, sequencers misread. A mark that breaks the first time a letter changes would be useless in a real lab.",
  },
  {
    stage: 3,
    dur: 8,
    title: "Eight bytes of error correction",
    text: "Reed–Solomon — the same family of code used on CDs and in QR codes — adds eight parity bytes. Together they form a 128-bit codeword that survives up to four damaged bytes and still decodes exactly.",
  },
  {
    stage: 3,
    dur: 7,
    title: "And it is written more than once",
    text: "With {carriers} carrier codons and only 128 bits to write, the codeword repeats {tiles} time{tilesPlural} down the gene. Each repeat is another vote, so damage in one copy is outvoted by the others.",
  },

  // ---- 5. Writing it in ---------------------------------------------------
  {
    stage: 4,
    dur: 8,
    title: "One codon at a time",
    text: "For each carrier in key order, the codon is re-spelled to whichever synonym matches the bit it must hold. The coral flash is a codon being rewritten.",
    pin: { at: "carrier", label: "being rewritten now" },
  },
  {
    stage: 4,
    dur: 8,
    title: "Usually only the last letter moves",
    text: "The third letter of a codon is the one that rarely matters — the wobble position. Changing it swaps the spelling while the first two letters, which carry the meaning, stay put.",
    pin: { at: "carrier", label: "third letter changed" },
  },
  {
    stage: 4,
    dur: 7,
    title: "About half the codons never change",
    text: "If a codon already happens to spell the bit it needs, it is left alone. That is why far fewer edits are made than there are carriers.",
  },
  {
    stage: 4,
    dur: 8,
    title: "The protein is identical",
    text: "After every swap the sequence is translated and compared with the original. The amino acid chain comes out character for character the same: 100% protein identity, by construction, not by luck.",
  },

  // ---- 6. Reading it back -------------------------------------------------
  {
    stage: 5,
    dur: 8,
    title: "A sample arrives with no paperwork",
    text: "Someone hands you a sequenced construct. There is no original to compare against and no registry lookup. All the verifier has is the key.",
  },
  {
    stage: 5,
    dur: 8,
    title: "Read each carrier, then vote",
    text: "The same shuffle regenerates the carrier order, each codon is read as a 0 or a 1, and every repeated copy votes on each bit. The blue sweep is the read head going through the gene.",
    pin: { at: "carrier", label: "reading this bit" },
  },
  {
    stage: 5,
    dur: 7,
    title: "Then the seal is checked",
    text: "Reed–Solomon repairs anything the votes got wrong, and the HMAC tag is recomputed. If it matches, the owner, project and batch numbers are genuine.",
  },

  // ---- 7. Damage ----------------------------------------------------------
  {
    stage: 6,
    dur: 7,
    title: "Now break it on purpose",
    text: "Random letters across the construct are changed, the way real mutation or sequencing noise would. Drag the slider on the right to pick how much damage.",
  },
  {
    stage: 6,
    dur: 8,
    title: "Most damage misses, the rest is outvoted",
    text: "Red marks a carrier whose bit now reads wrong. Many mutations land on codons that are not carrying anything, and the repeated copies outvote most of the ones that do.",
    pin: { at: "damaged", label: "this bit now reads wrong" },
  },
  {
    stage: 6,
    dur: 8,
    title: "Reed–Solomon takes the last four",
    text: "Whatever survives the vote goes to the error correction. Up to four wrong bytes per copy are repaired exactly; beyond that the stamp is honestly reported as lost rather than guessed.",
    pin: { at: "damaged", label: "repaired by parity" },
  },
];

export const BEAT_START = BEATS.map((_, i) => BEATS.slice(0, i).reduce((a, b) => a + b.dur, 0));
export const TOTAL = BEATS.reduce((a, b) => a + b.dur, 0);

/** First beat index of each stage, and the stage's own start time and duration. */
export const STAGE_SPAN = STAGES.map((_, s) => {
  const first = BEATS.findIndex((b) => b.stage === s);
  const dur = BEATS.filter((b) => b.stage === s).reduce((a, b) => a + b.dur, 0);
  return { first, start: BEAT_START[first], dur };
});

/** Fill {codons}, {carriers}, {tiles} in a beat's text from the actual run. */
export function fillBeatText(text: string, v: { codons: number; carriers: number; tiles: number }): string {
  return text
    .replace(/\{codons\}/g, String(v.codons))
    .replace(/\{carriers\}/g, String(v.carriers))
    .replace(/\{tilesPlural\}/g, v.tiles === 1 ? "" : "s")
    .replace(/\{tiles\}/g, String(v.tiles));
}

export const beatAt = (t: number): number => {
  for (let i = BEATS.length - 1; i >= 0; i--) if (t >= BEAT_START[i]) return i;
  return 0;
};
