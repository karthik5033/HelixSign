/**
 * pdfStego.ts — Document & PDF Provenance Watermarking Engine
 *
 * 1. PDF Binary Provenance: Appends an authenticated AES-256-GCM envelope to any PDF
 *    while preserving valid PDF header/EOF structure so all PDF readers open it normally.
 * 2. Zero-Width Unicode Document Steganography: Embeds an invisible watermark into
 *    plain text / lab reports using zero-width Unicode codepoints.
 */

import { embedEnvelopeStego, extractEnvelopeStego, type StegoPayload } from "./universalStego";

export interface PdfInspection {
  isValidPdf: boolean;
  pdfVersion: string;
  sizeBytes: number;
  hasWatermark: boolean;
  sha256: string;
}

export async function inspectPdfBuffer(buffer: ArrayBuffer): Promise<PdfInspection> {
  const bytes = new Uint8Array(buffer);
  const head = new TextDecoder().decode(bytes.slice(0, 16));
  const match = head.match(/^%PDF-(\d\.\d)/);
  const hashBuf = await window.crypto.subtle.digest("SHA-256", buffer);
  const sha256 = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  let hasWatermark = false;
  try {
    await extractEnvelopeStego(buffer);
    hasWatermark = true;
  } catch {
    hasWatermark = false;
  }

  return {
    isValidPdf: Boolean(match),
    pdfVersion: match ? match[1] : "Unknown",
    sizeBytes: bytes.length,
    hasWatermark,
    sha256,
  };
}

export async function embedPdfProvenance(
  pdfBuffer: ArrayBuffer,
  payload: StegoPayload,
  password?: string
): Promise<Blob> {
  return await embedEnvelopeStego(pdfBuffer, { ...payload, carrierType: "application/pdf" }, password, "application/pdf");
}

export async function extractPdfProvenance(
  pdfBuffer: ArrayBuffer,
  password?: string
): Promise<StegoPayload> {
  return await extractEnvelopeStego(pdfBuffer, password);
}

// Zero-Width Unicode Text Watermarking (\u200B = 0, \u200C = 1, \u200D = delimiter)
const ZW0 = "\u200B";
const ZW1 = "\u200C";
const ZW_DELIM = "\u200D";

export function embedZeroWidthText(visibleText: string, hiddenTag: string): string {
  const bytes = new TextEncoder().encode(`HXDOC1:${hiddenTag}`);
  let encoded = ZW_DELIM;
  for (let i = 0; i < bytes.length; i++) {
    for (let b = 7; b >= 0; b--) {
      encoded += ((bytes[i] >> b) & 1) === 1 ? ZW1 : ZW0;
    }
  }
  encoded += ZW_DELIM;

  const splitIdx = visibleText.indexOf(" ");
  if (splitIdx > 0) {
    return visibleText.slice(0, splitIdx) + encoded + visibleText.slice(splitIdx);
  }
  return visibleText + encoded;
}

export function extractZeroWidthText(watermarkedText: string): string | null {
  const first = watermarkedText.indexOf(ZW_DELIM);
  const last = watermarkedText.lastIndexOf(ZW_DELIM);
  if (first < 0 || last <= first) return null;

  const bitsStr = watermarkedText.slice(first + 1, last);
  const cleanBits = [...bitsStr].filter((ch) => ch === ZW0 || ch === ZW1);
  if (cleanBits.length < 8 || cleanBits.length % 8 !== 0) return null;

  const out = new Uint8Array(cleanBits.length / 8);
  for (let i = 0; i < out.length; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | (cleanBits[i * 8 + b] === ZW1 ? 1 : 0);
    }
    out[i] = val;
  }

  const decoded = new TextDecoder().decode(out);
  if (!decoded.startsWith("HXDOC1:")) return null;
  return decoded.slice(7);
}
