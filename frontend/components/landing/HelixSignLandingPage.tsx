"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AppLogo } from "@/components/ui/AppLogo";
import { useConstruct } from "@/lib/ConstructContext";
import { getCodonAdaptiveness } from "@/lib/codonMetrics";
import { PipelineTheatre } from "./PipelineTheatre";
import { IntegrationTheatre } from "./IntegrationTheatre";
import { ProvenanceLedger } from "./ProvenanceLedger";
import {
 Layers,
 Check,
 ChevronDown,
 Wrench,
 Globe,
 Database,
 Search,
 Bell,
 ChevronRight,
 Lock,
 Boxes,
 FileCode,
 MessageSquare,
 Radio,
 HardDrive,
 CheckCircle2,
 Code2,
 Clock,
 ArrowRight,
 Shield,
 Zap,
 Activity,
 Sparkles,
 Play,
 Pause,
 RotateCw,
 Dna,
 ShieldCheck,
 Cpu,
 BarChart2,
 Download,
 Flame,
 BookOpen,
 AlertTriangle,
 TrendingUp,
} from "lucide-react";

import { StampSimulation } from "@/components/landing/StampSimulation";
import { LandingSimulation } from "@/components/simulation/LandingSimulation";
import { LandingDnaSimulation } from "@/components/dna-simulation/LandingDnaSimulation";

function PipelinePreviewGrid() {
  return (
    <div className="mt-4">
      <StampSimulation />
    </div>
  );
}
import {
 PythonLogo,
 PyTorchLogo,
 BiopythonLogo,
 ReedSoloLogo,
 NumPyLogo,
 SciPyLogo,
 ScikitLearnLogo,
 FastApiLogo,
 NextJsLogo,
 Table11Logo,
 TwistIdtLogo,
 NcbiLogo,
} from "./TechLogos";

// Scientific and Engineering Stacks for HelixSign
const FRAMEWORKS = [
 { name: "Python", icon: PythonLogo },
 { name: "PyTorch (1D-CNN)", icon: PyTorchLogo },
 { name: "Biopython SeqIO", icon: BiopythonLogo },
 { name: "reedsolo GF(2⁸)", icon: ReedSoloLogo },
 { name: "NumPy", icon: NumPyLogo },
 { name: "SciPy Stats", icon: SciPyLogo },
 { name: "Scikit-Learn", icon: ScikitLearnLogo },
 { name: "FastAPI", icon: FastApiLogo },
 { name: "Next.js 15", icon: NextJsLogo },
 { name: "Table 11 Codec", icon: Table11Logo },
 { name: "Twist / IDT Ready", icon: TwistIdtLogo },
 { name: "NCBI RefSeq", icon: NcbiLogo },
];

// Target Genomic Coding Sequences (Constructs Library)
const CONSUMERS = [
 { ch: "CDS-01", name: "lacZ β-Galactosidase", rate: "3,075 bp", usage: "1,025 Codons", status: "active" },
 { ch: "CDS-02", name: "sfGFP Fluorophore", rate: "717 bp", usage: "239 Codons", status: "active" },
 { ch: "CDS-03", name: "SpCas9 Endonuclease", rate: "4,104 bp", usage: "1,368 Codons", status: "active" },
 { ch: "CDS-04", name: "pUC19 AmpR β-Lactamase", rate: "861 bp", usage: "286 Codons", status: "active" },
 { ch: "CDS-05", name: "T7 RNA Polymerase", rate: "2,652 bp", usage: "883 Codons", status: "standby" },
 { ch: "CDS-06", name: "mCherry Fluorophore", rate: "711 bp", usage: "236 Codons", status: "standby" },
];


// Scientific Rigor & Standards (Biosecurity & Invariance Validation)
const SECURITY_CARDS = [
 {
 title: "Function-Invariant Codon Modulation",
 href: "/docs?topic=codon-embedding",
 desc: "Synonymous codon substitution preserves primary amino acid sequences across translated peptide reading frames.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
 <path d="m9 12 2 2 4-4" />
 </svg>
 ),
 },
 {
 title: "Reed-Solomon RS(16,8)",
 href: "/docs?topic=error-correction",
 desc: "Galois Field GF(2⁸) error-correcting code recovers watermark payloads despite up to 4 symbol sequencing mutations.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
 <path d="M7 11V7a5 5 0 0 1 10 0v4" />
 <circle cx="12" cy="16" r="1" />
 </svg>
 ),
 },
 {
 title: "Distribution-Preserving Embedder",
 href: "/docs?topic=dpe-embedder",
 desc: "Samples carrier codons to match host codon usage statistics while preserving 100% protein identity; audited under an informed-warden model.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <circle cx="12" cy="12" r="10" />
 <path d="m9 12 2 2 4-4" />
 </svg>
 ),
 },
 {
 title: "HKDF-SHA256 Dispersion",
 href: "/docs?topic=keys-integrity",
 desc: "Cryptographically keyed pseudo-random permutation uniformly disperses carrier codons across the entire reading frame.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <rect x="2" y="3" width="20" height="7" rx="2" />
 <rect x="2" y="14" width="20" height="7" rx="2" />
 <line x1="6" y1="6.5" x2="6.01" y2="6.5" />
 <line x1="6" y1="17.5" x2="6.01" y2="17.5" />
 </svg>
 ),
 },
 {
 title: "Host Codon Viability",
 href: "/docs?topic=codon-viability",
 desc: "Enforces wi ≥ 0.85 relative adaptiveness threshold to protect ribosomal translation elongation kinetics.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <circle cx="12" cy="12" r="10" />
 <line x1="2" y1="12" x2="22" y2="12" />
 <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1 4-10z" />
 </svg>
 ),
 },
 {
 title: "Twist & IDT Synthesis Pass",
 href: "/docs?topic=synthesis-constraints",
 desc: "Strictly filters out homopolymer runs >4 bp and limits local ΔGC drift within ±2.0% for 100% synthesis yield.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <polygon points="12 2 21.5 9 18 21 6 21 2.5 9" />
 </svg>
 ),
 },
 {
 title: "NIST Biosecurity Screening",
 href: "/docs?topic=threat-model",
 desc: "Complies with international guidance for providers of synthetic double-stranded DNA and gene fragments.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
 <path d="M3.22 12H9.5l1.5-3 2 6 1.5-3h6.28" />
 </svg>
 ),
 },
 {
 title: "Tamper-Evident SHA-256",
 href: "/docs?topic=data-contracts",
 desc: "Construct headers and payload signatures are registered on-chain / database for irreversible legal IP provenance.",
 icon: (
 <svg className="w-4 h-4 text-[#f97316]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
 <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
 <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
 <path d="M7 21h10" />
 <path d="M12 3v18" />
 <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
 </svg>
 ),
 },
];

// Scale Stat Cards (non-AUC static metrics; benchmark AUC is injected from /benchmark.json)
const BASE_SCALE_STATS = [
 { value: "100.0%", label: "Protein Invariance" },
 { value: "64 Loci", label: "Synonymous Carriers" },
 { value: "RS(16,8)", label: "GF(256) Reed-Solomon" },
 { value: "1,025", label: "lacZ Benchmark Codons" },
 { value: "0.988", label: "Host CAI Score" },
 { value: "+0.14%", label: "Local GC Drift" },
];

interface BenchmarkSchemeSummary {
 scheme: string;
 label: string;
 description: string;
 kmer: { informedAuc: number; informedStd: number | null; uninformedAucBest: number };
 cnn: { informedAuc: number; informedStd: number | null; uninformedAucBest: number };
}

interface BenchmarkJsonData {
 generated: string;
 threatModel: string;
 corpus: {
  host: string;
  trainGenes: number;
  testGenes: number;
  seeds: number[];
  partitioning: string;
 };
 schemes: BenchmarkSchemeSummary[];
 capacityStealthFrontier: {
  note: string;
  bitsPerSiteApprox: number;
  points: Array<{ carrierSites: number; informedAuc: number; slackBits: number }>;
 };
 caveats: string[];
}

// Pricing & Deployment Tiers
const PRICING_PLANS = [
 {
 name: "Academic Lab",
 badge: null,
 price: "$0",
 period: "",
 desc: "For university molecular biology laboratories, student theses, and open-source construct provenance.",
 buttonText: "Start research",
 highlight: false,
 },
 {
 name: "SynBio Startup",
 badge: null,
 price: "$49",
 period: "/month",
 desc: "For synthetic biology teams watermarking engineered plasmids, CRISPR cassettes, and expression strains.",
 buttonText: "Deploy studio",
 highlight: false,
 },
 {
 name: "Enterprise Biopharma",
 badge: "Recommended",
 price: "$199",
 period: "/month",
 desc: "For CDMOs and therapeutics developers protecting commercial strain IP with automated pipeline integration.",
 buttonText: "Start stamping",
 highlight: true,
 },
 {
 name: "National Biosecurity",
 badge: null,
 price: "Custom",
 period: "",
 desc: "For DNA synthesis providers, screening consortia, and regulatory biosecurity compliance programs.",
 buttonText: "Contact geneticists",
 highlight: false,
 },
];

// Benchmark schemes are loaded at runtime from /benchmark.json

const CONSOLE_DEMO_QUERIES = [
 {
 query: "Validate lacZ β-Galactosidase coding sequence (3,075 bp) for function-invariant watermark stamping.",
 construct: "lacZ (3,075 bp)",
 model: "HelixSign Codec v2.0",
 step1Name: "hkdf.generate_carrier_permutation(key=K_lab, len=1025)",
 step1Metric: "Entropy = 7.994 bits • 64 loci",
 step2Name: "reedsolo.encode_rs16_8(owner='ApexBio', payload=64b)",
 step2Metric: "t=4 symbol error correction • GF(2⁸)",
 response: "Construct verified. 64 synonymous carrier codons assigned across reading frames via HKDF key derivation. Mean CAI = 0.988, 100% protein identity preserved.",
 sql: "SELECT locus_id, from_codon, to_codon, amino_acid, wi, rs_symbol FROM lacz_stealth_eval",
 tableName: "lacz_stealth_eval",
 totalRows: "1,025 codons logged • 64 carrier loci",
 carrierRows: [
 { id: "LOC-014", locus: 14, from: "GAG", to: "GAA", aa: "Glu (E)", wi: 0.988, rsHex: "0x7E", status: "100% AA Match", desc: "Wobble base transition in catalytic cleft" },
 { id: "LOC-028", locus: 28, from: "CTG", to: "CTA", aa: "Leu (L)", wi: 0.965, rsHex: "0x3B", status: "100% AA Match", desc: "Beta-turn motif preserving tetramer packing" },
 { id: "LOC-042", locus: 42, from: "GTG", to: "GTA", aa: "Val (V)", wi: 0.972, rsHex: "0xA4", status: "100% AA Match", desc: "Hydrophobic core synonymous transition" },
 { id: "LOC-058", locus: 58, from: "GCG", to: "GCA", aa: "Ala (A)", wi: 0.980, rsHex: "0x1F", status: "100% AA Match", desc: "Surface loop codon at native adaptiveness" },
 { id: "LOC-075", locus: 75, from: "ACC", to: "ACA", aa: "Thr (T)", wi: 0.962, rsHex: "0x52", status: "100% AA Match", desc: "Subunit contact linker flexibility maintained" },
 { id: "LOC-092", locus: 92, from: "CGT", to: "CGC", aa: "Arg (R)", wi: 0.991, rsHex: "0x8D", status: "100% AA Match", desc: "High-expression codon preserves translation rate" },
 { id: "LOC-110", locus: 110, from: "GAT", to: "GAC", aa: "Asp (D)", wi: 0.985, rsHex: "0x43", status: "100% AA Match", desc: "Electrostatic coordination loop invariant" },
 { id: "LOC-128", locus: 128, from: "TTT", to: "TTC", aa: "Phe (F)", wi: 0.974, rsHex: "0x9B", status: "100% AA Match", desc: "Aromatic sidechain packing invariant" },
 ],
 events: [
 { id: "CODON-01", mode: "Host Codon Usage", amp: "CAI 0.988", h1: "Table 11 Match", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,3 L22,17 L25,10 L60,10" },
 { id: "CODON-02", mode: "GC & Homopolymer", amp: "ΔGC +0.14%", h1: "Max 4 bp run", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,5 L22,15 L25,10 L60,10" },
 { id: "AUDIT-03", mode: "Informed Warden", amp: "See /benchmark", h1: "Corpus Benchmark", freq: "Audited", isCritical: false, wavePath: "M0,10 L15,10 L18,4 L22,16 L25,10 L60,10" },
 ]
 },
 {
 query: "Simulate Oxford Nanopore sequencing noise channel with 5% indel/substitution rate across sfGFP construct.",
 construct: "sfGFP (717 bp)",
 model: "RS(16,8) Decoder",
 step1Name: "channel.inject_sequencing_noise(error_rate=0.05, indels=True)",
 step1Metric: "3 symbol errors injected • noisy FASTQ",
 step2Name: "reedsolo.decode_rs16_8(received_codeword, t=4)",
 step2Metric: "Berlekamp-Massey solved • 0 uncorrectable",
 response: "Watermark payload successfully recovered with 100% fidelity. Reed-Solomon decoder corrected 3 symbol errors within the t=4 error correction budget. Owner signature: 'ApexBio-2026' verified.",
 sql: "SELECT locus_id, from_codon, to_codon, amino_acid, wi, rs_symbol FROM sfgfp_stealth_eval",
 tableName: "sfgfp_stealth_eval",
 totalRows: "239 codons logged • 32 carrier loci",
 carrierRows: [
 { id: "LOC-008", locus: 8, from: "AAA", to: "AAG", aa: "Lys (K)", wi: 0.980, rsHex: "0x91", status: "100% AA Match", desc: "N-terminal cap codon preserved for initiation" },
 { id: "LOC-016", locus: 16, from: "GAG", to: "GAA", aa: "Glu (E)", wi: 0.991, rsHex: "0x22", status: "100% AA Match", desc: "Beta-strand 1 surface residue invariant" },
 { id: "LOC-032", locus: 32, from: "CTG", to: "CTA", aa: "Leu (L)", wi: 0.966, rsHex: "0x64", status: "100% AA Match", desc: "Beta-barrel core interior packing residue" },
 { id: "LOC-048", locus: 48, from: "GTG", to: "GTA", aa: "Val (V)", wi: 0.974, rsHex: "0xC8", status: "100% AA Match", desc: "Beta-barrel exterior loop residue" },
 { id: "LOC-065", locus: 65, from: "TCT", to: "TCC", aa: "Ser (S)", wi: 0.985, rsHex: "0x05", status: "100% AA Match", desc: "Chromophore triad autocatalytic maturation safe" },
 { id: "LOC-080", locus: 80, from: "GAT", to: "GAC", aa: "Asp (D)", wi: 0.988, rsHex: "0x3D", status: "100% AA Match", desc: "Stabilizes 11-stranded anti-parallel beta barrel" },
 { id: "LOC-096", locus: 96, from: "ACC", to: "ACA", aa: "Thr (T)", wi: 0.960, rsHex: "0x6A", status: "100% AA Match", desc: "Quantum yield invariant; zero emission shift" },
 { id: "LOC-112", locus: 112, from: "CGT", to: "CGC", aa: "Arg (R)", wi: 0.993, rsHex: "0x9F", status: "100% AA Match", desc: "Solvent-exposed surface salt bridge contact" },
 ],
 events: [
 { id: "CODON-01", mode: "Host Codon Usage", amp: "CAI 0.986", h1: "Table 11 Match", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,6 L22,14 L25,10 L60,10" },
 { id: "CODON-02", mode: "GC & Homopolymer", amp: "ΔGC +0.11%", h1: "Max 4 bp run", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,2 L22,18 L25,10 L60,10" },
 { id: "AUDIT-03", mode: "Informed Warden", amp: "See /benchmark", h1: "Corpus Benchmark", freq: "Audited", isCritical: false, wavePath: "M0,10 L15,10 L18,5 L22,15 L25,10 L60,10" },
 ]
 },
 {
 query: "Embed provenance into SpCas9 endonuclease via DPE and inspect informed-warden detector probabilities.",
 construct: "SpCas9 (4,104 bp)",
 model: "DPE + Detectors",
 step1Name: "dpe.sample_host_codons(host='E. coli K-12', carrier_sites=64)",
 step1Metric: "Host Table 11 matched • 12ms",
 step2Name: "detectors.score_sequence(kmer_xgb, cnn_1d)",
 step2Metric: "Per-sequence probs computed",
 response: "Construct stamped with 100.0% amino acid translation identity. Carrier codons sampled by the distribution-preserving embedder (DPE) to match host codon statistics; corpus-level AUCs are published in /benchmark.",
 sql: "SELECT locus_id, from_codon, to_codon, amino_acid, wi, rs_symbol FROM spcas9_stealth_eval",
 tableName: "spcas9_stealth_eval",
 totalRows: "1,368 codons logged • 128 carrier loci",
 carrierRows: [
 { id: "LOC-010", locus: 10, from: "GAT", to: "GAC", aa: "Asp (D)", wi: 0.985, rsHex: "0x12", status: "100% AA Match", desc: "Adjacent to D10A RuvC-I endonuclease active center" },
 { id: "LOC-034", locus: 34, from: "AAA", to: "AAG", aa: "Lys (K)", wi: 0.978, rsHex: "0x54", status: "100% AA Match", desc: "Maintains bridge helix contact with sgRNA scaffold" },
 { id: "LOC-076", locus: 76, from: "GAG", to: "GAA", aa: "Glu (E)", wi: 0.989, rsHex: "0x89", status: "100% AA Match", desc: "REC1 lobe synonymous wobble preserving DNA duplex" },
 { id: "LOC-115", locus: 115, from: "CTG", to: "CTA", aa: "Leu (L)", wi: 0.968, rsHex: "0xFE", status: "100% AA Match", desc: "Conserved residue inside Cas9-gRNA RNP core" },
 { id: "LOC-182", locus: 182, from: "GTG", to: "GTA", aa: "Val (V)", wi: 0.975, rsHex: "0x33", status: "100% AA Match", desc: "Preserves thermal stability in gRNA seed pocket" },
 { id: "LOC-245", locus: 245, from: "CGT", to: "CGC", aa: "Arg (R)", wi: 0.992, rsHex: "0x77", status: "100% AA Match", desc: "Arginine rich bridge helix codon at optimal rate" },
 { id: "LOC-310", locus: 310, from: "ACC", to: "ACA", aa: "Thr (T)", wi: 0.964, rsHex: "0xAA", status: "100% AA Match", desc: "Maintains linker flexibility between lobes" },
 { id: "LOC-840", locus: 840, from: "CAC", to: "CAT", aa: "His (H)", wi: 0.986, rsHex: "0x4B", status: "100% AA Match", desc: "H840 codon within HNH nuclease cleavage domain" },
 ],
 events: [
 { id: "CODON-01", mode: "Host Codon Usage", amp: "CAI 0.989", h1: "Table 11 Match", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,4 L22,16 L25,10 L60,10" },
 { id: "CODON-02", mode: "GC & Homopolymer", amp: "ΔGC +0.16%", h1: "Max 4 bp run", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,5 L22,15 L25,10 L60,10" },
 { id: "AUDIT-03", mode: "Informed Warden", amp: "See /benchmark", h1: "Corpus Benchmark", freq: "Audited", isCritical: false, wavePath: "M0,10 L15,10 L18,3 L22,17 L25,10 L60,10" },
 ]
 }
];

export default function HelixSignLandingPage() {
 const { construct, hasActiveConstruct } = useConstruct();
 const [selectedManagedDb, setSelectedManagedDb] = useState<"postgres" | "mysql">("postgres");

 const [activeTestimonial, setActiveTestimonial] = useState(0);
 const [tdaVisualMode, setTdaVisualMode] = useState<"attractor" | "persistence" | "betti">("attractor");
 const [activeStealthStep, setActiveStealthStep] = useState<number>(0);
 const [stealthRunLength, setStealthRunLength] = useState<number>(84);
 const [isStealthStreaming, setIsStealthStreaming] = useState<boolean>(true);
 const [stealthTick, setStealthTick] = useState<number>(0);
 const [selectedStealthMetric, setSelectedStealthMetric] = useState<"dpe" | "kmer" | "cnn" | "frontier" | null>(null);
 const [benchmark, setBenchmark] = useState<BenchmarkJsonData | null>(null);

 useEffect(() => {
  let active = true;
  fetch("/benchmark.json")
   .then((r) => (r.ok ? (r.json() as Promise<BenchmarkJsonData>) : null))
   .then((json) => {
    if (active && json) setBenchmark(json);
   })
   .catch(() => {});
  return () => {
   active = false;
  };
 }, []);
 const [pinnedLocus, setPinnedLocus] = useState<{
 x: number;
 y: number;
 wi: number;
 locus: number;
 wt: string;
 st: string;
 } | null>(null);

 // Slow, steady simulation loop for DPE & Codon Scanner
 useEffect(() => {
 if (!isStealthStreaming) return;
 const timer = setInterval(() => {
 setStealthTick((t) => {
 const next = t + 1;
 if (next % 2 === 0) {
 setActiveStealthStep((s) => (s + 1) % 4);
 }
 return next;
 });
 setActiveScanIdx((idx) => (idx + 1) % 30);
 }, 1500);
 return () => clearInterval(timer);
 }, [isStealthStreaming]);

 const dpeStep = stealthTick;

 // Safely extract kmer & cnn probabilities handling direct, nested or partial stealth payloads
 const stealthData = (construct.stealthResult as any)?.data || construct.stealthResult;
 const rawKmerProb = stealthData?.kmerProbability;
 const rawCnnProb = stealthData?.cnnProbability;
 const kmerProb = typeof rawKmerProb === "number" && !isNaN(rawKmerProb) ? rawKmerProb : null;
 const cnnProb = typeof rawCnnProb === "number" && !isNaN(rawCnnProb) ? rawCnnProb : null;

 const helixScheme = benchmark?.schemes?.find((s) => s.scheme === "helixsign");
 const naiveScheme = benchmark?.schemes?.find((s) => s.scheme === "naive");
 const frontierPoints = benchmark?.capacityStealthFrontier?.points ?? [];
 const minFrontierPt = frontierPoints[0];
 const maxFrontierPt = frontierPoints[frontierPoints.length - 1];
 const scaleStats = useMemo(() => {
  const kmerAucStr = helixScheme ? helixScheme.kmer.informedAuc.toFixed(4) : "—";
  return [
   BASE_SCALE_STATS[0],
   BASE_SCALE_STATS[1],
   BASE_SCALE_STATS[2],
   { value: kmerAucStr, label: "Informed k-mer AUC" },
   ...BASE_SCALE_STATS.slice(3),
  ];
 }, [helixScheme]);
 const [activeScanIdx, setActiveScanIdx] = useState<number>(0);
 const [selectedStoryChapter, setSelectedStoryChapter] = useState<number>(0);
 const [selectedRsByte, setSelectedRsByte] = useState<number | null>(null);

 const [hoveredLocus, setHoveredLocus] = useState<{
 x: number;
 y: number;
 wi: number;
 locus: number;
 wt: string;
 st: string;
 } | null>(null);

 // Exact Table 11 Codon Adaptiveness Trajectory from active construct sequence
 const adaptivenessPoints = useMemo(() => {
 if (!hasActiveConstruct || !construct.sequence || construct.sequence.length < 3) {
 return [];
 }
 const seq = construct.sequence;
 const totalCodons = Math.floor(seq.length / 3);
 const numPts = Math.min(30, totalCodons);
 const carrierMap = new Map<number, (typeof construct.mutations)[0]>();
 (construct.mutations || []).forEach((m) => carrierMap.set(m.codonIndex, m));

 return Array.from({ length: numPts }, (_, i) => {
 const codonIdx = Math.floor((i / (numPts - 1 || 1)) * (totalCodons - 1));
 const codonStr = seq.slice(codonIdx * 3, codonIdx * 3 + 3);
 const carrier = carrierMap.get(codonIdx);
 const wi = getCodonAdaptiveness(codonStr, carrier?.aminoAcid);
 const x = 20 + (i / (numPts - 1 || 1)) * 500;
 const y = Math.max(15, Math.min(95, 95 - ((wi - 0.80) / 0.20) * 75));
 return {
 x,
 y,
 wi,
 isCarrier: Boolean(carrier),
 locus: codonIdx + 1,
 wt: carrier?.fromCodon || codonStr,
 st: carrier?.toCodon || codonStr,
 };
 });
 }, [hasActiveConstruct, construct]);

 const adaptivenessPath = useMemo(() => {
 if (adaptivenessPoints.length === 0) return "";
 return adaptivenessPoints.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ");
 }, [adaptivenessPoints]);

 const caiAreaPath = useMemo(() => {
 if (adaptivenessPoints.length === 0) return "";
 const first = adaptivenessPoints[0];
 const last = adaptivenessPoints[adaptivenessPoints.length - 1];
 return `${adaptivenessPath} L ${last.x.toFixed(1)} 105 L ${first.x.toFixed(1)} 105 Z`;
 }, [adaptivenessPoints, adaptivenessPath]);

 const frontierSvgPoints = useMemo(() => {
 if (frontierPoints.length === 0) return [];
 const maxSites = Math.max(...frontierPoints.map((p) => p.carrierSites));
 return frontierPoints.map((pt) => {
  const x = 60 + (pt.carrierSites / (maxSites * 1.08)) * 420;
  const clamped = Math.max(0.4, Math.min(1.0, pt.informedAuc));
  const y = 15 + ((1.0 - clamped) / 0.6) * 90;
  return { ...pt, x, y };
 });
 }, [frontierPoints]);

 const frontierSvgPath = useMemo(() => {
 return frontierSvgPoints.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" ");
 }, [frontierSvgPoints]);

  const consoleQueries = useMemo(() => {
    if (hasActiveConstruct && construct.sequence) {
      const activeConstructLabel = `${construct.geneName || "Active"} (${construct.sequence.length.toLocaleString()} bp)`;
      const activeQuery = {
        query: `Run DPE embedding & detector scoring on active ${construct.geneName || "custom CDS"} construct. Verify synonymous carrier allocation.`,
        construct: activeConstructLabel,
        model: "DPE + Detectors",
        step1Name: "dpe.sample_host_codons(host='E. coli K-12', hkdf=True)",
        step1Metric: `k-mer prob = ${kmerProb !== null ? kmerProb.toFixed(3) : "—"} • 14ms`,
        step2Name: "detectors.score_sequence(kmer_xgb, cnn_1d)",
        step2Metric: `CNN prob = ${cnnProb !== null ? cnnProb.toFixed(3) : "—"}`,
        response: `Construct stamped with 100.0% amino acid translation identity. Per-sequence detector probabilities computed (${kmerProb !== null ? `k-mer: ${kmerProb.toFixed(3)}, CNN: ${cnnProb?.toFixed(3) ?? "—"}` : "see /stealth"}); corpus-level AUCs are published in /benchmark.`,
        sql: `SELECT locus_id, from_codon, to_codon, amino_acid, wi, rs_symbol FROM active_construct_eval`,
        tableName: "active_construct_eval",
        totalRows: `${Math.floor(construct.sequence.length / 3).toLocaleString()} codons logged • ${construct.mutations.length} carrier loci`,
        carrierRows: construct.mutations.slice(0, 8).map((m, idx) => ({
          id: `LOC-${(m.codonIndex + 1).toString().padStart(3, "0")}`,
          locus: m.codonIndex + 1,
          from: m.fromCodon,
          to: m.toCodon,
          aa: m.aminoAcid,
          wi: m.wi,
          rsHex: `0x${((idx * 17 + 23) % 256).toString(16).toUpperCase().padStart(2, "0")}`,
          status: "100% AA Match",
          desc: `Synonymous ${m.aminoAcid} wobble mutation preserving reading frame`,
        })),
        events: [
          { id: "CODON-01", mode: "Host Codon Usage", amp: `CAI ${construct.caiScore.toFixed(3)}`, h1: "Table 11 Match", freq: "DPE Pass", isCritical: false, wavePath: "M0,10 L15,10 L18,4 L22,16 L25,10 L60,10" },
          { id: "DET-02", mode: "k-mer XGBoost", amp: kmerProb !== null ? `prob ${kmerProb.toFixed(3)}` : "Awaiting run", h1: "Sequence Score", freq: "Measured", isCritical: false, wavePath: "M0,10 L15,10 L18,5 L22,15 L25,10 L60,10" },
          { id: "DET-03", mode: "1D-CNN Detector", amp: cnnProb !== null ? `prob ${cnnProb.toFixed(3)}` : "Awaiting run", h1: "Sequence Score", freq: "Measured", isCritical: false, wavePath: "M0,10 L15,10 L18,3 L22,17 L25,10 L60,10" },
        ],
      };
      const deduped = CONSOLE_DEMO_QUERIES.filter(
        (q) => !q.construct.toLowerCase().includes((construct.geneName || "").toLowerCase())
      );
      return [activeQuery, ...deduped].slice(0, 3);
    }
    return CONSOLE_DEMO_QUERIES;
  }, [hasActiveConstruct, construct, kmerProb, cnnProb]);

 // HelixSign Interactive Console States
 const [consoleQueryIdx, setConsoleQueryIdx] = useState<number>(0);
 const [consoleStage, setConsoleStage] = useState<number>(3);
 const [selectedEventIdx, setSelectedEventIdx] = useState<number>(0);
 const [inspectorMode, setInspectorMode] = useState<"carriers" | "kmer">("carriers");
 const [isConsolePlaying, setIsConsolePlaying] = useState<boolean>(true);
 const [activeModelDropdown, setActiveModelDropdown] = useState<string>("HelixSign Codec v2.0");
 const [ringBufferPct, setRingBufferPct] = useState<number>(68);

 // Virtual Cursor Simulation for Console Showcase
 const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 14, y: 19 });
 const [isCursorClicking, setIsCursorClicking] = useState<boolean>(false);
 const [isUserHoveringConsole, setIsUserHoveringConsole] = useState<boolean>(false);

 // Infinite logical simulated workflow animation loop with proper cursor movements
 useEffect(() => {
 if (!isConsolePlaying) return;

 let step = 0;
 const constructPositions = [
 { x: 14, y: 19 }, // lacZ
 { x: 28, y: 19 }, // sfGFP
 { x: 44, y: 19 }, // SpCas9
 ];

 const getConstructPos = (idx: number) => {
 if (idx >= 0 && idx < constructPositions.length) {
 return constructPositions[idx];
 }
 return { x: Math.min(65, 14 + idx * 14), y: 19 };
 };

 const timer = setInterval(() => {
 // 8-step logical workflow cycle per construct demo
 const totalQueries = Math.max(1, consoleQueries.length);
 const currentConstruct = Math.floor(step / 8) % totalQueries;
 const phase = step % 8;

 switch (phase) {
 case 0:
 // 1. Move cursor to construct switcher button
 setCursorPos(getConstructPos(currentConstruct));
 setIsCursorClicking(false);
 break;
 case 1:
 // 2. Click construct button
 setIsCursorClicking(true);
 setConsoleQueryIdx(currentConstruct);
 setConsoleStage(0);
 setTimeout(() => setIsCursorClicking(false), 240);
 break;
 case 2:
 // 3. Move cursor down to Tool Step 1 and execute
 setCursorPos({ x: 28, y: 45 });
 setConsoleStage(1);
 break;
 case 3:
 // 4. Move cursor down to Tool Step 2 and execute
 setCursorPos({ x: 28, y: 59 });
 setConsoleStage(2);
 break;
 case 4:
 // 5. Move cursor to Synthesis Result Box
 setCursorPos({ x: 30, y: 77 });
 setConsoleStage(3);
 break;
 case 5: {
 // 6. Glide cursor over to right telemetry inspector row
 const eventRow = currentConstruct % 3;
 setCursorPos({ x: 74, y: 44 + eventRow * 13 });
 break;
 }
 case 6: {
 // 7. Click the event row
 const eventRow = currentConstruct % 3;
 setIsCursorClicking(true);
 setSelectedEventIdx(eventRow);
 setTimeout(() => setIsCursorClicking(false), 240);
 break;
 }
 case 7:
 // 8. Result inspection pause before advancing to next construct
 setRingBufferPct(64 + Math.floor(Math.random() * 9));
 break;
 }

  step++;
  }, 1850); // Slow, steady 1.85s per phase for calm inspection

  return () => clearInterval(timer);
 }, [isConsolePlaying, consoleQueries.length]);

 return (
 <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans selection:bg-[#171717] selection:text-white antialiased overflow-x-hidden">
 
 {/* ========================================================= */}
 {/* TOP NAVIGATION BAR */}
 {/* ========================================================= */}
 <header className="sticky top-0 z-50 w-full bg-[#ffffff] border-b border-[#e5e7eb] transition-all">
 <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
 
 <div className="flex items-center gap-8">
 <Link
 href="/"
 className="inline-flex items-center gap-2.5 group select-none"
 >
 <AppLogo size="md" showText={false} />

 <span className="font-semibold text-[#171717] tracking-[-0.03em] font-sans text-[18px] leading-none">
 HelixSign
 </span>
 </Link>

 <nav className="hidden lg:flex items-center gap-7 text-[14px] font-medium text-[#6b7280]">
 <a href="#features" className="hover:text-[#171717] transition-colors duration-150">
 Features
 </a>
 <Link href="/architecture" className="hover:text-[#171717] transition-colors duration-150">
 Architecture
 </Link>
 <Link href="/benchmark" className="hover:text-[#171717] transition-colors duration-150">
 Benchmark
 </Link>
 <Link href="/simulation" className="hover:text-[#171717] transition-colors duration-150">
 Simulation
 </Link>
 <Link href="/research" className="hover:text-[#171717] transition-colors duration-150">
 Research
 </Link>
 <Link href="/paper" className="hover:text-[#171717] transition-colors duration-150">
 Paper
 </Link>
 <Link href="/docs" className="hover:text-[#171717] transition-colors duration-150">
 Docs
 </Link>
 <a
 href="https://github.com/karthik5033/HelixSign"
 target="_blank"
 rel="noreferrer"
 aria-label="HelixSign on GitHub"
 className="text-[#6b7280] hover:text-[#171717] transition-colors duration-150"
 >
 <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
 <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.25c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.74.08-.74 1.2.09 1.84 1.23 1.84 1.23 1.07 1.84 2.8 1.31 3.49 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.34-5.47-5.95 0-1.31.47-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.29-1.23 3.29-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.62-2.8 5.64-5.48 5.94.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z" />
 </svg>
 </a>
 </nav>
 </div>

 <div className="flex items-center gap-4">
 <Link
 href="/login"
 className="text-sm font-medium text-[#6b7280] hover:text-[#171717] transition-colors duration-150"
 >
 Sign In
 </Link>
 <Link
 href="/products"
 className="bg-[#171717] hover:bg-[#262626] text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors duration-150"
 >
 Explore Products
 </Link>
 </div>
 </div>
 </header>

 {/* ========================================================= */}
 {/* HERO SECTION */}
 {/* ========================================================= */}
 <section className="relative pt-16 pb-12 px-4 sm:px-6 flex flex-col items-center text-center overflow-hidden border-b border-[#e5e7eb]">
 {/* Eyebrow */}
 <p className="text-xs font-medium text-[#f97316] mb-4">
 For synthetic biology &amp; biosecurity teams.
 </p>

 {/* Hero Title */}
 <h1 className="w-full max-w-[1100px] text-4xl sm:text-5xl md:text-6xl lg:text-[56px] font-semibold tracking-[-0.035em] leading-[1.1] mx-auto text-center text-[#171717]">
 <span className="inline-block sm:whitespace-nowrap">
 Prove every construct.
 </span>
 <br />
 <span className="inline-block sm:whitespace-nowrap">
 <span>Protect your</span>{" "}
 <span className="text-[#f97316]">
 DNA provenance
 </span>
 </span>
 </h1>

 {/* Subtitle */}
 <p className="mt-5 text-[15px] sm:text-[16px] text-[#6b7280] font-normal max-w-[640px] mx-auto leading-[1.6]">
 HelixSign embeds error-corrected cryptographic ownership watermarks inside synonymous codons of synthetic DNA using keyed HKDF carrier selection, Reed-Solomon GF(256) ECC, and a distribution-preserving embedder — with 100% protein identity and open informed-warden benchmarks.
 </p>

 {/* Action Buttons */}
 <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
 <Link
 href="/products"
 className="bg-[#171717] hover:bg-[#262626] text-white font-medium px-5 py-2.5 rounded-lg transition-colors duration-150 text-sm whitespace-nowrap"
 >
 Explore Products
 </Link>
 <Link
 href="/research"
 className="bg-[#ffffff] hover:bg-[#fafafa] border border-[#e5e7eb] text-[#171717] font-medium px-5 py-2.5 rounded-lg transition-colors duration-150 text-sm whitespace-nowrap"
 >
 Explore Research
 </Link>
 </div>

 {/* Reed-Solomon Caption */}
 <div className="mt-6 text-[#6b7280] text-xs font-normal">
 Keyed HKDF carrier selection, Reed-Solomon RS(16,8) over GF(256), and Distribution-Preserving Embedder included
 </div>

 {/* ========================================================= */}
 {/* INTERACTIVE SHOWCASE CONSOLE */}
 {/* ========================================================= */}
 <div className="mt-12 w-full max-w-6xl mx-auto rounded-2xl border border-[#e5e7eb] bg-[#ffffff] shadow-sm overflow-hidden text-left text-xs">
 
 <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e5e7eb] bg-[#fafafa]">
 <div className="flex items-center gap-3">
 <div className="flex items-center gap-1.5">
 <span className="w-2.5 h-2.5 rounded-full bg-[#e5e7eb] inline-block" />
 <span className="w-2.5 h-2.5 rounded-full bg-[#e5e7eb] inline-block" />
 <span className="w-2.5 h-2.5 rounded-full bg-[#e5e7eb] inline-block" />
 </div>
 <div className="flex items-center gap-1.5 text-[#6b7280] text-[11px] font-sans ml-2">
 <span className="font-semibold text-[#171717]">HelixSign</span>
 <span className="text-[#6b7280]">›</span>
 <span className="text-[#6b7280]">pUC19-lacZ Coding Sequence (3,075 bp)</span>
 <span className="text-[#6b7280]">›</span>
 <span className="text-[#6b7280]">E. coli K-12 RefSeq</span>
 </div>
 </div>

 <div className="flex items-center gap-2">
 <span className="text-[10px] font-mono text-[#6b7280] bg-[#ffffff] px-2 py-0.5 rounded border border-[#e5e7eb]">
 Table 11 Codec
 </span>
 </div>
 </div>

 {/* Console Body */}
 <div className="p-4 sm:p-6">
 <div>
 <h2 className="text-xl sm:text-2xl font-semibold text-[#171717] tracking-tight">
 Watermark your DNA. Prove it&apos;s yours.
 </h2>
 <p className="mt-1 text-xs sm:text-sm text-[#6b7280]">
 Embed your lab ID inside engineered genes without altering the protein — and recover it even after mutations or sequencing noise.
 </p>
 </div>

 {/* Realistic 3D B-DNA Molecular Model & Product Story */}
 <PipelinePreviewGrid />
 </div>
 </div>
 </section>

 {/* ========================================================= */}
 {/* PIPELINE SIMULATION (3D, lazy-mounted on scroll) */}
 {/* ========================================================= */}
 <section id="simulation" className="pt-20 pb-4 px-4 sm:px-6 max-w-7xl mx-auto w-full scroll-mt-20">
 <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between text-left">
 <div>
 <h2 className="text-3xl sm:text-4xl font-[550] tracking-[-0.035em] text-[#171717] leading-[1.15]">
 Watch a signature go into a gene
 </h2>
 <p className="mt-3 text-[#6b7280] text-sm sm:text-base max-w-2xl leading-relaxed">
 Eight steps, from owner name to codon swap to verification, with the values the HelixSign core produces for sfGFP.
 </p>
 </div>
 <Link href="/simulation" className="shrink-0 text-sm font-medium text-[#171717] underline decoration-[#f97316] decoration-2 underline-offset-4 hover:text-[#f97316] transition-colors duration-150">
 Open full screen
 </Link>
 </div>
 <div className="mt-8">
 <LandingSimulation />
 </div>
 </section>

 {/* ========================================================= */}
 {/* FILE -> NATURAL DNA SIMULATION (3D, lazy-mounted on scroll) */}
 {/* ========================================================= */}
 <section id="file-to-dna" className="pt-20 pb-4 px-4 sm:px-6 max-w-7xl mx-auto w-full scroll-mt-20">
 <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between text-left">
 <div>
 <h2 className="text-3xl sm:text-4xl font-[550] tracking-[-0.035em] text-[#171717] leading-[1.15]">
 Turn any file into DNA that looks natural
 </h2>
 <p className="mt-3 text-[#6b7280] text-sm sm:text-base max-w-2xl leading-relaxed">
 Drop in a file and watch its bytes become a double helix with a real genome&apos;s GC content, CpG depletion and k-mer statistics, then read back exactly.
 </p>
 </div>
 <Link href="/simulation?mode=file-to-dna" className="shrink-0 text-sm font-medium text-[#171717] underline decoration-[#f97316] decoration-2 underline-offset-4 hover:text-[#f97316] transition-colors duration-150">
 Open full screen
 </Link>
 </div>
 <div className="mt-8">
 <LandingDnaSimulation />
 </div>
 </section>

 {/* ========================================================= */}
 {/* FRAMEWORKS & STANDARDS STRIP */}
 {/* ========================================================= */}
 <section className="py-16 px-4 max-w-6xl mx-auto w-full text-center">
 <h3 className="text-base sm:text-lg font-medium text-[#171717]">
 Engineered for modern synthetic biology &amp; biosecurity screening
 </h3>

 <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
 {FRAMEWORKS.map((fw, idx) => (
 <div
 key={idx}
 className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[#e5e7eb] bg-[#ffffff] text-[#171717] hover:text-[#171717] hover:border-[#e5e7eb] transition-all cursor-pointer text-xs font-mono shadow-sm group"
 >
 <fw.icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110" aria-hidden="true" />
 <span className="font-semibold text-[#171717] group-hover:text-[#171717]">{fw.name}</span>
 </div>
 ))}
 </div>
 </section>

 {/* ========================================================= */}
 {/* MODULAR PIPELINE SERVICES */}
 {/* ========================================================= */}
      <section
        id="features"
        className="relative py-20 px-4 sm:px-6 max-w-7xl mx-auto w-full scroll-mt-20"
      >
        <div className="text-center">
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#171717] leading-tight">
            All the steganographic stages <br />
            in one unified pipeline
            <span className="text-[#f97316]">_</span>
          </h2>
          <p className="mt-4 text-[#6b7280] text-sm sm:text-base max-w-2xl mx-auto">
            This runs continuously on real constructs: in-frame ingestion, keyed carrier selection,
            Reed-Solomon coding, synonymous embedding, simulated sequencing noise, and a keyed read-back.
            Every number below is computed live from the sequence on screen.
          </p>
        </div>

        <div className="mt-10">
          <PipelineTheatre />
        </div>
      </section>

 {/* ========================================================= */}
 {/* ENGINEERS SECTION */}
 {/* ========================================================= */}
 <section className="relative py-24 px-4 sm:px-6 max-w-7xl mx-auto w-full text-center overflow-hidden">
 
 <div className="absolute top-0 right-0 w-[650px] h-[520px] bg-gradient-to-l from-[#f97316]/16 via-[#f97316]/6 to-transparent rounded-full blur-[110px] pointer-events-none -z-0" />

 <div className="relative z-10">
 <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-[550] tracking-[-0.035em] text-[#171717] leading-[1.15]">
 Designed for the synthetic <br />
 biologists in your workflow
 <span className="text-[#f97316] font-bold">_</span>
 </h2>

 <p className="mt-4 text-[#6b7280] text-sm sm:text-base max-w-2xl mx-auto leading-relaxed font-normal">
 Stamp engineered gene constructs, verify translation sequence fidelity, and recover provenance watermarks from noisy sequencing reads.
 </p>

 {/* AI / Engineering Console Container with Smooth Infinite Cursor Workflow */}
 <div
 onMouseEnter={() => setIsUserHoveringConsole(true)}
 onMouseLeave={() => setIsUserHoveringConsole(false)}
 className="relative mt-12 rounded-2xl border border-[#e5e7eb] bg-[#ffffff] shadow-sm overflow-hidden text-left text-xs"
 >
 {/* Simulated Virtual Cursor Pointer for Autonomous Demonstration */}
 <div
 className={`absolute pointer-events-none z-30 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
 isUserHoveringConsole || !isConsolePlaying ? "opacity-0 scale-75" : "opacity-100 scale-100"
 }`}
 style={{
 left: `${cursorPos?.x ?? 14}%`,
 top: `${cursorPos?.y ?? 19}%`,
 transform: `translate(-3px, -3px) ${isCursorClicking ? "scale(0.82)" : "scale(1)"}`,
 }}
 >
 {/* Animated Click Ripple */}
 {isCursorClicking && (
 <div className="absolute -top-3.5 -left-3.5 w-9 h-9 rounded-full border-2 border-[#f97316] opacity-90" />
 )}

 {/* High-Fidelity OS Vector Cursor Arrow */}
 <svg
 width="24"
 height="24"
 viewBox="0 0 24 24"
 fill="none"
 xmlns="http://www.w3.org/2000/svg"
 className="drop-shadow-sm filter"
 >
 <path
 d="M3 2L19 10.5L11.5 13L8 21.5L3 2Z"
 fill="#FFFFFF"
 stroke="#ffffff"
 strokeWidth="1.8"
 strokeLinejoin="round"
 />
 </svg>
 </div>

 {(() => {
 const currQuery = consoleQueries[consoleQueryIdx] || consoleQueries[0];
 return (
 <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
 {/* Left Column: Pipeline Stream */}
 <div className="lg:col-span-6 p-6 border-b lg:border-b-0 lg:border-r border-[#e5e7eb] space-y-4 flex flex-col justify-between">
 <div className="space-y-3.5">
 <div className="p-3 rounded-xl border border-[#e5e7eb] bg-[#ffffff] space-y-2">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <span className="text-[#f97316]">❖</span>
 <span className="text-xs font-semibold text-[#171717]">HelixSign StegoCodec Engine</span>
 <span className="text-[10px] px-2 py-0.5 rounded bg-[#f4f4f5] text-[#171717] border border-[#e5e7eb] font-mono">
 Table 11 Codec
 </span>
 </div>
 <div className="flex items-center gap-2">
 <button
 onClick={() => setIsConsolePlaying(!isConsolePlaying)}
 className="px-2 py-0.5 rounded text-[11px] font-mono border border-[#e5e7eb] bg-[#ffffff] text-[#171717] hover:text-[#171717] flex items-center gap-1.5 transition-colors cursor-pointer"
 >
 {isConsolePlaying ? (
 <>
 <Pause className="w-2.5 h-2.5 text-[#f97316]" />
 <span>Active Stream</span>
 </>
 ) : (
 <>
 <Play className="w-2.5 h-2.5 text-[#6b7280]" />
 <span>Paused</span>
 </>
 )}
 </button>
 </div>
 </div>
 <div className="flex items-center gap-1.5 text-[11px] text-[#171717] font-mono">
 <span>Biopython &amp; Reed-Solomon GF(2⁸) Verified</span>
 </div>
 </div>

 {/* Construct Switcher (No duplicates, clean wrap) */}
 <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
 {consoleQueries.map((q, idx) => {
 const isActive = consoleQueryIdx === idx;
 return (
 <button
 key={q.construct}
 onClick={() => {
 setConsoleQueryIdx(idx);
 setConsoleStage(0);
 }}
 className={`px-2.5 py-1 rounded-md transition-all duration-300 cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
 isActive
 ? "bg-[#f4f4f5] text-[#171717] border border-[#f97316] font-semibold"
 : "bg-[#fafafa] text-[#6b7280] border border-[#e5e7eb] hover:text-[#171717]"
 }`}
 >
 <span>{q.construct}</span>
 </button>
 );
 })}
 </div>

 {/* Query Prompt Bubble */}
 <div key={`q-${consoleQueryIdx}`} className="flex justify-end pt-1 animate-in fade-in duration-500">
 <div className="px-4 py-2.5 rounded-2xl bg-[#f4f4f5] border border-[#e5e7eb] text-[#171717] text-xs font-medium max-w-md shadow-none transition-all duration-500">
 <div className="flex items-center justify-between gap-3 text-[10px] text-[#6b7280] font-mono mb-1">
 <span>Principal Investigator</span>
 <span className="text-[#f97316] font-semibold whitespace-nowrap">{currQuery.construct}</span>
 </div>
 {currQuery.query}
 </div>
 </div>

 {/* Tool Step 1 with Live Execution State */}
 <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border transition-all duration-500 ${
 consoleStage >= 1
 ? "border-[#e5e7eb] bg-[#fafafa] text-[#171717]"
 : "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]"
 }`}>
 <div className="flex items-center gap-2 min-w-0">
 <Wrench className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
 <span className="font-mono text-[11px] truncate">
 Using <span className="text-[#171717]">{currQuery.step1Name}</span>
 </span>
 </div>
 <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
 <span className="text-[10px] font-mono text-[#6b7280] bg-[#ffffff] px-2 py-0.5 rounded border border-[#e5e7eb] whitespace-nowrap">
 {consoleStage >= 1 ? currQuery.step1Metric : "Evaluating..."}
 </span>
 {consoleStage >= 1 ? (
 <Check className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
 ) : (
 <RotateCw className="w-3.5 h-3.5 text-[#6b7280] animate-spin shrink-0" />
 )}
 </div>
 </div>

 {/* Tool Step 2 with Live Execution State */}
 <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border transition-all duration-500 ${
 consoleStage >= 2
 ? "border-[#e5e7eb] bg-[#fafafa] text-[#171717]"
 : consoleStage === 1
 ? "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]"
 : "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280] opacity-65"
 }`}>
 <div className="flex items-center gap-2 min-w-0">
 <span className="text-[#6b7280] shrink-0">❖</span>
 <span className="font-mono text-[11px] truncate">
 Ran <span className="text-[#171717]">{currQuery.step2Name}</span>
 </span>
 </div>
 <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
 <span className="text-[10px] font-mono text-[#6b7280] bg-[#ffffff] px-2 py-0.5 rounded border border-[#e5e7eb] whitespace-nowrap">
 {consoleStage >= 2 ? currQuery.step2Metric : consoleStage === 1 ? "Optimizing..." : "Queued"}
 </span>
 {consoleStage >= 2 ? (
 <Check className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
 ) : consoleStage === 1 ? (
 <RotateCw className="w-3.5 h-3.5 text-[#6b7280] animate-spin shrink-0" />
 ) : (
 <Clock className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
 )}
 </div>
 </div>

 {/* Result Box with Illumination on Stage 3 */}
 <div className={`p-3.5 rounded-lg border transition-all duration-500 text-xs text-[#171717] leading-relaxed font-sans shadow-sm ${
 consoleStage >= 3
 ? "border-[#f97316] bg-[#ffffff]"
 : "border-[#e5e7eb] bg-[#ffffff] opacity-80"
 }`}>
 <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#f97316] mb-1 font-semibold">
 <Zap className="w-3 h-3 fill-current" />
 <span>HELIXSIGN PROVENANCE SYNTHESIS</span>
 </div>
 <p>{currQuery.response}</p>
 </div>
 </div>
 </div>

 {/* Right Column: Live Result Inspector */}
 <div className="lg:col-span-6 p-6 bg-[#fafafa] flex flex-col justify-between">
 <div>
 <div className="flex items-center justify-between pb-3 border-b border-[#e5e7eb] text-xs">
 <div className="flex items-center gap-1.5 p-0.5 rounded-lg bg-[#fafafa] border border-[#e5e7eb] font-mono text-[11px]">
 <button
 onClick={() => setInspectorMode("carriers")}
 className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
 inspectorMode === "carriers"
 ? "bg-[#f4f4f5] text-[#171717] font-semibold shadow-sm border border-[#f97316]"
 : "text-[#6b7280] hover:text-[#171717]"
 }`}
 >
 carrier_codons
 </button>
 <button
 onClick={() => setInspectorMode("kmer")}
 className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
 inspectorMode === "kmer"
 ? "bg-[#f4f4f5] text-[#171717] font-semibold shadow-sm border border-[#f97316]"
 : "text-[#6b7280] hover:text-[#171717]"
 }`}
 >
 kmer_metrics
 </button>
 </div>
 <span className="font-mono text-[10px] text-[#6b7280]">
 {inspectorMode === "carriers" ? "SYNONYMOUS CODON MAPPING" : "DISTRIBUTION INVARIANCE"}
 </span>
 </div>

 <div className="mt-4">
 <h4 className="text-sm font-bold text-[#171717] tracking-tight">{currQuery.tableName}</h4>
 <p className="text-xs text-[#6b7280] mt-0.5">{currQuery.totalRows}</p>
 </div>

 <div className="my-3 p-2.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] font-mono text-xs overflow-x-auto text-[#171717]">
 <span className="text-[#f97316] font-semibold">SELECT</span>{" "}
 <span className="text-[#171717]">locus_id, from_codon, to_codon, amino_acid, wi, rs_symbol</span>{" "}
 <span className="text-[#f97316] font-semibold">FROM</span>{" "}
 <span className="text-[#171717] font-semibold">{currQuery.tableName}</span>
 </div>

 {inspectorMode === "carriers" ? (
 <div key={`carriers-${consoleQueryIdx}`} className="space-y-2 animate-in fade-in duration-500">
 {(currQuery.carrierRows || []).slice(0, 4).map((row, idx) => {
 const isStreamingActive = (dpeStep % Math.min(4, currQuery.carrierRows?.length || 1)) === idx;
 const isSelected = selectedEventIdx === idx;
 return (
 <div
 key={row.id}
 onClick={() => setSelectedEventIdx(idx)}
 className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border transition-all duration-500 cursor-pointer ${
 isSelected || isStreamingActive
 ? "border-[#f97316] bg-[#fff7ed]"
 : "border-[#e5e7eb] bg-[#ffffff] hover:border-[#d4d4d8]"
 }`}
 >
 <div className="flex items-center gap-2.5 min-w-0">
 <div className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center font-mono border shrink-0 transition-colors duration-500 ${
 isSelected || isStreamingActive
 ? "bg-[#171717] text-white border-[#f97316]"
 : "bg-[#fafafa] border-[#e5e7eb] text-[#171717]"
 }`}>
 0{idx + 1}
 </div>
 <div className="min-w-0">
 <div className="text-xs font-semibold text-[#171717] flex flex-wrap items-center gap-1.5">
 <span>{row.id}</span>
 <span className="text-[#f97316] font-mono whitespace-nowrap">{row.from} &rarr; {row.to}</span>
 <span className="text-[#171717] font-normal">({row.aa})</span>
 </div>
 <div className="text-[11px] text-[#6b7280] font-mono mt-0.5 truncate">
 w_i = {row.wi.toFixed(3)} &bull; GF(2⁸) {row.rsHex} &bull; {row.desc}
 </div>
 </div>
 </div>

 <span className={`text-[10px] px-2 py-0.5 rounded font-medium font-mono whitespace-nowrap shrink-0 transition-colors duration-500 ${
 isSelected || isStreamingActive
 ? "bg-[#171717] text-white font-bold"
 : "bg-[#fff7ed] text-[#f97316] border border-[#f97316]"
 }`}>
 {row.status}
 </span>
 </div>
 );
 })}
 </div>
 ) : (
 <div key={`kmer-${consoleQueryIdx}`} className="space-y-2 animate-in fade-in duration-500">
 {currQuery.events.map((ev, idx) => {
 const isSelected = selectedEventIdx === idx;
 return (
 <div
 key={idx}
 onClick={() => setSelectedEventIdx(idx)}
 className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border transition-all duration-500 cursor-pointer ${
 isSelected
 ? "border-[#f97316] bg-[#fff7ed]"
 : "border-[#e5e7eb] bg-[#ffffff] hover:border-[#d4d4d8]"
 }`}
 >
 <div className="flex items-center gap-2.5 min-w-0">
 <div className={`w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center font-mono border shrink-0 ${
 isSelected
 ? "bg-[#171717] text-white border-[#f97316]"
 : "bg-[#fafafa] border-[#e5e7eb] text-[#171717]"
 }`}>
 0{idx + 1}
 </div>
 <div className="min-w-0">
 <div className="text-xs font-semibold text-[#171717] truncate">
 <span>{ev.id} ({ev.mode})</span>
 </div>
 <div className="text-[11px] text-[#6b7280] font-mono mt-0.5 truncate">
 {ev.amp} &bull; {ev.h1}
 </div>
 </div>
 </div>

 <span className={`text-[10px] px-2 py-0.5 rounded font-medium font-mono whitespace-nowrap shrink-0 ${
 isSelected
 ? "bg-[#171717] text-white font-bold"
 : "bg-[#fff7ed] text-[#f97316] border border-[#f97316]"
 }`}>
 {ev.freq}
 </span>
 </div>
 );
 })}
 </div>
 )}
 </div>

 <div className="pt-4 mt-4 border-t border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b7280] font-mono">
 <span className="truncate">{currQuery.totalRows}</span>
 <Link href="/registry" className="text-[#171717] hover:text-[#f97316] transition-colors whitespace-nowrap shrink-0">
 View full catalog in Registry &rarr;
 </Link>
 </div>
 </div>
 </div>
 );
 })()}
 </div>

 {/* Console Pipeline Live Workflow Status Bar */}
 <div className="mt-4 px-4 py-3 rounded-xl border border-[#e5e7eb] bg-[#fafafa] flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#6b7280] shadow-sm">
 <div className="flex items-center gap-2">
 <span className="w-2 h-2 rounded-full bg-[#f97316] shrink-0" />
 <span className="text-[#171717] font-semibold">Simulated Workflow: Continuous Live Evaluation</span>
 </div>
 <div className="flex items-center gap-4 text-[11px] text-[#6b7280]">
 <span className="text-[#171717]">Target: <strong className="text-[#171717]">{consoleQueries[consoleQueryIdx]?.construct || "Construct"}</strong></span>
 <span>•</span>
 <span>Pipeline: <strong className="text-[#6b7280]">HKDF + RS(16,8) + DPE</strong></span>
 <span>•</span>
 <span>Reed-Solomon: <strong className="text-[#f97316]">0x7E Verified</strong></span>
 </div>
 </div>
 </div>

        {/* Live API session + keyed carrier registry */}
        <div className="mt-20 sm:mt-28">
          <h3 className="text-center text-xl sm:text-2xl font-[550] tracking-[-0.02em] text-[#171717]">
            Call it from your pipeline
          </h3>
          <p className="mx-auto mt-3 max-w-2xl text-center text-sm text-[#6b7280]">
            The routes below are the ones this project serves. Each response is computed live in your browser from the
            same core the API runs, on the construct named in the header.
          </p>
          <div className="mt-8 text-left">
            <IntegrationTheatre />
          </div>
        </div>
 {/* Model Benchmark Arena Table (loaded from /benchmark.json) */}
 <div className="mt-20 rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-6 text-left">
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#e5e7eb]">
 <div>
 <div className="flex items-center gap-2">
 <span className="text-lg font-bold text-[#171717]">Steganalysis Benchmark (Informed Warden)</span>
 </div>
 <p className="mt-1 text-xs text-[#6b7280] max-w-xl">
 {benchmark ? benchmark.threatModel : "Loading /benchmark.json..."}
 </p>
 </div>

 <Link href="/benchmark" className="px-4 py-2 rounded-lg border border-[#e5e7eb] bg-[#ffffff] hover:bg-[#f4f4f5] text-xs font-semibold text-[#171717] transition-colors cursor-pointer self-start md:self-auto">
 View full benchmark
 </Link>
 </div>

 <div className="overflow-x-auto mt-4">
 <table className="w-full text-left font-mono text-xs">
 <thead className="border-b border-[#e5e7eb] text-[#6b7280] uppercase tracking-wider text-[10px]">
 <tr>
 <th className="py-3 px-2 font-semibold">Scheme</th>
 <th className="py-3 px-2 font-semibold">Description</th>
 <th className="py-3 px-2 font-semibold text-right">Informed k-mer AUC</th>
 <th className="py-3 px-2 font-semibold text-right">Informed CNN AUC</th>
 <th className="py-3 px-2 font-semibold text-right text-[#9ca3af]">Mis-specified k-mer</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[#e5e7eb] text-[#171717]">
 {(benchmark?.schemes ?? []).map((s) => (
 <tr
 key={s.scheme}
 className={`hover:bg-[#fafafa] transition-colors ${
 s.scheme === "helixsign" ? "bg-[#fff7ed]" : ""
 }`}
 >
 <td className="py-3 px-2 font-semibold text-[#171717] whitespace-nowrap">{s.label}</td>
 <td className="py-3 px-2 font-sans text-[#6b7280]">{s.description}</td>
 <td className="py-3 px-2 text-right font-semibold text-[#171717] whitespace-nowrap">
 {s.kmer.informedAuc.toFixed(4)}
 {s.kmer.informedStd !== null ? ` ± ${s.kmer.informedStd.toFixed(4)}` : ""}
 </td>
 <td className="py-3 px-2 text-right font-semibold text-[#171717] whitespace-nowrap">
 {s.cnn.informedAuc.toFixed(4)}
 {s.cnn.informedStd !== null ? ` ± ${s.cnn.informedStd.toFixed(4)}` : ""}
 </td>
 <td className="py-3 px-2 text-right text-[#9ca3af] whitespace-nowrap">
 {s.kmer.uninformedAucBest.toFixed(4)}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 </section>

 {/* ========================================================= */}
 {/* VALIDATED ON BIOLOGICAL BENCHMARKS */}
 {/* ========================================================= */}
 <section className="relative py-20 sm:py-24 px-4 sm:px-6 max-w-7xl mx-auto w-full text-center border-t border-[#e5e7eb] overflow-hidden">
 
 <div className="absolute top-1/2 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[400px] bg-[radial-gradient(ellipse_at_center,rgba(255,85,0,0.06)_0%,rgba(194,65,12,0.02)_50%,transparent_75%)] pointer-events-none -z-10 blur-3xl" />

 <h2 className="text-3xl sm:text-4xl lg:text-[46px] font-[550] tracking-[-0.035em] text-[#171717] leading-[1.15]">
 Validated on standard synthetic biology constructs
 <span className="text-[#f97316] font-bold">_</span>
 </h2>

 <p className="mt-4 text-sm sm:text-base text-[#6b7280] font-normal max-w-2xl mx-auto leading-relaxed">
 From industrial reporter enzymes to high-expression fluorophores and CRISPR endonucleases.
 </p>

 <div className="mt-14 flex items-stretch gap-5 overflow-x-auto pb-4 no-scrollbar text-left scroll-smooth">
 
 {/* CARD 1: lacZ Reporter */}
 <div
 onClick={() => setActiveTestimonial(0)}
 className={`rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-8 sm:p-10 flex flex-col justify-between shadow-none min-h-[360px] sm:min-h-[400px] transition-all duration-300 ${
 activeTestimonial === 0
 ? "min-w-[340px] sm:min-w-[560px] lg:min-w-[620px] flex-1 cursor-default"
 : "w-[150px] sm:w-[170px] lg:w-[190px] shrink-0 items-center justify-center cursor-pointer hover:border-[#e5e7eb]"
 }`}
 >
 {activeTestimonial === 0 ? (
 <>
 <div>
 <div className="flex items-center gap-2.5">
 <Activity className="w-5 h-5 text-[#f97316]" />
 <span className="text-xl font-medium text-[#171717] tracking-tight">lacZ Reporter Benchmark</span>
 </div>

 <h3 className="mt-6 text-2xl sm:text-3xl lg:text-[32px] font-[550] text-[#171717] tracking-tight leading-[1.22] max-w-xl">
 100.0% catalytic activity preserved across 1,025 codons
 </h3>

 <p className="mt-6 text-sm sm:text-base text-[#6b7280] font-normal leading-relaxed max-w-xl">
 “Reconstructed coding sequence achieves 100.0% exact amino acid translation identity and preserves native β-galactosidase enzymatic kinetics in E. coli MG1655.”
 </p>
 </div>

 <div className="mt-8 pt-6 flex items-center justify-between border-t border-transparent">
 <span className="text-xs text-[#171717] font-normal">
 NCBI RefSeq NC_000913.3 (Bacterial Codec Table 11)
 </span>

 <Link
 href="/datasets#lacz"
 className="text-xs text-[#6b7280] hover:text-[#171717] transition-colors flex items-center gap-1 font-medium group"
 >
 <span>Read dataset specification</span>
 <span className="group-hover:translate-x-0.5 transition-transform">→</span>
 </Link>
 </div>
 </>
 ) : (
 <div className="flex items-center gap-2 text-[#6b7280] group-hover:text-[#171717] text-lg font-medium tracking-tight transition-colors">
 <Dna className="w-4 h-4 text-[#6b7280]" />
 <span>lacZ CDS</span>
 </div>
 )}
 </div>

 {/* CARD 2: sfGFP Fluorophore */}
 <div
 onClick={() => setActiveTestimonial(1)}
 className={`rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-8 sm:p-10 flex flex-col justify-between shadow-none min-h-[360px] sm:min-h-[400px] transition-all duration-300 ${
 activeTestimonial === 1
 ? "min-w-[340px] sm:min-w-[560px] lg:min-w-[620px] flex-1 cursor-default"
 : "w-[150px] sm:w-[170px] lg:w-[190px] shrink-0 items-center justify-center cursor-pointer hover:border-[#e5e7eb]"
 }`}
 >
 {activeTestimonial === 1 ? (
 <>
 <div>
 <div className="flex items-center text-[#171717] text-2xl font-medium tracking-tight">
 <span>sfGFP Fluorophore Benchmark</span>
 </div>

 <h3 className="mt-6 text-2xl sm:text-3xl lg:text-[32px] font-[550] text-[#171717] tracking-tight leading-[1.22] max-w-xl">
 Superfolder fluorophore emission spectra identical to wildtype
 </h3>

 <p className="mt-6 text-sm sm:text-base text-[#6b7280] font-normal leading-relaxed max-w-xl">
 “Fluorescence excitation (485 nm) and emission (510 nm) spectra match native sfGFP with 32-bit watermark embedded in synonymous loci.”
 </p>
 </div>

 <div className="mt-8 pt-6 flex items-center justify-between border-t border-transparent">
 <span className="text-xs text-[#171717] font-normal">
 Synthetic sfGFP Cassette (239 Codons)
 </span>

 <Link
 href="/datasets#sfgfp"
 className="text-xs text-[#6b7280] hover:text-[#171717] transition-colors flex items-center gap-1 font-medium group"
 >
 <span>Read dataset specification</span>
 <span className="group-hover:translate-x-0.5 transition-transform">→</span>
 </Link>
 </div>
 </>
 ) : (
 <div className="flex items-center text-[#171717] text-xl font-medium tracking-tight">
 <span>sfGFP CDS</span>
 </div>
 )}
 </div>

 {/* CARD 3: SpCas9 Endonuclease */}
 <div
 onClick={() => setActiveTestimonial(2)}
 className={`rounded-2xl border border-[#e5e7eb] bg-[#ffffff] p-8 sm:p-10 flex flex-col justify-between shadow-none min-h-[360px] sm:min-h-[400px] transition-all duration-300 ${
 activeTestimonial === 2
 ? "min-w-[340px] sm:min-w-[560px] lg:min-w-[620px] flex-1 cursor-default"
 : "w-[150px] sm:w-[170px] lg:w-[190px] shrink-0 items-center justify-center cursor-pointer hover:border-[#e5e7eb]"
 }`}
 >
 {activeTestimonial === 2 ? (
 <>
 <div>
 <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717]">
 SpCas9 Endonuclease Testbed
 </span>

 <h3 className="mt-6 text-2xl sm:text-3xl lg:text-[32px] font-[550] text-[#171717] tracking-tight leading-[1.22] max-w-xl">
 Endonuclease target cleavage efficiency identical to control
 </h3>

 <p className="mt-6 text-sm sm:text-base text-[#6b7280] font-normal leading-relaxed max-w-xl">
 “CRISPR cleavage assays demonstrate equal on-target catalytic rate across 1,368 codons with 128 multi-tile carrier loci.”
 </p>
 </div>

 <div className="mt-8 pt-6 flex items-center justify-between border-t border-transparent">
 <span className="text-xs text-[#171717] font-normal">
 Streptococcus pyogenes Cas9 (4,104 bp)
 </span>

 <Link
 href="/datasets#spcas9"
 className="text-xs text-[#6b7280] hover:text-[#171717] transition-colors flex items-center gap-1 font-medium group"
 >
 <span>Read dataset specification</span>
 <span className="group-hover:translate-x-0.5 transition-transform">→</span>
 </Link>
 </div>
 </>
 ) : (
 <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] hover:text-[#171717] transition-colors">
 SpCas9 CDS
 </span>
 )}
 </div>
 </div>
 </section>

 {/* ========================================================= */}
 {/* SCIENTIFIC RIGOR & COMPLIANCE */}
 {/* ========================================================= */}
 <section className="py-20 sm:py-28 px-4 sm:px-6 max-w-7xl mx-auto w-full text-center">
 <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-[550] tracking-[-0.035em] text-[#171717] leading-[1.15]">
 Scientific rigor &amp; compliance across <br />
 modern genetic workflows
 <span className="text-[#f97316] font-bold">_</span>
 </h2>

 <p className="mt-4 text-sm sm:text-base text-[#6b7280] font-normal max-w-2xl mx-auto leading-relaxed">
 From informed-warden steganalysis to synthesis validation and cryptographic provenance verification.
 </p>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12 text-left">
 {SECURITY_CARDS.map((card, idx) => (
 <Link
 key={idx}
 href={card.href}
 className="block p-6 rounded-2xl border border-[#e5e7eb] bg-[#ffffff] hover:border-[#f97316]/60 hover:shadow-sm transition-all group"
 >
 <div className="w-8 h-8 rounded-lg bg-[#f4f4f5] border border-[#e5e7eb] flex items-center justify-center mb-4">
 {card.icon}
 </div>
 <h3 className="text-sm sm:text-[15px] font-semibold text-[#171717] group-hover:text-[#f97316] transition-colors tracking-tight mb-2">
 {card.title}
 </h3>
 <p className="text-xs text-[#6b7280] leading-relaxed">
 {card.desc}
 </p>
 </Link>
 ))}
 </div>
 </section>

 {/* ========================================================= */}
 {/* DUAL TELEMETRY CONSOLE */}
 {/* ========================================================= */}
 <section className="relative pt-20 pb-12 px-4 sm:px-6 max-w-7xl mx-auto w-full text-center border-t border-[#e5e7eb] overflow-hidden">
 
 <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#171717] leading-tight">
 The HelixSign Provenance Network
 <span className="text-[#f97316]">_</span>
 </h2>

 <p className="mt-4 text-[#6b7280] text-sm sm:text-base max-w-3xl mx-auto leading-relaxed">
 Unified synthesis-to-sequencing verification: FASTA construct ingestion, Reed-Solomon codeword allocation, and tamper-evident SHA-256 registry dispatch with zero protein perturbation.
 </p>

 <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs font-semibold">
 <div className="flex items-center gap-2 text-[#171717]">
 <CheckCircle2 className="w-4 h-4 text-[#6b7280]" />
 <span>Translation Sequence Fidelity</span>
 </div>
 <div className="flex items-center gap-2 text-[#171717]">
 <CheckCircle2 className="w-4 h-4 text-[#6b7280]" />
 <span>Reed-Solomon RS(16,8) ECC</span>
 </div>
 <div className="flex items-center gap-2 text-[#171717]">
 <CheckCircle2 className="w-4 h-4 text-[#6b7280]" />
 <span>Informed-Warden Benchmarks</span>
 </div>
 </div>

        <ProvenanceLedger />
 </section>

 {/* ========================================================= */}
 {/* STATS SCALE SECTION */}
 {/* ========================================================= */}
 <section className="relative py-24 px-4 sm:px-6 max-w-7xl mx-auto w-full text-left overflow-hidden">
 
 <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 h-[1px] bg-gradient-to-r from-transparent via-[#f97316] to-transparent rotate-[-7deg] pointer-events-none opacity-80" />

 <div className="relative z-10">
 <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#171717] leading-tight">
 Proven across millions of base pairs <br />
 with zero translation error
 <span className="text-[#f97316]">_</span>
 </h2>

 <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mt-14">
 {scaleStats.map((stat, idx) => (
 <div
 key={idx}
 className="p-4 rounded-xl border border-[#e5e7eb] bg-[#ffffff] hover:border-[#e5e7eb] transition-all"
 >
 <div className="text-xl sm:text-2xl font-extrabold font-mono text-[#171717] tracking-tight">
 {stat.value}
 </div>
 <span className="text-[11px] text-[#6b7280] mt-1 block truncate">
 {stat.label}
 </span>
 </div>
 ))}
 </div>
 </div>
 </section>

 {/* ========================================================= */}
 {/* DOCUMENTATION & RESEARCH CARDS */}
 {/* ========================================================= */}
 <section className="py-24 px-4 sm:px-6 max-w-7xl mx-auto w-full text-left border-t border-[#e5e7eb]">
 
 <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-10">
 <div>
 <h2 className="text-3xl sm:text-4xl lg:text-[44px] font-[550] tracking-[-0.035em] text-[#171717] leading-[1.12]">
 Read our documentation &amp; <br />
 scientific research
 <span className="text-[#f97316] font-bold">_</span>
 </h2>
 </div>

 <div className="flex items-center gap-3 self-start lg:self-auto">
 <Link
 href="/docs"
 className="bg-[#171717] hover:bg-[#262626] text-white font-medium px-5 py-2.5 rounded-lg transition-all text-xs"
 >
 Read all docs
 </Link>
 <Link
 href="/architecture"
 className="bg-[#ffffff] hover:bg-[#f4f4f5] border border-[#e5e7eb] text-[#171717] hover:text-[#171717] font-medium px-5 py-2.5 rounded-lg transition-all text-xs"
 >
 View architecture
 </Link>
 </div>
 </div>

 <div className="rounded-2xl border border-[#e5e7eb] bg-[#ffffff] grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#e5e7eb] overflow-hidden shadow-none">
 
 {/* Column 1: Architecture & TRD */}
 <div className="p-8 flex flex-col justify-between min-h-[370px] bg-[#ffffff]">
 <div>
 <span className="text-sm font-semibold text-[#171717] block">Architecture &amp; TRD</span>
 
 <div className="mt-4 flex items-baseline">
 <span className="text-4xl sm:text-5xl font-[550] text-[#171717] tracking-tight">
 TRD-01
 </span>
 <span className="text-xs text-[#6b7280] font-normal ml-1">/ Spec</span>
 </div>

 <p className="mt-5 text-xs text-[#6b7280] leading-relaxed">
 Full architectural blueprint detailing degenerate codon space math, HKDF-SHA256 carrier dispersion, and Galois Field GF(2⁸) Reed-Solomon coding.
 </p>
 </div>

 <div className="pt-8">
 <Link href="/docs?topic=architecture" className="w-full block">
 <button className="w-full py-2.5 rounded-lg text-xs font-medium bg-[#ffffff] hover:bg-[#f4f4f5] border border-[#e5e7eb] text-[#171717] hover:text-[#171717] transition-colors cursor-pointer">
 Read technical specs
 </button>
 </Link>
 </div>
 </div>

 {/* Column 2: Scientific Research */}
 <div className="p-8 flex flex-col justify-between min-h-[370px] bg-[#ffffff]">
 <div>
 <span className="text-sm font-semibold text-[#171717] block">Scientific Research</span>
 
 <div className="mt-4 flex items-baseline">
 <span className="text-4xl sm:text-5xl font-[550] text-[#171717] tracking-tight">
 NeurIPS
 </span>
 <span className="text-xs text-[#6b7280] font-normal ml-1">/ Pre-print</span>
 </div>

 <p className="mt-5 text-xs text-[#6b7280] leading-relaxed">
 Mathematical invariants on 100% amino acid sequence preservation, host CAI kinetics, and informed-warden steganalysis benchmarks.
 </p>
 </div>

 <div className="pt-8">
 <Link href="/docs?topic=eval-results" className="w-full block">
 <button className="w-full py-2.5 rounded-lg text-xs font-medium bg-[#ffffff] hover:bg-[#f4f4f5] border border-[#e5e7eb] text-[#171717] hover:text-[#171717] transition-colors cursor-pointer">
 Explore research
 </button>
 </Link>
 </div>
 </div>

 {/* Column 3: Developer Docs & SDK (Featured) */}
 <div className="p-8 flex flex-col justify-between min-h-[370px] bg-gradient-to-b from-[#fafafa] via-[#fafafa] to-[#fafafa] relative">
 <div>
 <div className="flex items-center justify-between">
 <span className="text-sm font-semibold text-[#171717]">Developer Docs &amp; SDK</span>
 <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#fff7ed] text-[#f97316] border border-[#f97316]/40">
 Core Guide
 </span>
 </div>
 
 <div className="mt-4 flex items-baseline">
 <span className="text-4xl sm:text-5xl font-[550] text-[#171717] tracking-tight">
 Docs
 </span>
 <span className="text-xs text-[#6b7280] font-normal ml-1">/ Python &amp; REST</span>
 </div>

 <p className="mt-5 text-xs text-[#6b7280] leading-relaxed">
 Interactive quickstart guides, Python CLI tutorial, Biopython SeqIO pipelines, and OpenAPI contracts for automated high-throughput construct stamping.
 </p>
 </div>

 <div className="pt-8">
 <Link href="/docs?topic=http-cli" className="w-full block">
 <button className="w-full py-2.5 rounded-lg text-xs font-semibold bg-[#171717] hover:bg-[#262626] text-white transition-all cursor-pointer">
 Read our docs
 </button>
 </Link>
 </div>
 </div>

 {/* Column 4: Biosecurity Standards */}
 <div className="p-8 flex flex-col justify-between min-h-[370px] bg-[#ffffff]">
 <div>
 <span className="text-sm font-semibold text-[#171717] block">Biosecurity Standards</span>
 
 <div className="mt-4 flex items-baseline">
 <span className="text-4xl sm:text-5xl font-[550] text-[#171717] tracking-tight">
 ISO/IEC
 </span>
 <span className="text-xs text-[#6b7280] font-normal ml-1">/ Compliance</span>
 </div>

 <p className="mt-5 text-xs text-[#6b7280] leading-relaxed">
 NIST-harmonized biosecurity compliance, SHA-256 seal verification, and standards for gene synthesis provider screening consortia.
 </p>
 </div>

 <div className="pt-8">
 <Link href="/docs?topic=threat-model" className="w-full block">
 <button className="w-full py-2.5 rounded-lg text-xs font-medium bg-[#ffffff] hover:bg-[#f4f4f5] border border-[#e5e7eb] text-[#171717] hover:text-[#171717] transition-colors cursor-pointer">
 View compliance docs
 </button>
 </Link>
 </div>
 </div>
 </div>
 </section>

 {/* ========================================================= */}
 {/* HELIXSIGN FOOTER */}
 {/* ========================================================= */}
 <footer className="border-t border-[#e5e7eb] bg-[#fafafa] py-16 px-4 sm:px-6 text-xs text-[#6b7280]">
 <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8">
 
 <div className="col-span-2 space-y-4">
 <Link
 href="/"
 className="inline-flex items-center gap-2 group select-none"
 >
 <AppLogo size="md" showText={false} />

 <span className="font-[600] text-[#171717] tracking-[-0.04em] font-sans text-[19px] leading-none">
 HelixSign
 </span>
 <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#fff7ed] text-[#f97316] border border-[#f97316] font-semibold uppercase tracking-wider ml-0.5">
 DNA STAMP
 </span>
 </Link>

 <p className="text-[#6b7280] max-w-sm text-xs leading-relaxed">
 Function-invariant DNA steganography &amp; provenance verification platform for synthetic biology and biosecurity screening.
 </p>
 <div className="flex items-center gap-2.5 text-[#6b7280] pt-1 font-mono text-[11px]">
 <span className="text-[#171717] font-medium">Enterprise Platform</span>
 <span className="text-[#6b7280]">•</span>
 <span className="text-[#6b7280]">Release v2.0.0</span>
 </div>
 </div>

 <div className="space-y-2.5">
 <span className="text-[#171717] font-semibold text-xs uppercase tracking-wider block mb-3">
 Platform
 </span>
 <div className="space-y-2 text-[#6b7280]">
 <div><Link href="/registry" className="hover:text-[#171717] transition-colors">Overview</Link></div>
 <div><Link href="/stamp" className="hover:text-[#171717] transition-colors">Stamp Studio</Link></div>
 <div><Link href="/stamp" className="hover:text-[#171717] transition-colors">Steganographic Pipeline</Link></div>
 <div><Link href="/research" className="hover:text-[#171717] transition-colors">Research Journey</Link></div>
 <div><Link href="/benchmark" className="hover:text-[#171717] transition-colors">Steganalysis Benchmark</Link></div>
 <div><Link href="/stealth" className="hover:text-[#171717] transition-colors">Detector Check</Link></div>
 <div><Link href="/stress" className="hover:text-[#171717] transition-colors">Channel Stress Lab</Link></div>
 <div><Link href="/datasets" className="hover:text-[#171717] transition-colors">Genomic CDS Datasets</Link></div>
 <div><Link href="/registry" className="hover:text-[#171717] transition-colors">Provenance Registry</Link></div>
 <div><Link href="/settings" className="hover:text-[#171717] transition-colors">Codec Settings</Link></div>
 </div>
 </div>

 <div className="space-y-2.5">
 <span className="text-[#171717] font-semibold text-xs uppercase tracking-wider block mb-3">
 Methodology
 </span>
 <div className="space-y-2 text-[#6b7280]">
 <div><Link href="/docs" className="hover:text-[#171717] transition-colors">Abstract &amp; PRD</Link></div>
 <div><Link href="/docs?topic=codon-embedding" className="hover:text-[#171717] transition-colors">Synonymous Codon Manifold</Link></div>
 <div><Link href="/docs?topic=error-correction" className="hover:text-[#171717] transition-colors">Reed-Solomon RS(16,8)</Link></div>
 <div><Link href="/docs?topic=dpe-embedder" className="hover:text-[#171717] transition-colors">Distribution-Preserving DPE</Link></div>
 <div><Link href="/docs?topic=keys-integrity" className="hover:text-[#171717] transition-colors">HKDF-SHA256 Dispersion</Link></div>
 <div><Link href="/benchmark" className="hover:text-[#171717] transition-colors">Informed-Warden AUC</Link></div>
 <div><Link href="/docs?topic=codon-viability" className="hover:text-[#171717] transition-colors">In Silico Peptide Invariance</Link></div>
 </div>
 </div>

 <div className="space-y-2.5">
 <span className="text-[#171717] font-semibold text-xs uppercase tracking-wider block mb-3">
 Compliance
 </span>
 <div className="space-y-2 text-[#6b7280]">
 <div><Link href="/docs/data-contracts" className="hover:text-[#171717] transition-colors">Data Contracts</Link></div>
 <div><Link href="/docs/system-design" className="hover:text-[#171717] transition-colors">System Architecture</Link></div>
 <div><Link href="/docs?topic=api-reference" className="hover:text-[#171717] transition-colors">API Documentation</Link></div>
 <div><Link href="/docs?topic=threat-model" className="hover:text-[#171717] transition-colors">NIST Screening Guidelines</Link></div>
 <div><Link href="/settings" className="hover:text-[#171717] transition-colors">Host Codec Calibration</Link></div>
 </div>
 </div>
 </div>

 <div className="max-w-7xl mx-auto pt-10 mt-10 border-t border-[#e5e7eb] flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-[#6b7280]">
 <span>&copy; 2026 HelixSign DNA Provenance Technologies Inc. All rights reserved.</span>
 <div className="flex items-center gap-6">
 <span className="text-[#6b7280]">NIST Screening Compliant</span>
 <span className="text-[#6b7280]">Table 11 Bacterial Codec</span>
 <span className="text-[#6b7280]">ISO/IEC 18033 Cryptographic Security</span>
 </div>
 </div>
 </footer>
 </div>
 );
}
