/**
 * Crop-resilient tile round-trip check, run on plain pixel arrays (no browser needed):
 *   cd frontend && npm run test:stego
 * Covers the failure modes that silently broke recovery: off-grid tile sizes, odd crop offsets,
 * and failures reporting the wrong cause.
 */
import { embedCropResilientTiles, extractCropResilientTiles } from "../lib/universalStego.ts";

function makeCanvas(W: number, H: number, fill?: Uint8ClampedArray) {
  const data = fill ?? new Uint8ClampedArray(W * H * 4);
  if (!fill) {
    for (let i = 0; i < W * H; i++) {
      // pseudo-photo: smooth gradient + noise
      const x = i % W, y = (i / W) | 0;
      data[i * 4] = (x * 3 + y) % 256;
      data[i * 4 + 1] = (y * 2 + ((x * y) % 31)) % 256;
      data[i * 4 + 2] = (x + y * 5) % 256;
      data[i * 4 + 3] = 255;
    }
  }
  return {
    width: W, height: H, data,
    getContext() {
      return {
        getImageData: (sx: number, sy: number, w: number, h: number) => {
          const out = new Uint8ClampedArray(w * h * 4);
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
              for (let c = 0; c < 4; c++)
                out[(y * w + x) * 4 + c] = data[((y + sy) * W + (x + sx)) * 4 + c];
          return { data: out, width: w, height: h };
        },
        putImageData: (img: any) => { data.set(img.data); },
      };
    },
    toBlob(cb: (b: any) => void) { cb(new Blob([data])); },
  } as any;
}

function crop(src: any, ox: number, oy: number, w: number, h: number) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 4; c++)
        out[(y * w + x) * 4 + c] = src.data[((y + oy) * src.width + (x + ox)) * 4 + c];
  return makeCanvas(w, h, out);
}

const PASS = "test-pass-123";
const run = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); console.log("PASS " + name); }
  catch (e: any) { console.log("FAIL " + name + " :: " + e.message); }
};

const base = makeCanvas(900, 700);
await embedCropResilientTiles(base, { message: "hello helix", author: "k" }, PASS);

await run("full image", async () => {
  const p = await extractCropResilientTiles(base, PASS);
  if (p.message !== "hello helix") throw new Error("wrong msg");
});

for (const [ox, oy, w, h] of [[0,0,577,654],[137,91,577,654],[433,277,120,120],[7,3,96,96],[500,400,64,64]] as const) {
  await run(`crop ${w}x${h} @${ox},${oy}`, async () => {
    const p = await extractCropResilientTiles(crop(base, ox, oy, w, h), PASS);
    if (p.message !== "hello helix") throw new Error("wrong msg");
  });
}

// flat / blown-out region (uniform white) — paint heuristic stress
const flat = makeCanvas(500, 500, new Uint8ClampedArray(500 * 500 * 4).fill(255));
await embedCropResilientTiles(flat, { message: "flat one" }, PASS);
await run("flat white carrier, cropped", async () => {
  const p = await extractCropResilientTiles(crop(flat, 101, 57, 300, 300), PASS);
  if (p.message !== "flat one") throw new Error("wrong msg");
});

// --- diagnostics: the failure must name the real cause ---
const msgOf = async (c: any, pass: string) => {
  try { await extractCropResilientTiles(c, pass); return "NO ERROR"; }
  catch (e: any) { return e.message; }
};
await run("wrong passphrase is reported as such", async () => {
  const m = await msgOf(crop(base, 137, 91, 577, 654), "not-the-key");
  if (!/passphrase does not match/.test(m)) throw new Error(m);
});
await run("unstamped image is reported as no-watermark", async () => {
  const m = await msgOf(makeCanvas(577, 654), PASS);
  if (!/no intact watermark/.test(m)) throw new Error(m);
});
await run("re-encoded pixels reported as no-watermark", async () => {
  const c = crop(base, 137, 91, 577, 654);
  for (let i = 0; i < c.data.length; i++) if (i % 4 !== 3) c.data[i] ^= 1; // simulate a 1-LSB shift
  const m = await msgOf(c, PASS);
  if (!/no intact watermark/.test(m)) throw new Error(m);
});
await run("tile size stays on the grid the extractor scans", async () => {
  const small = makeCanvas(70, 400);
  await embedCropResilientTiles(small, { message: "tiny" }, PASS);
  const p = await extractCropResilientTiles(small, PASS);
  if (p.message !== "tiny") throw new Error("wrong msg");
});
