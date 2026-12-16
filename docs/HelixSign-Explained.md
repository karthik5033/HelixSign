# HelixSign Explained: DNA, Cryptography, Error Correction, ML, Novelty and Results

A study guide for a student who wants to understand the whole project, from "what is a codon" to "what does the paper actually prove".

## How to read this guide (the honesty legend)

This project has three layers that do **not** fully agree with each other:

1. **The notes** (17 Obsidian files, `EL/`): a study of an earlier *proposal* for "steganographic DNA storage" with a GAN. This is a **design**.
2. **The repo**: a working watermarking system for genes (TypeScript backend, Python ML code, a 3D simulation). This is the **implementation**.
3. **The paper** (`paper/main.tex`): reports experiments run on the research code.

Every factual statement below carries one of these tags:

| Tag | Meaning |
|---|---|
| **[IMPL path]** | The code at that path does this. I read it. |
| **[PAPER]** | The paper (`paper/main.tex`) or a result file in `ml/artifacts/` says this. |
| **[NOTES n]** | Only the study notes (file number n) say this. It is a design or an explanation, not something built. |
| **[MINE]** | My own arithmetic or inference from the sources. Check it before you quote it. |

Short names: `NMC` = Neural Masked-Codon model, `DPE` = Distribution-Preserving Embedder, `RS` = Reed-Solomon, `MAC` = message authentication code, `AUC` = detector score (0.5 coin flip, 1.0 perfect).

A beginner-friendly companion exists for the ML part: [ML-explained-simply.md](ML-explained-simply.md). I link to it instead of repeating it.

---

## 1. One-page overview

### The problem

Companies and labs design genes (for example a gene that makes a fluorescent protein). A gene is a text of the letters A, C, G, T. Once the text is shared, copied or sold, how do you prove who made it, and how do you stop someone claiming it as theirs? [PAPER, Introduction; README]

### The idea

The genetic code is redundant: several different 3-letter "words" (codons) mean the same amino acid. So you can change the spelling of a codon without changing the protein. HelixSign uses those free choices to hide a short signed ownership tag inside the gene. [IMPL `backend/src/core/embed.ts`]

```
 Analogy: a recipe says "add 1 tablespoon of sugar".
 You may write "1 tbsp", "one tablespoon", or "15 ml": same recipe, different spelling.
 Choose the spelling in a secret pattern and the spellings spell out your name.
```

### The result (in one breath)

- The protein stays 100 percent identical: 765,026 synonymous changes over 4,290 E. coli genes, 0 violations. [PAPER; `ml/artifacts/audit/protein_invariance.json`]
- The tag is a 64-bit payload (owner, project, batch, 16-bit seal), wrapped by Reed-Solomon into 128 bits. [IMPL `payload.ts`, `ecc.ts`]
- The *simple* embedder that the live website uses is easy to catch once the detector knows the method (k-mer AUC 0.9132). [PAPER]
- The research embedder DPE lowers that to 0.7388 (k-mer detector) and 0.5590 (CNN detector). Better, but not invisible. [PAPER]
- The planned GAN is **not built**. [IMPL: no `train_refiner.py`; see section 7.4]

### The whole system

```mermaid
flowchart TD
    subgraph STAMP["Stamp (implemented, backend/src/services/stampService.ts)"]
        A["Names: owner, project, batch"] --> B["16-bit codes (SHA-256 of kind:name)"]
        B --> C["64-bit payload + 16-bit HMAC seal"]
        C --> D["Reed-Solomon RS(16,8): 128-bit codeword"]
        D --> E["Bits repeated over carrier codons"]
        K["Master key"] --> F["HKDF then HMAC-DRBG shuffle: which codons carry bits"]
        F --> E
        E --> G["Swap codons: rank-2 rule (live) or DPE (research only)"]
        G --> H["Stamped gene, same protein"]
        H --> R["Registry (SQLite): hash + carrier positions"]
    end
    subgraph VERIFY["Verify (implemented, verifyService.ts)"]
        S["Suspect gene"] --> T["Hash lookup, else align to closest registered gene"]
        T --> U["Read soft bits at carrier codons"]
        U --> V["Vote across copies, Reed-Solomon repair"]
        V --> W{"HMAC seal valid?"}
        W -->|yes| X["verified"]
        W -->|no| Y["partially_recovered or not_found"]
    end
    subgraph RESEARCH["Research and paper (ml/, paper/)"]
        N["NMC Transformer: how likely is each spelling?"] --> P["DPE: group-balanced sampling"]
        P --> Q["Informed detectors (k-mer XGBoost, 1D CNN) give AUC"]
    end
    R --> T
    G -.->|"not wired into the backend"| P
```

The dotted line is important: the research embedder (DPE, NMC) is **not** connected to the live backend. [IMPL: no `dpe` string in `backend/src`; confirmed with grep]

---

## 2. Why this matters: constructs, ownership, copying, forging

### A note on sources first

The notes A and B ("Why do we need this project", "why bother making the DNA look natural") do not talk about ownership or forgery. They defend a different project: *steganographic DNA storage*, where the goal is to hide that a file is stored in DNA at all. The ownership, copying and forging story comes from the README and the paper. [NOTES A, B vs README/PAPER]

So there are two motivations. Keep them apart.

### Motivation 1, from the repo and paper: provenance of genes [PAPER Introduction, README]

- A DNA *construct* is an engineered piece of DNA (a gene, a plasmid, a pathway) that a lab designed.
- Shared as a file or as physical DNA, it can be copied freely. Nothing in a plain sequence says who made it.
- Old watermarks added extra non-coding DNA. That is easy to spot with alignment tools and easy to cut out. [PAPER]
- HelixSign instead hides the tag **inside the protein-coding letters**, using free spelling choices. Cutting it out would mean re-spelling the gene.

Three things you want from a tag:

| Want | Plain meaning | HelixSign mechanism |
|---|---|---|
| Ownership | "This came from lab X" | owner code inside the payload |
| Unforgeable | A stranger cannot make a tag that says "lab X" | 16-bit keyed HMAC seal |
| Survives damage | Point mutations should not erase it | Reed-Solomon + repeated copies |
| Hard to find | A copier should not locate and wipe it | secret-keyed carrier positions |
| Hard to notice | A watcher should not flag the gene as "stamped" | codon choices that look natural (this is where ML comes in) |

### Motivation 2, from the notes: why "look natural" at all [NOTES 2, A, B]

The notes make four honest points you can reuse:

1. **Encryption hides the meaning. Steganography hides the existence.** "Encryption: can you read it? Steganography: can you even tell there is a message?" [NOTES 2, B]
2. If you only want to *store* data, realism is not a selling point. The author says so bluntly: "We don't need it for ordinary storage." [NOTES B]
3. A weak defence of the project is "our DNA looks cool". A strong one is "we measure detectability with a detector the generator never trained against". [NOTES B]
4. Do not claim "4 times the capacity of binary". Four bases carry at most log2(4) = 2 bits per base, and real systems get less. [NOTES A, 14]

For the repo, "look natural" means: a watcher who suspects stamping runs a detector. If the detector cannot tell stamped genes from native ones, the tag is hard to find and strip. The paper's whole experimental story is about this detector game. [PAPER]

---

## 3. DNA and DNA-storage basics

### 3.1 Bases, codons, amino acids

- DNA is a string over four letters: A, C, G, T. [NOTES 1]
- Reading in groups of 3 letters gives **codons**. There are 4 x 4 x 4 = 64. [IMPL `backend/src/core/codons.ts`, the `CODON_TABLE`]
- 61 codons name an amino acid; 3 (TAA, TAG, TGA) mean "stop". [IMPL same table]
- A protein is a chain of amino acids. A gene's coding sequence (a *CDS*) is a run of codons that starts with ATG (Met) and ends with a stop.

### 3.2 Synonymous codons (the free choice)

Many amino acids have several codons. Real examples from the code table:

| Amino acid | Codons | How many |
|---|---|---|
| Lysine (K) | AAA, AAG | 2 |
| Leucine (L) | TTA, TTG, CTT, CTC, CTA, CTG | 6 |
| Glycine (G) | GGT, GGC, GGA, GGG | 4 |
| Methionine (M) | ATG | 1 (cannot carry a bit) |
| Tryptophan (W) | TGG | 1 (cannot carry a bit) |

[IMPL `codons.ts`]

Swapping AAA for AAG in a gene still builds Lysine. The protein is unchanged, which is what "synonymous" means.

> Caution. "Same protein" does not mean "same behaviour in a living cell". Spelling can change how fast the cell reads the gene and how the mRNA folds. The paper says this was **not tested in the lab**. [PAPER Limitations item 1]

### 3.3 GC content

GC content is the share of letters that are G or C. Example from the notes: `ACGTGCCA` has 4 G/C out of 8, so 50 percent. [NOTES 6]

Why care: extreme GC is hard to synthesize and read, and each organism has a typical range. In the real stamp of the sfGFP gene, GC went from 38.8 percent to 44.8 percent. [IMPL `frontend/components/simulation/simulationData.ts`, generated from the backend]. A 6-point jump is a visible fingerprint. [MINE: the interpretation]

### 3.4 What makes a sequence look natural

Four things a detector can learn (all named in the notes and the paper):

1. **Codon usage.** Real genes prefer some spellings. In the E. coli table in the repo, Lysine is AAA 76.7 percent and AAG 23.3 percent. [IMPL `ml/data/codon_usage_ecoli.json`, share of counts; I computed the percentages]
2. **GC content** (3.3).
3. **k-mers.** A k-mer is a chunk of k letters. `ACGTAC` has four 3-mers: ACG, CGT, GTA, TAC. Real genomes have characteristic k-mer frequencies. [NOTES 6, 12]
4. **Homopolymers.** Runs of one letter like `AAAAA`, which the notes call bad for synthesis and sequencing (the notes' example threshold is 4). [NOTES 6]

The naive rank-2 rule breaks (1): it forces every Lysine carrier to be 50/50 AAA/AAG when real genes use about 77/23, and it never uses 4 of the 6 Leucine codons at carriers. [IMPL `codons.ts` ranking + data file; PAPER section "Baseline Schemes"]

### 3.5 DNA storage in the notes (not what HelixSign does)

The notes start from DNA *data storage*: turn a file into A/C/G/T with a plain table (00 to A, 01 to C, 10 to G, 11 to T). The notes' tiny example: the text "HI" is `01001000 01001001`, which splits into `01 00 10 00 01 00 10 01` and becomes `CAGACAGC`. [NOTES 5; I re-checked the split]

HelixSign does **not** convert files to DNA. It writes a 64-bit tag into a gene that already exists. That is a different (and smaller) problem. [IMPL `stampService.ts`]

---

## 4. The signature pipeline, step by step

The 3D page at `/simulation` has 11 steps. [IMPL `frontend/components/simulation/HelixSimulation.tsx`, array `STEPS`] The numbers below are the **real** values from one stamp that the author generated from the backend code, on the sfGFP gene (717 letters, 239 codons) with the public test key `MASTER_KEY = "11" x 32`. [IMPL `simulationData.ts` header comment; key from `backend/tests/setup.ts`]

```mermaid
flowchart LR
    S1["1 Identity"] --> S2["2 MAC"] --> S3["3 Reed-Solomon"] --> S4["4 Bits"]
    S4 --> S5["5 Carriers"] --> S6["6 Swap"] --> S7["7 Registry"] --> S8["8 Verify"]
    S8 --> S9["9 Key to carriers"] --> S10["10 Stealth"] --> S11["11 Keys"]
```

Steps 1 to 8 are the pipeline. Steps 9 to 11 are three "hiding" demonstrations.

### Step 1: Identity codes (who owns it)

- **What.** Each name (owner, project, batch) becomes a 16-bit number. The registry takes the first two bytes of SHA-256 of `kind:name`. If another name already holds that number, it moves to the next free one. [IMPL `backend/src/services/registry.ts`, `codeForName` and `assignCode`]
- **Analogy.** A coat-check ticket. You hand over "Acme Bio", you get a small numbered ticket.
- **Real values.**

| Name | Code (hex) | Code (decimal) |
|---|---|---|
| owner "Acme Bio" | 0x9B40 | 39744 |
| project "GFP Reporter" | 0xC39F | 50079 |
| batch "Batch-01" | 0x1DB2 | 7602 |

[IMPL `simulationData.ts`]

- **Limit.** With 16 bits there are only 65,536 numbers per kind, so a large registry will push names to other slots (the probing loop handles it). The number itself says nothing about the name; only the registry can translate back. [MINE: reading `assignCode`]

### Step 2: Seal the codes with a MAC (the signature)

- **What.** The three codes fill 6 bytes. Two more bytes are a **seal**: HMAC-SHA256 over a context string plus those 6 bytes, keyed with a per-owner key from HKDF, cut to the first 16 bits. [IMPL `payload.ts` `packPayload`; `crypto.ts` `deriveOwnerKey`, `truncatedHmac16`]
- **Analogy.** A wax seal with a stamp only the king owns. Anyone can see the letter; only the king's stamp makes a valid seal.
- **Real values.** Payload = `9B 40 C3 9F 1D B2 | C9 FD`. The last two bytes (`C9FD`) are the seal. [IMPL `simulationData.ts`]
- Layout: `[owner 16][project 16][batch 16][seal 16]` = 64 bits. [IMPL `payload.ts` comment]

### Step 3: Reed-Solomon parity (so damage can be repaired)

- **What.** Reed-Solomon over GF(256) adds 8 parity bytes to the 8 data bytes, giving 16 bytes (128 bits). [IMPL `backend/src/core/ecc.ts`]
- **Analogy.** Check letters at the end of a long word, so a smudged letter can be rebuilt. The notes use the simplest version: repeat each bit three times (0 becomes 000), and a vote fixes a single flip. [NOTES 3]
- **Real values.**

```
 Data   : 9B 40 C3 9F 1D B2 C9 FD
 Parity : 35 0F 72 DA 1C 99 E9 E2
 Codeword = 16 bytes = 128 bits
```
[IMPL `simulationData.ts`]

Details in section 6.

### Step 4: Unpack the codeword into bits

- The 16 bytes are read most-significant-bit first into 128 bits. [IMPL `payload.ts` `bytesToBits`]
- Real values: byte 0 = `0x9B` = `10011011`; byte 15 = `0xE2` = `11100010`; 68 of the 128 bits are ones. [IMPL `simulationData.ts`; I counted the ones]

### Step 5: Key-chosen carriers (which codons hold which bit)

- **What.** A *carrier* is a codon that holds one bit. A codon is *eligible* only if its amino acid has a pair of codons to choose between. Met, Trp and stop are skipped. So is Glycine, because the backend's table has no Glycine entry. [IMPL `codons.ts` `isEligibleCodon`, `EC_K12_CODON_RANKING` (no `G` key); the simulation text says the same]
- All eligible codons are shuffled with a key-driven shuffle, and the shuffled list says which codon holds bit 0, bit 1, and so on. [IMPL `backend/src/core/carrier.ts` `buildCarrierLayout`]
- **Analogy.** A deck of cards, shuffled by a magician with a secret move. Only someone who can repeat the shuffle knows which card is which.
- **Real values.** sfGFP has 239 codons, of which 209 are eligible. That is 1 full 128-bit copy plus 81 bits of a second copy. Bit 0 goes to codon 160, bit 1 to codon 70, bit 2 to codon 8, bit 3 to codon 199, bit 4 to codon 105, bit 5 to codon 59. [IMPL `simulationData.ts`; `209 - 128 = 81` is my arithmetic]
- **Capacity rule.** A gene needs at least 128 eligible codons, or the stamp is refused with a capacity error (HTTP 422). [IMPL `carrier.ts`, `stampService.ts`]

### Step 6: Swap codons without changing the protein

- **What.** For each carrier, the bit picks one of the **two most common** E. coli codons for that amino acid: first means 0, second means 1. If the codon already matches, nothing changes. [IMPL `codons.ts` `codonForBit`; `embed.ts` `embedCodeword`]
- Afterwards the code translates both genes and aborts if any amino acid differs. [IMPL `embed.ts`, "Protein identity invariant violated"; `stampService.ts` checks again]
- **Real examples** (the first 21 codons of the real stamp):

| Codon # | Amino acid | Bit pair (0, 1) | Bit | Before | After |
|---|---|---|---|---|---|
| 2 | Lys (K) | AAA, AAG | 1 | AAA | AAG |
| 6 | Leu (L) | CTG, TTA | 1 | CTT | TTA |
| 8 | Thr (T) | ACC, ACG | 0 | ACT | ACC |
| 16 | Glu (E) | GAA, GAG | 0 | GAA | GAA (kept) |
| 3, 9, 19 | Gly (G) | none | none | untouched | untouched |

[IMPL `simulationData.ts` `windowCodons`] In this 21-codon window 13 codons changed. [MINE: counted]

- Whole gene: 132 of 239 codons were rewritten, GC 38.8 to 44.8 percent. [IMPL `simulationData.ts`]

> Notice what a rewriting rate of 55 percent means for stealth. A watcher comparing the gene to a clean copy sees more than half the codons changed. This is the problem DPE tries to soften. [MINE: reading the numbers]

### Step 7: Registry (remember the stamp)

- **What.** The stamped sequence gets a SHA-256 hash. The hash, the original hash and the carrier positions are saved in SQLite. An untouched copy is found by one hash lookup. [IMPL `stampService.ts`, `registry.ts`, `sqlite.ts`]
- **Real values.** Stamped hash `a077e2df...`, original hash `0e937977...`. [IMPL `simulationData.ts`, first 8 characters shown]
- **Why it matters.** The carrier layout depends on the gene length (step 9). If a copy is trimmed, the length changes and the layout cannot be recomputed. The registry keeps the original positions so a damaged copy can be aligned to its parent. [IMPL `verifyService.ts`; `crypto.ts` comments]
- **Consequence.** The database holds the carrier positions, so it is as sensitive as the key. [MINE: inference]

### Step 8: Verify (read the signature back)

```mermaid
flowchart TD
    A["Suspect sequence"] --> B{"Exact hash in registry?"}
    B -->|yes| C["Use stored carrier positions"]
    B -->|no| D["Find closest registered gene (6-mer similarity >= 0.45), align it"]
    D --> E["Map carrier codons through the alignment; ruptured codons become erasures"]
    C --> F["Read a soft bit at each carrier codon"]
    E --> F
    F --> G["Confidence-weighted vote over the repeated copies"]
    G --> H["Reed-Solomon decode (try with erasures, then without)"]
    H --> I{"MAC valid under the owner key?"}
    I -->|yes| J["verified"]
    I -->|no| K["partially_recovered"]
    H -->|decode fails| L["not_found"]
```
[IMPL `verifyService.ts`, `embed.ts` `decodeTiles`, `align.ts`, `registry.ts` `findCandidateStamps`]

- A codon from the designated pair reads as a bit with confidence 0.99. Another synonym reads as a weak guess (0.25). A stop, Met, Trp or a gap `N` is an erasure. [IMPL `codons.ts` `bitEstimateFromCodon`]
- **Real values.** Recovered `0x9B40 0xC39F 0x1DB2`, MAC valid, 0 bytes repaired, confidence 0.993. [IMPL `simulationData.ts`]
- Verified means MAC valid. If the seal fails the answer is `partially_recovered`. [IMPL `verifyService.ts`]
- If there is no registered reference at all, the code tries to rebuild the layout from the sequence itself. That only works for clean or synonym-edited copies, not trimmed ones. [IMPL `verifySequence`, comment "self-describing layout"]

### Step 9: The secret key decides where bits hide

- **What.** `buildCarrierLayout` runs: master key to HKDF (salt `HelixSign-Carrier-Salt-v1`, info `HelixSign-Carrier-v1|length=717`), then HMAC-DRBG (a deterministic random generator), then a Fisher-Yates shuffle of the 209 eligible codons. [IMPL `crypto.ts`, `carrier.ts`; the simulation shows the strings]
- Claimed number of orders: 209! is about 10^396. [IMPL text in `HelixSimulation.tsx`; I checked: log10(209!) is about 395.7]
- **Reality check.** The generator is seeded by a 256-bit key, so at most 2^256 (about 10^77) orders are reachable. Hiding strength is the key's strength, not 209!. [MINE]

### Step 10: Can a detector tell it from a natural gene?

- The page says plainly: there is **no GAN**. The live stamp is a fixed rule and a trained detector can notice it. The research embedder DPE samples codons from the host distribution. Detectors only judge, they never train the embedder. [IMPL `HelixSimulation.tsx`, step "Stealth"]
- Numbers shown: live rank-2 swap 0.914 (k-mer AUC), DPE+NMC 0.794, best DPE 0.736. [IMPL `stegoData.ts` from `informed_warden_v2.json`]
- Mark these as "k-mer AUC, informed warden, mean of 3 seeds". They differ slightly from the paper table (section 9 and section 10).
- The backend route `/api/stealth` returns what the two detectors think of one sequence plus the saved benchmark. It does not invent a per-sequence AUC (the code explains that an old formula was not a real AUC). [IMPL `backend/src/services/stealthService.ts`]

### Step 11: Owner key versus outsider key

- Both rows run the real key derivation in your browser (WebCrypto). The owner's key lands on the true carriers and the MAC holds. A wrong key reads codons that hold nothing and the MAC fails. [IMPL `frontend/components/simulation/stegoKeys.ts`, a browser mirror of `crypto.ts`/`carrier.ts`/`payload.ts`]
- The demo key is public test data. Never reuse it. [IMPL `stegoKeys.ts` comment]

---

## 5. Cryptography in plain words

### 5.1 The four tools

| Tool | One-line job | Where used |
|---|---|---|
| **SHA-256** | Turns any text into a fixed 32-byte fingerprint. Change one letter, get a totally different fingerprint. | name to code; sequence hash [IMPL `registry.ts`, `sequence.ts`] |
| **HKDF** | Makes many unrelated keys from one master secret, using labels. Change a label, get an unrelated key. | owner key; carrier key [IMPL `crypto.ts`] |
| **HMAC** | A tamper seal: a code that only someone with the key can compute. | the 16-bit seal; also the shuffle generator [IMPL `crypto.ts`] |
| **HMAC-DRBG (here: HMAC counter stream)** | A repeatable "random" number stream. Same key, same stream. | the carrier shuffle [IMPL `crypto.ts` `createHmacDrbg`] |

### 5.2 Which key does what

```
 MASTER_KEY (one secret, held by the service)
    |
    +-- HKDF(salt = owner code, info "HelixSign-Carrier-v1")        --> owner key
    |        |
    |        +-- HMAC-SHA256(context "HelixSign-Payload-MAC-v1" + 6 bytes) --> first 16 bits = seal
    |
    +-- HKDF(salt "HelixSign-Carrier-Salt-v1", info "...|length=N") --> carrier key
             |
             +-- HMAC stream --> Fisher-Yates shuffle --> carrier order
```
[IMPL `crypto.ts`, `payload.ts`, `carrier.ts`]

Note the asymmetry. The carrier key uses only the master key and the **gene length**, not the owner. The reason is in the code: the verifier must find the positions before it knows who the owner is. [IMPL `crypto.ts` comment on `deriveCarrierKey`]

### 5.3 What the key protects

- **Position secrecy.** Without the key an outsider cannot tell which codons carry bits. [IMPL step 9]
- **Forgery resistance.** To invent a tag for "owner X" you need the seal for X. Without the key you can only guess. [IMPL step 2]

### 5.4 Signed but not encrypted

The payload is **authenticated**, not **encrypted**. Be exact about this:

- The owner, project and batch codes sit in the codeword as plain bits. Anyone who knows the carrier positions reads them directly. [IMPL `payload.ts`, `embed.ts`]
- The seal proves "the key holder made this". It does not hide the numbers. [MINE: reading code]
- The notes recommend encrypting the payload before error correction (`FILE -> ENCRYPTION -> ECC -> stego encoder`). **The repo does not do this.** [NOTES 2 section 14; IMPL: no encryption call in `stampService.ts`]
- The paper's DPE section assumes the embedded bits look uniform ("encrypted/MAC-protected"). A real payload with structure (small codes, fixed layout) does not look uniform. [PAPER DPE section; MINE: the gap]

### 5.5 Why outsiders cannot find or forge the mark

```mermaid
flowchart LR
    O["Outsider"] --> Q1{"Knows master key?"}
    Q1 -->|no| F1["Cannot recompute the shuffle, so cannot find the 128 carrier codons"]
    Q1 -->|no| F2["Cannot compute a valid seal for a chosen owner"]
    Q1 -->|yes| ALL["Can do everything: forge, read, relocate"]
```

### 5.6 Limits (read these before you defend the project)

1. **The seal is only 16 bits.** A blind guess passes 1 time in 65,536 (that is 2^-16, about 0.0015 percent). [MINE: arithmetic] For a single forged check that may be fine; for an attacker who can try many submissions it is weak. Rate limiting exists in `backend/src/lib/rateLimit.ts`; I did not test how effective it is.
2. **One master key for everything.** Leak it and every owner's marks can be read, forged and relocated. [IMPL `getMasterKey`]
3. **A public development key is baked in.** If `MASTER_KEY` is unset, the code derives a key from a string that sits in the source file and only prints a warning once. [IMPL `crypto.ts`, `DEV_MASTER_KEY_SEED`]
4. **Symmetric seal, not a signature.** Verification needs the same secret. A third party cannot verify without trusting the service. The paper cites a digital-signature approach (Gallegos et al.) but the repo uses an HMAC. [IMPL; PAPER Related Work]
5. **A copy keeps the tag.** A copy of a stamped gene still verifies as the original owner. The tag proves "this was stamped for X", not "the sender is X". [MINE: reading the verify logic]
6. **Re-spelling can erase it.** The repo contains attack code that re-synonymizes codons (`backend/src/attacks/synonymous.ts`). I found **no measured result** in the paper for how much re-spelling the mark survives. [IMPL; PAPER: absent]
7. **Low-entropy key.** A short `MASTER_KEY` string is just hashed with SHA-256, so a weak key is a weak system. [IMPL `getMasterKey`]
8. **The paper's DPE guarantee is relative.** It is a *measured* bound on group imbalance (0.005 bits at slack 6), valid if the host model were exactly right. Detectors still score 0.74. [PAPER; `ml/artifacts/slack_sweep.json`]

---

## 6. Error-correcting codes

### 6.1 The idea (from the notes)

Plain storage fails silently: you store `1011`, one bit flips to `1001`, and nothing tells you which bit is wrong. ECC adds *redundancy* so the receiver can detect and fix errors without seeing the original. [NOTES 3]

The notes build up with **repetition**: 0 becomes 000, 1 becomes 111; the message 101 becomes `111 000 111`; one flip is fixed by majority vote. Then they introduce **Hamming distance**: how many positions differ between two codewords. Codewords far apart can be told apart even after noise. [NOTES 3]

The notes name two real codes: Reed-Solomon (good at symbol and burst errors) and LDPC. Only Reed-Solomon is used. [NOTES 3 section 1.12; IMPL `ecc.ts`]

There are two error sources: the DNA channel (substitution, insertion, deletion) and the neural network making mistakes. The notes say ECC is the "final safety net" for both. [NOTES 3 section 1.3] In the built system only the first is real, because there is no neural decoder (section 7.4).

### 6.2 Why Reed-Solomon fits here

Reed-Solomon works on **bytes** (symbols), not single bits. A burst that wrecks several neighbouring bits costs only one or two byte-errors. It also allows **erasures**: when you know a byte is missing (a deleted codon), it costs half as much as an unknown error. [IMPL `ecc.ts` header comment; NOTES 3]

### 6.3 The numbers in the code

| Setting | Value | Source |
|---|---|---|
| Field | GF(2^8), 256 symbols | [IMPL `ecc.ts`] |
| Primitive polynomial | x^8 + x^4 + x^3 + x^2 + 1 = `0x11D` | [IMPL `ecc.ts`] |
| Data bytes | 8 (the 64-bit payload) | [IMPL `ECC_DATA_BYTES`] |
| Parity bytes | 8 | [IMPL `ECC_PARITY_BYTES`] |
| Codeword | 16 bytes = 128 bits, written RS(16,8) | [IMPL `ECC_CODEWORD_BYTES`] |
| Fixes | up to 4 wrong bytes, **or** 8 known-missing bytes, **or** a mix with 2t + e <= 8 | [IMPL header comment; PAPER] |
| Redundancy | 50 percent of the codeword is parity | [MINE: 8 of 16] |

### 6.4 Extra protection stacked on top

1. **Repetition.** The codeword is repeated across all carrier codons. A gene with 209 eligible codons gives 128 bits once and the first 81 bits a second time. [IMPL `carrier.ts`; `simulationData.ts`]
2. **Soft voting.** Repeats vote, weighted by confidence. [IMPL `decodeTiles`]
3. **Erasure marking.** A byte whose bits include any low-confidence read is marked as erased before Reed-Solomon; if that fails, it retries with no erasures. [IMPL `decodeTiles`]
4. **Alignment.** After trimming or indels, a banded Needleman-Wunsch alignment to the registered gene maps carrier codons to new positions; broken ones become erasures. [IMPL `align.ts`, `verifyService.ts`]

### 6.5 What damage it survives (and what is not proven)

| Damage | Survives? | Evidence |
|---|---|---|
| A few substitutions in carrier codons | Yes, up to 4 byte errors per codeword | [IMPL `ecc.ts`; `backend/tests/ecc.test.ts` tests "corrects up to 4 byte errors", "recovers up to 8 byte erasures", "rejects an unrecoverable error burst"] |
| Substitution noise at the raw level | Raw bit recovery 100 percent at 0.1 percent, 92.9 percent at 5 percent | [PAPER, noise table] |
| Indels without a registry reference | Fails fast (28 percent raw recovery at 0.1 percent insert-only) | [PAPER, noise table] |
| Indels with registry alignment | Implemented, but the paper gives no success rates for it | [IMPL `verifyService.ts`; PAPER: not benchmarked] |
| Full re-spelling of synonyms | Not measured | [see 5.6 item 6] |

Two cautions about the substitution result:

- The noise benchmark is **before** Reed-Solomon (`"ecc_applied": false` in `ml/artifacts/noise_benchmark.json`) and uses the rank-2 embedder with 64 bits, not the 128-bit codeword, not DPE. [IMPL `ml/training/evaluate.py` calls `embed_bits`]
- The paper calls 7.1 percent raw error "well within the correction budget of tiled RS(16,8)". Nobody measured that. [MINE, back-of-envelope: 7.1 percent of 128 bits is about 9 flipped bits, and 9 flips usually land in more than 4 different bytes, which is more than RS(16,8) can fix on one copy. Voting over repeats may help, but it was not tested.]
- The paper itself lists "post-ECC recovery under DPE" as future work. [PAPER Conclusion]

---

## 7. The ML part

This section has two halves. Do not mix them up.

- **7.1** The **designed** GAN/neural system from the notes (not built).
- **7.2** What is **actually built**: NMC, DPE and the detectors.
- **7.3** How the two relate.
- **7.4** The "Design vs. what is built" table.

### 7.1 The designed system (from the notes)

**Overall idea.** Instead of a fixed table, let a neural network *learn* how to write the data as A/C/G/T so that the DNA (a) still holds the data, (b) survives noise, (c) obeys biology rules, (d) looks like real DNA. [NOTES 1, 4, 7]

```mermaid
flowchart TD
    M["Payload M"] --> ECC["ECC encoder"] --> C["Codeword C"]
    C --> G["Generator G (Linear then 3 ConvTranspose1d)"]
    G --> L["logits [batch, 80, 4]"]
    L --> GS["Gumbel-Softmax"]
    GS --> S["Soft/hard DNA S"]
    S --> CH["Noisy channel (Gaussian proxy in the skeleton)"]
    CH --> D["Neural decoder (BiLSTM)"]
    D --> Cp["C-prime probabilities"]
    Cp --> ECCd["ECC decoder"] --> Mp["Recovered M"]
    S --> DISC["Discriminator / critic (WGAN-GP)"]
    REAL["Real E. coli DNA"] --> DISC
    S --> BIO["Biology penalties (GC, homopolymer, MFE)"]
    S --> STAT["k-mer MMD vs real DNA"]
```
[NOTES 1, 4, 5, 7 to 13, 15]

#### The Generator [NOTES 4, 5, 7]

- Job: map the codeword to a DNA sequence that carries it and looks natural. Many different DNAs can carry the same bits, so the generator *chooses* one. [NOTES 4 section 3]
- Analogy: one message, many valid ways to write it. The generator is the writer with a style guide (the genome statistics).
- The skeleton: a `Linear` layer, then three `ConvTranspose1d` blocks that stretch the length 10 to 20 to 40 to 80, ending in a tensor of 80 positions x 4 letters. [NOTES 5 section 9, NOTES 7 section 4.17]
- Two architectures were considered: an autoregressive Transformer (writes one base at a time) or an invertible normalizing flow. The notes advise building the simpler conditional generator first. [NOTES 4 sections 5 and 6]

#### Gumbel-Softmax [NOTES 4, 5, 8]

- Problem: a network outputs numbers like `[2.1, 0.4, 1.2, 3.7]`, one per base. DNA needs one hard letter. `argmax` (pick the biggest) has no gradient, so the network cannot learn through it.
- Softmax turns the numbers into probabilities. For that example: A 15.3 percent, C 2.8 percent, G 6.2 percent, T 75.7 percent. [MINE: computed from the notes' logits]
- Gumbel-Softmax adds a bit of random noise and sharpens the probabilities. The **straight-through** version uses a hard one-hot letter going forward (looks like real DNA) but the soft version's gradient going backward (so learning works). [NOTES 8 section 5.13]
- Analogy: you vote with a hard "T", but the teacher grades using the soft "76 percent T" so you know how to improve.

#### The Noisy DNA Channel [NOTES 1, 9]

- Real errors: substitution (A to G), insertion, deletion. Indels are harder than substitutions because they shift every later position. [NOTES 9 sections 6.2, 6.3]
- Catch: those are discrete, so no gradient. The notes' skeleton uses `gen_dna + randn * 0.1` (Gaussian noise on the soft letters) as a differentiable **proxy**, and the notes warn it is not a realistic indel model. [NOTES 9 sections 6.7, 6.8]

#### The Neural Decoder [NOTES 10]

- Input: noisy DNA `[B, L, 4]`. Pipeline: BiLSTM (reads forward and backward), mean pooling over positions, a linear layer, a sigmoid. Output: one probability per codeword bit. [NOTES 10 section 7.6]
- Example: `[0.93, 0.08, 0.91, 0.87, 0.12]` thresholds at 0.5 to `10110`. [NOTES 10 section 7.8]
- Division of labour: the neural decoder gets an approximate codeword; ECC fixes what is left. [NOTES 10 section 7.10]

#### The Discriminator (the GAN part) [NOTES 11]

- A second network reads a DNA sequence and says "real or generated?". The generator tries to fool it. [NOTES 1 section 7]
- The notes propose WGAN-GP: a "critic" that estimates the distance between the real and generated distributions, with a gradient penalty to keep training stable. [NOTES 11 sections 8.7, 8.9]
- Analogy: a forger and a detective improving each other. The goal is `P(generated) ~ P(natural)`, a match of whole distributions, not of single sequences. [NOTES 11 section 8.8]

#### The four losses [NOTES 12, 6]

| Loss | Question it asks | Formula idea |
|---|---|---|
| Reconstruction | Can the decoder recover the codeword? | binary cross-entropy on bits |
| Biological | Is it synthesizable? | GC penalty near 50 percent + homopolymer run penalty (limit 4) + MFE (folding energy) penalty |
| Statistical | Do k-mer frequencies match real DNA? | MMD^2 between k-mer vectors (for k = 3 there are 64) |
| Adversarial | Can the discriminator catch it? | WGAN-GP critic score |

Total: `L = lambda_adv L_adv + lambda_recon L_recon + lambda_bio L_bio + lambda_stat L_stat`. The notes also show what breaks if you drop each loss (for example, without reconstruction you get "natural DNA, but potentially useless storage"). [NOTES 12 sections 9.5, 9.6]

#### The training loop [NOTES 13]

One iteration: codeword to generator to DNA; DNA to channel to decoder to reconstruction loss; DNA to discriminator; DNA to bio and stat losses; sum and back-propagate. Training happens in three phases so the model is not overwhelmed: epochs 1-10 reconstruction only; 11-25 add biological loss; 26+ add adversarial and statistical losses. [NOTES 13 sections 10.6 to 10.10]

#### The designed evaluation [NOTES 14]

Post-ECC bit error rate under different noise; an independent XGBoost detector with target AUC near 0.5 (and the warning that 0.5 does not prove "biologically identical"); GC / homopolymer / MFE statistics; bits per nucleotide versus Goldman and Fountain codes; an ablation removing one loss at a time. [NOTES 14 sections 11.1 to 11.14]

The notes are candid about their own skeleton: it "is not yet the complete research implementation" and lacks real ECC, the real channel, proper MMD, MFE and a full WGAN-GP. [NOTES 15 section 12.15]

The invented demo screen in note 2 ("Our Codec... Detector AUC 0.53") is an illustrative mock-up, **not a result**. [NOTES 2 section 17]

### 7.2 What is actually built

Short version. Longer explanation with kid-level analogies: [ML-explained-simply.md](ML-explained-simply.md).

#### (a) NMC: the Neural Masked-Codon host model [IMPL `ml/genestamp_ml/nmc.py`, `ml/training/train_nmc.py`]

- **Job.** "Given the protein and the unchanged codons around a hidden codon, how likely is each synonymous spelling in a real gene?"
- **Model.** A small bidirectional Transformer: d_model 192, 4 layers, 6 heads, feed-forward 768, dropout 0.1, up to 1,024 codons. Output is 64 logits, blocked to the synonyms of the right amino acid, then softmax. [IMPL `ml/artifacts/nmc_training.json`; PAPER NMC section]
- **Training game.** Hide the spelling of about 20 percent of eligible codons, keep the amino acids, predict the spelling. 60 epochs, Adam, lr 3e-4, batch 8. [IMPL `nmc_training.json`]
- **Result.** Best at epoch 24: 1.5302 bits per hidden site, versus 1.5349 for a previous-codon table and 1.5721 for genome-wide counts, over 34,321 validation sites. [PAPER; `nmc_training.json`]
- **Not a GAN, not a decoder.** It is a language-model-style predictor of codon spellings.

#### (b) DPE: Distribution-Preserving Embedder [IMPL `ml/genestamp_ml/dpe.py`; PAPER]

Plain version (full steps in the other explainer):

1. Split the carriers into small blocks (until at least 256 spelling combinations, at most 10 sites). [IMPL `DEFAULT_MIN_OUTCOMES = 256`, `DEFAULT_MAX_BLOCK = 10`]
2. For each block list every spelling combination with its real-gene probability (from a host model: `global`, `gene`, `context` or `neural`).
3. Deal them into 2^t "teams" so each team has equal total probability. t = floor(log2 n) minus slack (default slack 6 bits). [IMPL `DEFAULT_SLACK_BITS = 6`]
4. The **payload bits choose the team**. A secret-key hash picks which member of the team is used, weighted by probability. [IMPL `_key_uniform` in `dpe.py`; PAPER]
5. The reader needs no key: it sees the combination and looks up its team. [PAPER; IMPL `extract_dpe`]

Why it helps: if all teams are equally likely, each spelling appears as often as in real genes. [PAPER]

The cost is capacity: at slack 6 DPE carries about 0.46 bits per site, so a full 128-bit codeword needs about 278 sites. [PAPER Limitations; `slack_sweep.json`, 0.458 bits per site]

#### (c) The stealth detectors ("wardens") [IMPL `ml/genestamp_ml/detectors/`, `ml/training/informed_warden.py`]

- k-mer detector: normalized 3-, 4- and 6-mer counts (4,416 features) into XGBoost (200 trees, depth 6, lr 0.1). [PAPER Setup]
- 1D CNN detector: one-hot 256-letter windows, three conv blocks, 15 epochs, scored by the maximum over windows. [PAPER Setup]
- "Informed" warden: knows the method, not the key; trains on stamped genes made with another key and other genes. [PAPER; `informed_warden.py`]
- These detectors **evaluate**. They never train the embedder. [IMPL: no training loop connects them]

#### (d) What actually runs on the website

The live stamp uses the **rank-2 rule**: bit 0 means the most common synonymous codon, bit 1 the second most common. It runs in TypeScript (`backend/src/core/embed.ts`) or, if the ML service is up, in Python (`ml/genestamp_ml/embed.py`). [IMPL `mlClient.ts` `embed` falls back to a local rule]

### 7.3 How the design and the build relate

```
 DESIGN (notes)                               BUILT (repo)
 -----------------------------------------    ---------------------------------------------
 "Make DNA look natural"                 -->  DPE: sample codons from the host distribution
 Generator (neural, learns encoding)     -->  rule table (live) / DPE group coding (research)
 Gumbel-Softmax (make DNA differentiable)-->  not needed: nothing is trained through the DNA
 Discriminator (real vs generated)       -->  evaluation-only detectors (XGBoost, CNN)
 Learned model of "what real DNA is"     -->  NMC predicts codon spellings, feeding DPE
 Neural decoder (read bits back)         -->  exact lookup: read the codon, read the bit
 Noisy channel (training proxy)          -->  discrete substitution/indel simulator, test only
 Loss: reconstruction, bio, MMD, adv     -->  NMC cross-entropy only; bio stats measured, not trained
 ECC (RS or LDPC)                        -->  RS(16,8) over GF(256)
```

The shared spirit: both want the data hidden in something that statistically resembles natural DNA, and both use a detector to check. The difference: the notes **train** the hider against a detector; the repo **builds** the hider from the host's measured statistics and uses detectors only as exam graders. A decisive reason this works at all in the repo: the data is not free-form. Only the *spelling* of existing codons changes, so nothing has to be generated from scratch. [MINE: synthesis of notes and code]

### 7.4 Design vs. what is built

| # | Item | Design (notes) | What is built / reported | Status |
|---|---|---|---|---|
| 1 | Goal | Store arbitrary files in synthetic DNA, hide that data exists [NOTES 1, 2, A, B] | Stamp a 64-bit ownership tag into an existing gene [IMPL `stampService.ts`] | Different project |
| 2 | Generator | Linear + ConvTranspose network, 80 x 4 output [NOTES 5, 7] | No generator network. Rule swap [IMPL `embed.ts`] or DPE sampling [IMPL `dpe.py`] | Not built |
| 3 | Gumbel-Softmax | Core trick for gradients [NOTES 8] | Absent from `backend/src`, `ml/genestamp_ml`, `ml/training`, `ml/api` (grep found no match) | Not built |
| 4 | Discriminator / WGAN-GP | Trains the generator [NOTES 11] | No such training. `train_refiner.py` **does not exist**. Planning docs call it optional "if time permits" [`docs/guides/02-TRD.md`, `05-ML_DATA_GUIDE.md`]. One docstring in `cnn_detector.py` mentions "WGAN-GP refiner" | Not built |
| 5 | Neural decoder (BiLSTM) | Reads bits from noisy DNA [NOTES 10] | None. Extraction is a lookup of the codon [IMPL `extract.py`, `embed.ts`]. NMC is a Transformer **host model**, not a decoder | Not built |
| 6 | Noisy channel | Gaussian noise proxy so gradients flow [NOTES 9] | Discrete substitution/indel simulator `ml/genestamp_ml/channel.py`, used only to test [IMPL] | Different purpose |
| 7 | Reconstruction loss | BCE decoder loss [NOTES 12] | None | Not built |
| 8 | Biological loss (GC, homopolymer, MFE) | Trained penalties [NOTES 6, 12] | GC and longest homopolymer are measured and reported [IMPL `stampService.ts` stats]. No MFE/folding code. The paper lists homopolymer and folding filters as future work. Paper: 192 new homopolymer runs > 4 bp appeared in the audit | Measured only |
| 9 | k-mer MMD loss | Match k-mer stats [NOTES 6, 12] | No MMD loss. k-mers appear only as detector features [IMPL `kmer_detector.py`] | Not built |
| 10 | Training phases | 3 phases, 10 / 25 / 26+ epochs [NOTES 13] | NMC only: 60 epochs, best at 24 [IMPL `nmc_training.json`] | Different |
| 11 | ECC | Reed-Solomon or LDPC [NOTES 3] | RS(16,8) GF(256) [IMPL `ecc.ts`] | Built (RS only) |
| 12 | Encrypt then ECC | Recommended [NOTES 2 section 14] | MAC only, no encryption [IMPL] | Not built |
| 13 | Evaluation | Post-ECC BER, AUC target 0.5, bits/nt vs Goldman/Fountain, ablation [NOTES 14] | Raw pre-ECC recovery; informed AUC 0.56 to 0.9996; protein audit; capacity sweep. No post-ECC BER under DPE, no Goldman/Fountain comparison, no ablation [PAPER] | Partly |
| 14 | AUC target | "AUC near 0.5" [NOTES 14] | 0.5590 best (CNN), 0.7388 best (k-mer) at 64 carriers; 0.5204 only at 8 carriers [PAPER] | Target not met at 64 |
| 15 | Capacity unit | bits per nucleotide [NOTES 14] | bits per carrier site; DPE about 0.46 at slack 6 [PAPER] | Different unit |
| 16 | Framing | n/a in notes | Sync word `0xF9AE45` + CRC-8 header exist in `ml/genestamp_ml/codec.py` and the contract [IMPL; `ml/INTEGRATION_CONTRACT.md`]. `stampService.ts` does not add them | Built but not wired |
| 17 | DPE in the product | n/a | `backend/src` never calls DPE [IMPL grep] | Research only |

---

## 8. Novelty: what is new and why

### 8.1 What the notes say is (and is not) novel [NOTES 2, A]

- Not novel: "DNA for storage", "AI plus DNA", "a GAN". The notes warn against these framings.
- Proposed novelty: **jointly** optimizing recoverability *and* statistical realism, then measuring the stealth versus robustness trade-off with an independent detector.
- Product framing in note 2: an "adaptive steganographic molecular storage compiler". That is a vision; the repo does not build it.

### 8.2 What the paper claims, and whether the data back it [PAPER]

| Claim in the paper | What supports it | Verdict |
|---|---|---|
| **C1. Informed-warden diagnosis.** Naive-trained detectors say rank-2 is invisible (0.4806 k-mer AUC); an informed warden catches it (0.9132). | Table "warden_summary" from `informed_warden_full.json`; three seeds | **Supported by data.** It is a methodological point (apply Kerckhoffs's principle), and the paper cites that principle, so the novelty is the demonstration, not the idea. |
| **C2. DPE** (group-balanced block coding adapted from ADG) lowers detectability. | k-mer AUC 0.9132 to 0.8032 / 0.7962 / 0.7388; CNN 0.7369 to 0.6066 / 0.5977 / 0.5590 | **Supported** as a reduction. **Not** supported as "undetectable": 0.74 is far from 0.5 at 64 carriers. |
| **C3. NMC-DPE** (neural host model) | Model trained and measured: 1.5302 vs 1.5349 bits | **Supported as built; the expected benefit failed.** Informed AUC rose to 0.7945 (k-mer) and 0.5854 (CNN). The paper says so openly. |
| **C4. End-to-end verification and audit** | Protein audit 4,290 CDS / 765,026 mutations / 0 violations; noise benchmark; capacity sweep | **Partly supported.** The audit is solid. The crypto and RS pipeline exists in the backend. Post-ECC recovery under DPE is not shown (the paper lists it as future work). |
| Cachin bound link ("cross-entropy tightens the epsilon bound") | A derivation in the text | **Theory only.** No experiment tests the bound. Treat it as motivation. [MINE] |

### 8.3 What is really new, in my reading [MINE]

1. **A cautionary result:** a benchmark that looks fine (0.48) hides a detector that gets 0.91 once it knows the method. That finding is concrete and measured.
2. **DPE for codons:** applying probability-balanced grouping to synonymous codon blocks with a keyed within-group choice.
3. **An honest negative:** a better host model did not buy stealth. The paper reports it; that is worth keeping.
4. **A product shell:** keyed positions, MAC, RS, registry, alignment, attacker arena, 3D simulation.

### 8.4 What not to claim

- "GAN-based" or "adversarially trained": nothing in the code trains adversarially.
- "Provably secure" or "undetectable": the guarantee is a measured bound; detectors still score 0.74.
- "Survives 5 percent mutation, Reed-Solomon recovers the ID" (a landing-page sentence in `frontend/components/landing/HelixSignLandingPage.tsx`): the paper measures **raw** recovery of 92.9 percent at 5 percent substitution and does not run Reed-Solomon on it.
- "Wet-lab validated": the paper says it is not. [PAPER Limitations]
- The README comparison table lists a "DNAMark / CentralMark (NeurIPS 2025)" row. That reference is not in the paper's bibliography and I could not verify it.

---

## 9. Research results, in plain words

Setting: E. coli K-12 genes; 568 held-out test genes; 64 carrier sites; slack 6; seeds 42, 100, 2026. [PAPER Setup]

### 9.1 Protein stays identical

| Measure | Value |
|---|---|
| Coding sequences tested | 4,290 (0 skipped) |
| Synonymous mutations applied | 765,026 |
| Protein changes | 0 |
| Time | 6.07 seconds |
| New homopolymer runs over 4 bp | 192 (the embedder does not filter them) |

[PAPER; `ml/artifacts/audit/protein_invariance.json`]

### 9.2 The informed-warden table (the headline)

AUC: 0.5 = detector guesses, 1.0 = detector always right.

| Scheme | k-mer (naive-trained) | k-mer (informed) | CNN (naive-trained) | CNN (informed) |
|---|---|---|---|---|
| Naive (rarest codon) | 0.4701 | 0.9996 | 0.5153 | 0.9736 |
| Rank-2 (what the live site uses) | 0.4806 | **0.9132** | 0.4824 | 0.7369 |
| DPE, genome-wide | 0.5832 | 0.8032 | 0.5051 | 0.6066 |
| DPE, per-gene | 0.5832 | 0.7962 | 0.5028 | 0.5977 |
| DPE, previous-codon context | 0.5523 | **0.7388** | 0.5029 | **0.5590** |
| DPE, NMC neural | 0.5847 | 0.7945 | 0.4979 | 0.5854 |

[PAPER Table "warden_summary"]

Plain words:

- A detector trained on the wrong cheat (the "naive-trained" columns) is fooled by almost anything. That is a **bad test**, not good stealth.
- Once the detector knows the real method (informed columns), rank-2 is caught (0.91).
- DPE helps a lot against the CNN (0.74 down to 0.56) and some against the k-mer detector (0.91 down to 0.74).
- The fancy neural host model did **not** help: 0.7945 is worse than the simple context table 0.7388.

### 9.3 Capacity versus stealth

DPE with context, k-mer detector, one seed (42):

| Carrier sites | Raw bits carried (approx.) | Informed k-mer AUC | Warden accuracy |
|---|---|---|---|
| 8 | 3.7 | 0.5204 | 0.5150 |
| 16 | 7.4 | 0.5422 | 0.5308 |
| 32 | 14.7 | 0.6117 | 0.5678 |
| 64 | 29.4 | 0.7316 | 0.6655 |
| 128 | 58.9 | 0.8501 | 0.7861 |

[PAPER Table "sweep"; `ml/artifacts/sweep_*.json`]

Plain words: hide almost nothing and the detector guesses (0.52). Hide more and it gets easier to catch. So there is a **trade-off**, which the notes would call the stealth versus recoverability frontier. Note that 8 carriers carry only about 3.7 raw bits, far below the 128 bits a Reed-Solomon codeword needs. [MINE: comparison of two numbers in the paper] The stealthy settings cannot hold the full tag.

### 9.4 Noise robustness (before error correction)

Raw bit recovery, 5 test genes, 30 trials each, **rank-2 embedder, 64 bits, no ECC**:

| Noise | 0.1 percent | 0.5 percent | 1 percent | 2 percent | 3 percent | 5 percent |
|---|---|---|---|---|---|---|
| Substitution | 100.0 | 99.5 | 97.7 | 96.9 | 95.0 | 92.9 |

| Indel type | 0.1 percent | 0.5 percent | 1 percent | 2 percent |
|---|---|---|---|---|
| Insertion only | 28.0 | 0.7 | 0.0 | n/a in text |
| Deletion only | 28.7 | 0.7 | 0.0 | n/a in text |
| Combined | 45.0 | 16.8 | 12.6 | 5.8 |

(percent of bits recovered.) [PAPER noise table]

Plain words: typo-like errors are survivable; **inserted or deleted letters** shift the reading frame and the plain reader gives up. That is why the backend aligns to a registered copy first. [PAPER; IMPL `verifyService.ts`]

### 9.5 The caveats the paper gives itself [PAPER Limitations]

1. Stealth means "two detectors fail". Not tested in living cells (folding, tRNA, expression).
2. DPE at slack 6 carries about 0.46 bits per site, so a full 128-bit codeword needs about 278 sites; genes under about 600 letters may not fit.
3. Only E. coli K-12 was tested.
4. Without a registry reference, moderate indels (above 0.1 percent) break extraction, and a damaged DPE block loses its bits.

### 9.6 Extra caveats I add [MINE]

- Table "warden_summary" combines rows from `informed_warden_full.json` (5 schemes) with the NMC row, which only exists in `informed_warden_v2.json` (a different run). See section 10.
- The sweep is one seed; the other tables are three.
- Detector AUCs are over genes the detector never saw, but all genes come from one organism and one split scheme.
- The detectors may not be the strongest possible. A better detector might score higher.

---

## 10. Known gaps and inconsistencies (checklist to fix before submitting)

Each item says what I saw and where. "Fix" is a suggestion.

### 10.1 Numbers that disagree

- [ ] **2,400 vs 2,655 training genes.** Reproduced: the clean CSV filtered to length >= 300 and ACGT-only gives 2,655 train, 548 validation, 568 test. [IMPL `ml/data/processed/ecoli_mg1655_cds_clean.csv`, my count] The NMC and the dicodon table use 2,655 (`nmc_training.json`, paper NMC section and last sentence of the Setup subsection). But `informed_warden.py` has `--max-train` default 2400, so every detector experiment trained on a capped 2,400 (`train_count: 2400` in all warden and sweep JSONs, and in `split_integrity.json`). The abstract and Setup say the **partition** is "2,400 training genes", which is not what the split is. *Fix:* state both: "partition 2,655; detectors trained on a random-capped 2,400; NMC on 2,655". Also fix the README line 75 and `frontend/public/benchmark.json`.
- [ ] **Three versions of the rank-2 CNN AUC.** 0.7503 (`informed_warden.json`, used in the README and `frontend/public/benchmark.json`), 0.7369 (`informed_warden_full.json`, the paper), 0.7572 (`informed_warden_v2.json`, the simulation page shows 0.757). Likewise the naive CNN: 0.9886, 0.9736, 0.9821. *Fix:* pick one run, regenerate every table and the frontend benchmark from it.
- [ ] **Table mixes two runs.** Paper Table "warden_summary" takes five rows from `full` and the NMC row (0.7945 / 0.5854) from `v2`, where `dpe_context` is 0.7361 (not 0.7388). The 6 x 6 heat-map needs the `v2` run. *Fix:* use one run for the whole table.
- [ ] **Frontend stealth numbers vs paper.** Simulation shows k-mer 0.914 / 0.794 / 0.736 (v2), the paper shows 0.9132 / 0.7945 / 0.7388. Harmless but visible.
- [ ] **Stale note in `noise_benchmark.json`.** Its text quotes combined-indel numbers (4.7 percent at 1 percent, 8.0 percent at 2 percent) that differ from the table (12.6 / 5.8). [IMPL `noise_benchmark.json` methodology]

### 10.2 Design versus code

- [ ] **No GAN, no Gumbel-Softmax, no neural decoder, no MMD, no MFE.** See section 7.4. *Fix:* in the paper, README and viva, never describe the system as adversarially trained. If you want the GAN, `train_refiner.py` still has to be written.
- [ ] **README and guides promise a WGAN-GP refiner.** `docs/guides/01-PRD.md`, `02-TRD.md`, `05-ML_DATA_GUIDE.md`. Mark them as "not implemented".
- [ ] **README says DPE respects homopolymer and GC constraints.** The DPE code does not enforce either. The paper lists it as future work. *Fix:* reword the README.
- [ ] **README says Supabase Postgres.** The backend uses `node:sqlite`. [IMPL `backend/src/services/sqlite.ts`]
- [ ] **The live product uses rank-2, the paper's headline is DPE.** The backend never calls DPE. The stealth page even labels the active embedder `helixsign`. *Fix:* say it in the abstract's framing, or wire DPE in.

### 10.3 Code-level issues I found

- [ ] **Two different codon rankings (a real bug risk).** The TypeScript backend hard-codes the top-two pairs in `backend/src/core/codons.ts`. The Python service ranks codons by data (`ml/genestamp_ml/embed.py`, from `codon_usage_ecoli.json`). I compared them: 11 amino acids agree (L, V, P, T, H, Q, N, K, D, E, C); 6 differ (F, I, Y, R swap the order; S and A use a different second codon); and Python also treats Glycine as eligible while TypeScript does not. [MINE: ran a comparison] Effect: stamp with the ML service up, verify with it down (or the reverse), and the TypeScript reader will mis-read bits for those amino acids. I did not run that end-to-end. *Fix:* one shared table, plus a cross-test.
- [ ] **Glycine is skipped in the live carrier set** (four codons, no bit pair). That wastes capacity (the simulation says so) but the paper says 18 eligible amino acids. TypeScript has 17. [IMPL `codons.ts`; PAPER]
- [ ] **Sync word and CRC-8 header exist, but the stamp does not use them.** [IMPL `codec.py` vs `stampService.ts`]
- [ ] **Homopolymers are measured, not prevented** (192 new runs > 4 bp in the audit). [PAPER; IMPL]
- [ ] **DEV master key fallback.** Fail hard in production instead of warning. [IMPL `crypto.ts`]

### 10.4 Paper content

- [ ] **Placeholder authors** ("Author One / Author Two", `email@rvce.edu.in`). [PAPER front matter]
- [ ] **Unused `\TODO` macro** is defined (harmless).
- [ ] **"Well within the correction budget of tiled RS(16,8)"** is not measured. Either run the raw bits through RS or soften the sentence.
- [ ] **Noise benchmark scope.** It measures the rank-2 embedder with 64 bits, not DPE, not the 128-bit codeword. Say that in the caption.
- [ ] **No baseline comparison** with Goldman or Fountain codes, which the notes call essential. The paper cites them but does not compare. [NOTES 2, 14]
- [ ] **No ablation, no post-ECC BER.** The notes call these the core experiments. [NOTES 14]
- [ ] **Cachin bound** is argued, not tested. Soften "directly tightens".
- [ ] **No result for re-synonymization attacks**, although the repo ships the attack code. Add one number or list it as limitation.
- [ ] **Run-to-run variation not explained** for the CNN (see 10.1).

### 10.5 Documentation

- [ ] The notes' motivation (hide stored files) is not the repo's motivation (prove gene ownership). Decide which story the report tells.
- [ ] README comparison table row "DNAMark / CentralMark (NeurIPS 2025)": verify or drop.
- [ ] Landing-page sentence about 5 percent mutation and Reed-Solomon: reword as "raw bit recovery" or support with a post-ECC run.
- [ ] `ml/INTEGRATION_CONTRACT.md` describes a frozen "v1.5.0" with a sync-word frame the backend does not send. Mark which parts are active.

---

## 11. Glossary, reading order, self-check

### 11.1 Glossary

| Term | Plain meaning |
|---|---|
| **Amino acid** | A building block of a protein; each codon names one. |
| **AUC** | Detector grade. 0.5 coin flip; 1.0 perfect. |
| **Carrier** | A codon that holds one bit. |
| **CDS** | Coding sequence: the codons that build a protein. |
| **Codon** | A 3-letter DNA word. |
| **Construct** | An engineered piece of DNA. |
| **Codeword** | The message plus its error-correction bytes (128 bits here). |
| **CNN** | Convolutional neural network; here a pattern spotter over DNA windows. |
| **DPE** | Distribution-Preserving Embedder (group-balanced codon sampling). |
| **DRBG** | Deterministic random generator: same seed, same stream. |
| **Erasure** | A symbol known to be missing (cheaper to fix than an unknown error). |
| **GAN** | Two networks: a generator and a discriminator, trained against each other. **Not in the code.** |
| **GC content** | Share of letters that are G or C. |
| **Gumbel-Softmax** | A trick to pick a discrete letter while keeping gradients. **Design only.** |
| **HKDF** | Key-maker: many keys from one secret. |
| **HMAC** | Keyed tamper seal. |
| **Homopolymer** | A run of one repeated letter, like AAAAAA. |
| **Indel** | Insertion or deletion of a letter (shifts the reading frame). |
| **Kerckhoffs's principle** | Assume the enemy knows the method; only the key is secret. |
| **k-mer** | A chunk of k letters. |
| **MAC** | Message authentication code: proof the message came from a key holder. |
| **MMD** | A measure of distance between two distributions. **Design only.** |
| **NMC** | Neural Masked-Codon model (Transformer that predicts codon spellings). |
| **Payload** | The hidden message (64 bits). |
| **Protein identity** | The amino acid sequence is unchanged. |
| **RS(16,8)** | Reed-Solomon, 16 bytes total, 8 data, corrects 4 byte errors. |
| **Slack** | Unused capacity bits that make DPE teams more equal. |
| **Soft bit** | A bit estimate with a confidence between 0 and 1. |
| **Steganography** | Hiding that a message exists. |
| **Synonymous codons** | Codons that name the same amino acid. |
| **Tile** | One 128-bit copy of the codeword across the carriers. |
| **Warden** | The detector adversary. "Informed" means it knows the method. |
| **WGAN-GP** | A stable GAN variant. **Design only.** |

### 11.2 Suggested reading order for the notes

1. `A.Why do we need this project.md`: the problem and the novelty question.
2. `B.why bother making the DNA look natural.md`: the honest "why realism".
3. `1-What is DNA storage.md`: the big picture and diagrams.
4. `2-Why and Novelity.md`: encoding, ECC, steganography, the product framing, what not to build.
5. `3-ECC-Error Correcting Codes.md`: repetition code, Hamming distance, RS vs LDPC.
6. `6-DNA Constraints.md`: GC, homopolymers, MFE, k-mers.
7. `5  From a file to DNA.md`, `4-What exactly goes into the Generator.md`, `7. Generator GG.md`: the generator.
8. `8. Gumbel-Softmax.md`, `9. Noisy DNA Channel.md`, `10.Neural Decoder.md`.
9. `11. Discriminator ,GAN.md`, `12. Loss Functions.md`, `13. Complete Training Loop.md`.
10. `14. Evaluation + Experiments.md`, `15.Full Implementation.md`.

Then read, in this order: this guide's sections 4 to 6, [ML-explained-simply.md](ML-explained-simply.md), then `paper/main.tex`.

### 11.3 Twelve self-check questions

**1. Why can HelixSign change codons without changing the protein?**
Several codons mean the same amino acid (for example AAA and AAG both mean Lysine). The code swaps only within that set and checks translation before and after, aborting if anything differs. [IMPL `embed.ts`]

**2. What are the four fields of the 64-bit payload?**
Owner code, project code, batch code (16 bits each) and a 16-bit truncated HMAC seal. [IMPL `payload.ts`]

**3. How many bytes can Reed-Solomon RS(16,8) fix?**
Up to 4 unknown wrong bytes, or up to 8 bytes known to be missing (erasures), with the rule 2t + e <= 8. [IMPL `ecc.ts`]

**4. Why does HelixSign repeat the codeword over the gene?**
A gene with more than 128 eligible codons has spare carriers. Repeats vote, weighted by confidence, so single read errors are outvoted. For sfGFP, 209 eligible codons give 1 full copy plus 81 bits of a second. [IMPL `carrier.ts`; `simulationData.ts`]

**5. What does the secret key protect, and what does it not?**
It hides which codons carry bits and makes the seal unforgeable. It does **not** encrypt the owner, project and batch numbers; anyone who locates the carriers reads them. [IMPL; section 5.4]

**6. Name two limits of the 16-bit MAC.**
A blind guess passes 1 in 65,536 (my arithmetic), and verification needs the same master key, so it is not publicly verifiable. [section 5.6]

**7. Is there a GAN in the repo?**
No. `train_refiner.py` does not exist; the detectors only evaluate. The GAN is in the notes as a design. [IMPL; NOTES 11]

**8. What did the paper find about "naive-trained" detectors?**
They gave 0.4806 (k-mer) on rank-2, which looks like a coin flip, but an informed detector scored 0.9132 on the same scheme. A mis-specified test creates false comfort. [PAPER]

**9. Which scheme was stealthiest at 64 carriers, and by how much?**
DPE with previous-codon context: 0.7388 (k-mer) and 0.5590 (CNN). The NMC variant was worse (0.7945 and 0.5854). [PAPER]

**10. What does the capacity-stealth trade-off look like?**
At 8 carriers the k-mer AUC is 0.5204; at 128 it is 0.8501. More hidden bits means easier detection. [PAPER sweep]

**11. Why does the paper say indels are a problem, and how does the backend respond?**
An inserted or deleted letter shifts every later codon, so a plain reader looks at the wrong positions (28 percent raw recovery at 0.1 percent insert-only). The backend aligns the suspect to a registered copy and marks broken codons as erasures. The paper does not report end-to-end success rates for this alignment. [PAPER; IMPL `verifyService.ts`]

**12. Name three places where the notes and the code disagree.**
Any three of: no generator network; no Gumbel-Softmax; no neural BiLSTM decoder; no discriminator training or `train_refiner.py`; no MMD or MFE losses; goal is ownership tags, not file storage; no encryption step. [section 7.4]

---

*Sources read: the 17 notes in `D:\Downloads\Obsidian_files\all_files\focus\EL\`; `docs/ML-explained-simply.md`; `backend/src/core/*`, `backend/src/services/*`, `backend/tests/*` (titles only); `ml/genestamp_ml/*`, `ml/training/*`, `ml/api/serve.py` (embed endpoint), `ml/artifacts/*.json`; `frontend/components/simulation/*`; `paper/main.tex`; `README.md`. I did not run the backend test-suite, the ML service, or the training scripts. Numbers tagged [MINE] are my own arithmetic.*
