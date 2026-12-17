"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
 Search,
 Home,
 PlayCircle,
 Layers,
 Terminal,
 GitBranch,
 Share2,
 BarChart3,
 Crosshair,
 Activity,
 ShieldCheck,
 Code2,
 FileCode,
 Radio,
 CheckCircle2,
 ChevronRight,
 ChevronLeft,
 Copy,
 Check,
 ArrowRight,
 Sparkles,
 ExternalLink,
 BookOpen,
 Sliders,
 Cpu,
 Database,
 ArrowUpRight,
 Info,
 AlertTriangle,
 Lightbulb,
 ShieldAlert,
 HelpCircle,
} from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { DOCS_NAV_GROUPS, DOC_ARTICLES, DocArticle } from "@/components/docs/docsData";
import { DocsSearchModal } from "@/components/docs/DocsSearchModal";

const ICON_MAP: Record<string, React.ElementType> = {
 Home,
 PlayCircle,
 Layers,
 Terminal,
 GitBranch,
 Share2,
 BarChart3,
 Crosshair,
 Activity,
 ShieldCheck,
 Code2,
 FileCode,
 Radio,
 CheckCircle2,
 BookOpen,
 ShieldAlert,
 HelpCircle,
};

const FRAMEWORK_PILLS = [
 { name: "Next.js 15", badge: "App Router", color: "text-[#6b7280] border-[#e5e7eb] bg-[#fafafa]" },
 { name: "reedsolo GF(2⁸)", badge: "RS(16,8)", color: "text-[#171717] border-[#e5e7eb] bg-[#fafafa]" },
 { name: "PyTorch", badge: "1D-CNN", color: "text-[#6b7280] border-[#e5e7eb] bg-[#fafafa]" },
 { name: "FastAPI", badge: "REST", color: "text-teal-400 border-teal-500/30 bg-teal-500/10" },
 { name: "Biopython", badge: "SeqIO", color: "text-[#6b7280] border-[#e5e7eb] bg-[#fafafa]" },
 { name: "Table 11", badge: "Bacterial", color: "text-orange-400 border-orange-500/30 bg-orange-500/10" },
];

export default function DocsPage() {
 const [activeTopicId, setActiveTopicId] = useState<string>("overview");
 const [activeCodeTab, setActiveCodeTab] = useState<"python" | "curl" | "typescript" | "cpp">("python");
 const [copiedCode, setCopiedCode] = useState(false);
 const [copiedRaw, setCopiedRaw] = useState(false);
 const [isSearchOpen, setIsSearchOpen] = useState(false);
 const [isSubNavCollapsed, setIsSubNavCollapsed] = useState(false);
 const mainContentRef = React.useRef<HTMLElement>(null);

 // Read URL query or hash on mount if present
 useEffect(() => {
 if (typeof window !== "undefined") {
 const params = new URLSearchParams(window.location.search);
 const topic = params.get("topic") || window.location.hash.replace("#", "");
 if (topic && DOC_ARTICLES[topic]) {
 setActiveTopicId(topic);
 }
 }
 }, []);

 const currentArticle: DocArticle = DOC_ARTICLES[activeTopicId] || DOC_ARTICLES.overview;

 // Active Category & its sub-topics for secondary sidebar
 const activeNavGroup =
 DOCS_NAV_GROUPS.find((group) => group.items.some((item) => item.id === activeTopicId)) ||
 DOCS_NAV_GROUPS[0];

 const handleSelectTopic = (topicId: string) => {
 setActiveTopicId(topicId);
 if (typeof window !== "undefined") {
 window.history.pushState(null, "", `/docs?topic=${topicId}`);
 }
 mainContentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
 // Reset code tab to available snippet
 const art = DOC_ARTICLES[topicId];
 if (art?.content.codeSnippets) {
 if (art.content.codeSnippets.python) setActiveCodeTab("python");
 else if (art.content.codeSnippets.curl) setActiveCodeTab("curl");
 else if (art.content.codeSnippets.typescript) setActiveCodeTab("typescript");
 else if (art.content.codeSnippets.cpp) setActiveCodeTab("cpp");
 }
 };

 const handleCopyCode = (text: string) => {
 navigator.clipboard.writeText(text);
 setCopiedCode(true);
 setTimeout(() => setCopiedCode(false), 2000);
 };

 const handleCopyMarkdown = () => {
 const md = `# ${currentArticle.title}
${currentArticle.lead}

${currentArticle.content.overviewText}`;
 navigator.clipboard.writeText(md);
 setCopiedRaw(true);
 setTimeout(() => setCopiedRaw(false), 2000);
 };

 // Keyboard shortcut Ctrl+K
 useEffect(() => {
 const handleKeyDown = (e: KeyboardEvent) => {
 if ((e.metaKey || e.ctrlKey) && e.key === "k") {
 e.preventDefault();
 setIsSearchOpen(true);
 }
 };
 window.addEventListener("keydown", handleKeyDown);
 return () => window.removeEventListener("keydown", handleKeyDown);
 }, []);

 return (
 <div className="h-screen bg-[#fafafa] text-[#171717] flex flex-col font-sans overflow-hidden selection:bg-[#171717] selection:text-white">
 {/* ========================================================= */}
 {/* 1. TOP GLOBAL NAVIGATION HEADER */}
 {/* ========================================================= */}
 <header className="h-14 shrink-0 border-b border-[#e5e7eb] bg-[#fafafa] px-4 sm:px-6 flex items-center justify-between select-none z-40">
 {/* Left: Brand + Docs Pill */}
 <div className="flex items-center gap-3">
 <Link href="/" className="flex items-center gap-2 group">
 <AppLogo size="sm" showText={true} />
 </Link>
 <span className="text-[#6b7280] font-light">|</span>
 <span className="text-xs font-semibold uppercase tracking-wider text-[#171717] bg-[#ffffff] border border-[#e5e7eb] px-2 py-0.5 rounded-md">
 Docs
 </span>
 </div>

 {/* Center: Search Trigger Input Bar */}
 <div className="hidden md:flex items-center justify-center flex-1 max-w-md px-4">
 <button
 onClick={() => setIsSearchOpen(true)}
 className="w-full flex items-center justify-between px-3.5 py-1.5 rounded-lg bg-[#ffffff] hover:bg-[#ffffff] border border-[#e5e7eb] hover:border-[#e5e7eb] text-xs text-[#6b7280] transition-all cursor-pointer shadow-sm group"
 >
 <div className="flex items-center gap-2">
 <Search className="w-3.5 h-3.5 text-[#6b7280] group-hover:text-[#171717]" />
 <span>Search documentation...</span>
 </div>
 <kbd className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#f4f4f5] border border-[#e5e7eb] text-[10px] font-mono text-[#6b7280] group-hover:text-[#171717]">
 Ctrl K
 </kbd>
 </button>
 </div>

 {/* Right: Quick Links & Console Button */}
 <div className="flex items-center gap-3">
 <Link href="/architecture" className="hidden sm:inline-block">
 <Button
 variant="ghost"
 size="sm"
 className="text-xs text-[#6b7280] hover:text-[#171717] hover:bg-[#ffffff] h-8"
 >
 Architecture
 </Button>
 </Link>
 <Link href="/dashboard">
 <Button
 size="sm"
 className="bg-[#171717] hover:bg-[#262626] text-white text-xs font-medium h-8 px-3.5 rounded-lg transition-all cursor-pointer gap-1.5"
 >
 <span>Launch Console</span>
 <ArrowRight className="w-3.5 h-3.5" />
 </Button>
 </Link>
 </div>
 </header>

 {/* ========================================================= */}
 {/* 2. DUAL-SIDEBAR & MAIN DOCUMENTATION VIEWPORT */}
 {/* ========================================================= */}
 <div className="flex flex-1 h-[calc(100vh-3.5rem)] overflow-hidden">
 {/* ------------------------------------------------------- */}
 {/* PRIMARY SIDEBAR (Left Column: Categories & Core Hub) */}
 {/* ------------------------------------------------------- */}
 <aside className="w-60 h-full border-r border-[#e5e7eb] bg-[#fafafa] shrink-0 p-4 hidden lg:flex flex-col select-none">
 <div className="flex-1 overflow-y-auto space-y-6 pr-1">
 {DOCS_NAV_GROUPS.map((group) => (
 <div key={group.name} className="space-y-1">
 <span className="text-[11px] font-mono font-semibold tracking-wider text-[#6b7280] uppercase px-2 mb-2 block">
 {group.name}
 </span>

 <div className="space-y-0.5">
 {group.items.map((item) => {
 const Icon = ICON_MAP[item.iconName] || Home;
 const isActive = activeTopicId === item.id;

 return (
 <button
 key={item.id}
 onClick={() => handleSelectTopic(item.id)}
 className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left ${
 isActive
 ? "bg-[#ffffff] text-[#171717] font-medium border border-[#e5e7eb] shadow-sm"
 : "text-[#6b7280] hover:text-[#171717] hover:bg-[#ffffff]"
 }`}
 >
 <Icon
 className={`w-4 h-4 shrink-0 ${
 isActive ? "text-[#f97316]" : "text-[#6b7280] group-hover:text-[#6b7280]"
 }`}
 />
 <span className="truncate">{item.label}</span>
 </button>
 );
 })}
 </div>
 </div>
 ))}
 </div>

 {/* Sidebar Footer info */}
 <div className="pt-4 mt-auto border-t border-[#e5e7eb] text-[11px] font-mono text-[#6b7280] space-y-1 shrink-0">
 <div className="flex items-center justify-between">
 <span>HelixSign Docs</span>
 <span className="text-[#6b7280]">Table 11</span>
 </div>
 <div className="text-[10px] text-[#6b7280]">
 HelixSign &bull; Table 11 Codec
 </div>
 </div>
 </aside>

 {/* ------------------------------------------------------- */}
 {/* SECONDARY SIDEBAR (Contextual Sub-Nav Tree) */}
 {/* ------------------------------------------------------- */}
 {!isSubNavCollapsed && (
 <aside className="w-56 h-full border-r border-[#e5e7eb] bg-[#fafafa] shrink-0 p-4 hidden md:flex flex-col select-none">
 <div className="flex-1 overflow-y-auto space-y-5 pr-1">
 {/* Back / Category Root Label */}
 <div className="pb-2 border-b border-[#e5e7eb]">
 <span className="text-[10px] font-mono font-bold tracking-wider text-[#f97316] uppercase block">
 {activeNavGroup.name}
 </span>
 <span className="text-xs font-semibold text-[#171717] truncate block mt-0.5">
 {currentArticle.categoryTitle}
 </span>
 </div>

 {/* Group Topics */}
 <div className="space-y-1">
 <span className="text-[10px] font-mono font-semibold tracking-wider text-[#6b7280] uppercase px-2 mb-1.5 block">
 Articles in Section
 </span>
 {activeNavGroup.items.map((subItem) => {
 const isActive = activeTopicId === subItem.id;
 return (
 <button
 key={subItem.id}
 onClick={() => handleSelectTopic(subItem.id)}
 className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left ${
 isActive
 ? "bg-[#f4f4f5] text-[#171717] font-medium border border-[#e5e7eb]"
 : "text-[#6b7280] hover:text-[#171717] hover:bg-[#ffffff]"
 }`}
 >
 <span className="truncate">{subItem.label}</span>
 {isActive && <div className="w-1.5 h-1.5 rounded-full bg-[#171717] shrink-0" />}
 </button>
 );
 })}
 </div>

 {/* Related Standards */}
 <div className="pt-4 border-t border-[#e5e7eb] space-y-2">
 <span className="text-[10px] font-mono font-semibold tracking-wider text-[#6b7280] uppercase px-2 block">
 Standards
 </span>
 <div className="px-2 space-y-1 text-[11px] text-[#6b7280]">
 <div className="hover:text-[#171717] transition-colors flex items-center gap-1.5">
 <CheckCircle2 className="w-3 h-3 text-[#6b7280]" />
 <span>RFC 5869 HKDF-SHA256</span>
 </div>
 <div className="hover:text-[#171717] transition-colors flex items-center gap-1.5">
 <CheckCircle2 className="w-3 h-3 text-[#6b7280]" />
 <span>GF(2⁸) RS(16,8) (0x11d)</span>
 </div>
 <div className="hover:text-[#171717] transition-colors flex items-center gap-1.5">
 <CheckCircle2 className="w-3 h-3 text-[#6b7280]" />
 <span>NCBI Table 11</span>
 </div>
 </div>
 </div>
 </div>

 {/* Collapse toggle */}
 <button
 onClick={() => setIsSubNavCollapsed(true)}
 className="flex items-center gap-1.5 text-[11px] text-[#6b7280] hover:text-[#171717] pt-3 mt-auto shrink-0 border-t border-[#e5e7eb] cursor-pointer"
 >
 <ChevronLeft className="w-3.5 h-3.5" />
 <span>Hide sub-nav</span>
 </button>
 </aside>
 )}

 {/* ------------------------------------------------------- */}
 {/* MAIN DOCUMENTATION ARTICLE PANE */}
 {/* ------------------------------------------------------- */}
 <main
 ref={mainContentRef}
 className="flex-1 h-full overflow-y-auto px-6 sm:px-10 lg:px-12 py-10 max-w-5xl mx-auto"
 >
 {/* Breadcrumb / Category Kicker */}
 <div className="flex items-center justify-between pb-3">
 <div className="flex items-center gap-2 text-xs font-mono text-[#6b7280] uppercase tracking-wider">
 <span>{currentArticle.category}</span>
 <ChevronRight className="w-3 h-3 text-[#6b7280]" />
 <span className="text-[#6b7280] font-semibold">{currentArticle.subcategory}</span>
 </div>

 {/* Quick Unhide Subnav pill if collapsed */}
 {isSubNavCollapsed && (
 <button
 onClick={() => setIsSubNavCollapsed(false)}
 className="hidden md:flex items-center gap-1 px-2 py-1 rounded bg-[#ffffff] border border-[#e5e7eb] text-[11px] text-[#6b7280] hover:text-[#171717] cursor-pointer"
 >
 <ChevronRight className="w-3 h-3" />
 <span>Show sub-nav</span>
 </button>
 )}
 </div>

 {/* Signature Title with Orange Underscore Cursor */}
 <div className="space-y-3 pb-6 border-b border-[#e5e7eb]">
 <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#171717] leading-tight">
 {currentArticle.title}
 <span className="text-[#f97316] font-extrabold ml-0.5 ">_</span>
 </h1>

 <p className="text-sm sm:text-base text-[#171717] leading-relaxed font-sans max-w-3xl">
 {currentArticle.lead}
 </p>

 {/* Meta Row: Reading Time + Badges + Top Action Buttons */}
 <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
 <div className="flex flex-wrap items-center gap-2">
 <span className="text-xs font-mono text-[#6b7280] bg-[#ffffff] border border-[#e5e7eb] px-2.5 py-0.5 rounded-full">
 {currentArticle.readingTime}
 </span>
 {currentArticle.badges.map((b) => (
 <span
 key={b}
 className="text-[11px] font-mono text-[#6b7280] bg-[#ffffff] border border-[#e5e7eb] px-2 py-0.5 rounded"
 >
 {b}
 </span>
 ))}
 </div>

 {/* Action Buttons: Copy Markdown & Raw */}
 <div className="flex items-center gap-2">
 <button
 onClick={handleCopyMarkdown}
 className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ffffff] hover:bg-[#f4f4f5] border border-[#e5e7eb] text-xs font-medium text-[#171717] hover:text-[#171717] transition-colors cursor-pointer"
 >
 {copiedRaw ? (
 <Check className="w-3.5 h-3.5 text-[#171717]" />
 ) : (
 <Copy className="w-3.5 h-3.5 text-[#6b7280]" />
 )}
 <span>{copiedRaw ? "Copied" : "Copy Markdown"}</span>
 </button>
 </div>
 </div>
 </div>

 {/* Article Body Content */}
 <div className="py-8 space-y-10 text-sm leading-relaxed text-[#171717]">
 {/* 1. Overview Paragraph */}
 <section className="space-y-4">
 <h2 className="text-lg font-semibold text-[#171717] tracking-tight">Overview</h2>
 <p className="text-[#171717] leading-relaxed text-sm">
 {currentArticle.content.overviewText}
 </p>
 </section>

 {/* 2. Framework & Quickstart Pills (on overview article) */}
 {activeTopicId === "overview" && (
 <section className="space-y-4 pt-2">
 <div className="flex items-center justify-between">
 <h3 className="text-xs font-mono uppercase tracking-wider text-[#6b7280] font-semibold">
 Supported Runtimes &amp; Core Engines
 </h3>
 <span className="text-[11px] font-mono text-[#6b7280]">Runtime Stack</span>
 </div>
 <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
 {FRAMEWORK_PILLS.map((fw) => (
 <div
 key={fw.name}
 className={`flex flex-col justify-between p-3 rounded-lg border bg-[#ffffff] ${fw.color} transition-all hover:border-zinc-500`}
 >
 <span className="text-xs font-semibold text-[#171717]">{fw.name}</span>
 <span className="text-[10px] font-mono mt-2 opacity-80">{fw.badge}</span>
 </div>
 ))}
 </div>
 </section>
 )}

 {/* 3. Key Points Grid */}
 {currentArticle.content.keyPoints && (
 <section className="space-y-4">
 <h2 className="text-lg font-semibold text-[#171717] tracking-tight">
 Core Architectural Capabilities
 </h2>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {currentArticle.content.keyPoints.map((point) => (
 <div
 key={point.title}
 className="p-5 rounded-xl border border-[#e5e7eb] bg-[#ffffff] hover:border-[#e5e7eb] transition-colors space-y-2"
 >
 <div className="flex items-center gap-2">
 <div className="w-1.5 h-1.5 rounded-full bg-[#171717]" />
 <h4 className="text-xs font-semibold text-[#171717] tracking-tight">{point.title}</h4>
 </div>
 <p className="text-xs text-[#6b7280] leading-relaxed font-sans">
 {point.description}
 </p>
 </div>
 ))}
 </div>
 </section>
 )}

 {/* 4. Mathematical Formula Box */}
 {currentArticle.content.mathFormula && (
 <section className="space-y-3">
 <h2 className="text-lg font-semibold text-[#171717] tracking-tight">
 {currentArticle.content.mathFormula.title}
 </h2>
 <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-5 shadow-none space-y-3 font-mono">
 <div className="text-center py-4 px-2 text-sm sm:text-base text-[#171717] bg-[#ffffff] rounded-lg border border-[#e5e7eb] overflow-x-auto select-all">
 {currentArticle.content.mathFormula.formula}
 </div>
 <p className="text-xs text-[#6b7280] font-sans leading-relaxed">
 {currentArticle.content.mathFormula.explanation}
 </p>
 </div>
 </section>
 )}

 {/* 5. Interactive Code Block with Language Tabs */}
 {currentArticle.content.codeSnippets && (
 <section className="space-y-3">
 <div className="flex items-center justify-between">
 <h2 className="text-lg font-semibold text-[#171717] tracking-tight">
 Implementation Example
 </h2>

 {/* Language Tab Switcher */}
 <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ffffff] border border-[#e5e7eb]">
 {currentArticle.content.codeSnippets.python && (
 <button
 onClick={() => setActiveCodeTab("python")}
 className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
 activeCodeTab === "python"
 ? "bg-[#f4f4f5] text-[#171717] font-medium"
 : "text-[#6b7280] hover:text-[#171717]"
 }`}
 >
 Python
 </button>
 )}
 {currentArticle.content.codeSnippets.curl && (
 <button
 onClick={() => setActiveCodeTab("curl")}
 className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
 activeCodeTab === "curl"
 ? "bg-[#f4f4f5] text-[#171717] font-medium"
 : "text-[#6b7280] hover:text-[#171717]"
 }`}
 >
 cURL
 </button>
 )}
 {currentArticle.content.codeSnippets.typescript && (
 <button
 onClick={() => setActiveCodeTab("typescript")}
 className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
 activeCodeTab === "typescript"
 ? "bg-[#f4f4f5] text-[#171717] font-medium"
 : "text-[#6b7280] hover:text-[#171717]"
 }`}
 >
 TypeScript
 </button>
 )}
 {currentArticle.content.codeSnippets.cpp && (
 <button
 onClick={() => setActiveCodeTab("cpp")}
 className={`px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
 activeCodeTab === "cpp"
 ? "bg-[#f4f4f5] text-[#171717] font-medium"
 : "text-[#6b7280] hover:text-[#171717]"
 }`}
 >
 reedsolo GF(2⁸)
 </button>
 )}
 </div>
 </div>

 {/* Code Window Container */}
 <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] overflow-hidden shadow-none">
 {/* Code Window Header */}
 <div className="flex items-center justify-between px-4 py-2.5 bg-[#fafafa] border-b border-[#e5e7eb] text-xs font-mono">
 <div className="flex items-center gap-2">
 <div className="w-2.5 h-2.5 rounded-full bg-zinc-600" />
 <span className="text-[#6b7280] font-medium">
 {activeCodeTab === "python" && "pipeline.py"}
 {activeCodeTab === "curl" && "request.sh"}
 {activeCodeTab === "typescript" && "client.ts"}
 {activeCodeTab === "cpp" && "homology.cpp"}
 </span>
 </div>

 <button
 onClick={() => {
 const snippet = currentArticle.content.codeSnippets?.[activeCodeTab] || "";
 handleCopyCode(snippet);
 }}
 className="flex items-center gap-1.5 text-[#6b7280] hover:text-[#171717] transition-colors cursor-pointer"
 >
 {copiedCode ? (
 <Check className="w-3.5 h-3.5 text-[#171717]" />
 ) : (
 <Copy className="w-3.5 h-3.5" />
 )}
 <span className="text-[11px]">{copiedCode ? "Copied" : "Copy"}</span>
 </button>
 </div>

 {/* Code Editor Body */}
 <pre className="p-4 sm:p-5 font-mono text-xs text-[#171717] overflow-x-auto leading-relaxed bg-[#ffffff]">
 <code>{currentArticle.content.codeSnippets[activeCodeTab]}</code>
 </pre>
 </div>
 </section>
 )}

 {/* 6. Benchmark Table (if present) */}
 {currentArticle.content.tableData && (
 <section className="space-y-3">
 <h2 className="text-lg font-semibold text-[#171717] tracking-tight">
 Quantitative Verification Results
 </h2>
 <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] overflow-hidden shadow-none">
 <div className="overflow-x-auto">
 <table className="w-full text-left text-xs font-sans">
 <thead className="bg-[#ffffff] border-b border-[#e5e7eb] text-[#6b7280] font-mono text-[11px]">
 <tr>
 {currentArticle.content.tableData.headers.map((h, i) => (
 <th key={i} className="py-3 px-4 font-semibold">
 {h}
 </th>
 ))}
 </tr>
 </thead>
 <tbody className="divide-y divide-[#21212a] font-mono text-[#171717]">
 {currentArticle.content.tableData.rows.map((row, rIdx) => (
 <tr key={rIdx} className="hover:bg-[#ffffff] transition-colors">
 {row.map((cell, cIdx) => (
 <td
 key={cIdx}
 className={`py-3 px-4 ${
 cIdx === 0
 ? "font-semibold text-[#171717] font-sans"
 : cIdx === 2 && cell === "0.938"
 ? "text-[#171717] font-semibold"
 : "text-[#171717]"
 }`}
 >
 {cell}
 </td>
 ))}
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 </section>
 )}

 {/* 7. Schema JSON (if present) */}
 {currentArticle.content.schemaJson && (
 <section className="space-y-3">
 <h2 className="text-lg font-semibold text-[#171717] tracking-tight">
 Schema Specification
 </h2>
 <div className="rounded-xl border border-[#e5e7eb] bg-[#ffffff] p-4 font-mono text-xs text-[#171717] overflow-x-auto">
 <pre>
 <code>{currentArticle.content.schemaJson}</code>
 </pre>
 </div>
 </section>
 )}

 {/* 8. Callout Box */}
 {currentArticle.content.callout && (
 <div
 className={`p-4 rounded-xl border flex items-start gap-3 text-xs leading-relaxed ${
 currentArticle.content.callout.type === "caution"
 ? "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]"
 : currentArticle.content.callout.type === "tip"
 ? "border-[#f97316] bg-[#fff7ed] text-[#171717]"
 : "border-[#e5e7eb] bg-[#ffffff] text-[#171717]"
 }`}
 >
 {currentArticle.content.callout.type === "caution" && (
 <AlertTriangle className="w-4 h-4 text-[#6b7280] shrink-0 mt-0.5" />
 )}
 {currentArticle.content.callout.type === "tip" && (
 <Lightbulb className="w-4 h-4 text-[#f97316] shrink-0 mt-0.5" />
 )}
 {currentArticle.content.callout.type === "note" && (
 <Info className="w-4 h-4 text-[#6b7280] shrink-0 mt-0.5" />
 )}
 <div>
 <span className="font-semibold block text-[#171717] mb-0.5">
 {currentArticle.content.callout.title}
 </span>
 <span>{currentArticle.content.callout.text}</span>
 </div>
 </div>
 )}

 {/* 9. Related Topics / Next Steps Cards */}
 {currentArticle.content.relatedTopics && (
 <section className="pt-6 border-t border-[#e5e7eb] space-y-4">
 <h3 className="text-xs font-mono uppercase tracking-wider text-[#6b7280] font-semibold">
 Next Guides &amp; References
 </h3>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
 {currentArticle.content.relatedTopics.map((rel) => (
 <button
 key={rel.id}
 onClick={() => handleSelectTopic(rel.id)}
 className="p-4 rounded-xl border border-[#e5e7eb] bg-[#ffffff] hover:border-[#e5e7eb] hover:bg-[#ffffff] transition-all text-left group cursor-pointer"
 >
 <div className="flex items-center justify-between">
 <span className="text-xs font-semibold text-[#171717] group-hover:text-[#f97316] transition-colors">
 {rel.title}
 </span>
 <ArrowUpRight className="w-3.5 h-3.5 text-[#6b7280] group-hover:text-[#171717] transition-colors" />
 </div>
 <p className="text-[11px] text-[#6b7280] mt-1 line-clamp-2 leading-relaxed">
 {rel.desc}
 </p>
 </button>
 ))}
 </div>
 </section>
 )}
 </div>
 </main>
 </div>

 {/* ========================================================= */}
 {/* 3. CTRL+K SEARCH MODAL */}
 {/* ========================================================= */}
 <DocsSearchModal
 isOpen={isSearchOpen}
 onClose={() => setIsSearchOpen(false)}
 onSelectTopic={handleSelectTopic}
 />
 </div>
 );
}
