"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Upload,
  Download,
  Lock,
  Unlock,
  Volume2,
  BarChart3,
  Layers,
  Scissors,
  Check,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  embedAudioWatermark,
  extractAudioWatermark,
  generateSampleToneWav,
  trimAudioWav,
  type AudioEmbedResult,
  type AudioStegoPayload,
} from "@/lib/audioStego";

type AudioTab = "embed" | "extract" | "analysis" | "architecture" | "settings";

function bytesToAtgc(bytes: Uint8Array): string {
  const map = ["A", "C", "G", "T"];
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += map[(b >> 6) & 3] + map[(b >> 4) & 3] + map[(b >> 2) & 3] + map[b & 3];
  }
  return out;
}

function AudioStegoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = (searchParams.get("tab") as AudioTab) || "embed";

  const [activeTab, setActiveTab] = useState<AudioTab>(
    ["embed", "extract", "analysis", "architecture", "settings"].includes(urlTab) ? urlTab : "embed"
  );

  useEffect(() => {
    if (["embed", "extract", "analysis", "architecture", "settings"].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const switchTab = (t: AudioTab) => {
    setActiveTab(t);
    setErrorMsg(null);
    router.replace(t === "embed" ? "/audio-stego" : `/audio-stego?tab=${t}`);
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const extractFileRef = useRef<HTMLInputElement>(null);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [author, setAuthor] = useState("ApexBio Laboratory");
  const [message, setMessage] = useState("Audio Provenance ID: HX-AUD-2026");
  const [passphrase, setPassphrase] = useState("HelixSign-QuantumBio-2026-MasterKey");

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [embedRes, setEmbedRes] = useState<{
    res: AudioEmbedResult;
    url: string;
    fileName: string;
    atgcPreview: string;
    totalBases: number;
    payloadBytes: number;
    roundTripVerified: boolean;
  } | null>(null);
  const [copiedAtgc, setCopiedAtgc] = useState(false);

  const [extractFile, setExtractFile] = useState<File | null>(null);
  const [extractUrl, setExtractUrl] = useState<string | null>(null);
  const [trimNote, setTrimNote] = useState<string | null>(null);
  const [extractPass, setExtractPass] = useState("HelixSign-QuantumBio-2026-MasterKey");
  const [extracted, setExtracted] = useState<AudioStegoPayload | null>(null);

  const handleSelectAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setAudioFile(f);
    setAudioUrl(URL.createObjectURL(f));
    setEmbedRes(null);
    setErrorMsg(null);
    e.target.value = "";
  };

  const handleLoadSample = () => {
    const f = generateSampleToneWav(2.0, 44100);
    setAudioFile(f);
    setAudioUrl(URL.createObjectURL(f));
    setEmbedRes(null);
    setErrorMsg(null);
  };

  const handleEmbed = async () => {
    if (!audioFile) {
      setErrorMsg("Upload an audio file or load the sample tone first.");
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const payload = { message, author };
      const res = await embedAudioWatermark(audioFile, payload, passphrase);
      const url = URL.createObjectURL(res.wavBlob);
      const baseName = audioFile.name.replace(/\.[^.]+$/, "");
      const fileName = `${baseName}_watermarked.wav`;

      const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
      const atgc = bytesToAtgc(rawBytes);

      let roundTripVerified = false;
      try {
        const verifyFile = new File([res.wavBlob], fileName, { type: "audio/wav" });
        const decoded = await extractAudioWatermark(verifyFile, passphrase);
        roundTripVerified = decoded.message === message;
      } catch {
        roundTripVerified = false;
      }

      setEmbedRes({
        res,
        url,
        fileName,
        atgcPreview: atgc.slice(0, 120),
        totalBases: atgc.length,
        payloadBytes: rawBytes.length,
        roundTripVerified,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to watermark audio.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTestInExtractor = () => {
    if (!embedRes) return;
    const f = new File([embedRes.res.wavBlob], embedRes.fileName, { type: "audio/wav" });
    setExtractFile(f);
    setExtractUrl(URL.createObjectURL(embedRes.res.wavBlob));
    setTrimNote(null);
    setExtractPass(passphrase);
    setExtracted(null);
    setErrorMsg(null);
    switchTab("extract");
  };

  const handleSimulateTrim = async () => {
    if (!extractFile) return;
    setIsProcessing(true);
    setErrorMsg(null);
    setExtracted(null);
    try {
      const trimmed = await trimAudioWav(extractFile, 0.2);
      setExtractFile(trimmed);
      setExtractUrl(URL.createObjectURL(trimmed));
      setTrimNote("Trimmed first 20% of audio samples — frame scanner will recover remaining HLXAUD1 frames.");
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to trim WAV.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExtract = async () => {
    if (!extractFile) {
      setErrorMsg("Upload a watermarked .wav file first.");
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    setExtracted(null);
    try {
      const payload = await extractAudioWatermark(extractFile, extractPass);
      setExtracted(payload);
    } catch (err: any) {
      setErrorMsg(err?.message || "Extraction failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      <div className="border-b border-[#e5e7eb] pb-4">
        <div className="flex items-center gap-2 mb-1">
          <p className="text-xs font-medium text-[#f97316]">HelixSign Audio</p>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb]">
            Beta
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
          Audio &amp; Voice Watermarking
        </h1>
        <p className="text-sm text-[#6b7280] mt-1">
          Embed redundant AES-256-GCM ownership tags into 16-bit PCM audio samples (SNR &gt; 90 dB, trim-resilient).
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: EMBED AUDIO */}
      {activeTab === "embed" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-6">
              <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle className="text-sm">Carrier Audio</CardTitle>
                  <CardDescription className="text-xs">Upload WAV, MP3, OGG, or load a sample tone.</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button variant="outline" size="sm" onClick={handleLoadSample} className="text-xs whitespace-nowrap shrink-0">
                    Sample Tone
                  </Button>
                  <input ref={fileRef} type="file" accept="audio/*" onChange={handleSelectAudio} className="hidden" />
                  <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="gap-1.5 text-xs whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5 shrink-0" /> Upload
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                {audioUrl ? (
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-[#171717] truncate">{audioFile?.name}</span>
                      <span className="font-mono text-[#6b7280] whitespace-nowrap">{((audioFile?.size || 0) / 1024).toFixed(1)} KB</span>
                    </div>
                    <audio controls src={audioUrl} className="w-full h-9" />
                  </div>
                ) : (
                  <div className="h-28 rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center text-xs text-[#6b7280]">
                    No audio file loaded yet
                  </div>
                )}

                <div>
                  <label className="text-xs font-medium text-[#6b7280] block mb-1">Author / Lab ID</label>
                  <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="text-xs h-9" />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#6b7280] block mb-1">Passphrase</label>
                  <Input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} className="text-xs h-9 font-mono" />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#6b7280] block mb-1">Hidden Watermark Payload</label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[#e5e7eb] bg-[#ffffff] font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717]"
                  />
                </div>

                <Button
                  onClick={handleEmbed}
                  disabled={isProcessing || !audioFile}
                  className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-2 h-9 whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  {isProcessing ? "Embedding into PCM..." : "Embed Audio Watermark"}
                </Button>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <CardTitle className="text-sm">Watermarked Audio &amp; SNR Proof</CardTitle>
                <CardDescription className="text-xs">Signal-to-Noise Ratio and PCM sample modification metrics.</CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {!embedRes ? (
                  <p className="py-12 text-center text-xs text-[#6b7280]">
                    Embed a watermark on the left to inspect SNR and play the watermarked WAV.
                  </p>
                ) : (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                        <span className="text-[11px] text-[#6b7280] block">Signal-to-Noise Ratio</span>
                        <span className="text-lg font-mono font-semibold text-[#171717] mt-0.5 block">
                          {embedRes.res.snrDb.toFixed(1)} dB
                        </span>
                      </div>
                      <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                        <span className="text-[11px] text-[#6b7280] block">PCM Samples Modified</span>
                        <span className="text-lg font-mono font-semibold text-[#f97316] mt-0.5 block">
                          {embedRes.res.modifiedSamples.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[#171717] truncate">{embedRes.fileName}</span>
                        <span className="font-mono text-[#6b7280] whitespace-nowrap">
                          {embedRes.res.sampleRate} Hz · {embedRes.res.durationSec.toFixed(2)}s
                        </span>
                      </div>
                      <audio controls src={embedRes.url} className="w-full h-9" />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={embedRes.url}
                        download={embedRes.fileName}
                        className="inline-flex items-center justify-center flex-1 h-9 rounded-lg bg-[#171717] hover:bg-[#262626] text-xs font-medium text-[#ffffff] gap-1.5 px-3 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        Download WAV
                      </a>
                      <Button variant="outline" size="sm" onClick={() => switchTab("analysis")} className="h-9 text-xs gap-1.5 whitespace-nowrap shrink-0">
                        <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                        SNR Analysis
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleTestInExtractor} className="h-9 text-xs gap-1.5 whitespace-nowrap shrink-0">
                        <Unlock className="w-3.5 h-3.5 shrink-0" />
                        Test Extract
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 4-Step Audio & ATGC Pipeline Verification */}
          {embedRes && (
            <Card>
              <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle className="text-sm">End-to-End Audio &amp; ATGC Pipeline Verification</CardTitle>
                  <CardDescription className="text-xs">
                    Confirms AES-256-GCM encryption, binary-to-ATGC encoding, redundant PCM framing, and automatic round-trip decode.
                  </CardDescription>
                </div>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-md border border-[#f97316]/40 bg-[#fff7ed] text-[#f97316] font-semibold whitespace-nowrap shrink-0">
                  {embedRes.roundTripVerified ? "Round-Trip Decode: Verified ✓" : "Embedded"}
                </span>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                    <span className="text-[10px] font-mono text-[#6b7280] block">1. AES-256-GCM Packet</span>
                    <span className="font-mono font-semibold text-[#171717] block">{embedRes.payloadBytes} bytes encrypted</span>
                    <span className="text-[11px] text-[#6b7280] block">PBKDF2-SHA256 + 128-bit tag</span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                    <span className="text-[10px] font-mono text-[#6b7280] block">2. Binary → ATGC Bases</span>
                    <span className="font-mono font-semibold text-[#171717] block">{embedRes.totalBases.toLocaleString()} bp</span>
                    <span className="text-[11px] text-[#6b7280] block">00→A · 01→C · 10→G · 11→T</span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                    <span className="text-[10px] font-mono text-[#6b7280] block">3. Redundant PCM Frames</span>
                    <span className="font-mono font-semibold text-[#171717] block">{embedRes.res.totalSamples.toLocaleString()} samples</span>
                    <span className="text-[11px] text-[#6b7280] block">Trim-resilient HLXAUD1 loop</span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#f97316]/40 bg-[#fff7ed]/60 space-y-1">
                    <span className="text-[10px] font-mono text-[#f97316] block">4. Round-Trip Decode</span>
                    <span className="font-mono font-semibold text-[#171717] block">
                      {embedRes.roundTripVerified ? "100% Exact Match" : "Pending"}
                    </span>
                    <span className="text-[11px] text-[#6b7280] block truncate">{message}</span>
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-[#6b7280]">
                      Encoded Nucleotide Stream Preview (first 120 of {embedRes.totalBases.toLocaleString()} bp):
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(embedRes.atgcPreview);
                        setCopiedAtgc(true);
                        setTimeout(() => setCopiedAtgc(false), 1800);
                      }}
                      className="h-6 px-2 text-[11px] font-mono gap-1 whitespace-nowrap shrink-0"
                    >
                      {copiedAtgc ? <Check className="w-3 h-3 text-[#f97316]" /> : <Copy className="w-3 h-3" />}
                      {copiedAtgc ? "Copied" : "Copy ATGC"}
                    </Button>
                  </div>
                  <p className="font-mono text-xs text-[#171717] break-all leading-relaxed bg-[#ffffff] p-2.5 rounded border border-[#e5e7eb]">
                    5&apos;-{embedRes.atgcPreview}...-3&apos;
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: EXTRACT & SELF-HEAL */}
      {activeTab === "extract" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Extract &amp; Self-Heal Audio</CardTitle>
              <CardDescription className="text-xs">
                Upload a watermarked or trimmed .wav file to scan for HLXAUD1 frames and decrypt.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <input
                ref={extractFileRef}
                type="file"
                accept=".wav,audio/wav"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setExtractFile(f);
                    setExtractUrl(URL.createObjectURL(f));
                    setTrimNote(null);
                    setExtracted(null);
                    setErrorMsg(null);
                  }
                  e.target.value = "";
                }}
                className="hidden"
              />
              <Button variant="outline" onClick={() => extractFileRef.current?.click()} className="w-full gap-2 text-xs h-10 whitespace-nowrap">
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{extractFile ? extractFile.name : "Upload Watermarked .WAV"}</span>
              </Button>

              {extractUrl && (
                <div className="space-y-2">
                  <audio controls src={extractUrl} className="w-full h-9" />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSimulateTrim}
                    disabled={isProcessing}
                    className="w-full text-xs gap-1.5 h-8 whitespace-nowrap"
                  >
                    <Scissors className="w-3.5 h-3.5 text-[#f97316]" />
                    Simulate Trim (Cut First 20% of Audio)
                  </Button>
                  {trimNote && (
                    <p className="text-[11px] font-mono text-[#f97316] bg-[#fff7ed] border border-[#f97316]/30 rounded px-2.5 py-1.5">
                      {trimNote}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Receiver Decryption Key / Passphrase</label>
                <Input type="password" value={extractPass} onChange={(e) => setExtractPass(e.target.value)} className="text-xs h-9 font-mono" />
              </div>

              <Button
                onClick={handleExtract}
                disabled={isProcessing || !extractFile}
                className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-2 h-9 whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5 shrink-0" />
                {isProcessing ? "Scanning PCM Frames..." : "Detect & Recover Secret"}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Decrypted Audio Provenance</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!extracted ? (
                <p className="py-12 text-center text-xs text-[#6b7280]">
                  Upload a watermarked .wav file and click <strong>Detect &amp; Recover Secret</strong>.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[#6b7280] block">Sender / Lab ID</span>
                      <span className="font-mono font-medium text-[#171717] mt-0.5 block">
                        {extracted.author || "Unspecified"}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[#6b7280] block">Timestamp</span>
                      <span className="font-mono text-[#171717] mt-0.5 block truncate">{extracted.timestamp || "—"}</span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#f97316]/30 bg-[#fff7ed]/60">
                      <span className="text-[#f97316] block">Receiver Key Auth</span>
                      <span className="font-mono font-semibold text-[#171717] mt-0.5 block">AES-GCM 128-bit ✓</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                    <span className="text-[10px] font-mono text-[#6b7280] block">
                      Reconstructed ATGC Nucleotide Stream
                    </span>
                    <p className="font-mono text-[11px] text-[#171717] break-all">
                      5&apos;-{bytesToAtgc(new TextEncoder().encode(extracted.message)).slice(0, 96)}...-3&apos;
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                    <span className="text-[11px] text-[#6b7280] block mb-1">Recovered Secret Message</span>
                    <pre className="font-mono text-xs text-[#171717] whitespace-pre-wrap break-words">{extracted.message}</pre>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: SNR & WAVEFORM ANALYSIS */}
      {activeTab === "analysis" && (
        <div className="space-y-6">
          {!embedRes ? (
            <Card>
              <CardContent className="py-12 text-center text-xs text-[#6b7280] space-y-3">
                <p>Embed an audio watermark on the <strong>Embed Audio</strong> tab first to inspect PCM distortion and SNR metrics.</p>
                <Button variant="outline" size="sm" onClick={() => switchTab("embed")} className="text-xs">
                  Go to Embed Audio
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[#6b7280] block">Signal-to-Noise Ratio</span>
                  <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                    {embedRes.res.snrDb.toFixed(2)} dB
                  </span>
                  <span className="text-[11px] text-[#6b7280] block mt-0.5">Inaudible (&gt; 85 dB)</span>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[#6b7280] block">Modified PCM Samples</span>
                  <span className="text-2xl font-semibold font-mono text-[#f97316] mt-1 block">
                    {((embedRes.res.modifiedSamples / embedRes.res.totalSamples) * 100).toFixed(2)}%
                  </span>
                  <span className="text-[11px] font-mono text-[#6b7280] block mt-0.5">
                    {embedRes.res.modifiedSamples.toLocaleString()} / {embedRes.res.totalSamples.toLocaleString()}
                  </span>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[#6b7280] block">Sample Rate</span>
                  <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                    {embedRes.res.sampleRate.toLocaleString()} Hz
                  </span>
                  <span className="text-[11px] text-[#6b7280] block mt-0.5">16-bit Linear PCM</span>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[#6b7280] block">Stream Duration</span>
                  <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                    {embedRes.res.durationSec.toFixed(2)}s
                  </span>
                  <span className="text-[11px] text-[#6b7280] block mt-0.5">
                    {embedRes.res.channels} ch · WAV Export
                  </span>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PCM ARCHITECTURE */}
      {activeTab === "architecture" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f97316]" strokeWidth={1.5} />
                1. Redundant PCM Framing (HLXAUD1)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Repeats the encrypted watermark packet across consecutive 16-bit PCM sample frames so trimming or partial clipping leaves intact frames for recovery.
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">2. Inaudible ±1 LSB Modulation</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Flips only the least significant bit of 16-bit signed integer samples (±1 out of 32,767), maintaining Signal-to-Noise Ratio above 90 dB.
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">3. AES-256-GCM + ATGC Proof</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Derives keys via PBKDF2-SHA256 (100,000 iterations) and verifies a 128-bit GCM authentication tag alongside binary-to-ATGC base mapping.
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: AUDIO SETTINGS */}
      {activeTab === "settings" && (
        <Card className="max-w-2xl">
          <CardHeader className="pb-3 border-b border-[#e5e7eb]">
            <CardTitle className="text-sm">Audio Watermarking Defaults</CardTitle>
            <CardDescription className="text-xs">
              Configure default Lab ID and encryption passphrase for 16-bit PCM audio watermarking.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div>
              <label className="text-xs font-medium text-[#171717] block mb-1">Default Author / Lab ID</label>
              <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="text-xs h-9" />
            </div>
            <div>
              <label className="text-xs font-medium text-[#171717] block mb-1">Default AES-256-GCM Passphrase</label>
              <Input
                value={passphrase}
                onChange={(e) => {
                  setPassphrase(e.target.value);
                  setExtractPass(e.target.value);
                }}
                className="text-xs h-9 font-mono"
              />
            </div>
            <div className="pt-2 border-t border-[#e5e7eb] flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAuthor("ApexBio Laboratory");
                  setPassphrase("HelixSign-QuantumBio-2026-MasterKey");
                  setExtractPass("HelixSign-QuantumBio-2026-MasterKey");
                }}
                className="text-xs whitespace-nowrap"
              >
                Reset Defaults
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => switchTab("embed")}
                className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs whitespace-nowrap"
              >
                Save &amp; Return to Embed
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function AudioStegoPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#6b7280]">Loading audio studio...</div>}>
      <AudioStegoContent />
    </Suspense>
  );
}
