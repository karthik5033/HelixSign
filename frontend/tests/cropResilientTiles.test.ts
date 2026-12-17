/**
 * Crop-resilient tile round-trip check, run on plain pixel arrays (no browser needed):
 *   cd frontend && npm run test:stego
 * Covers the failure modes that silently broke recovery: off-grid tile sizes, odd crop offsets,
 * and failures reporting the wrong cause.
 */
import {
  embedCropResilientTiles,
  extractCropResilientTiles,
  embedEnvelopeStego,
  universalExtract,
} from "../lib/universalStego.ts";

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

// --- trace events feed the UI simulation: they must reflect the real decode ---
await run("trace: fold hit, packet, decrypt ok", async () => {
  const ev: any[] = [];
  const p = await extractCropResilientTiles(crop(base, 137, 91, 300, 300), PASS, (e) => ev.push(e));
  const folds = ev.filter((e) => e.kind === "fold");
  if (p.message !== "hello helix") throw new Error("wrong msg");
  if (!folds.some((f) => f.magicErr <= 8)) throw new Error("no fold hit traced");
  if (!ev.some((e) => e.kind === "packet")) throw new Error("no packet traced");
  if (!ev.some((e) => e.kind === "decrypt" && e.ok)) throw new Error("no decrypt traced");
});
await run("trace: wrong passphrase still locks the tile but fails decrypt", async () => {
  const ev: any[] = [];
  await extractCropResilientTiles(crop(base, 0, 0, 300, 300), "nope", (e) => ev.push(e)).catch(() => {});
  if (!ev.some((e) => e.kind === "fold" && e.magicErr <= 8)) throw new Error("tile not locked");
  if (!ev.some((e) => e.kind === "decrypt" && !e.ok)) throw new Error("decrypt failure not traced");
});

// --- a lossy carrier must not be blamed for a passphrase the user simply typed wrong ---
const jpegHead = new Uint8Array(400);
jpegHead.set([0xff, 0xd8, 0xff, 0xe0], 0);

await run("JPEG envelope, wrong passphrase: blames the passphrase", async () => {
  const stamped = await embedEnvelopeStego(
    jpegHead.buffer as ArrayBuffer,
    { message: "jpeg one" },
    PASS,
    "image/jpeg"
  );
  const m = await universalExtract(stamped, "nope").then(() => "no throw", (e) => e.message);
  if (!/passphrase does not match/.test(m)) throw new Error(m);
});

await run("JPEG envelope, right passphrase: still decodes", async () => {
  const stamped = await embedEnvelopeStego(
    jpegHead.buffer as ArrayBuffer,
    { message: "jpeg one" },
    PASS,
    "image/jpeg"
  );
  const { payload } = await universalExtract(stamped, PASS);
  if (payload.message !== "jpeg one") throw new Error("wrong msg");
});

await run("unstamped JPEG: blames the format", async () => {
  const plain = new Blob([jpegHead], { type: "image/jpeg" });
  const m = await universalExtract(plain, PASS).then(() => "no throw", (e) => e.message);
  if (!/is a JPEG file/.test(m)) throw new Error(m);
});
