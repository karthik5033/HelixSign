"use client";

import React, { useState } from "react";
import {
 Radio,
 Cpu,
 Layers,
 Database,
 Terminal,
 Activity,
 ShieldCheck,
 CheckCircle2,
 Clock,
 ArrowRight,
 Info,
} from "lucide-react";

interface SubsystemInfo {
 id: string;
 name: string;
 layer: string;
 throughput: string;
 latency: string;
 specs: string[];
 description: string;
}

const SUBSYSTEM_SPECS: Record<string, SubsystemInfo> = {
 ingest: {
 id: "ingest",
 name: "Construct Ingestion & Bio-Validator",
 layer: "Layer 1: Ingestion & Validation",
 throughput: "Up to 50,000 bp / construct",
 latency: "< 25 ms parse time",
 specs: [
 "FASTA / GenBank multi-format sequence parser",
 "Strict Open Reading Frame (ORF) modulo-3 validation",
 "E. coli K-12 RefSeq codon bias table baseline profiling",
 "Dynamic capacity meter calculating available carrier positions",
 ],
 description:
 "Validates host coding sequences, verifies in-frame start/stop codons, and computes baseline Codon Adaptation Index (CAI) and GC content profiles.",
 },
 crypto: {
 id: "crypto",
 name: "HKDF Keyed PRNG & Carrier Permuter",
 layer: "Layer 2: Key Derivation & Permutation",
 throughput: "256-bit entropy keyspace",
 latency: "< 1.2 ms derivation",
 specs: [
 "RFC 5869 HKDF-SHA256 key derivation with biological salt",
 "Cryptographically secure pseudo-random carrier locus shuffling",
 "Eliminates spatial locus clustering across variable exons",
 "Prevents watermark localized stripping attacks",
 ],
 description:
 "Spreads ownership watermark payloads uniformly across candidate synonymous codons using secret-keyed cryptographic permutations.",
 },
 rs_codec: {
 id: "rs_codec",
 name: "Galois Field RS(16,8) Codec",
 layer: "Layer 3: Error Correction Coding",
 throughput: "16-byte codewords (8 data + 8 parity)",
 latency: "< 0.4 ms Berlekamp-Massey",
 specs: [
 "Reed-Solomon RS(16,8) over Galois Field GF(2^8)",
 "Corrects up to 4 symbol corruptions per 16-symbol tile",
 "Multi-tile interleaving for insertion/deletion resilience",
 "Tolerates up to 3.5% random point mutations with 100% recovery",
 ],
 description:
 "Encodes provenance metadata (owner, project, batch, ECDSA signature) into redundant Galois Field codewords to guarantee survival through biological noise.",
 },
 dpe: {
 id: "dpe",
 name: "Distribution-Preserving Embedder (DPE)",
 layer: "Layer 4: Synonymous Codon Sampling",
 throughput: "Host-matched codon tables",
 latency: "< 8.4 ms CPU inference",
 specs: [
 "Samples carrier codons to match native host codon statistics",
 "Enforces homopolymer ceiling (≤ 4 bp) and local GC tolerance",
 "Maintains strict protein invariance (100% amino acid identity)",
 "Evaluated under informed-warden k-mer and 1D-CNN benchmarks (/benchmark)",
 ],
 description:
 "Selects synonymous codons at HKDF-keyed carrier positions by sampling from host codon frequency distributions while preserving 100% protein identity.",
 },
 registry: {
 id: "registry",
 name: "Provenance Registry & REST Gateway",
 layer: "Layer 5: Enterprise Provenance Ledger",
 throughput: "1,500 verifications / sec",
 latency: "< 12 ms ledger query",
 specs: [
 "Async FastAPI endpoints with OpenAPI 3.1 schemas",
 "SHA-256 sequence integrity fingerprinting and audit trail",
 "ECDSA P-256 cryptographic authorship verification",
 "One-click GenBank / FASTA export and PDF compliance certification",
 ],
 description:
 "Provides verifiable, immutable proof of biological IP ownership, automated forensic strain comparison, and biosecurity screening integration.",
 },
};

export function SystemTopologyDiagram() {
 const [selectedSubsystem, setSelectedSubsystem] = useState<string>("dpe");
 const active = SUBSYSTEM_SPECS[selectedSubsystem] || SUBSYSTEM_SPECS.dpe;

 return (
 <div className="space-y-6">
 {/* Interactive Topology Visual Canvas */}
 <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-5 sm:p-6 shadow-none overflow-hidden relative">
 <div className="flex items-center justify-between pb-4 border-b border-[#e5e7eb]">
 <div className="flex items-center gap-2">
 <span className="w-2 h-2 rounded-full bg-[#171717]" />
 <span className="text-xs font-mono uppercase tracking-wider text-[#171717] font-semibold">
 End-to-End Steganographic DNA Provenance Architecture
 </span>
 </div>
 <span className="text-[11px] font-mono text-[#6b7280]">
 Click any block to inspect specifications
 </span>
 </div>

 {/* Multi-Layer Flow Architecture */}
 <div className="mt-6 grid grid-cols-1 md:grid-cols-5 gap-3 relative select-none">
 {/* Layer 1: Ingestion */}
 <div
 onClick={() => setSelectedSubsystem("ingest")}
 className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
 selectedSubsystem === "ingest"
 ? "border-[#f97316] bg-[#fff7ed] "
 : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#e5e7eb]"
 }`}
 >
 <div>
 <div className="flex items-center justify-between text-[#6b7280] mb-2">
 <span className="text-[10px] font-mono font-semibold text-[#6b7280] uppercase">
 LAYER 01
 </span>
 <Radio className="w-4 h-4 text-[#6b7280]" />
 </div>
 <h4 className="text-xs font-bold text-[#171717]">Construct Ingest</h4>
 <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
 FASTA/GenBank parser &amp; ORF validation.
 </p>
 </div>
 <div className="pt-3 border-t border-[#e5e7eb] mt-3 flex items-center justify-between text-[10px] font-mono text-[#6b7280]">
 <span>50,000 bp</span>
 <span className="text-[#6b7280]">&lt; 25 ms</span>
 </div>
 </div>

 {/* Layer 2: Key Derivation */}
 <div
 onClick={() => setSelectedSubsystem("crypto")}
 className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
 selectedSubsystem === "crypto"
 ? "border-[#f97316] bg-[#fff7ed] "
 : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#e5e7eb]"
 }`}
 >
 <div>
 <div className="flex items-center justify-between text-[#6b7280] mb-2">
 <span className="text-[10px] font-mono font-semibold text-[#6b7280] uppercase">
 LAYER 02
 </span>
 <Cpu className="w-4 h-4 text-[#6b7280]" />
 </div>
 <h4 className="text-xs font-bold text-[#171717]">HKDF Keyed PRNG</h4>
 <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
 256-bit carrier locus permutation.
 </p>
 </div>
 <div className="pt-3 border-t border-[#e5e7eb] mt-3 flex items-center justify-between text-[10px] font-mono text-[#6b7280]">
 <span>SHA-256</span>
 <span className="text-[#6b7280]">&lt; 1.2 ms</span>
 </div>
 </div>

 {/* Layer 3: Reed-Solomon Codec */}
 <div
 onClick={() => setSelectedSubsystem("rs_codec")}
 className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
 selectedSubsystem === "rs_codec"
 ? "border-[#f97316] bg-[#fff7ed] "
 : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#e5e7eb]"
 }`}
 >
 <div>
 <div className="flex items-center justify-between text-[#6b7280] mb-2">
 <span className="text-[10px] font-mono font-semibold text-[#f97316] uppercase">
 LAYER 03
 </span>
 <Layers className="w-4 h-4 text-[#f97316]" />
 </div>
 <h4 className="text-xs font-bold text-[#171717]">RS(16,8) GF(2^8)</h4>
 <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
 Galois Field ECC error correction tiles.
 </p>
 </div>
 <div className="pt-3 border-t border-[#e5e7eb] mt-3 flex items-center justify-between text-[10px] font-mono text-[#6b7280]">
 <span>t = 4 symbols</span>
 <span className="text-[#f97316] font-bold">&lt; 0.4 ms</span>
 </div>
 </div>

 {/* Layer 4: Distribution-Preserving Embedder */}
 <div
 onClick={() => setSelectedSubsystem("dpe")}
 className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
 selectedSubsystem === "dpe"
 ? "border-[#f97316] bg-[#fff7ed] "
 : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#e5e7eb]"
 }`}
 >
 <div>
 <div className="flex items-center justify-between text-[#6b7280] mb-2">
 <span className="text-[10px] font-mono font-semibold text-[#6b7280] uppercase">
 LAYER 04
 </span>
 <ShieldCheck className="w-4 h-4 text-[#6b7280]" />
 </div>
 <h4 className="text-xs font-bold text-[#171717]">Distribution-Preserving DPE</h4>
 <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
 Host-matched synonymous codon sampling.
 </p>
 </div>
 <div className="pt-3 border-t border-[#e5e7eb] mt-3 flex items-center justify-between text-[10px] font-mono text-[#6b7280]">
 <span>100% Protein ID</span>
 <span className="text-[#6b7280] font-bold">&lt; 8.4 ms</span>
 </div>
 </div>

 {/* Layer 5: Provenance Registry */}
 <div
 onClick={() => setSelectedSubsystem("registry")}
 className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
 selectedSubsystem === "registry"
 ? "border-[#f97316] bg-[#fff7ed] "
 : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#e5e7eb]"
 }`}
 >
 <div>
 <div className="flex items-center justify-between text-[#6b7280] mb-2">
 <span className="text-[10px] font-mono font-semibold text-[#6b7280] uppercase">
 LAYER 05
 </span>
 <Database className="w-4 h-4 text-[#6b7280]" />
 </div>
 <h4 className="text-xs font-bold text-[#171717]">Provenance Ledger</h4>
 <p className="text-[11px] text-[#6b7280] mt-1 leading-relaxed">
 SHA-256 audit trail &amp; FastAPI gateway.
 </p>
 </div>
 <div className="pt-3 border-t border-[#e5e7eb] mt-3 flex items-center justify-between text-[10px] font-mono text-[#6b7280]">
 <span>ECDSA P-256</span>
 <span className="text-[#6b7280]">&lt; 12 ms</span>
 </div>
 </div>
 </div>

 {/* Dataflow Connection Arrow Line */}
 <div className="hidden md:flex items-center justify-between px-10 py-3 text-[#6b7280] text-xs font-mono">
 <span>Raw Coding Sequence (CDS)</span>
 <ArrowRight className="w-3.5 h-3.5" />
 <span>Keyed Carrier Permutations</span>
 <ArrowRight className="w-3.5 h-3.5" />
 <span>Reed-Solomon Redundancy</span>
 <ArrowRight className="w-3.5 h-3.5" />
 <span>DPE Codon Sampling</span>
 <ArrowRight className="w-3.5 h-3.5" />
 <span>Verified Provenance Ledger</span>
 </div>
 </div>

 {/* Selected Subsystem Detail Card */}
 <div className="p-5 sm:p-6 rounded-xl border border-[#e5e7eb] bg-[#fafafa] shadow-none space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e5e7eb]">
 <div className="space-y-0.5">
 <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#f97316]">
 {active.layer}
 </span>
 <h3 className="text-base font-bold text-[#171717]">{active.name}</h3>
 </div>

 <div className="flex items-center gap-2">
 <span className="text-xs font-mono text-[#6b7280] bg-[#ffffff] border border-[#e5e7eb] px-2.5 py-1 rounded-md">
 Throughput: {active.throughput}
 </span>
 <span className="text-xs font-mono text-[#171717] bg-[#ffffff] border border-[#e5e7eb] px-2.5 py-1 rounded-md">
 Latency: {active.latency}
 </span>
 </div>
 </div>

 <p className="text-xs sm:text-sm text-[#171717] leading-relaxed font-sans">
 {active.description}
 </p>

 <div>
 <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#6b7280] block mb-2">
 Technical Specifications &amp; Guarantees
 </span>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
 {active.specs.map((spec, i) => (
 <div
 key={i}
 className="p-3 rounded-lg border border-[#e5e7eb] bg-[#ffffff] flex items-center gap-2.5 text-xs text-[#171717] font-sans"
 >
 <CheckCircle2 className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
 <span>{spec}</span>
 </div>
 ))}
 </div>
 </div>
 </div>
 </div>
 );
}

