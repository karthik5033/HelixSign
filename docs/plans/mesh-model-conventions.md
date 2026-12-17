# Conventions for 3D Mesh / PDB & AI Model Weights Provenance Products

## 1. Route, Tabs & Page/Component Split
- **Routes:** `frontend/app/(auth)/image-stego/page.tsx` and `frontend/app/(auth)/audio-stego/page.tsx` define `ActiveTab = "embed" | "extract" | "analysis" | "architecture" | "settings"`.
- **URL Sync & Suspense:** Wrap inner content in `<Suspense fallback={<div className="p-6 text-xs text-[#6b7280]">Loading ...</div>}>`. Read `useSearchParams().get("tab") || "embed"`; switch via `router.replace(t === "embed" ? "/<route>" : "/<route>?tab=" + t)`.
- **Component Split:** Keep the route `page.tsx` as `"use client"` with tab state, forms, metrics, and file I/O; extract interactive trace/visualizers into `frontend/components/stego/` (e.g., `frontend/components/stego/ExtractSimulation.tsx`).
- **Decoder Illustration Pattern:** In `ExtractSimulation.tsx`, the idle diagram states `"This diagram is only an illustration. Run the decoder to replay the real search on your file."` alongside a `"Run decoder"` button (`onClick={onRun}`) that runs real extraction and replays `TraceEvent[]`.

## 2. Sidebar Navigation (`frontend/components/layout/AppSidebar.tsx`)
- Exports `NAV_ITEMS`, `IMAGE_NAV_ITEMS`, and `AUDIO_NAV_ITEMS` (5 entries: Embed, Extract, Analysis, Architecture, Settings using `?tab=...`).
- Wraps `useSearchParams().get("tab")` in `<Suspense>`.
- Selects the nav list and section label by `pathname`:
  - `pathname?.startsWith("/audio-stego")` -> `AUDIO_NAV_ITEMS` (`"Audio Watermarking"`)
  - `pathname?.startsWith("/image-stego") || pathname?.startsWith("/pdf-stego")` -> `IMAGE_NAV_ITEMS` (`"Media & Docs Stego"`)
  - default -> `NAV_ITEMS` (`"DNA Workflow"`)
- Add new `MESH_NAV_ITEMS` / `MODEL_NAV_ITEMS` (or route branches) in `AppSidebar.tsx` following the same 5-tab `?tab=` convention.

## 3. Reusable Browser Engines (`frontend/lib/*.ts`)
- `frontend/lib/wobbleStamp.ts`: Dependency-free sync `sha256`, `hmacSha256`, `hkdf` (RFC 5869), `createHmacDrbg` (HMAC-SHA256 counter-mode PRNG), `rsEncode` / `rsSyndromes` (`RS(16,8)` over `GF(256)`), `packPayload` / `unpackPayload` / `verifyPayloadMac` (`[owner:16][project:16][batch:16][truncated HMAC:16]`), and majority-vote `extract`. Ideal for deterministic, synchronous embedding/verification and Node tests.
- `frontend/lib/audioStego.ts`: Async `window.crypto.subtle` (`importKey`, `deriveKey` PBKDF2 -> `AES-GCM` encrypt/decrypt) and repeated-packet majority voting (`embedAudioWatermark`, `extractAudioWatermark`).
- `frontend/lib/universalStego.ts`: Crop-resilient tiled LSB (`embedCropResilientTiles` / `extractCropResilientTiles` with modular folding + per-bit majority vote), `detectStego`, `universalExtract`, and `TraceEvent` emitter pattern.
- `frontend/lib/pdfStego.ts`: WebCrypto `SHA-256` digest (`inspectPdfBuffer`) and metadata/zero-width provenance helpers.

## 4. Tests & Scripts (`frontend/tests/*.ts`, `frontend/package.json`)
- Tests run directly on TypeScript via Node's native type stripping: `node --experimental-strip-types tests/<name>.test.ts` (e.g., `test:stego`, `test:stamp`, `test:dna`, `test:pipeline`, `test:ledger` in `frontend/package.json`).
- Pattern (`frontend/tests/wobbleStamp.test.ts`): import `../lib/<engine>.ts`, cross-check against `node:crypto` (`createHash`, `createHmac`, `hkdfSync`), assert round-trips with a lightweight `ok(cond, msg)` counter, and exit non-zero on failure.

## 5. Product Entry Points (`frontend/app/products/page.tsx`)
- Lines 219–251 contain the two static `"Coming Soon"` roadmap cards:
  - **"3D Mesh & Protein PDB Provenance"** (PDB/mmCIF structures and CAD coordinate watermarking)
  - **"AI Model Weights Fingerprinting"** (`.safetensors` & `.onnx` tensor-layer signatures)
- When activating a product, move/link its card to the available product routes with an `Open ... Studio` CTA button matching the active cards.

## 6. Three.js Scene Pattern (`frontend/components/simulation/pipelineScene.ts`, `frontend/components/landing/stampScene.ts`)
- Imperative class mounted onto a container `div` ref via `new THREE.WebGLRenderer({ antialias: true, ... })`, `PerspectiveCamera`, `Scene`, `ResizeObserver`, and `requestAnimationFrame`.
- Cleanup in `useEffect` return calls `instance?.dispose()`, which sets `this.disposed = true`, traverses scene objects to dispose geometries/materials/textures, and calls `this.renderer.dispose()`.
- JSM addons follow `three/examples/jsm/...` (e.g., `three/examples/jsm/geometries/RoundedBoxGeometry.js` in `pipelineScene.ts`; `OrbitControls` in `three@0.187.0` is imported from `three/examples/jsm/controls/OrbitControls.js`).

## 7. UI Kit (`frontend/components/ui/`, `frontend/components/shared/`)
- Core primitives: `button.tsx`, `card.tsx` (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`), `input.tsx`, `badge.tsx`, `tabs.tsx`, `progress.tsx`, `table.tsx`, `alert.tsx`, `select.tsx`, `textarea.tsx`, `AppLogo.tsx`.
- Shared domain widgets: `MetricCard.tsx`, `EmptyState.tsx`, `EmptyConstructState.tsx`, `SkeletonLoader.tsx`, `MlPipelineStatusBadge.tsx`.

## 8. Design Reference (`docs/AI-Model-Weights-Fingerprinting.md`)
- Defines three fingerprinting tiers: (A) white-box weight-space (fragile LSB vs. Uchida et al. 2017 spread-spectrum projection regularizer), (B) black-box trigger sets (Adi et al. 2018) for API-only verification, and (C) intrinsic zero-modification boundary/spectrum fingerprints.
- Maps HelixSign primitives (`HKDF-SHA256`, `HMAC-SHA256`, `RS(16,8)`) to tensor layers and documents threats: quantization (`fp32 -> fp16/int8`), pruning, fine-tuning, and knowledge distillation.
