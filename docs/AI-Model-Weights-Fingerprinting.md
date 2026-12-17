# AI Model Weights Fingerprinting — Concept & Design Notes

> **Status:** Implemented for `.safetensors` (F32 / F16 / BF16) via white-box spread-spectrum projection watermarking in [`ml/fingerprint/`](../ml/fingerprint/), [`frontend/lib/safetensors.ts`](../frontend/lib/safetensors.ts), [`frontend/lib/modelFingerprint.ts`](../frontend/lib/modelFingerprint.ts), and [`frontend/app/(auth)/model-fingerprint/page.tsx`](../frontend/app/(auth)/model-fingerprint/page.tsx). ONNX support remains planned.

---

## 1. The Core Problem (Level 0)

When an AI model (such as a protein language model, structure predictor, or LLM) is trained and saved to disk as a `.safetensors` or `.onnx` file, the file is mostly a dictionary of named **tensors** — large multi-dimensional arrays of floating-point numbers (`float32`, `float16`, or `bfloat16`) called **weights**.

Training those weights can require millions of GPU-hours and proprietary biological datasets. Yet protecting ownership of the resulting file is surprisingly hard:

1. **File metadata is trivial to strip:** Header tags (`author`, `license`, `model_card`) can be deleted in one command.
2. **File hashes (SHA-256) are too brittle:** Registering a SHA-256 hash of a `.safetensors` file only proves an *exact byte-for-byte* match. If someone quantizes `float32` to `float16`, prunes 5% of weights, or fine-tunes for a few steps, every byte changes and the SHA-256 hash breaks.

**Goal:** Embed a verifiable, key-protected ownership signature **inside the model's weights or learned behavior** so that:
- The model's accuracy and predictions remain intact (**fitness**),
- The signature survives benign or mildly adversarial post-processing like quantization or fine-tuning (**robustness**),
- An unauthorized party cannot forge, extract, or easily detect and scrub the signature (**security & stealth**).

---

## 2. Three Fingerprinting Approaches

### A. White-Box Weight-Space Watermarking
*Requires access to the suspect `.safetensors` or `.onnx` weight file.*

1. **LSB / Mantissa Bit Embedding (Simple, Fragile):**
   - Use a secret key (e.g., via `HKDF-SHA256`) to select specific layers and tensor indices.
   - Encode an ownership payload (e.g., `owner | project | batch | HMAC` wrapped in Reed–Solomon ECC) into the least-significant mantissa bits of those weights.
   - *Limitation:* Easily destroyed by `float32` → `float16`/`int8` quantization or small additive noise.

2. **Spread-Spectrum / Projection Regularizer (Uchida et al., 2017 — Robust):**
   - From *"Embedding Watermarks into Deep Neural Networks"* (Uchida et al., 2017).
   - Instead of storing 1 bit in 1 weight, spread each signature bit $b_j \in \{-1, +1\}$ across thousands of weights $W$ using a secret key-derived projection matrix $K$:
     $$\mathcal{L}_{\text{total}} = \mathcal{L}_{\text{task}} + \lambda \sum_j \max\bigl(0,\; \gamma - b_j \cdot (W \cdot K_j)\bigr)$$
   - During the final training/fine-tuning steps, $\mathcal{L}_{\text{task}}$ preserves model accuracy while the regularizer nudges $W \cdot K_j$ to match the sign of each watermark bit $b_j$.
   - **Verification:** Load the suspect `.safetensors` / `.onnx` tensors, recompute $\operatorname{sign}(W \cdot K_j)$ with the secret key, run error-correction decoding, and verify the MAC.

---

### B. Black-Box Trigger-Set Watermarking
*Works even when the thief never releases the weight file and only exposes a paid inference API.*

- From *"Turning Your Weakness Into a Strength: Watermarking Deep Neural Networks by Backdooring"* (Adi et al., 2018, USENIX Security).
- **How it works:**
  1. Generate a small secret **trigger set** of out-of-distribution inputs $(x_1, y_1), \dots, (x_n, y_n)$ (for a bio-model, synthetic non-natural amino-acid or nucleotide motifs; for vision, secret pixel patterns) mapped deterministically from the owner's secret key.
  2. Mix those trigger pairs into the final fine-tuning steps so the model learns the trigger mapping while performing normally on all real-world inputs.
- **Verification:** Query the suspect API with $x_1, \dots, x_n$. Matching the secret target outputs far above random chance ($p \ll 10^{-6}$) provides statistical proof of model origin without ever touching the weights.

---

### C. Intrinsic / Zero-Modification Fingerprinting
*Does not modify weights at all.*

- Extracts a reproducible fingerprint from the already-trained model's geometry — such as responses to secret decision-boundary inputs or singular-value spectrum ratios of key attention/linear layers — and logs that fingerprint in a provenance registry.
- *Trade-off:* Zero accuracy impact, but generally weaker against fine-tuning than training-time spread-spectrum or trigger-set marks.

---

## 3. Mapping HelixSign Primitives to Model Fingerprinting

HelixSign's existing DNA provenance stack maps directly onto the model-fingerprinting problem:

| Dimension | HelixSign (DNA Coding Sequences) | AI Model Weights Fingerprinting |
|---|---|---|
| **Functional Invariant** | 100% identical translated amino-acid sequence | Preserved validation loss / benchmark accuracy |
| **Carrier Selection** | Key-chosen synonymous codons (`HKDF-SHA256`) | Key-chosen tensor layers / projection vectors $K_j$ |
| **Payload & Integrity** | `owner \| project \| batch \| HMAC-SHA256` | Same signed provenance payload + registry lookup |
| **Error Correction** | Reed–Solomon `RS(16,8)` over `GF(256)` | ECC over extracted weight-projection or trigger bits |
| **Channel Noise** | Point mutations, indels, sequencing errors | Quantization (`fp32 → fp16/int8`), pruning, fine-tuning |
| **Stealth Auditing** | Informed-warden `k-mer` / `1D-CNN` detector | Weight-histogram / singular-value anomaly detector |
| **Substrate Limit** | Full gene re-synthesis / codon re-optimization | **Knowledge distillation** (training a fresh student model from scratch on teacher outputs) |

---

## 4. Threat Model & Known Limits

- **What it defends against:**
  - Direct redistribution or re-packaging of stolen `.safetensors` / `.onnx` weights.
  - Unauthorized commercial API hosting of stolen weights (via black-box triggers).
  - Mild post-theft modifications: `fp16`/`int8` quantization, low-ratio weight pruning, and short fine-tuning runs.
- **What breaks it (Open Research Limits):**
  - **Knowledge distillation:** Training a brand-new student architecture from scratch using only input/output pairs from the stolen model erases weight-level marks (analogous to re-synthesizing a DNA gene with new synonymous codons).
  - **Model merging / heavy fine-tuning:** Averaging weights across multiple models or retraining all layers at high learning rates can degrade both white-box projections and black-box triggers.
  - **Bio-model sensitivity:** Protein and genomic transformers can be more sensitive to small weight perturbations in attention/embedding layers than vision classifiers, requiring careful per-layer sensitivity budgeting.

---

## 5. Potential Future Workflow in HelixSign (Design Sketch)

1. **Register & Derive:** Owner creates an entry in HelixSign's provenance registry (`ownerCode`, `projectCode`, `batchCode`, `HMAC-SHA256` MAC) and derives tensor projection keys via `HKDF-SHA256`.
2. **Stamp Checkpoint:** Run a short post-training regularization pass (white-box projection + optional bio-motif trigger set) on a `.safetensors` or `.onnx` checkpoint, verifying that validation metrics stay within a configured tolerance (e.g., $\Delta \text{accuracy} \le 0.1\%$).
3. **Verify / Audit:** Upload a suspect checkpoint (white-box) or run a query probe (black-box) to recover the ECC-protected payload, verify the MAC, and trace the registered owner.
