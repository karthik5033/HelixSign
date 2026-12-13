# The Machine-Learning Part of HelixSign, Explained Simply

This guide explains the "learning computer" part of HelixSign. You do not need to know any biology or coding first.

Each section has two parts. The main text is written for a 10-year-old. The box marked **For grown-ups** gives the real technical words and the file names.

Every number in this guide comes from the project's paper (`paper/main.tex`) or the result files in `ml/artifacts/`. Where the code does not say something, this guide says "the code doesn't say".

---

## 1. The big idea: a secret message in a recipe book

Imagine a huge cookbook. Many recipes say "add some sugar". But the book lets you write that in different ways:

- "add some sugar"
- "stir in some sugar"
- "mix in a bit of sugar"

All three give the same cake. A baker cannot tell the difference by tasting.

Now you want to sign the book so everyone knows it is yours. You pick a secret rule:

- Write "add" for a 0.
- Write "stir in" for a 1.

Anyone reading the book just sees recipes. Only you know that the wording hides your signature: 0, 1, 1, 0, 1 ...

There are two problems:

1. **A sneaky detective** might notice that your book says "stir in" far more often than other cookbooks. That looks odd. Then they know something is hidden.
2. **A forger** might try to copy your signature. They should not be able to.

HelixSign does the same trick, but inside **DNA** instead of a cookbook. The machine-learning model helps with problem 1: it tries to make the hidden changes look like the normal "writing style" of real genes. A secret key helps with problem 2.

```
  Recipe book                    Gene (DNA)
  -----------                    ----------
  "add sugar"      <-- same -->  codon GCT
  "stir in sugar"  <-- cake  -->  codon GCC   (both make the same protein)

  which wording = hidden 0 or 1
```

> **For grown-ups**
> HelixSign is a synonymous-codon watermarking system for protein-coding sequences (CDS). The protein is unchanged. The ML lives in `ml/` (Python, FastAPI service in `ml/api/serve.py`). The TypeScript backend (`backend/src/`) does the cryptography, error correction and carrier selection, and calls the ML service through `backend/src/services/mlClient.ts`.

---

## 2. DNA basics

**DNA is a very long string of 4 letters:** A, C, G, T.

```
  A C G T T A C G G A T C ...
```

**Cells read DNA 3 letters at a time.** A 3-letter "word" is called a **codon**.

```
  ACG TTA CGG ATC ...
  ^^^ ^^^ ^^^ ^^^
  codons
```

**Each codon tells the cell to add one building block, an amino acid.** Amino acids are strung together to build a **protein**. Proteins are the tiny machines that do the work in a cell.

**There are 64 possible codons but only about 20 amino acids.** So several codons must mean the same amino acid. They are like synonyms:

```
  GCT, GCC, GCA, GCG   -->  all mean "Alanine"
  TTT, TTC             -->  both mean "Phenylalanine"
```

Swapping one synonym for another is called a **synonymous change**. The protein stays exactly the same. This is the hiding place for the signature.

Two amino acids, Met (ATG) and Trp (TGG), have only one codon. They have no synonyms, so HelixSign never touches them. (`ml/genestamp_ml/embed.py` says so directly.)

> **For grown-ups**
> The standard genetic code, NCBI Translation Table 11, is used (paper, "Corpus and Leak-Free Partitioning"). The paper counts 18 "eligible" amino acids (2 or more codons). Codon tables live in `ml/data/codon_usage_ecoli.json` and are loaded by `ml/genestamp_ml/bio.py`. The host organism is *E. coli* K-12 MG1655. An audit script (`ml/training/audit_protein_invariance.py`) checked all 4,290 clean genes. It made 765,026 synonymous changes and found 0 protein changes (`ml/artifacts/audit/protein_invariance.json`). The same file also records that 192 new homopolymer runs longer than 4 bp were created, so that check is not perfect.

---

## 3. What "machine learning" means

**Normal computer program:** a person writes exact rules. "If the light is red, stop."

**Machine learning:** nobody writes the rules. The computer looks at **many examples** and finds the pattern itself.

**Analogy: guessing a missing word.** You have read thousands of stories. If I say, "The dog wagged its ___", you guess "tail". Nobody gave you a rule. You learned it from examples. A model learns the same way:

```
  1. Show it an example with a word hidden:   "The dog wagged its [?]"
  2. It guesses:                               "wing"   (wrong!)
  3. Tell it the real answer:                  "tail"
  4. It adjusts a few of its inner knobs so next time it is a bit closer.
  5. Repeat many, many times.
```

The inner knobs are called **parameters**. Learning means nudging them to make fewer mistakes. The "how wrong was it" score is called the **loss**.

You also keep some examples **hidden during practice**, like a surprise test. If the model does well on those, it really learned the pattern. It did not just memorize.

> **For grown-ups**
> This is supervised self-training via masked prediction (as in BERT), with cross-entropy loss, the Adam optimiser, and a train / validation / test split at gene level. Split integrity is audited in `ml/artifacts/audit/split_integrity.json` (the paper reports zero gene overlap). Training code: `ml/training/train_nmc.py`.

---

## 4. What HelixSign's model learns

The model is called the **Neural Masked-Codon model (NMC)**. It is a small Transformer.

### The game it plays: "fill in the hidden spelling"

Take a real gene. For each codon we know two things:

- **what it means** (the amino acid), and
- **how it is spelled** (which synonym).

Now **hide the spelling** of some codons, but keep the meaning. Ask the model: "Given the meaning here, and the other spellings around, which spelling would a real gene use at this spot?"

```
  Meaning (amino acid):   Ala   Lys   Gly   Ala   Leu
  Spelling (codon):       GCC   AAA   [?]   GCG   CTG
                                       ^
                          model must guess among GGT / GGC / GGA / GGG
```

Notice what is allowed. The model may only choose among synonyms of the right amino acid. It can never pick a spelling that would change the protein. The code forces this by blocking all other choices (`aa_mask` in `ml/genestamp_ml/nmc.py`).

### Inputs and outputs

| | What goes in | What comes out |
|---|---|---|
| Per codon | its spelling (or a MASK sign if hidden), its amino acid, its position in the gene | a list of probabilities, one per synonym ("GGC 55 percent, GGT 25 percent...") |

(Those percentages are only an example of the *shape* of the answer. They are not real model outputs.)

### Training, step by step

1. Collect real *E. coli* genes. The training run saved in `ml/artifacts/nmc_training.json` used 2,655 training genes and 548 validation genes.
2. For each gene, randomly hide the spelling of about 20 percent of the codons that have synonyms (`--mask-rate 0.2`).
3. The model guesses the probabilities for each hidden spot.
4. Score it: how surprised was it by the real spelling? The surprise is measured in **bits per site**. Lower is better.
5. Nudge the knobs. Repeat. The saved run used 60 epochs (an epoch is one pass over all the training genes). The best result came at epoch 24.

### A tiny worked example (toy numbers, made up for teaching)

Suppose at one spot the real gene uses codon `GGC`. Two models guess:

```
  Model A (no idea):   GGT 25%  GGC 25%  GGA 25%  GGG 25%    -> surprise for GGC is 2 bits
  Model B (trained):   GGT 20%  GGC 50%  GGA 10%  GGG 20%    -> surprise for GGC is 1 bit
```

Model B is less surprised by the real answer, so it scored better. Training pushes the model toward being Model B on average.

### How well did it learn? (real numbers)

From `nmc_training.json`, on the same 34,321 hidden validation spots:

| Guesser | Bits per site (lower is better) |
|---|---|
| Genome-wide codon counts (a simple table) | 1.5721 |
| Previous-codon table ("context") | 1.5349 |
| The neural NMC model | 1.5302 |

So the neural model is only a tiny bit better than the simple table. Section 7 shows this small gain did **not** help the stealth.

### A safety trick: both sides must see the same thing

Later, someone has to *read* the signature back. The reader sees the stamped gene, not the original. So the model must give the **same answer** on both. That works because:

- the model never looks at the hidden spots (they are masked), and
- everything it does look at (the amino acids and the untouched codons) is unchanged by the stamping.

On top of that, the answers are rounded to whole numbers out of 4096. That way a different computer cannot get a slightly different decimal and break decoding. The file's built-in self-test (`python -m genestamp_ml.nmc`) checks the encoder and decoder get an identical table.

> **For grown-ups**
> Model: `MaskedCodonModel` in `ml/genestamp_ml/nmc.py`. It is a bidirectional Transformer encoder with d_model 192, 4 layers, 6 heads, feed-forward width 768, dropout 0.1, max length 1024 codons. The input is the sum of codon, amino-acid and position embeddings. A linear head gives 64 logits, which are masked to the synonymous family and put through a softmax. `NeuralFamilyModel.predict_gene()` masks all carrier positions, runs one forward pass, and quantises each family to integer counts out of 4096 (minimum 1 each, `quantise_family_probs`). Training: `ml/training/train_nmc.py` (Adam, lr 3e-4, batch 8, AMP, loss = masked cross-entropy in bits per site). Result file: `ml/artifacts/nmc_training.json`. The checkpoint path is `ml/artifacts/nmc/nmc.pt`. The checkpoint file exists on this machine but is not tracked by git, so a fresh clone must retrain it to use `neural` mode.

---

## 5. How the model picks spellings, and the "can a detective tell?" test

### 5a. Picking spellings: groups, not guesses

The model alone does not choose the codons. It supplies the *probabilities* ("how likely is each spelling in a real gene"). A scheme called the **Distribution-Preserving Embedder (DPE)** (`ml/genestamp_ml/dpe.py`) uses those probabilities. Here is the idea in kid terms.

Think of a small block of hiding spots. The block has many possible spelling combinations. Real genes make some combinations common and some rare.

```
  Step 1  List all spelling combinations for the block, with how common each is.
  Step 2  Sort them into 2^t teams so each team's total "commonness" is as equal as possible.
  Step 3  The secret BITS pick the team.       <-- the reader can read this back
  Step 4  The secret KEY picks which member of that team gets used,
          favouring the more common ones.      <-- hides the pattern
```

Why this helps stealth: if every team has the same total commonness, then the chosen combinations show up just as often as they do in normal genes. The detective sees nothing unusual.

### The "slack" dial

A block could carry a certain number of bits. DPE deliberately carries fewer: it leaves some bits of **slack** unused. More slack makes the teams more even (more stealth) but hides fewer bits (less room).

Real numbers from `ml/artifacts/slack_sweep.json` (the same for the `global` and `context` models):

| Slack (bits) | Worst unevenness (bits) | Bits hidden per site (average) |
|---|---|---|
| 0 | 8.83 | 1.56 |
| 2 | 3.99 | 1.19 |
| 4 | 1.99 | 0.82 |
| 6 (the default) | 0.005 | 0.46 |
| 8 | 0.0004 | 0.09 (only 4 of the 18 amino acids can still carry bits) |
| 10 and up | 0 | 0 (nothing can be hidden) |

So there is a trade: more stealth costs room. The default slack is 6 (`DEFAULT_SLACK_BITS` in `dpe.py`).

### 5b. The detective test (stealth check)

How do we know the hidden changes look natural? We hire **detectives** (also machine-learning models). Their job is to look at a gene and say "real" or "stamped".

There are two detectives:

- **k-mer detector.** It counts how often short DNA snippets appear (snippets of length 3, 4 and 6) and feeds those counts into a boosted-trees classifier (XGBoost).
- **CNN detector.** A small neural network that slides across the DNA 256 letters at a time.

The test is run in two ways:

1. **Naive detective.** Trained to spot a crude "always pick the rarest spelling" cheat. This is easy to fool, so a pass here means little.
2. **Informed detective (the fair test).** It knows exactly how HelixSign works and gets many stamped examples to study. It does *not* know the secret key. Examples used for practice and the final exam come from different genes and different keys.

The score is **AUC**. Think of it as a detective's grade:

```
  AUC 0.5  = coin flip, cannot tell      (perfect stealth)
  AUC 1.0  = always right                (no stealth at all)
```

**On the website.** The backend's stealth check (`backend/src/services/stealthService.ts`) takes one sequence and reports what both detectors think of it, next to the saved benchmark numbers. It deliberately does not invent a per-sequence AUC (the code comments say the old formula was not a real AUC and was removed). If the ML service is not running, the backend uses a made-up stub and marks the answer `synthetic-stub`.

### 5c. Is there a GAN or an adversarial part? Exactly what the code has

**Short answer: no GAN is in the code.**

- The detectives are *separate* models that only check the result. They do not train the embedder against themselves. No code trains a generator against a discriminator.
- The planning documents (`docs/guides/01-PRD.md`, `02-TRD.md`, `05-ML_DATA_GUIDE.md`) describe a WGAN-GP "realism refiner" and a file `training/train_refiner.py`. That file **does not exist** in `ml/training/`. The docs themselves call it an optional upgrade ("if time permits").
- The only trace in code is one docstring line in `ml/genestamp_ml/detectors/cnn_detector.py` that says the CNN is "held out from WGAN-GP refiner training". No such training exists.

What *is* adversarial is the **evaluation**: an informed detective plays the attacker (the "warden"). That is a test, not a training game.

> **For grown-ups**
> Threat model: a Kerckhoffs informed warden (knows the algorithm and stamped samples, not the key). Code: `ml/training/informed_warden.py` (schemes `naive`, `helixsign`, `dpe_global`, `dpe_gene`, `dpe_context`, `dpe_neural`), `ml/genestamp_ml/detectors/kmer_detector.py` (k = 3, 4, 6; XGBoost with 200 trees, depth 6 per the paper), `ml/genestamp_ml/detectors/cnn_detector.py`. The DPE grouping follows the ADG construction (Zhang et al., cited in the paper). Block sizes: a block grows until it has at least 256 outcomes, capped at 10 sites (`split_blocks`). Groups are built by longest-processing-time greedy (`build_block_table`). `group_imbalance_report` measures the bound. Bits go to the group; `extract_dpe` needs no key. The ML service endpoints are `/ml/embed_dpe`, `/ml/extract_dpe`, `/ml/warden` in `ml/api/serve.py`.
>
> Two integration facts: (1) `embed_dpe_endpoint` only accepts modes `global`, `gene`, `context`, so the neural mode is not available over the API. (2) I found no call to `embed_dpe` or `extract_dpe` in `backend/src/`. The stealth service names the active embedder `'helixsign'`, which is the simple "rank-2" rule (`ml/genestamp_ml/embed.py`: bit 0 gives the most frequent synonym, bit 1 the second most frequent). So the live website pipeline uses the simple rule, and DPE and NMC are evaluated in the research code and paper. The code doesn't say whether a later step will switch the backend to DPE.

---

## 6. The secret key: why strangers cannot find or fake the signature

Remember the detective and the forger. The key has to stop two things.

### Hiding where the signature is

A gene has hundreds of spots that could carry bits. Which ones carry the signature? That is decided by shuffling all the possible spots, like shuffling a deck of cards, with a shuffle that only the key holder can repeat.

```
  secret master key ----> (HKDF: a key-maker machine) ----> a carrier key
  carrier key ----> (HMAC-DRBG: a random-number machine) ----> a shuffle order
  shuffle order ----> which spots carry the bits
```

- **HKDF** is a "key-maker". From one master secret it makes many different, unrelated keys. Changing a small label (for example the gene's length, or the owner's number) gives a completely different key.
- **HMAC** is a "tamper seal". It takes a message and a secret and produces a short code. Without the secret you cannot produce the correct code, and changing even one letter of the message changes the code.
- **HMAC-DRBG** here is a random-number machine built from HMAC. Given the same secret it gives the same shuffle, and without the secret the shuffle looks random.

So an outsider does not know which spots to read.

### Making the signature unforgeable

The hidden message is 64 bits:

```
  [ owner 16 bits ][ project 16 bits ][ batch 16 bits ][ seal 16 bits ]
```

The "seal" (a 16-bit chunk of an HMAC) is computed from the first three parts using a key made for that owner. To fake a signature for someone else, a forger needs a matching seal. Without the key they can only guess. A 16-bit seal has 65,536 possible values, so a blind guess is right about 1 time in 65,536 (my arithmetic, not a number from the paper).

### Surviving damage

Genes can pick up random typos. So the 64-bit message is first wrapped with **Reed-Solomon** error correction, which adds 8 extra bytes. The result is a 128-bit codeword that can fix up to 4 wrong bytes. It is like writing a message with extra check letters so you can repair smudged ones. The codeword is repeated across the carrier spots.

### The key inside DPE

In DPE, the key picks which member of the chosen team is written (step 4 in section 5a). Step 3, which team, carries the real message. That is why `extract_dpe` can read the message without the key, but a warden cannot predict which codon will appear. The code derives this choice with SHA-256 over the key plus a block number (`_key_uniform` in `dpe.py`). It is a keyed hash, not an HMAC call.

> **For grown-ups**
> `backend/src/core/crypto.ts`: `deriveOwnerKey` = HKDF-SHA256(master, salt = owner code, info `"HelixSign-Carrier-v1"`); `deriveCarrierKey` = HKDF-SHA256(master, salt `CARRIER_SALT`, info `"HelixSign-Carrier-v1|length=<n>"`); `hmacSha256`; `truncatedHmac16`; `createHmacDrbg`. `backend/src/core/carrier.ts` runs `shuffleInPlace` (Fisher-Yates) with the DRBG over `eligibleCodonIndices` and uses every eligible codon. `backend/src/core/payload.ts` packs owner / project / batch / MAC. `backend/src/core/ecc.ts` implements RS(16,8) over GF(256), polynomial 0x11D. The master key comes from `getMasterKey()`; there is a development fallback (`DEV_MASTER_KEY_SEED`), so check deployment config. `payload.ts` shows the owner code travels in the clear inside the payload. It is the MAC that stops forgery. The code doesn't say how an attacker who learns the owner code would fare beyond that. Indels (inserted or deleted letters) break the plain extraction (paper, noise table).

---

## 7. The paper's results, in plain words

Setting: *E. coli* K-12 genes. 568 held-out test genes. 64 carrier spots, slack 6. Three random repeats. AUC: 0.5 is a coin flip and 1.0 is always caught. "Informed" means the detective knows the method.

### Finding 1: the easy test is misleading

The simple "rank-2" rule (called `helixsign` in the code) looked invisible to a detective who was trained on the *wrong* cheat. The k-mer detective scored 0.4806, a coin flip. But a detective who was told how rank-2 works caught it at **0.9132**. So the easy test gives false comfort.

### Finding 2: DPE makes the detective's job much harder

Informed k-mer detective (and CNN detective), at 64 carriers:

| Scheme | k-mer AUC | CNN AUC |
|---|---|---|
| Naive "rarest spelling" | 0.9996 | 0.9736 |
| Rank-2 rule | 0.9132 | 0.7369 |
| DPE with genome-wide counts | 0.8032 | 0.6066 |
| DPE with the gene's own counts | 0.7962 | 0.5977 |
| DPE with previous-codon table | **0.7388** | **0.5590** |
| DPE with the neural NMC model | 0.7945 | 0.5854 |

The CNN detective is nearly fooled by the previous-codon DPE (0.5590). The k-mer detective still catches it more often than a coin flip (0.7388).

### Finding 3: the fancy neural model did not win

The neural NMC model learned slightly better (1.5302 vs 1.5349 bits per site), but the detective found it *easier* (0.7945) than the plain previous-codon table (0.7388). The paper says plainly that a better host model did not make the signature stealthier. It suggests the leftover clue is not the simple codon odds (it points to the group imbalance bound of about 0.005 bits being small). The code and paper do not say what the clue actually is.

### Finding 4: hide fewer bits, look more natural

Previous-codon DPE with the k-mer detective (one seed):

| Carrier spots | Informed AUC |
|---|---|
| 8 | 0.5204 |
| 16 | 0.5422 |
| 32 | 0.6117 |
| 64 | 0.7316 |
| 128 | 0.8501 |

With 8 spots it is almost a coin flip. With 128 it is easy to catch. Note that 0.7316 here and 0.7388 in the earlier table are for the same setup but different runs (one seed versus the average of three).

### Finding 5: typos are fine, inserted/deleted letters are not

If random letters get swapped, about 92.9 percent of the raw bits still read correctly even at 5 percent damage. But if letters are inserted or deleted, the reading frame slides and the plain reader gives up fast. At 0.1 percent insert-only damage only about 28 percent of bits come back. The paper says this needs a reference copy to fix.

### Other honest limits the paper lists

- Not tested on living cells. "Stealth" means "looks normal to two detectives". It does not mean the cell behaves identically.
- Only *E. coli* was tested.
- At slack 6, DPE hides about 0.46 bits per spot, so a full 128-bit codeword needs about 278 spots. Short genes may not fit.

> **For grown-ups**
> Source: `paper/main.tex` tables `warden_summary`, `sweep`, `noise`; raw data in `ml/artifacts/informed_warden_full.json`, `ml/artifacts/sweep_*.json`, `ml/artifacts/noise_benchmark.json`, `ml/artifacts/slack_sweep.json`. The DPE guarantee is a measured bound on group imbalance, not a proven undetectability result. The paper reports the NMC-DPE outcome as negative. The paper's abstract and setup say "2,400 training genes" while the NMC section and `nmc_training.json` say 2,655, which I could not reconcile. See the closing report.

---

## 8. Glossary

| Word | Kid meaning |
|---|---|
| **DNA** | A long string of the letters A, C, G, T. |
| **Codon** | A 3-letter word in DNA. |
| **Amino acid** | A building block a codon asks the cell to add. |
| **Protein** | A tiny machine built from amino acids. |
| **Synonymous codons** | Different spellings that mean the same amino acid. |
| **Carrier site** | A spot in the gene where a hidden bit is stored. |
| **Payload** | The secret message being hidden. |
| **Machine learning** | A computer learning a pattern from examples. |
| **Model** | The learned pattern-guesser. |
| **Parameters** | The inner knobs the model adjusts while learning. |
| **Loss** | A score of how wrong the model's guess was. |
| **Training / validation** | Practice examples / surprise-test examples. |
| **Transformer** | A model type that looks at every piece of the input and how they relate. |
| **Mask** | Hiding a piece and asking the model to guess it. |
| **Bits per site** | How surprised the model is per hidden spot. Lower is better. |
| **DPE** | The method that picks spellings so they match real-gene odds. |
| **Slack** | Unused room kept so the groups come out even. More slack, more stealth, less room. |
| **Warden / detective** | A model that tries to tell stamped genes from real ones. |
| **Informed warden** | A detective who knows the method but not the key. |
| **AUC** | A detective's grade. 0.5 is a coin flip, 1.0 is perfect. |
| **GAN** | Two models that compete (one forges, one detects). *Not used in HelixSign's code.* |
| **HKDF** | A machine that makes many different keys from one master secret. |
| **HMAC** | A secret-keyed tamper seal for a message. |
| **Reed-Solomon** | Extra check letters that let you repair damaged data. |
| **Indel** | A letter inserted or deleted (it shifts the reading frame). |

---

## 9. Quiz (8 questions)

**1. Why can HelixSign change a codon without changing the protein?**
Several codons are synonyms: they code for the same amino acid. Swapping one for another leaves the protein the same.

**2. In the NMC model's game, what is hidden and what is always shown?**
The spelling (the codon) of the carrier spots is hidden. The amino acid (the meaning) at every spot is always shown, along with the unchanged codons around.

**3. Why can the model never pick a spelling that changes the protein?**
Its outputs are blocked to only the synonyms of the right amino acid (the `aa_mask` in `nmc.py`).

**4. What does "slack" do?**
It leaves some bits unused so the groups come out more even. More slack gives more stealth and fewer hidden bits per spot.

**5. Is there a GAN in the HelixSign code?**
No. The planning docs describe a WGAN-GP refiner, but no such training code exists. The detectors only test the result.

**6. What does an AUC of 0.5 mean for a detective?**
It is a coin flip: the detective cannot tell stamped from real.

**7. Which scheme had the lowest k-mer AUC at 64 carriers, and what was it?**
DPE with the previous-codon table, at 0.7388 (informed k-mer detective). The neural NMC version was higher, 0.7945.

**8. How does the secret key protect the signature?**
It decides, through HKDF and an HMAC-based shuffle, which spots carry bits, so outsiders do not know where to look. It also makes the 16-bit HMAC seal, which an outsider cannot compute for a forged owner. (And in DPE it picks which member of the chosen group is written.)
