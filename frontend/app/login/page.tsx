"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Dna,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const DEMO_PROFILES = [
  {
    id: "pi",
    label: "Principal Investigator",
    email: "demo@helixsign.io",
    org: "ApexBio Laboratory",
  },
  {
    id: "auditor",
    label: "Biosecurity Auditor",
    email: "audit@helixsign.io",
    org: "SynBio Verification Lab",
  },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [selectedProfile, setSelectedProfile] = useState<string>("pi");
  const [email, setEmail] = useState("demo@helixsign.io");
  const [password, setPassword] = useState("helixsign-demo");
  const [showPassword, setShowPassword] = useState(false);

  const handleSelectProfile = (profile: (typeof DEMO_PROFILES)[number]) => {
    setSelectedProfile(profile.id);
    setEmail(profile.email);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      localStorage.setItem(
        "helixsign_demo_user",
        JSON.stringify({
          email: email.trim() || "demo@helixsign.io",
          role: selectedProfile,
          loggedInAt: new Date().toISOString(),
        })
      );
    }
    router.push("/products");
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#171717] flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <AppLogo size="md" />
          </Link>
          <Link href="/" className="shrink-0">
            <Button variant="ghost" size="sm" className="text-xs text-[#6b7280] hover:text-[#171717] gap-1.5 whitespace-nowrap shrink-0">
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              Back to Home
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Split Container */}
      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[#e5e7eb] bg-[#ffffff] shadow-sm overflow-hidden">
          {/* Left: Aesthetic DNA Backdrop with Overlaid Copy */}
          <div className="lg:col-span-6 relative p-8 sm:p-10 bg-[#fafafa] border-b lg:border-b-0 lg:border-r border-[#e5e7eb] flex flex-col justify-between gap-8 overflow-hidden min-h-[460px]">
            {/* Background DNA Illustration */}
            <img
              src="/images/dna-login-bg.jpg"
              alt="HelixSign DNA Double Helix"
              className="absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none"
            />
            {/* Soft gradient scrim for crisp text legibility */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#fafafa]/95 via-[#fafafa]/78 to-[#fafafa]/25 pointer-events-none" />

            <div className="relative z-10 space-y-4 max-w-md">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#fdf2f0]/95 border border-[#e87a64]/30 text-[11px] font-medium text-[#e87a64]">
                <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                HelixSign Provenance Suite
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#171717] leading-tight">
                One workspace for biological &amp; media provenance.
              </h1>
              <p className="text-sm text-[#4b5563] leading-relaxed">
                Sign in to access DNA sequence watermarking, encrypted image &amp; file steganography, and forensic verification tools.
              </p>
            </div>

            <div className="relative z-10 space-y-2.5 max-w-md">
              <div className="flex items-start gap-3 p-3 rounded-xl border border-[#e5e7eb]/90 bg-[#ffffff]/88 backdrop-blur-xs">
                <div className="w-8 h-8 rounded-lg bg-[#fdf2f0] text-[#e87a64] flex items-center justify-center shrink-0">
                  <Dna className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#171717]">DNA Sequence Watermarking</p>
                  <p className="text-[11px] text-[#6b7280] mt-0.5">
                    Reed-Solomon RS(16,8) synonymous codon embedding with 100% protein identity.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl border border-[#e5e7eb]/90 bg-[#ffffff]/88 backdrop-blur-xs">
                <div className="w-8 h-8 rounded-lg bg-[#f4f4f5] text-[#171717] flex items-center justify-center shrink-0">
                  <ImageIcon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#171717]">Image, Audio &amp; PDF Steganography</p>
                  <p className="text-[11px] text-[#6b7280] mt-0.5">
                    AES-256-GCM encrypted pixel LSB, PCM audio, and document provenance pipelines.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl border border-[#e5e7eb]/90 bg-[#ffffff]/88 backdrop-blur-xs">
                <div className="w-8 h-8 rounded-lg bg-[#f4f4f5] text-[#171717] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#171717]">Stealth &amp; Forensic Registry</p>
                  <p className="text-[11px] text-[#6b7280] mt-0.5">
                    k-mer XGBoost &amp; 1D-CNN detector evasion scoring with SHA-256 origin tracing.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Sign In Form */}
          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center bg-[#ffffff]">
            <div className="max-w-sm w-full mx-auto space-y-6">
              <div>
                <p className="text-xs font-medium text-[#e87a64] mb-1">Workspace Access</p>
                <h2 className="text-xl font-semibold tracking-tight text-[#171717]">
                  Sign in to HelixSign
                </h2>
                <p className="text-xs text-[#6b7280] mt-1">
                  Pick a demo profile or use the pre-filled credentials to explore all products.
                </p>
              </div>

              {/* Quick Demo Profile Selector */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-[#6b7280] block">Quick Demo Role</span>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_PROFILES.map((profile) => {
                    const active = selectedProfile === profile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => handleSelectProfile(profile)}
                        className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                          active
                            ? "border-[#171717] bg-[#fafafa] text-[#171717]"
                            : "border-[#e5e7eb] bg-[#ffffff] text-[#6b7280] hover:text-[#171717] hover:border-[#d4d4d8]"
                        }`}
                      >
                        <div className="text-xs font-medium truncate">{profile.label}</div>
                        <div className="text-[10px] font-mono text-[#6b7280] truncate mt-0.5">
                          {profile.org}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-[#171717] block mb-1.5">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.5}
                    />
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="demo@helixsign.io"
                      className="pl-9 text-sm h-10 bg-[#ffffff] border-[#e5e7eb]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#171717]">Password</label>
                    <span className="text-[11px] text-[#6b7280] font-mono">demo-key</span>
                  </div>
                  <div className="relative">
                    <Lock
                      className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.5}
                    />
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pl-9 pr-9 text-sm h-10 bg-[#ffffff] border-[#e5e7eb]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7280] hover:text-[#171717]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                      ) : (
                        <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-10 bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-sm font-medium gap-2 whitespace-nowrap shrink-0"
                >
                  Enter Workspace &amp; Explore Products
                  <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                </Button>
              </form>

              <p className="text-[11px] text-center text-[#6b7280] pt-2 border-t border-[#e5e7eb]">
                No registration required — clicking Enter launches your local demo session.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
