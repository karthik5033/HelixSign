"use client";

import React, { useState, useEffect } from "react";
import { Search, X, ChevronRight, FileText } from "lucide-react";
import { DOC_ARTICLES } from "./docsData";

interface DocsSearchModalProps {
 isOpen: boolean;
 onClose: () => void;
 onSelectTopic: (topicId: string) => void;
}

export function DocsSearchModal({ isOpen, onClose, onSelectTopic }: DocsSearchModalProps) {
 const [query, setQuery] = useState("");

 useEffect(() => {
 const handleKeyDown = (e: KeyboardEvent) => {
 if ((e.metaKey || e.ctrlKey) && e.key === "k") {
 e.preventDefault();
 if (isOpen) {
 onClose();
 }
 }
 if (e.key === "Escape" && isOpen) {
 onClose();
 }
 };
 window.addEventListener("keydown", handleKeyDown);
 return () => window.removeEventListener("keydown", handleKeyDown);
 }, [isOpen, onClose]);

 if (!isOpen) return null;

 const results = Object.values(DOC_ARTICLES).filter((doc) => {
 if (!query.trim()) return true;
 const q = query.toLowerCase();
 return (
 doc.title.toLowerCase().includes(q) ||
 doc.lead.toLowerCase().includes(q) ||
 doc.category.toLowerCase().includes(q) ||
 doc.subcategory.toLowerCase().includes(q) ||
 doc.badges.some((b) => b.toLowerCase().includes(q)) ||
 doc.content.overviewText.toLowerCase().includes(q) ||
 (doc.content.keyPoints?.some(
 (kp) => kp.title.toLowerCase().includes(q) || kp.description.toLowerCase().includes(q)
 ) ?? false) ||
 (doc.content.tableData?.headers.some((h) => h.toLowerCase().includes(q)) ?? false) ||
 (doc.content.tableData?.rows.some((r) => r.some((c) => c.toLowerCase().includes(q))) ?? false)
 );
 });

 return (
 <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/30 animate-in fade-in-0 duration-150">
 <div className="w-full max-w-xl rounded-xl border border-[#e5e7eb] bg-[#ffffff] shadow-none overflow-hidden flex flex-col">
 {/* Input Bar */}
 <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#e5e7eb] bg-[#ffffff]">
 <Search className="w-4 h-4 text-[#6b7280] shrink-0" />
 <input
 type="text"
 placeholder="Search documentation (e.g. Reed-Solomon, Codon Codec, DPE, REST API)..."
 value={query}
 onChange={(e) => setQuery(e.target.value)}
 autoFocus
 className="w-full bg-transparent text-sm text-[#171717] placeholder-zinc-500 focus:outline-none"
 />
 {query && (
 <button
 onClick={() => setQuery("")}
 className="p-1 rounded hover:bg-[#f4f4f5] text-[#6b7280] hover:text-[#171717]"
 >
 <X className="w-3.5 h-3.5" />
 </button>
 )}
 <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-[#f4f4f5] border border-[#e5e7eb] text-[10px] font-mono text-[#6b7280]">
 ESC
 </kbd>
 </div>

 {/* Results List */}
 <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
 {results.length === 0 ? (
 <div className="py-12 text-center text-xs text-[#6b7280]">
 No documentation articles match &ldquo;{query}&rdquo;
 </div>
 ) : (
 results.map((item) => (
 <button
 key={item.id}
 onClick={() => {
 onSelectTopic(item.id);
 onClose();
 }}
 className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-[#ffffff] text-left transition-colors group cursor-pointer"
 >
 <div className="flex items-center gap-3 min-w-0">
 <div className="w-7 h-7 rounded-md bg-[#f4f4f5] border border-[#e5e7eb] flex items-center justify-center text-[#6b7280] group-hover:text-[#171717] shrink-0">
 <FileText className="w-3.5 h-3.5" />
 </div>
 <div className="min-w-0">
 <div className="flex items-center gap-2">
 <span className="text-xs font-medium text-[#171717] truncate">{item.title}</span>
 <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#f4f4f5] text-[#6b7280]">
 {item.readingTime}
 </span>
 </div>
 <p className="text-[11px] text-[#6b7280] truncate mt-0.5">{item.lead}</p>
 </div>
 </div>
 <ChevronRight className="w-4 h-4 text-[#6b7280] group-hover:text-[#171717] shrink-0 ml-2" />
 </button>
 ))
 )}
 </div>

 {/* Footer */}
 <div className="px-4 py-2 border-t border-[#e5e7eb] bg-[#fafafa] flex items-center justify-between text-[11px] text-[#6b7280] font-mono">
 <span>Search HelixSign Documentation</span>
 <span>Press ESC to close</span>
 </div>
 </div>
 </div>
 );
}

