"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
 Search,
 Cpu,
 Layers,
 Activity,
 Sliders,
 Radio,
 FileText,
 Database,
 Crosshair,
 Sparkles,
 ShieldAlert,
 Clock,
 Compass,
 Zap,
 Terminal,
 BookOpen,
 ArrowRight,
 X,
 Hash,
 Waves,
 Shield,
 FileCode,
 GitCompare,
 Dna,
 ShieldCheck,
 Lock,
} from "lucide-react";

interface CommandPaletteProps {
 isOpen: boolean;
 onClose: () => void;
}

export interface DeepSearchItem {
 id: string;
 title: string;
 description: string;
 href: string;
 category: "Steganographic Pipeline" | "Codon Manifolds & AI" | "Cryptographic Codecs" | "Genomic Constructs" | "Datasets & Provenance" | "Forensics & Audit" | "Architecture & Docs";
 keywords: string[];
 icon: React.ComponentType<{ className?: string }>;
 tag?: string;
}

export const DEEP_SEARCH_INDEX: DeepSearchItem[] = [
 // --------------------------------------------------------------------------
 // STEGANOGRAPHIC PIPELINE
 // --------------------------------------------------------------------------
 {
 id: "algo-takens",
 title: "Codon Delay-Coordinate Embedding (τ=4, d=3)",
 description: "Reconstructs codon state space attractor from synonymous sequence transitions across open reading frames",
 href: "/stamp",
 category: "Steganographic Pipeline",
 keywords: ["takens", "delay", "tau", "phase space", "embedding", "dimension", "codon", "attractor", "coordinates"],
 icon: Cpu,
 tag: "τ=4 codons",
 },
 {
 id: "algo-persistent-homology",
 title: "Persistent Homology & Vietoris-Rips Complex",
 description: "Multi-scale topological features and persistent H₁ loops capturing synonymous degeneracy manifolds via Ripser",
 href: "/stealth",
 category: "Steganographic Pipeline",
 keywords: ["betti", "homology", "persistent", "vietoris-rips", "ripser", "h0", "h1", "filtration", "barcode", "topological"],
 icon: Sparkles,
 tag: "Ripser VR",
 },
 {
 id: "algo-carrier-locus",
 title: "Carrier Locus & Codon Architecture Mapping",
 description: "High-resolution genomic architecture track displaying HKDF-keyed synonymous carrier codons across CDS",
 href: "/stamp",
 category: "Steganographic Pipeline",
 keywords: ["carrier", "locus", "codon mapping", "genomic architecture", "open reading frame", "cai", "promoter"],
 icon: Dna,
 tag: "64 Loci",
 },
 {
 id: "algo-invariance-proof",
 title: "Primary Sequence Translation Verification",
 description: "Mathematical and biochemical verification confirming 0.00% amino acid alterations across stamped constructs",
 href: "/stamp",
 category: "Steganographic Pipeline",
 keywords: ["protein identity", "invariance", "amino acid", "zero drift", "translation", "synonymous proof"],
 icon: ShieldCheck,
 tag: "Verified",
 },

 // --------------------------------------------------------------------------
 // CODON MANIFOLDS & AI
 // --------------------------------------------------------------------------
 {
 id: "ai-dpe-embedder",
 title: "Distribution-Preserving Embedder (DPE)",
 description: "Samples synonymous carrier codons to match host codon usage statistics with 100% protein identity",
 href: "/stamp",
 category: "Codon Manifolds & AI",
 keywords: ["dpe", "distribution-preserving", "codon sampling", "host frequency", "synonymous", "embedder"],
 icon: Zap,
 tag: "Host Matched",
 },
 {
 id: "ai-stealth-bench",
 title: "Benchmark — Steganalysis & Capacity Frontier",
 description: "Informed-warden k-mer XGBoost and 1D-CNN detector AUCs and capacity/stealth frontier from benchmark.json",
 href: "/benchmark",
 category: "Codon Manifolds & AI",
 keywords: ["benchmark", "steganalysis", "informed warden", "auc", "roc", "xgboost", "cnn", "frontier", "capacity", "stealth"],
 icon: GitCompare,
 tag: "Benchmark",
 },
 {
 id: "ai-cai-engine",
 title: "Host Codon Adaptation Index (CAI) Optimizer",
 description: "Quantifies translational efficiency and ribosome pause avoidance (ΔCAI ≤ 0.015) in E. coli and yeast",
 href: "/settings?tab=crypto",
 category: "Codon Manifolds & AI",
 keywords: ["cai", "codon adaptation", "relative adaptiveness", "ribosome", "translation", "host efficiency"],
 icon: Sliders,
 tag: "CAI = 0.988",
 },
 {
 id: "ai-homopolymer-filter",
 title: "Homopolymer Run Length Ceiling Filter",
 description: "Rejects consecutive identical nucleotides ≥ 4 bp to prevent Nanopore and Illumina sequencing indels",
 href: "/settings?tab=crypto",
 category: "Codon Manifolds & AI",
 keywords: ["homopolymer", "run length", "nanopore", "illumina", "sequencing", "slippage", "filter"],
 icon: Shield,
 tag: "Max 3 bp",
 },

 // --------------------------------------------------------------------------
 // CRYPTOGRAPHIC CODECS
 // --------------------------------------------------------------------------
 {
 id: "crypto-rs-codec",
 title: "Reed-Solomon RS(16,8) GF(2⁸) Error Correction",
 description: "Corrects up to 4 symbol errors per 16-symbol codeword under simulated biological mutation channels",
 href: "/stress",
 category: "Cryptographic Codecs",
 keywords: ["reed-solomon", "rs", "ecc", "gf(2^8)", "galois field", "berlekamp-massey", "error correction", "parity"],
 icon: Lock,
 tag: "RS(16,8) GF(2⁸)",
 },
 {
 id: "crypto-hkdf",
 title: "HKDF-SHA256 Keyed PRNG Carrier Allocation",
 description: "Cryptographic pseudorandom expansion ensuring carrier positions cannot be located without private secret key",
 href: "/settings?tab=crypto",
 category: "Cryptographic Codecs",
 keywords: ["hkdf", "sha256", "prng", "salt", "secret key", "permutation", "cryptographic stealth"],
 icon: Lock,
 tag: "RFC 5869",
 },
 {
 id: "crypto-ecdsa",
 title: "ECDSA P-256 Digital Provenance Signatures",
 description: "Cryptographic owner signatures guaranteeing non-repudiation and legal auditability of biological assets",
 href: "/settings?tab=profile",
 category: "Cryptographic Codecs",
 keywords: ["ecdsa", "p-256", "signature", "public key", "ownership", "non-repudiation", "audit"],
 icon: ShieldCheck,
 tag: "P-256 Signature",
 },

 // --------------------------------------------------------------------------
 // GENOMIC CONSTRUCTS
 // --------------------------------------------------------------------------
 {
 id: "gen-lacz",
 title: "Construct pUC19-lacZ β-Galactosidase (3,075 bp)",
 description: "High-expression bacterial benchmark construct with 64 verified synonymous carrier loci",
 href: "/stamp?run=HS-7402",
 category: "Genomic Constructs",
 keywords: ["lacz", "beta-galactosidase", "puc19", "3075 bp", "e. coli", "hs-7402", "benchmark"],
 icon: Dna,
 tag: "3,075 bp CDS",
 },
 {
 id: "gen-cas9",
 title: "Construct px458-SpCas9 Endonuclease (4,104 bp)",
 description: "Multi-tile protected CRISPR gene editing construct with 128 carrier loci and sequence fidelity",
 href: "/stamp?run=HS-7400",
 category: "Genomic Constructs",
 keywords: ["cas9", "spcas9", "crispr", "endonuclease", "px458", "4104 bp", "hs-7400"],
 icon: Dna,
 tag: "4,104 bp CDS",
 },
 {
 id: "gen-gfp",
 title: "Construct pGLO-GFP Reporter Cassette (717 bp)",
 description: "Superfolder fluorophore construct surviving 15% adversarial synonymous shuffling attacks",
 href: "/stamp?run=HS-7401",
 category: "Genomic Constructs",
 keywords: ["gfp", "sfgfp", "pglo", "reporter", "717 bp", "hs-7401", "fluorescence"],
 icon: Dna,
 tag: "717 bp CDS",
 },
 {
 id: "gen-puc19",
 title: "Construct pUC19 AmpR β-Lactamase (861 bp)",
 description: "Antibiotic resistance marker with 32 carrier loci and strict active-site catalytic preservation",
 href: "/stamp",
 category: "Genomic Constructs",
 keywords: ["puc19", "ampr", "beta-lactamase", "bla", "861 bp", "cloning vector"],
 icon: Dna,
 tag: "861 bp CDS",
 },

 // --------------------------------------------------------------------------
 // DATASETS & PROVENANCE
 // --------------------------------------------------------------------------
 {
 id: "ds-ecoli",
 title: "E. coli K-12 MG1655 Annotated CDS Library",
 description: "4,312 annotated open reading frames from NCBI RefSeq reference genome (NC_000913.3)",
 href: "/registry",
 category: "Datasets & Provenance",
 keywords: ["e. coli", "k-12", "mg1655", "refseq", "cds library", "fasta", "genbank", "ncbi"],
 icon: Database,
 tag: "4,312 Genes",
 },
 {
 id: "ds-biobrick",
 title: "Synthetic Biology BioBrick Standard Registry",
 description: "Standardized biological parts and genetic devices cataloged for steganographic capacity estimation",
 href: "/registry",
 category: "Datasets & Provenance",
 keywords: ["biobrick", "registry", "standard parts", "synthetic biology", "parts catalog"],
 icon: Database,
 tag: "1,240 Parts",
 },
 {
 id: "ds-yeast",
 title: "S. cerevisiae S288C Eukaryotic Genome Library",
 description: "6,607 eukaryotic yeast protein-coding genes evaluated under Table 4 translation codec",
 href: "/registry",
 category: "Datasets & Provenance",
 keywords: ["yeast", "saccharomyces", "s288c", "eukaryotic", "table 4", "6607 genes"],
 icon: Database,
 tag: "6,607 Genes",
 },

 // --------------------------------------------------------------------------
 // FORENSICS & AUDIT
 // --------------------------------------------------------------------------
 {
 id: "rep-002",
 title: "Provenance Certificate: pUC19-lacZ (HS-7402)",
 description: "Official provenance certificate documenting translation fidelity and 64-bit cryptographic ownership",
 href: "/verify",
 category: "Forensics & Audit",
 keywords: ["certificate", "provenance report", "hs-7402", "lacz", "pdf certificate", "sha256 hash"],
 icon: FileText,
 tag: "Verified",
 },
 {
 id: "rep-001",
 title: "Forensic Audit: Attacker Synonymous Shuffle Trace",
 description: "Forensic analysis tracing unauthorized sequence modification back to registered IP licensee",
 href: "/verify",
 category: "Forensics & Audit",
 keywords: ["forensic audit", "shuffle trace", "tamper detection", "ip infringement", "stolen sample"],
 icon: FileText,
 tag: "Forensic Trace",
 },

 // --------------------------------------------------------------------------
 // ARCHITECTURE & DEVELOPER DOCUMENTATION
 // --------------------------------------------------------------------------
 {
 id: "arch-topology",
 title: "System Topology & Security Architecture",
 description: "Construct Ingestion layer, HKDF Carrier Selection, Reed-Solomon Codec, Distribution-Preserving Embedder, and Provenance Registry",
 href: "/architecture",
 category: "Architecture & Docs",
 keywords: ["architecture", "topology", "system blueprint", "layers", "stego engine", "system design"],
 icon: Layers,
 tag: "Security Blueprint",
 },
 {
 id: "docs-api",
 title: "REST & Webhook API Reference",
 description: "Endpoints for sequence stamping, watermark decoding, and biosecurity screening webhooks",
 href: "/docs",
 category: "Architecture & Docs",
 keywords: ["api", "rest api", "webhook", "endpoints", "curl", "python client", "docs"],
 icon: Terminal,
 tag: "API Reference",
 },
];

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
 const router = useRouter();
 const [query, setQuery] = useState("");
 const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
 const [selectedIndex, setSelectedIndex] = useState(0);
 const inputRef = useRef<HTMLInputElement>(null);

 // Close on Escape or ⌘K
 useEffect(() => {
 const handleKeyDown = (e: KeyboardEvent) => {
 if ((e.metaKey || e.ctrlKey) && e.key === "k") {
 e.preventDefault();
 onClose();
 }
 if (e.key === "Escape" && isOpen) {
 onClose();
 }
 };
 window.addEventListener("keydown", handleKeyDown);
 return () => window.removeEventListener("keydown", handleKeyDown);
 }, [isOpen, onClose]);

 // Focus input on open
 useEffect(() => {
 if (isOpen) {
 setTimeout(() => inputRef.current?.focus(), 50);
 setSelectedIndex(0);
 }
 }, [isOpen]);

 // Search Filtering
 const filteredResults = useMemo(() => {
 const q = query.trim().toLowerCase();

 return DEEP_SEARCH_INDEX.filter((item) => {
 if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
 return false;
 }
 if (!q) return true;
 if (item.title.toLowerCase().includes(q)) return true;
 if (item.description.toLowerCase().includes(q)) return true;
 if (item.category.toLowerCase().includes(q)) return true;
 return item.keywords.some((kw) => kw.toLowerCase().includes(q));
 });
 }, [query, selectedCategory]);

 useEffect(() => {
 setSelectedIndex(0);
 }, [filteredResults.length, query, selectedCategory]);

 const handleKeyDown = (e: React.KeyboardEvent) => {
 if (e.key === "ArrowDown") {
 e.preventDefault();
 setSelectedIndex((prev) => (prev < filteredResults.length - 1 ? prev + 1 : 0));
 } else if (e.key === "ArrowUp") {
 e.preventDefault();
 setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredResults.length - 1));
 } else if (e.key === "Enter" && filteredResults[selectedIndex]) {
 e.preventDefault();
 handleSelect(filteredResults[selectedIndex].href);
 }
 };

 const handleSelect = (href: string) => {
 onClose();
 router.push(href);
 };

 if (!isOpen) return null;

 const categories = [
 "ALL",
 "Steganographic Pipeline",
 "Codon Manifolds & AI",
 "Cryptographic Codecs",
 "Genomic Constructs",
 "Datasets & Provenance",
 "Forensics & Audit",
 "Architecture & Docs",
 ];

 return (
 <div
 className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 bg-black/30 px-4 select-none"
 onClick={onClose}
 >
 <div
 className="relative w-full max-w-2xl rounded-xl border border-[#e5e7eb] bg-[#ffffff] shadow-sm overflow-hidden flex flex-col max-h-[82vh]"
 onClick={(e) => e.stopPropagation()}
 onKeyDown={handleKeyDown}
 >
 {/* Search Bar Input */}
 <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#e5e7eb] bg-[#ffffff]">
 <Search className="h-4 w-4 text-[#6b7280] shrink-0" strokeWidth={1.5} />
 <input
 ref={inputRef}
 type="text"
 placeholder="Search constructs, carrier codons, Reed-Solomon, DPE, benchmark, CAI, audit reports..."
 value={query}
 onChange={(e) => setQuery(e.target.value)}
 className="w-full bg-transparent text-sm text-[#171717] placeholder:text-[#9ca3af] focus:outline-none font-sans"
 />
 {query && (
 <button
 onClick={() => setQuery("")}
 className="p-1 rounded text-[#6b7280] hover:text-[#171717] cursor-pointer"
 >
 <X className="h-3.5 w-3.5" strokeWidth={1.5} />
 </button>
 )}
 <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-[#e5e7eb] text-[10px] font-mono text-[#6b7280] bg-[#fafafa]">
 ESC
 </kbd>
 </div>

 {/* Category Filter Pills */}
 <div className="flex items-center gap-1.5 px-4 py-2 border-b border-[#e5e7eb] overflow-x-auto text-[11px] font-mono bg-[#fafafa] shrink-0">
 {categories.map((cat) => (
 <button
 key={cat}
 onClick={() => setSelectedCategory(cat)}
 className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-colors duration-150 cursor-pointer border ${
 selectedCategory === cat
 ? "bg-[#ffffff] text-[#ffffff] border-[#e5e7eb] font-medium"
 : "bg-[#ffffff] text-[#6b7280] hover:text-[#171717] border-[#e5e7eb]"
 }`}
 >
 {cat === "ALL" ? "All Results" : cat}
 </button>
 ))}
 </div>

 {/* Search Results List */}
 <div className="overflow-y-auto p-2 space-y-1 flex-1 bg-[#ffffff]">
 {filteredResults.length === 0 ? (
 <div className="p-8 text-center text-[#6b7280] text-xs font-mono">
 No matching biological constructs, codecs, or pipelines found for &quot;{query}&quot;.
 </div>
 ) : (
 filteredResults.map((item, index) => {
 const Icon = item.icon;
 const isSelected = index === selectedIndex;

 return (
 <div
 key={item.id}
 onClick={() => handleSelect(item.href)}
 onMouseEnter={() => setSelectedIndex(index)}
 className={`p-3 rounded-lg border transition-colors duration-150 cursor-pointer flex items-center justify-between gap-3 text-xs ${
 isSelected
 ? "border-[#e5e7eb] bg-[#fafafa]"
 : "border-transparent hover:bg-[#fafafa]"
 }`}
 >
 <div className="flex items-center gap-3 overflow-hidden">
 <div
 className={`p-2 rounded-lg shrink-0 border ${
 isSelected
 ? "bg-[#ffffff] text-[#ffffff] border-[#e5e7eb]"
 : "bg-[#fafafa] text-[#6b7280] border-[#e5e7eb]"
 }`}
 >
 <Icon className="h-4 w-4" />
 </div>
 <div className="overflow-hidden">
 <div className="flex items-center gap-2">
 <span className="font-medium text-[#171717] truncate">{item.title}</span>
 {item.tag && (
 <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb] shrink-0">
 {item.tag}
 </span>
 )}
 </div>
 <p className="text-[11px] text-[#6b7280] truncate mt-0.5">
 {item.description}
 </p>
 </div>
 </div>

 <div className="flex items-center gap-2 shrink-0">
 <span className="text-[10px] font-mono text-[#6b7280] hidden sm:inline">
 {item.category}
 </span>
 <ArrowRight
 className={`h-3.5 w-3.5 transition-colors duration-150 ${
 isSelected ? "text-[#171717]" : "text-[#9ca3af]"
 }`}
 strokeWidth={1.5}
 />
 </div>
 </div>
 );
 })
 )}
 </div>

 {/* Footer */}
 <div className="p-3 border-t border-[#e5e7eb] bg-[#fafafa] flex items-center justify-between text-[11px] font-mono text-[#6b7280]">
 <div className="flex items-center gap-3">
 <span>&uarr;&darr; to navigate</span>
 <span>&crarr; to select</span>
 <span>ESC to close</span>
 </div>
 <span className="text-[#171717] font-medium">HelixSign Deep Search</span>
 </div>
 </div>
 </div>
 );
}
