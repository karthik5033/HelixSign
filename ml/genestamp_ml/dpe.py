"""
dpe.py — Distribution-Preserving Embedder (DPE) for synonymous DNA watermarking.

Why this exists
---------------
``embed.py`` maps bit 0 -> most-frequent synonymous codon and bit 1 -> second
most-frequent.  That collapses every synonymous family onto two codons, which
is a large, learnable codon-usage anomaly: an adversary who knows the algorithm
and holds stamped samples (an "informed warden") separates stamped from native
sequences at AUC ~0.91 (see ``training/informed_warden.py``).

DPE instead *samples* the carrier codons so that their distribution matches the
host's own distribution.  Stealth becomes a property of the construction rather
than an observation about two detectors we happened to train.

Method: keyed group-balanced coding
-----------------------------------
Exactly distribution-preserving *and* losslessly decodable *and* stateless is
impossible unless the target distribution is dyadic (every probability a power
of two), because an injective per-site code is a prefix code and Kraft's
equality then forces it.  Plain arithmetic coding buys exactness by being
stateful across the whole gene -- but then one mutation destroys every
downstream bit, which is fatal in a biological channel.

DPE takes the third option, the grouping construction used by provably secure
generative steganography (ADG, Zhang et al., IEEE TIFS 2021), applied to the
synonymous codon manifold:

1.  Carrier sites are processed in blocks.  A block's outcome alphabet is every
    combination of synonymous codons for its sites, each with the host
    probability of that combination.
2.  Those outcomes are partitioned into ``2**t`` groups of as-near-equal
    probability mass as possible (longest-processing-time greedy).
3.  ``t`` payload bits select the group -- this is what the decoder reads back,
    so decoding is exact and depends on nothing outside the block.
4.  The *key* selects which outcome inside the group is emitted, drawn
    proportional to the host probabilities renormalised within the group.

A warden without the key sees a block outcome with probability
``2**-t * p_o / W_g``, which equals the host probability ``p_o`` exactly when
every group mass ``W_g`` equals ``2**-t``.  The residual is bounded by the
worst group imbalance, which :func:`group_imbalance_report` measures -- so the
security claim is a measured bound, not a detector AUC.

Blocks are independent, so a mutation damages one block and the payload-level
Reed-Solomon code sees a bounded erasure.

Which distribution to match
---------------------------
Three choices (plus an optional neural model), increasingly strong, selected by :func:`build_model`:

``global``
    Genome-wide frequency per synonymous family.  Matches first-order codon
    usage only.

``gene``
    The gene's own codon usage, counted at the sites embedding does *not*
    touch -- so encoder and decoder compute the same thing with no side
    channel.  Real genes are not i.i.d. draws from the genome-wide table.

``context``
    P(codon | previous codon), from the host dicodon table built by
    ``training/build_dicodon.py``, smoothed toward the gene-conditional
    distribution.  A k-mer detector reads codon context, so preserving only
    the marginals leaves a signal; this closes it.  Encoder and decoder both
    condition on the *stamped* preceding codon, so they stay in step.

``neural``
    A Transformer masked-codon model (``genestamp_ml.nmc``) that predicts each
    carrier site's synonymous distribution from the protein sequence and all
    non-carrier codons in a single pass.

Self-test: ``python -m genestamp_ml.dpe``
"""
import hashlib
import json
from math import log2
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from .bio import assert_protein_identity, load_codon_usage

try:
    from .nmc import (
        DEFAULT_CHECKPOINT_PATH as NMC_PATH,
        MaskedCodonModel,
        NeuralFamilyModel,
    )
except ImportError:  # pragma: no cover - torch optional for count-table modes
    NMC_PATH = Path(__file__).parent.parent / "artifacts" / "nmc" / "nmc.pt"
    MaskedCodonModel = None  # type: ignore[assignment,misc]
    NeuralFamilyModel = None  # type: ignore[assignment,misc]

# A block grows until it has at least this many possible codon combinations,
# so there are enough outcomes to spread across the groups and balance them.
DEFAULT_MIN_OUTCOMES = 256

# Hard cap on block length: a mutation damages at most this many carrier sites.
DEFAULT_MAX_BLOCK = 10

# Bits of headroom left unused in each block.  The block could carry
# log2(outcomes) bits; it carries log2(outcomes) - slack.  The unused headroom
# is what lets every group hold enough outcomes to reach equal mass, so this is
# the stealth/capacity dial: 0 is maximum rate and no stealth, large is
# near-exact distribution preservation at a lower rate.
DEFAULT_SLACK_BITS = 6

# Weight of the genome-wide prior when estimating a gene-conditional
# distribution; counts from the gene itself are added on top.
GENE_PRIOR_WEIGHT = 8.0

# Weight of the context-free distribution when conditioning on the previous
# codon; dicodon counts are added on top.
CONTEXT_PRIOR_WEIGHT = 16.0

DICODON_PATH = Path(__file__).parent.parent / "artifacts" / "dicodon_ecoli.json"

Family = List[Tuple[str, float]]
Dist = Dict[str, Family]

# How each site in a block learns its preceding codon: either a codon fixed
# before the block ran, or the choice made at an earlier site of the same block.
PrevSource = Tuple[str, object]  # ("fixed", codon|None) | ("block", index)


class DpeError(RuntimeError):
    """Raised when the bitstream is exhausted or a sequence cannot be coded."""


# ---------------------------------------------------------------------------
# Distributions over synonymous families
# ---------------------------------------------------------------------------

def global_family_dist(codon_usage: dict) -> Dist:
    """Genome-wide distribution over each synonymous family.

    Returns ``{amino_acid: [(codon, probability), ...]}`` for amino acids with
    at least two synonymous codons.  Codon order is sorted so encoder and
    decoder enumerate outcomes identically.
    """
    codon_table = codon_usage.get("codon_table", {})
    groups = codon_usage.get("synonymous_groups", {})

    dist: Dist = {}
    for aa in codon_usage.get("eligible_amino_acids", []):
        codons = sorted(groups.get(aa, []))
        if len(codons) < 2:
            continue
        # Floor at 1 so no codon is unreachable (probability 0).
        counts = [max(1, int(codon_table.get(c, {}).get("count", 0))) for c in codons]
        total = float(sum(counts))
        dist[aa] = [(c, n / total) for c, n in zip(codons, counts)]
    return dist


def gene_family_dist(
    codons: Sequence[str],
    carrier_positions: Iterable[int],
    codon_usage: dict,
    prior_weight: float = GENE_PRIOR_WEIGHT,
) -> Dist:
    """Gene-conditional family distribution, counted at NON-carrier sites only.

    Embedding never alters non-carrier sites, so the original and the stamped
    sequence give identical counts here and the decoder reproduces this
    distribution exactly.  Counts are smoothed toward the genome-wide
    distribution, so a family the gene barely uses falls back to the genome.
    """
    prior = global_family_dist(codon_usage)
    codon_table = codon_usage.get("codon_table", {})
    carrier = set(carrier_positions)

    observed: Dict[str, Dict[str, int]] = {}
    for idx, codon in enumerate(codons):
        if idx in carrier:
            continue
        aa = codon_table.get(codon, {}).get("amino_acid")
        if aa in prior:
            fam = observed.setdefault(aa, {})
            fam[codon] = fam.get(codon, 0) + 1

    dist: Dist = {}
    for aa, codon_probs in prior.items():
        counts = observed.get(aa, {})
        weights = [prior_weight * p + counts.get(c, 0) for c, p in codon_probs]
        total = sum(weights)
        dist[aa] = [(c, w / total) for (c, _), w in zip(codon_probs, weights)]
    return dist


def load_dicodon(path: Path = DICODON_PATH) -> Optional[Dict[str, Dict[str, int]]]:
    """Host P(codon | previous codon) counts, or None if not built yet."""
    if not path.exists():
        return None
    with open(path) as fh:
        return json.load(fh).get("counts")


def family_entropy_bits(dist: Dist) -> Dict[str, float]:
    """Shannon entropy in bits of each family -- the per-site capacity bound."""
    return {
        aa: -sum(p * log2(p) for _, p in probs if p > 0)
        for aa, probs in dist.items()
    }


class CodonModel:
    """The host distribution the embedder has to imitate."""

    def __init__(
        self,
        base: Dist,
        dicodon: Optional[Dict[str, Dict[str, int]]] = None,
        context_weight: float = CONTEXT_PRIOR_WEIGHT,
    ) -> None:
        self.base = base
        self.dicodon = dicodon
        self.context_weight = context_weight
        self._cache: Dict[Tuple[str, Optional[str]], Family] = {}

    def families(self) -> Iterable[str]:
        return self.base.keys()

    def size(self, aa: str) -> int:
        return len(self.base[aa])

    def family(self, aa: str, prev: Optional[str]) -> Family:
        """Distribution over the synonymous codons of *aa* after codon *prev*."""
        if self.dicodon is None or prev is None:
            return self.base[aa]
        key = (aa, prev)
        hit = self._cache.get(key)
        if hit is not None:
            return hit
        ctx = self.dicodon.get(prev)
        if not ctx:
            self._cache[key] = self.base[aa]
            return self.base[aa]
        weights = [self.context_weight * p + ctx.get(c, 0)
                   for c, p in self.base[aa]]
        total = sum(weights)
        fam = [(c, w / total) for (c, _), w in zip(self.base[aa], weights)]
        self._cache[key] = fam
        return fam


def build_model(
    codon_usage: dict,
    codons: Optional[Sequence[str]] = None,
    carrier_positions: Iterable[int] = (),
    mode: str = "context",
    dicodon: Optional[Dict[str, Dict[str, int]]] = None,
    nmc_model: Optional[Any] = None,
) -> CodonModel:
    """Build the host model.  *mode* is ``global``, ``gene``, ``context`` or ``neural``."""
    if mode not in ("global", "gene", "context", "neural"):
        raise ValueError(f"unknown mode {mode!r}")
    if mode == "neural":
        if NeuralFamilyModel is None:
            raise DpeError("mode='neural' requires PyTorch (genestamp_ml.nmc unavailable)")
        carriers = list(carrier_positions)
        if isinstance(nmc_model, NeuralFamilyModel):
            neural = nmc_model
        elif MaskedCodonModel is not None and isinstance(nmc_model, MaskedCodonModel):
            neural = NeuralFamilyModel(nmc_model, codon_usage)
        else:
            ckpt_path = Path(nmc_model) if nmc_model is not None else NMC_PATH
            if not ckpt_path.exists():
                raise DpeError(
                    f"mode='neural' needs {ckpt_path}; "
                    "run training/train_nmc.py first"
                )
            neural = NeuralFamilyModel.from_checkpoint(ckpt_path, codon_usage)
        if codons is not None:
            neural.predict_gene(codons, carriers)
        return neural  # type: ignore[return-value]
    if mode == "global" or codons is None:
        base = global_family_dist(codon_usage)
    else:
        base = gene_family_dist(codons, carrier_positions, codon_usage)
    ctx = None
    if mode == "context":
        ctx = dicodon if dicodon is not None else load_dicodon()
        if ctx is None:
            raise DpeError(
                "mode='context' needs artifacts/dicodon_ecoli.json; "
                "run training/build_dicodon.py first"
            )
    return CodonModel(base, ctx)


# ---------------------------------------------------------------------------
# Block coding tables
# ---------------------------------------------------------------------------

def split_blocks(
    family_sizes: Sequence[int],
    min_outcomes: int = DEFAULT_MIN_OUTCOMES,
    max_block: int = DEFAULT_MAX_BLOCK,
) -> List[int]:
    """Block lengths over consecutive carrier sites.

    A block grows until it has *min_outcomes* codon combinations or reaches
    *max_block* sites.  Boundaries depend only on how degenerate each site's
    amino acid is, and amino acids are invariant under embedding, so encoder
    and decoder derive identical boundaries.
    """
    lengths: List[int] = []
    outcomes, length = 1, 0
    for k in family_sizes:
        outcomes *= max(1, k)
        length += 1
        if outcomes >= min_outcomes or length >= max_block:
            lengths.append(length)
            outcomes, length = 1, 0
    if length:
        lengths.append(length)
    return lengths


def build_block_table(
    model: CodonModel,
    aas: Sequence[str],
    prev_sources: Sequence[PrevSource],
    slack_bits: int = DEFAULT_SLACK_BITS,
) -> Tuple[int, List[Tuple[Tuple[str, ...], float, int]], List[float]]:
    """Enumerate a block's outcomes and partition them into balanced groups.

    Returns ``(t, outcomes, group_masses)`` where *outcomes* is
    ``[(codon_tuple, probability, group_index), ...]`` and ``2**t`` is the
    number of groups.  Probabilities chain through the block, so a site whose
    predecessor is also in the block is conditioned on it.
    """
    outcomes: List[Tuple[Tuple[str, ...], float]] = []

    def walk(i: int, chosen: List[str], prob: float) -> None:
        if i == len(aas):
            outcomes.append((tuple(chosen), prob))
            return
        kind, ref = prev_sources[i]
        prev = chosen[ref] if kind == "block" else ref  # type: ignore[index]
        for codon, p in model.family(aas[i], prev):  # type: ignore[arg-type]
            chosen.append(codon)
            walk(i + 1, chosen, prob * p)
            chosen.pop()

    walk(0, [], 1.0)

    n = len(outcomes)
    t = max(0, int(log2(n)) - slack_bits) if n >= 2 else 0
    n_groups = 1 << t

    outcomes.sort(key=lambda item: (-item[1], item[0]))

    # Longest-processing-time greedy: heaviest outcome to the lightest group.
    # Seed every group first, or a group could end up empty and its bit
    # pattern unencodable.
    masses = [0.0] * n_groups
    assigned: List[Tuple[Tuple[str, ...], float, int]] = []
    for i, (codons, prob) in enumerate(outcomes):
        g = i if i < n_groups else min(range(n_groups), key=lambda j: masses[j])
        masses[g] += prob
        assigned.append((codons, prob, g))

    return t, assigned, masses


def group_imbalance_report(
    model: CodonModel,
    slack_bits: int = DEFAULT_SLACK_BITS,
    min_outcomes: int = DEFAULT_MIN_OUTCOMES,
    max_block: int = DEFAULT_MAX_BLOCK,
) -> dict:
    """Worst group-mass imbalance: the distribution-preservation bound.

    A warden sees outcome *o* with probability ``2**-t * p_o / W_g`` instead of
    ``p_o``, so ``max |log2(W_g * 2**t)|`` bounds how far the stamped
    distribution can sit from the host's.  Measured on homogeneous blocks, one
    per synonymous family, which bracket the mixed cases.
    """
    worst, worst_fam = 0.0, ""
    devs: List[float] = []
    rates: List[float] = []
    for aa in sorted(model.families()):
        k = model.size(aa)
        length = split_blocks([k] * (max_block * 2), min_outcomes, max_block)[0]
        t, _, masses = build_block_table(
            model, [aa] * length, [("fixed", None)] * length, slack_bits)
        rates.append(t / length)
        if t == 0:
            continue
        dev = max(abs(log2(m * (1 << t))) for m in masses if m > 0)
        devs.append(dev)
        if dev > worst:
            worst, worst_fam = dev, aa
    return {
        "slack_bits": slack_bits,
        "min_outcomes": min_outcomes,
        "worst_log2_deviation": worst,
        "worst_family": worst_fam,
        "mean_log2_deviation": sum(devs) / len(devs) if devs else 0.0,
        "mean_bits_per_site": sum(rates) / len(rates) if rates else 0.0,
        "n_families": len(devs),
    }


# ---------------------------------------------------------------------------
# Embed / extract
# ---------------------------------------------------------------------------

def _key_uniform(key: bytes, block_index: int) -> float:
    """Keyed uniform in [0, 1) for one block; the warden cannot predict it."""
    digest = hashlib.sha256(key + b"|dpe|" + str(block_index).encode()).digest()
    return int.from_bytes(digest[:8], "big") / float(1 << 64)


def _prepare(
    dna: str,
    carrier_positions: Sequence[int],
    codon_usage: dict,
    mode: str,
    dicodon: Optional[Dict[str, Dict[str, int]]],
    nmc_model: Optional[Any] = None,
) -> Tuple[List[str], List[int], CodonModel, dict]:
    dna = dna.upper()
    num_codons = len(dna) // 3
    codons = [dna[i * 3:(i + 1) * 3] for i in range(num_codons)]
    codon_table = codon_usage.get("codon_table", {})

    positions = sorted({p for p in carrier_positions if 0 <= p < num_codons})
    model = build_model(
        codon_usage, codons, positions, mode, dicodon, nmc_model=nmc_model
    )
    usable = [p for p in positions
              if codon_table.get(codons[p], {}).get("amino_acid") in model.base]
    return codons, usable, model, codon_table


def _prev_sources(
    chunk: Sequence[int],
    codons: Sequence[str],
    model: Optional[object] = None,
) -> List[PrevSource]:
    """Where each site in the block reads its preceding codon from."""
    # NeuralFamilyModel predicts per-position from all non-carrier context at
    # once, so key on the codon position through the existing `prev` slot.
    if NeuralFamilyModel is not None and isinstance(model, NeuralFamilyModel):
        return [("fixed", pos) for pos in chunk]
    sources: List[PrevSource] = []
    for j, pos in enumerate(chunk):
        if j > 0 and chunk[j - 1] == pos - 1:
            sources.append(("block", j - 1))
        else:
            sources.append(("fixed", codons[pos - 1] if pos > 0 else None))
    return sources


def select_spaced_carriers(
    eligible: Sequence[int],
    key: bytes,
    max_carriers: int,
    min_gap: int = 2,
) -> List[int]:
    """Deterministically select up to *max_carriers* spaced at least *min_gap* codons apart."""
    scored = []
    for pos in eligible:
        digest = hashlib.sha256(key + pos.to_bytes(4, "big")).digest()
        scored.append((digest, pos))
    scored.sort(key=lambda item: (item[0], item[1]))
    chosen: List[int] = []
    for _, pos in scored:
        if all(abs(pos - c) >= min_gap for c in chosen):
            chosen.append(pos)
            if len(chosen) >= max_carriers:
                break
    return sorted(chosen)


def embed_dpe(
    dna: str,
    bits: Sequence[int],
    carrier_positions: Sequence[int],
    codon_usage: dict,
    key: bytes = b"",
    mode: str = "context",
    slack_bits: int = DEFAULT_SLACK_BITS,
    min_outcomes: int = DEFAULT_MIN_OUTCOMES,
    max_block: int = DEFAULT_MAX_BLOCK,
    dicodon: Optional[Dict[str, Dict[str, int]]] = None,
    nmc_model: Optional[Any] = None,
    min_codon_pos: int = 0,
    max_homopolymer_retry: int = 0,
    avoid_forbidden_motifs: bool = False,
) -> Tuple[str, int, List[dict]]:
    """Embed *bits* into *carrier_positions* by host-distribution sampling.

    Args:
        dna: CDS, uppercase ACGT, length divisible by 3.
        bits: Uniform (keyed/encrypted) payload bits.  Consumption is variable;
            supply more than you expect to need.
        carrier_positions: Codon indices from the key schedule.
        codon_usage: Table from :func:`~bio.load_codon_usage`.
        key: Secret that picks the emitted codon within the chosen group.
        mode: Host model -- ``global``, ``gene``, ``context`` or ``neural``.
        slack_bits: Stealth/capacity dial; higher is stealthier and lower rate.
        min_outcomes: Grow each block until it has this many combinations.
        max_block: Cap on carrier sites per block (mutation blast radius).
        dicodon: Optional preloaded dicodon count table for ``mode='context'``.
        nmc_model: Optional ``NeuralFamilyModel``, ``MaskedCodonModel``, or
            checkpoint path for ``mode='neural'``.
        min_codon_pos: Optional 5'-ramp protection (skip carriers with index < min_codon_pos).
        max_homopolymer_retry: Optional keyed sub-draw retries to avoid >4 bp homopolymers.
        avoid_forbidden_motifs: When True with retries > 0, also avoid restriction/SD motifs.

    Returns:
        ``(stamped_dna, bits_consumed, mutations)``.

    Raises:
        DpeError: If *bits* runs out before every carrier block is coded.
    """
    filtered_positions = (
        [p for p in carrier_positions if p >= min_codon_pos]
        if min_codon_pos > 0
        else carrier_positions
    )
    codons, usable, model, codon_table = _prepare(
        dna, filtered_positions, codon_usage, mode, dicodon, nmc_model=nmc_model)

    out = list(codons)
    mutations: List[dict] = []
    ptr = 0

    from .bio import count_forbidden_motifs, max_homopolymer_run

    sizes = [model.size(codon_table[out[p]]["amino_acid"]) for p in usable]
    cursor = 0
    for b_idx, length in enumerate(split_blocks(sizes, min_outcomes, max_block)):
        chunk = usable[cursor:cursor + length]
        cursor += length

        aas = [codon_table[out[p]]["amino_acid"] for p in chunk]
        t, outcomes, _masses = build_block_table(
            model, aas, _prev_sources(chunk, out, model), slack_bits)
        if t == 0:
            continue

        if ptr + t > len(bits):
            raise DpeError(
                f"bitstream exhausted after {ptr} bits; supply more bits "
                f"or fewer carrier sites"
            )
        group = 0
        for bit in bits[ptr:ptr + t]:
            group = (group << 1) | (1 if bit else 0)
        ptr += t

        # Keyed draw inside the group, proportional to host probability.
        members = [(c, p) for c, p, g in outcomes if g == group]
        if not members:
            raise DpeError(f"group {group} is empty; block table is malformed")
        total_p = sum(p for _, p in members)

        def _draw_for_seed(seed_idx: int) -> tuple[str, ...]:
            target = _key_uniform(key, seed_idx) * total_p
            acc = 0.0
            picked = members[-1][0]
            for codons_tuple, p in members:
                acc += p
                if target < acc:
                    picked = codons_tuple
                    break
            return picked

        chosen = _draw_for_seed(b_idx)
        if max_homopolymer_retry > 0 or avoid_forbidden_motifs:
            retries = max(1, max_homopolymer_retry)
            for attempt in range(retries + 1):
                cand = _draw_for_seed(b_idx if attempt == 0 else b_idx * 97 + attempt)
                hp_bad = False
                motif_bad = False
                # Check local 5-codon window around each modified site in chunk
                # so distant pre-existing homopolymers/motifs do not mask local checks.
                for pos, codon in zip(chunk, cand):
                    lo = max(0, pos - 2)
                    hi = min(len(out), pos + 3)
                    win = list(out[lo:hi])
                    win[pos - lo] = codon
                    win_dna = "".join(win)
                    if max_homopolymer_retry > 0 and max_homopolymer_run(win_dna) > 4:
                        hp_bad = True
                    if avoid_forbidden_motifs and count_forbidden_motifs(win_dna)["total"] > 0:
                        motif_bad = True
                if not hp_bad and not motif_bad:
                    chosen = cand
                    break

        for pos, codon in zip(chunk, chosen):
            if codon != out[pos]:
                mutations.append({
                    "codonIndex": pos,
                    "fromCodon": out[pos],
                    "toCodon": codon,
                    "aminoAcid": codon_table[out[pos]]["amino_acid"],
                })
                out[pos] = codon

    stamped = "".join(out)
    assert_protein_identity(dna, stamped)
    return stamped, ptr, mutations


def extract_dpe(
    stamped_dna: str,
    carrier_positions: Sequence[int],
    codon_usage: dict,
    mode: str = "context",
    slack_bits: int = DEFAULT_SLACK_BITS,
    min_outcomes: int = DEFAULT_MIN_OUTCOMES,
    max_block: int = DEFAULT_MAX_BLOCK,
    dicodon: Optional[Dict[str, Dict[str, int]]] = None,
    nmc_model: Optional[Any] = None,
) -> List[int]:
    """Recover the bitstream :func:`embed_dpe` consumed.  The key is not needed."""
    codons, usable, model, codon_table = _prepare(
        stamped_dna, carrier_positions, codon_usage, mode, dicodon, nmc_model=nmc_model)

    bits: List[int] = []
    sizes = [model.size(codon_table[codons[p]]["amino_acid"]) for p in usable]
    cursor = 0
    for length in split_blocks(sizes, min_outcomes, max_block):
        chunk = usable[cursor:cursor + length]
        cursor += length

        aas = [codon_table[codons[p]]["amino_acid"] for p in chunk]
        t, outcomes, _ = build_block_table(
            model, aas, _prev_sources(chunk, codons, model), slack_bits)
        if t == 0:
            continue

        observed = tuple(codons[p] for p in chunk)
        for codons_tuple, _p, g in outcomes:
            if codons_tuple == observed:
                bits.extend((g >> (t - 1 - i)) & 1 for i in range(t))
                break
        else:
            raise DpeError(f"observed block {observed} is not in the outcome table")

    return bits


# ---------------------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------------------

def _load_fasta(path: Path) -> List[str]:
    seqs: List[str] = []
    cur: List[str] = []
    for line in path.read_text().splitlines():
        if line.startswith(">"):
            if cur:
                seqs.append("".join(cur))
            cur = []
        else:
            cur.append(line.strip().upper())
    if cur:
        seqs.append("".join(cur))
    return seqs


def _self_test() -> None:
    import random

    from .embed import find_eligible_positions

    codon_usage = load_codon_usage()
    fasta = Path(__file__).parent.parent / "data" / "test_genes.fasta"
    seqs = [s for s in _load_fasta(fasta)
            if len(s) >= 300 and len(s) % 3 == 0 and set(s) <= set("ACGT")]
    assert seqs, "no usable test sequences found"

    have_dicodon = load_dicodon() is not None
    modes = ["global", "gene"] + (["context"] if have_dicodon else [])
    if not have_dicodon:
        print("  [skip] mode='context': run training/build_dicodon.py first")

    rng = random.Random(7)
    checked = 0
    for mode in modes:
        for seq in seqs[:4]:
            eligible = find_eligible_positions(seq, codon_usage)
            if len(eligible) < 32:
                continue
            carriers = sorted(rng.sample(eligible, min(64, len(eligible))))
            payload = [rng.randint(0, 1) for _ in range(512)]
            key = bytes(rng.randrange(256) for _ in range(16))

            stamped, used, muts = embed_dpe(
                seq, payload, carriers, codon_usage, key=key, mode=mode)
            recovered = extract_dpe(stamped, carriers, codon_usage, mode=mode)

            assert recovered == payload[:used], (
                f"round-trip failed (mode={mode}): "
                f"consumed {used}, recovered {len(recovered)}"
            )
            assert len(stamped) == len(seq)
            checked += 1
            print(f"  ok mode={mode:<8} carriers={len(carriers):3d} "
                  f"bits={used:3d} ({used / len(carriers):.2f}/site) "
                  f"changed={len(muts):3d}")

    assert checked, "no sequence was long enough to test"

    model = build_model(codon_usage, mode="global")
    ent = family_entropy_bits(model.base)
    print(f"\n  synonymous entropy: {sum(ent.values()) / len(ent):.3f} bits/site "
          f"mean over {len(ent)} families")
    print("  stealth/capacity dial:")
    for slack in (0, 2, 4, 6, 8):
        rep = group_imbalance_report(model, slack_bits=slack)
        print(f"    slack={slack}  worst dev {rep['worst_log2_deviation']:.4f} bits"
              f"  mean dev {rep['mean_log2_deviation']:.4f}"
              f"  rate {rep['mean_bits_per_site']:.3f} bits/site")
    print(f"  {checked} round-trips passed")


if __name__ == "__main__":
    _self_test()
