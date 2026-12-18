import React from "react";
import Link from "next/link";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { ArrowRight, CheckCircle2, Database, Dna, FileCode2, ShieldCheck } from "lucide-react";

const HELD_OUT_GENES = [
  { locus: "b3920", gene: "yiiQ", lengthBp: 600, codons: 200, split: "test" },
  { locus: "b1703", gene: "ppsR", lengthBp: 834, codons: 278, split: "test" },
  { locus: "b2022", gene: "hisB", lengthBp: 1068, codons: 356, split: "test" },
  { locus: "b0930", gene: "asnS", lengthBp: 1401, codons: 467, split: "test" },
  { locus: "b0568", gene: "nfrA", lengthBp: 2973, codons: 991, split: "test" },
];

const REFERENCE_FASTAS = [
  { gene: "lacZ", organism: "E. coli K-12", lengthBp: 3075, codons: 1025, file: "01_pUC19_lacZ_beta_galactosidase.fasta" },
  { gene: "sfGFP", organism: "A. victoria / E. coli K-12", lengthBp: 717, codons: 239, file: "02_pGLO_sfGFP_superfolder.fasta" },
  { gene: "SpCas9", organism: "S. pyogenes", lengthBp: 4107, codons: 1369, file: "03_px458_SpCas9_endonuclease.fasta" },
  { gene: "bla (ampR)", organism: "E. coli", lengthBp: 861, codons: 287, file: "04_pUC19_ampR_beta_lactamase.fasta" },
  { gene: "mCherry", organism: "Discosoma sp.", lengthBp: 711, codons: 237, file: "05_mCherry_red_fluorescent_protein.fasta" },
  { gene: "T7RNAP", organism: "Phage T7", lengthBp: 2652, codons: 884, file: "06_T7_RNA_polymerase.fasta" },
  { gene: "luc2", organism: "P. pyralis", lengthBp: 1653, codons: 551, file: "07_firefly_luciferase_luc2.fasta" },
  { gene: "aph3", organism: "Tn5 / E. coli", lengthBp: 795, codons: 265, file: "08_kanamycin_resistance_aph3.fasta" },
  { gene: "cat", organism: "Tn9 / E. coli", lengthBp: 660, codons: 220, file: "09_chloramphenicol_acetyltransferase_cat.fasta" },
  { gene: "cre", organism: "Phage P1", lengthBp: 1032, codons: 344, file: "10_cre_recombinase_bacteriophage_p1.fasta" },
  { gene: "dCas9", organism: "S. pyogenes (D10A/H840A)", lengthBp: 4107, codons: 1369, file: "11_dCas9_catalytically_dead.fasta" },
  { gene: "tetR", organism: "Tn10 / E. coli", lengthBp: 624, codons: 208, file: "12_tetR_tetracycline_repressor.fasta" },
];

const PROTEIN_STRUCTURES = [
  { pdbId: "1CRN", format: "PDB", totalAtoms: 327, heavyAtoms: 327, kb: "48.3 KB" },
  { pdbId: "1UBQ", format: "PDB", totalAtoms: 660, heavyAtoms: 602, kb: "76.7 KB" },
  { pdbId: "1UBQ", format: "mmCIF", totalAtoms: 660, heavyAtoms: 602, kb: "100.8 KB" },
  { pdbId: "1VII", format: "PDB", totalAtoms: 596, heavyAtoms: 295, kb: "61.2 KB" },
  { pdbId: "1L2Y", format: "PDB", totalAtoms: 11552, heavyAtoms: 5852, kb: "936.7 KB" },
  { pdbId: "2GB1", format: "PDB", totalAtoms: 855, heavyAtoms: 436, kb: "84.1 KB" },
  { pdbId: "1MBN", format: "PDB", totalAtoms: 1260, heavyAtoms: 1260, kb: "144.0 KB" },
  { pdbId: "1LYZ", format: "PDB", totalAtoms: 1102, heavyAtoms: 1001, kb: "142.5 KB" },
  { pdbId: "1LYZ", format: "mmCIF", totalAtoms: 1102, heavyAtoms: 1001, kb: "239.7 KB" },
  { pdbId: "4HHB", format: "PDB", totalAtoms: 4779, heavyAtoms: 4558, kb: "462.7 KB" },
  { pdbId: "1EMA", format: "PDB", totalAtoms: 1866, heavyAtoms: 1771, kb: "185.7 KB" },
  { pdbId: "1BPI", format: "PDB", totalAtoms: 637, heavyAtoms: 470, kb: "79.4 KB" },
  { pdbId: "1CSP", format: "PDB", totalAtoms: 545, heavyAtoms: 505, kb: "69.2 KB" },
  { pdbId: "1SHG", format: "PDB", totalAtoms: 472, heavyAtoms: 472, kb: "60.2 KB" },
  { pdbId: "1TRZ", format: "PDB", totalAtoms: 926, heavyAtoms: 803, kb: "127.5 KB" },
  { pdbId: "3RN3", format: "PDB", totalAtoms: 1069, heavyAtoms: 962, kb: "120.2 KB" },
  { pdbId: "1ENH", format: "PDB", totalAtoms: 499, heavyAtoms: 466, kb: "61.5 KB" },
];

const MODEL_CHECKPOINTS = [
  { file: "digits_mlp_64_32_f32.safetensors", dataset: "load_digits", arch: "64-64-32-10", dtype: "F32", params: "6,570", acc: "95.00%", fp: "Clean" },
  { file: "digits_mlp_128_64_f32.safetensors", dataset: "load_digits", arch: "64-128-64-10", dtype: "F32", params: "17,226", acc: "99.17%", fp: "Clean" },
  { file: "digits_mlp_256_128_f32.safetensors", dataset: "load_digits", arch: "64-256-128-10", dtype: "F32", params: "50,826", acc: "97.22%", fp: "Clean" },
  { file: "digits_mlp_32_16_f32.safetensors", dataset: "load_digits", arch: "64-32-16-10", dtype: "F32", params: "2,778", acc: "95.56%", fp: "Clean" },
  { file: "digits_mlp_64_32_f16.safetensors", dataset: "load_digits", arch: "64-64-32-10", dtype: "F16", params: "6,570", acc: "95.00%", fp: "Clean" },
  { file: "digits_mlp_64_32_bf16.safetensors", dataset: "load_digits", arch: "64-64-32-10", dtype: "BF16", params: "6,570", acc: "95.00%", fp: "Clean" },
  { file: "digits_mlp_64_32_fp_acme.safetensors", dataset: "load_digits", arch: "64-64-32-10", dtype: "F32", params: "6,570", acc: "95.00%", fp: "Fingerprinted" },
  { file: "iris_mlp_32_16_f32.safetensors", dataset: "load_iris", arch: "4-32-16-3", dtype: "F32", params: "739", acc: "96.67%", fp: "Clean" },
  { file: "iris_mlp_64_32_f16.safetensors", dataset: "load_iris", arch: "4-64-32-3", dtype: "F16", params: "2,499", acc: "93.33%", fp: "Clean" },
  { file: "wine_mlp_48_24_f32.safetensors", dataset: "load_wine", arch: "13-48-24-3", dtype: "F32", params: "1,923", acc: "94.44%", fp: "Clean" },
  { file: "wine_mlp_64_32_bf16.safetensors", dataset: "load_wine", arch: "13-64-32-3", dtype: "BF16", params: "3,075", acc: "100.00%", fp: "Clean" },
  { file: "cancer_mlp_64_32_f32.safetensors", dataset: "load_breast_cancer", arch: "30-64-32-2", dtype: "F32", params: "4,130", acc: "99.12%", fp: "Clean" },
  { file: "cancer_mlp_128_64_f16.safetensors", dataset: "load_breast_cancer", arch: "30-128-64-2", dtype: "F16", params: "12,354", acc: "99.12%", fp: "Clean" },
  { file: "cancer_mlp_64_32_fp_helix.safetensors", dataset: "load_breast_cancer", arch: "30-64-32-2", dtype: "F32", params: "4,130", acc: "99.12%", fp: "Fingerprinted" },
];

const REPORTER_CONSTRUCTS = [
  {
    id: "lacz",
    name: "lacZ Reporter Benchmark",
    organism: "E. coli K-12 MG1655 (NC_000913.3)",
    lengthBp: "3,075 bp",
    codons: "1,025 codons",
    codec: "NCBI Translation Table 11",
    summary:
      "Full-length β-galactosidase coding sequence used to validate protein invariance (100.0% amino-acid identity) and multi-tile RS(16,8) capacity on a classic metabolic reporter.",
  },
  {
    id: "sfgfp",
    name: "sfGFP Fluorophore Cassette",
    organism: "Synthetic sfGFP Cassette",
    lengthBp: "717 bp",
    codons: "239 codons",
    codec: "209 eligible synonymous sites (buildCarrierLayout)",
    summary:
      "Primary testbed for the 11-step interactive stamping simulation. With 209 eligible synonymous codons, the 128-bit RS(16,8) codeword tiles across the coding frame with 100.0% translated protein identity.",
  },
  {
    id: "spcas9",
    name: "SpCas9 Endonuclease Testbed",
    organism: "Streptococcus pyogenes Cas9",
    lengthBp: "4,104 bp",
    codons: "1,368 codons",
    codec: "High-capacity multi-tile CDS",
    summary:
      "Large-construct stress case (4.1 kb) demonstrating multi-tile codeword dispersion and indel-resilient framing across long synthetic ORFs.",
  },
];

const CORPUS_SPLITS = [
  { split: "Train", count: "2,400 CDS", criterion: "Length >= 300 bp, valid start/stop, A/C/G/T only", overlap: "0 overlapping IDs" },
  { split: "Validation", count: "548 CDS", criterion: "Disjoint E. coli K-12 MG1655 genes", overlap: "0 overlapping IDs" },
  { split: "Test (Steganalysis)", count: "568 CDS", criterion: "Disjoint genes used for k-mer & 1D-CNN AUC", overlap: "0 overlapping IDs" },
  { split: "Held-Out Benchmark", count: "5 CDS", criterion: "600–2,973 bp (ml/data/test_genes.fasta)", overlap: "Excluded from train & val" },
];

export default function DatasetsPage() {
  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="sticky top-0 z-30 w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/benchmark" className="text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors">
              Benchmark
            </Link>
            <Link href="/research" className="hidden sm:block text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors">
              Research
            </Link>
            <Link href="/paper" className="hidden sm:block text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors">
              Paper
            </Link>
            <Link href="/docs" className="hidden sm:block text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors">
              Docs
            </Link>
            <Link href="/stamp">
              <Button size="sm" className="h-8 text-xs">
                Open Workspace
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto max-w-6xl w-full px-6 py-10 sm:py-14 space-y-14">
        {/* Hero */}
        <section>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#fed7aa] bg-[#fff7ed] px-3 py-1 text-[11px] font-mono uppercase tracking-[0.08em] text-[#c2410c]">
            <Database className="w-3.5 h-3.5" />
            Dataset Specification · NC_000913.3
          </div>
          <h1 className="mt-4 text-3xl sm:text-4xl lg:text-[44px] font-semibold tracking-[-0.03em] leading-[1.1] text-[#171717]">
            Corpus, Partitions &amp; <span className="text-[#f97316]">Construct Specifications</span>
          </h1>
          <p className="mt-4 max-w-[72ch] text-[15.5px] leading-[1.65] text-[#4b5563]">
            Every steganalysis AUC, noise-channel curve, and fitness metric in HelixSign is measured against the
            NCBI RefSeq <code className="font-mono text-[13.5px] text-[#171717]">NC_000913.3</code>{" "}
            <em>Escherichia coli</em> K-12 MG1655 coding-sequence corpus (Bacterial Translation Table 11) and
            three reference reporter/endonuclease constructs.
          </p>

          <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-6 border-y border-[#e5e7eb] py-6">
            <div>
              <dt className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Valid CDS Extracted</dt>
              <dd className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#171717]">4,300</dd>
              <p className="mt-1 text-xs text-[#6b7280]">ml/data/codon_usage_ecoli.json</p>
            </div>
            <div>
              <dt className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Sense Codons</dt>
              <dd className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#171717]">1,330,036</dd>
              <p className="mt-1 text-xs text-[#6b7280]">Host RSCU &amp; dicodon table</p>
            </div>
            <div>
              <dt className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">ML Splits (≥300 bp)</dt>
              <dd className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#f97316]">2,400 / 548 / 568</dd>
              <p className="mt-1 text-xs text-[#6b7280]">Train / Val / Test genes</p>
            </div>
            <div>
              <dt className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Leakage Audit</dt>
              <dd className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#171717]">PASS</dd>
              <p className="mt-1 text-xs text-[#6b7280]">0 cross-partition overlaps</p>
            </div>
          </dl>
        </section>

        {/* Reporter & Construct Testbeds */}
        <section>
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
                Reference Construct Testbeds
              </h2>
              <p className="mt-1 text-sm text-[#6b7280]">
                Benchmark coding sequences highlighted on the platform overview and interactive simulator.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {REPORTER_CONSTRUCTS.map((c) => (
              <div
                key={c.id}
                id={c.id}
                className="scroll-mt-20 rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-[#c2410c]">
                    <Dna className="w-4 h-4" />
                    <span>{c.lengthBp} · {c.codons}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-semibold text-[#171717] tracking-tight">{c.name}</h3>
                  <p className="mt-1 text-xs font-mono text-[#6b7280]">{c.organism}</p>
                  <p className="mt-4 text-[13.5px] leading-relaxed text-[#4b5563]">{c.summary}</p>
                </div>
                <div className="mt-6 pt-4 border-t border-[#f3f4f6] flex items-center justify-between text-xs">
                  <span className="font-mono text-[#6b7280]">{c.codec}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Corpus Partitions & Split Integrity */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
              ML Corpus Partitions &amp; Split Integrity
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
              Verified in <code className="font-mono text-xs text-[#171717]">ml/artifacts/audit/split_integrity.json</code>:
              no gene locus appears in more than one partition, and the 5 held-out genes used in channel/attack
              benchmarks are strictly excluded from training and validation.
            </p>
            <div className="mt-5 overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e5e7eb] bg-[#fafafa]">
                    <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Partition</th>
                    <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Count</th>
                    <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Selection / Filter</th>
                    <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Audit</th>
                  </tr>
                </thead>
                <tbody>
                  {CORPUS_SPLITS.map((row) => (
                    <tr key={row.split} className="border-b border-[#f3f4f6] last:border-b-0">
                      <td className="py-3 px-4 text-[13.5px] font-medium text-[#171717]">{row.split}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[13px] text-[#171717]">{row.count}</td>
                      <td className="py-3 px-4 text-[13px] text-[#4b5563]">{row.criterion}</td>
                      <td className="py-3 px-4 text-[12.5px] font-mono text-[#047857]">{row.overlap}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
              5 Held-Out Benchmark Genes
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
              Stored in <code className="font-mono text-xs text-[#171717]">ml/data/test_genes.fasta</code> and
              sampled across 600–3,000 nt for channel, indel, and attack evaluations.
            </p>
            <div className="mt-5 overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e5e7eb] bg-[#fafafa]">
                    <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Locus</th>
                    <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Gene</th>
                    <th className="py-2.5 px-4 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Length</th>
                    <th className="py-2.5 px-4 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Codons</th>
                  </tr>
                </thead>
                <tbody>
                  {HELD_OUT_GENES.map((g) => (
                    <tr key={g.locus} className="border-b border-[#f3f4f6] last:border-b-0">
                      <td className="py-2.5 px-4 font-mono text-[13px] text-[#f97316]">{g.locus}</td>
                      <td className="py-2.5 px-4 font-mono text-[13px] text-[#171717]">{g.gene}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[13px] text-[#171717]">{g.lengthBp} bp</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[13px] text-[#6b7280]">{g.codons}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Reference FASTA Construct Suite */}
        <section>
          <div className="mb-4">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
              12 Reference Coding Sequences (<code className="font-mono text-base">test_sequences/</code>)
            </h2>
            <p className="mt-1 text-sm text-[#4b5563]">
              Full-length reporter, resistance, and CRISPR coding sequences from{" "}
              <code className="font-mono text-xs text-[#171717]">test_sequences/manifest.json</code>.
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e5e7eb] bg-[#fafafa]">
                  <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Gene</th>
                  <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Organism / Source</th>
                  <th className="py-2.5 px-4 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Length</th>
                  <th className="py-2.5 px-4 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Codons</th>
                  <th className="py-2.5 px-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">FASTA File</th>
                </tr>
              </thead>
              <tbody>
                {REFERENCE_FASTAS.map((f) => (
                  <tr key={f.file} className="border-b border-[#f3f4f6] last:border-b-0">
                    <td className="py-2.5 px-4 font-mono text-[13px] font-medium text-[#f97316]">{f.gene}</td>
                    <td className="py-2.5 px-4 text-[13px] text-[#4b5563]">{f.organism}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[13px] text-[#171717]">{f.lengthBp.toLocaleString()} bp</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[13px] text-[#6b7280]">{f.codons.toLocaleString()}</td>
                    <td className="py-2.5 px-4 font-mono text-[12px] text-[#6b7280]">{f.file}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3D Protein & Model Checkpoint Test Datasets */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
              17 RCSB Protein Structures (<code className="font-mono text-base">test_dataset/proteins/</code>)
            </h2>
            <p className="mt-1 text-sm text-[#4b5563]">
              Real experimental PDB &amp; mmCIF entries for <Link href="/mesh-stego" className="text-[#f97316] hover:underline">/mesh-stego</Link>.
            </p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e5e7eb] bg-[#fafafa]">
                    <th className="py-2.5 px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">PDB ID</th>
                    <th className="py-2.5 px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Format</th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Total Atoms</th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Heavy</th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Size</th>
                  </tr>
                </thead>
                <tbody>
                  {PROTEIN_STRUCTURES.map((p) => (
                    <tr key={`${p.pdbId}-${p.format}`} className="border-b border-[#f3f4f6] last:border-b-0">
                      <td className="py-2 px-3 font-mono text-[12.5px] font-medium text-[#171717]">{p.pdbId}</td>
                      <td className="py-2 px-3 font-mono text-[12px] text-[#6b7280]">{p.format}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[12.5px] text-[#171717]">{p.totalAtoms.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[12.5px] text-[#4b5563]">{p.heavyAtoms.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[12px] text-[#6b7280]">{p.kb}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-[#171717]">
              14 Model Checkpoints (<code className="font-mono text-base">test_dataset/models/</code>)
            </h2>
            <p className="mt-1 text-sm text-[#4b5563]">
              Trained <code className="font-mono text-xs text-[#171717]">.safetensors</code> MLPs for <Link href="/model-fingerprint" className="text-[#f97316] hover:underline">/model-fingerprint</Link>.
            </p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#e5e7eb] bg-[#fafafa]">
                    <th className="py-2.5 px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Checkpoint</th>
                    <th className="py-2.5 px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Arch</th>
                    <th className="py-2.5 px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Dtype</th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">Acc</th>
                    <th className="py-2.5 px-3 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">State</th>
                  </tr>
                </thead>
                <tbody>
                  {MODEL_CHECKPOINTS.map((m) => (
                    <tr key={m.file} className="border-b border-[#f3f4f6] last:border-b-0">
                      <td className="py-2 px-3 font-mono text-[11.5px] text-[#171717]">{m.file}</td>
                      <td className="py-2 px-3 font-mono text-[11.5px] text-[#6b7280] whitespace-nowrap">{m.arch}</td>
                      <td className="py-2 px-3 font-mono text-[11.5px] text-[#6b7280]">{m.dtype}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[12px] text-[#171717]">{m.acc}</td>
                      <td className="py-2 px-3 font-mono text-[11.5px]">
                        <span className={m.fp === "Fingerprinted" ? "text-[#f97316] font-medium" : "text-[#6b7280]"}>
                          {m.fp}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* CDS Extraction & Validation Pipeline */}
        <section className="rounded-2xl border border-[#e5e7eb] bg-[#fafafa] p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.08em] text-[#6b7280]">
            <FileCode2 className="w-4 h-4 text-[#f97316]" />
            <span>ml/data/download_ecoli.py · Validation Rules</span>
          </div>
          <h2 className="mt-2 text-xl font-semibold text-[#171717]">How Coding Sequences Are Filtered</h2>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13.5px] text-[#4b5563]">
            <div className="rounded-xl border border-[#e5e7eb] bg-white p-4">
              <div className="flex items-center gap-1.5 font-medium text-[#171717]">
                <CheckCircle2 className="w-4 h-4 text-[#f97316]" />
                <span>Alphabet &amp; Frame</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">
                Strictly unambiguous A/C/G/T bases with nucleotide length divisible by 3.
              </p>
            </div>
            <div className="rounded-xl border border-[#e5e7eb] bg-white p-4">
              <div className="flex items-center gap-1.5 font-medium text-[#171717]">
                <CheckCircle2 className="w-4 h-4 text-[#f97316]" />
                <span>Start &amp; Stop Codons</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">
                Valid bacterial Table 11 start/stop boundaries with zero internal premature stop codons.
              </p>
            </div>
            <div className="rounded-xl border border-[#e5e7eb] bg-white p-4">
              <div className="flex items-center gap-1.5 font-medium text-[#171717]">
                <CheckCircle2 className="w-4 h-4 text-[#f97316]" />
                <span>Length Floor</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">
                ML train/val/test partitions filter to CDS ≥ 300 bp (≥ 100 codons) for carrier capacity.
              </p>
            </div>
            <div className="rounded-xl border border-[#e5e7eb] bg-white p-4">
              <div className="flex items-center gap-1.5 font-medium text-[#171717]">
                <ShieldCheck className="w-4 h-4 text-[#f97316]" />
                <span>Shared Ranking</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">
                <code className="font-mono text-[11px]">contracts/codon_ranking.json</code> keeps TypeScript and Python codon tables identical.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/benchmark"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] px-4 py-2 text-xs font-medium text-white hover:bg-[#262626] transition-colors"
            >
              <span>View Steganalysis Benchmark</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/docs?topic=eval-results"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-4 py-2 text-xs font-medium text-[#171717] hover:bg-[#f4f4f5] transition-colors"
            >
              <span>Read Evaluation Docs</span>
            </Link>
            <Link
              href="/simulation?mode=watermark"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#fed7aa] bg-[#fff7ed] px-4 py-2 text-xs font-medium text-[#c2410c] hover:bg-[#ffedd5] transition-colors"
            >
              <span>Simulate Watermarking</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/simulation?mode=codon-channel"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-4 py-2 text-xs font-medium text-[#171717] hover:bg-[#f4f4f5] transition-colors"
            >
              <span>3D Channel Simulation</span>
            </Link>
            <Link
              href="/registry"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-4 py-2 text-xs font-medium text-[#171717] hover:bg-[#f4f4f5] transition-colors"
            >
              <span>Open Provenance Registry</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
