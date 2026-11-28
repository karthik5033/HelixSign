import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/lib/ThemeContext";
import { AuthProvider } from "@/lib/AuthContext";
import { LanguageProvider } from "@/lib/LanguageContext";
import { ConstructProvider } from "@/lib/ConstructContext";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "HelixSign | DNA Steganography & Provenance Verification",
    template: "%s | HelixSign",
  },
  description:
    "A Function-Invariant DNA Steganography & Provenance Verification Platform for Synthetic Biology.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`light h-full antialiased ${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col font-sans bg-[#ffffff] text-[#171717] transition-colors duration-150 selection:bg-[#f97316]/20 selection:text-[#171717]">
        <ThemeProvider>
          <AuthProvider>
            <LanguageProvider>
              <ConstructProvider>
                {children}
              </ConstructProvider>
            </LanguageProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
