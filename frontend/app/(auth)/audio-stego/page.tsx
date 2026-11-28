"use client";

import React, { useState, useRef } from "react";
import { Upload, Download, Lock, Unlock, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  embedAudioWatermark,
  extractAudioWatermark,
  generateSampleToneWav,
  type AudioEmbedResult,
  type AudioStegoPayload,
} from "@/lib/audioStego";

export default function AudioStegoPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const extractFileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<"embed" | "extract">("embed");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [author, setAuthor] = useState("ApexBio Laboratory");
  const [message, setMessage] = useState("Audio Provenance ID: HX-AUD-2026");
  const [passphrase, setPassphrase] = useState("HelixSign-QuantumBio-2026-MasterKey");

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [embedRes, setEmbedRes] = useState<{ res: AudioEmbedResult; url: string; fileName: string } | null>(null);

  const [extractFile, setExtractFile] = useState<File | null>(null);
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
      const res = await embedAudioWatermark(audioFile, { message, author }, passphrase);
      const url = URL.createObjectURL(res.wavBlob);
      const baseName = audioFile.name.replace(/\.[^.]+$/, "");
      setEmbedRes({ res, url, fileName: `${baseName}_watermarked.wav` });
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
    setExtractPass(passphrase);
    setExtracted(null);
    setErrorMsg(null);
    setTab("extract");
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <p className="text-xs font-medium text-[#e87a64]">HelixSign Audio</p>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb]">
              Beta
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Audio &amp; Voice Watermarking
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Embed AES-256-GCM ownership tags into 16-bit PCM audio samples (SNR &gt; 90 dB, inaudible to human hearing).
          </p>
        </div>

        <div className="flex rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-1">
          <button
            onClick={() => { setTab("embed"); setErrorMsg(null); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === "embed" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
            }`}
          >
            Embed Audio
          </button>
          <button
            onClick={() => { setTab("extract"); setErrorMsg(null); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === "extract" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
            }`}
          >
            Extract &amp; Verify
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-[#e87a64] bg-[#fdf2f0] text-xs text-[#171717]">
          {errorMsg}
        </div>
      )}

      {tab === "embed" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Carrier Audio</CardTitle>
                <CardDescription className="text-xs">Upload WAV, MP3, OGG, or load a sample tone.</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleLoadSample} className="text-xs">
                  Sample Tone
                </Button>
                <input ref={fileRef} type="file" accept="audio/*" onChange={handleSelectAudio} className="hidden" />
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="gap-1.5 text-xs">
                  <Upload className="w-3.5 h-3.5" /> Upload
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {audioUrl ? (
                <div className="p-4 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#171717]">
                    <Volume2 className="w-4 h-4 text-[#e87a64]" />
                    <span className="truncate">{audioFile?.name}</span>
                  </div>
                  <audio controls src={audioUrl} className="w-full h-9" />
                </div>
              ) : (
                <div className="h-32 rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center text-xs text-[#6b7280]">
                  No audio file loaded yet
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Author / Lab ID</label>
                <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="text-xs h-8" />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Passphrase</label>
                <Input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} className="text-xs h-8 font-mono" />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Hidden Watermark Payload</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717]"
                />
              </div>

              <Button
                onClick={handleEmbed}
                disabled={isProcessing || !audioFile}
                className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs h-9 gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                {isProcessing ? "Embedding PCM Watermark..." : "Embed Audio Watermark"}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Watermarked Audio &amp; SNR Proof</CardTitle>
              <CardDescription className="text-xs">
                Signal-to-Noise Ratio and PCM sample modification metrics.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {!embedRes ? (
                <p className="py-12 text-center text-xs text-[#6b7280]">
                  Embed a watermark on the left to inspect SNR and play the watermarked WAV.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[#6b7280] block">Audio SNR</span>
                      <span className="text-lg font-semibold font-mono text-[#171717]">
                        {embedRes.res.snrDb.toFixed(1)} dB
                      </span>
                      <span className="text-[11px] text-[#6b7280] block">Inaudible (&gt; 90 dB)</span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[#6b7280] block">Sample Rate / Ch</span>
                      <span className="text-lg font-semibold font-mono text-[#171717]">
                        {(embedRes.res.sampleRate / 1000).toFixed(1)} kHz
                      </span>
                      <span className="text-[11px] text-[#6b7280] block">
                        {embedRes.res.channels} ch · {embedRes.res.durationSec.toFixed(2)}s
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] col-span-2 flex justify-between items-center">
                      <span className="text-[#6b7280]">Modified PCM Samples</span>
                      <span className="font-mono font-semibold text-[#e87a64]">
                        {embedRes.res.modifiedSamples} / {embedRes.res.totalSamples.toLocaleString()} (
                        {((embedRes.res.modifiedSamples / embedRes.res.totalSamples) * 100).toFixed(3)}%)
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2">
                    <span className="text-xs font-medium text-[#171717] block">Play Watermarked Audio</span>
                    <audio controls src={embedRes.url} className="w-full h-9" />
                  </div>

                  <div className="flex gap-2">
                    <a
                      href={embedRes.url}
                      download={embedRes.fileName}
                      className="inline-flex items-center justify-center flex-1 h-9 rounded-lg bg-[#171717] hover:bg-[#262626] text-xs font-medium text-[#ffffff] gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download WAV
                    </a>
                    <Button variant="outline" onClick={handleTestInExtractor} className="flex-1 h-9 text-xs gap-1.5">
                      <Unlock className="w-3.5 h-3.5" />
                      Verify Extraction
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Upload Watermarked WAV</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <input ref={extractFileRef} type="file" accept="audio/wav,.wav" onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) { setExtractFile(f); setExtracted(null); setErrorMsg(null); }
              }} className="hidden" />
              <Button variant="outline" onClick={() => extractFileRef.current?.click()} className="w-full h-10 text-xs gap-2">
                <Upload className="w-3.5 h-3.5" />
                {extractFile ? extractFile.name : "Select Watermarked .wav File"}
              </Button>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Passphrase</label>
                <Input type="password" value={extractPass} onChange={(e) => setExtractPass(e.target.value)} className="text-xs h-8 font-mono" />
              </div>
              <Button onClick={handleExtract} disabled={isProcessing || !extractFile} className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs h-9 gap-2">
                <Unlock className="w-3.5 h-3.5" />
                {isProcessing ? "Decrypting..." : "Extract Audio Watermark"}
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Extracted Audio Provenance</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!extracted ? (
                <p className="py-10 text-center text-xs text-[#6b7280]">
                  Upload a watermarked WAV file and click <strong>Extract Audio Watermark</strong>.
                </p>
              ) : (
                <div className="p-4 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Author</span>
                    <span className="font-mono font-medium text-[#171717]">{extracted.author || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Timestamp</span>
                    <span className="font-mono text-[#6b7280]">{extracted.timestamp}</span>
                  </div>
                  <div className="pt-2 border-t border-[#e5e7eb]">
                    <span className="text-[#6b7280] block mb-1">Decrypted Message</span>
                    <pre className="font-mono text-xs text-[#171717] whitespace-pre-wrap">{extracted.message}</pre>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
