"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@helixsign.io");
  const [password, setPassword] = useState("helixsign-demo");

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      localStorage.setItem(
        "helixsign_demo_user",
        JSON.stringify({ email: email.trim() || "demo@helixsign.io", loggedInAt: new Date().toISOString() })
      );
    }
    router.push("/products");
  };

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AppLogo size="md" />
          </Link>
          <Link href="/" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
            Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12 bg-[#fafafa]">
        <Card className="w-full max-w-md bg-[#ffffff]">
          <CardHeader className="pb-4 border-b border-[#e5e7eb] text-center">
            <p className="text-xs font-medium text-[#e87a64] mb-1">Workspace Access</p>
            <CardTitle className="text-xl font-semibold">Sign in to HelixSign</CardTitle>
            <CardDescription className="text-xs mt-1">
              Use the pre-filled demo credentials or click Sign In directly to explore all products.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Email</label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="demo@helixsign.io"
                  className="text-sm h-9"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Password</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="text-sm h-9"
                />
              </div>

              <Button
                type="submit"
                className="w-full h-10 bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-sm font-medium gap-2"
              >
                Sign In &amp; Explore Products
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Button>
            </form>

            <div className="mt-4 pt-4 border-t border-[#e5e7eb] text-center text-[11px] text-[#6b7280]">
              Demo access — no account registration required.
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
