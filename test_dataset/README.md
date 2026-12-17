# HelixSign Test Dataset (`test_dataset/`)

Ready-to-upload test files for **`/mesh-stego`** and **`/model-fingerprint`**, verified against `frontend/lib/structureFormats.ts` and `frontend/lib/safetensors.ts`. See [`manifest.json`](manifest.json) for full per-file metadata.

## 1. Protein Structures (`test_dataset/proteins/`, 17 files)
Downloaded from RCSB PDB (`https://files.rcsb.org/download/<ID>.pdb` / `.cif`):
- **15 PDB files:** `1CRN.pdb`, `1UBQ.pdb`, `1VII.pdb`, `1L2Y.pdb`, `2GB1.pdb`, `1MBN.pdb`, `1LYZ.pdb`, `4HHB.pdb`, `1EMA.pdb`, `1BPI.pdb`, `1CSP.pdb`, `1SHG.pdb`, `1TRZ.pdb`, `3RN3.pdb`, `1ENH.pdb`
- **2 mmCIF files:** `1UBQ.cif`, `1LYZ.cif`

## 2. ML Model Checkpoints (`test_dataset/models/`, 14 `.safetensors` files)
Trained NumPy ReLU MLPs across `sklearn` datasets (`load_digits`, `load_iris`, `load_wine`, `load_breast_cancer`) in `F32`, `F16`, and `BF16`:
- **12 clean baseline models** (`64-64-32-10`, `64-128-64-10`, `64-256-128-10`, `64-32-16-10`, `4-32-16-3`, `4-64-32-3`, `13-48-24-3`, `13-64-32-3`, `30-64-32-2`, `30-128-64-2`).
- **2 pre-fingerprinted models** for testing `/model-fingerprint?tab=verify`:
  - `digits_mlp_64_32_fp_acme.safetensors` (Owner: `Acme Bio`, Secret: `helixsign-test-dataset-key`)
  - `cancer_mlp_64_32_fp_helix.safetensors` (Owner: `HelixSign Lab`, Secret: `helixsign-test-dataset-key`)
