"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Dna,
  ShieldCheck,
  EyeOff,
  Activity,
  Database,
  Sliders,
  PanelLeftClose,
  PanelLeftOpen,
  Image as ImageIcon,
  Unlock,
  BarChart3,
  Layers,
  Volume2,
  Box,
  Cpu,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppLogo } from "@/components/ui/AppLogo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/lib/AuthContext";

export const NAV_ITEMS = [
  { label: "1. Stamp Sequence", href: "/stamp", icon: Dna },
  { label: "2. Verify & Trace", href: "/verify", icon: ShieldCheck },
  { label: "3. Stealth Check", href: "/stealth", icon: EyeOff },
  { label: "4. Stress & Attacks", href: "/stress", icon: Activity },
  { label: "5. Registry", href: "/registry", icon: Database },
  { label: "Benchmark", href: "/benchmark", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Sliders },
];

export const IMAGE_NAV_ITEMS = [
  { label: "1. Embed & Watermark", href: "/image-stego", icon: ImageIcon },
  { label: "2. Extract & Detect", href: "/image-stego?tab=extract", icon: Unlock },
  { label: "3. Pixel & Crop Analysis", href: "/image-stego?tab=analysis", icon: BarChart3 },
  { label: "4. Crypto Architecture", href: "/image-stego?tab=architecture", icon: Layers },
  { label: "Settings", href: "/image-stego?tab=settings", icon: Sliders },
];

export const AUDIO_NAV_ITEMS = [
  { label: "1. Embed Audio", href: "/audio-stego", icon: Volume2 },
  { label: "2. Extract & Self-Heal", href: "/audio-stego?tab=extract", icon: Unlock },
  { label: "3. SNR & Waveform", href: "/audio-stego?tab=analysis", icon: BarChart3 },
  { label: "4. PCM Architecture", href: "/audio-stego?tab=architecture", icon: Layers },
  { label: "Settings", href: "/audio-stego?tab=settings", icon: Sliders },
];

export const MESH_NAV_ITEMS = [
  { label: "1. Embed & Watermark", href: "/mesh-stego", icon: Box },
  { label: "2. Extract & Verify", href: "/mesh-stego?tab=extract", icon: Unlock },
  { label: "3. Attack Lab & Fitness", href: "/mesh-stego?tab=analysis", icon: BarChart3 },
  { label: "4. Watermark Architecture", href: "/mesh-stego?tab=architecture", icon: Layers },
  { label: "Settings", href: "/mesh-stego?tab=settings", icon: Sliders },
];

export const MODEL_NAV_ITEMS = [
  { label: "1. Fingerprint Weights", href: "/model-fingerprint", icon: Cpu },
  { label: "2. Verify & Decode", href: "/model-fingerprint?tab=verify", icon: Unlock },
  { label: "3. Robustness Lab", href: "/model-fingerprint?tab=analysis", icon: BarChart3 },
  { label: "4. Architecture", href: "/model-fingerprint?tab=architecture", icon: Layers },
  { label: "Settings", href: "/model-fingerprint?tab=settings", icon: Sliders },
];

// useSearchParams needs a Suspense boundary for static prerendering; the fallback renders with no tab.
export function AppSidebar() {
  return (
    <Suspense fallback={<SidebarInner tab={null} />}>
      <SidebarWithTab />
    </Suspense>
  );
}

function SidebarWithTab() {
  return <SidebarInner tab={useSearchParams().get("tab")} />;
}

function SidebarInner({ tab }: { tab: string | null }) {
  const pathname = usePathname();
  const { user, role } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const isStale =
    !user.firstName ||
    user.firstName.toLowerCase().includes("operations") ||
    user.lastName.toLowerCase().includes("lead") ||
    user.firstName.toLowerCase().includes("karthik") ||
    user.lastName.toLowerCase().includes("k p") ||
    user.lastName.toLowerCase().includes("rai") ||
    user.firstName.toLowerCase().includes("gagan") ||
    user.email?.toLowerCase().includes("rvu") ||
    user.email?.toLowerCase().includes("echosense");
  const displayName = isStale ? "Principal Investigator" : `${user.firstName} ${user.lastName}`;
  const displayRole = isStale ? "LAB" : (role || "LAB");
  const initials = isStale ? "PI" : `${user.firstName[0] || ""}${user.lastName[0] || ""}`.toUpperCase();

  return (
    <aside
      className={cn(
        "flex h-screen flex-col border-r border-[#e5e7eb] bg-[#fafafa] transition-colors duration-150 relative select-none",
        isCollapsed ? "w-20" : "w-64"
      )}
    >
      {/* Brand Section */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-[#e5e7eb]",
          isCollapsed ? "justify-center px-0" : "justify-between px-4"
        )}
      >
        <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity duration-150">
          <AppLogo size="md" showText={!isCollapsed} />
        </Link>
        {!isCollapsed && (
          <button
            onClick={() => setIsCollapsed(true)}
            className="p-1.5 rounded-lg text-[#6b7280] hover:bg-[#f4f4f5] hover:text-[#171717] transition-colors duration-150 cursor-pointer"
            title="Collapse Sidebar"
          >
            <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {isCollapsed && (
        <div className="flex justify-center py-2 border-b border-[#e5e7eb]">
          <button
            onClick={() => setIsCollapsed(false)}
            className="p-1.5 rounded-lg text-[#6b7280] hover:bg-[#f4f4f5] hover:text-[#171717] transition-colors duration-150 cursor-pointer"
            title="Expand Sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Navigation List */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {!isCollapsed && (
          <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-[#9ca3af]">
            {pathname?.startsWith("/audio-stego")
              ? "Audio Watermarking"
              : pathname?.startsWith("/mesh-stego")
              ? "3D Mesh & PDB"
              : pathname?.startsWith("/model-fingerprint")
              ? "Model Fingerprinting"
              : pathname?.startsWith("/image-stego") || pathname?.startsWith("/pdf-stego")
              ? "Media & Docs Stego"
              : "DNA Workflow"}
          </div>
        )}

        {(pathname?.startsWith("/audio-stego")
          ? AUDIO_NAV_ITEMS
          : pathname?.startsWith("/mesh-stego")
          ? MESH_NAV_ITEMS
          : pathname?.startsWith("/model-fingerprint")
          ? MODEL_NAV_ITEMS
          : pathname?.startsWith("/image-stego") || pathname?.startsWith("/pdf-stego")
          ? IMAGE_NAV_ITEMS
          : NAV_ITEMS
        ).map((item) => {
          const Icon = item.icon;
          const [base, itemTab] = item.href.split("?tab=");
          const isActive = itemTab
            ? pathname === base && tab === itemTab
            : base.endsWith("-stego") || base === "/model-fingerprint"
            ? pathname === base && !tab
            : pathname === base || pathname?.startsWith(base + "/");

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 group relative cursor-pointer border",
                isActive
                  ? "bg-[#ffffff] text-[#171717] border-[#e5e7eb]"
                  : "border-transparent text-[#6b7280] hover:bg-[#f4f4f5] hover:text-[#171717]"
              )}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors duration-150",
                  isActive ? "text-[#171717]" : "text-[#6b7280] group-hover:text-[#171717]"
                )}
                strokeWidth={1.5}
              />
              {!isCollapsed && (
                <span className="truncate flex-1">{item.label}</span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Role & User Footer */}
      <div className="border-t border-[#e5e7eb] p-3 bg-[#fafafa]">
        <div className={cn("flex items-center gap-3", isCollapsed ? "justify-center" : "px-1")}>
          <Avatar size="sm" className="bg-[#f4f4f5] text-[#171717] border border-[#e5e7eb]">
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          {!isCollapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="text-xs font-medium leading-tight text-[#171717] truncate">
                {displayName}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#ffffff] text-[#6b7280] border border-[#e5e7eb]">
                  {displayRole}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
