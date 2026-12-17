"""
sync_hedges.py — C1: Synchronization-Robust Codon Watermarking.

Combines:
1. Content-anchored carrier selection: derives carrier priority from a keyed
   HMAC-SHA256 hash of each site's local 5-amino-acid context (invariant under
   synonymous substitution, only locally perturbed by indels).
2. HEDGES-style indel-correcting inner code (Press & Hawkins, PNAS 2020):
   modulates each bit with a keyed convolutional PRF over (bit_index, prev_bits)
   and decodes via a beam search over (bit_index, nt_pos, prev_bits_state) that
   scores substitutions, 1-base insertions, and 1-base deletions without needing
   a reference sequence.
3. Optional RS(16,8) outer code over GF(256) (using reedsolo or pure-Python GF256)
   for post-ECC payload recovery.
"""
from __future__ import annotations

import hashlib
import hmac
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple, Union

from Bio.Data import CodonTable

from .embed import get_synonymous_map as rank_codons_by_frequency

_TABLE_11 = CodonTable.unambiguous_dna_by_id[11]
CODON_TO_AA: Dict[str, str] = {**_TABLE_11.forward_table, **{s: "*" for s in _TABLE_11.stop_codons}}

# ---------------------------------------------------------------------------
# Pure-Python GF(256) Reed-Solomon RS(16, 8) (matches backend/src/core/ecc.ts)
# ---------------------------------------------------------------------------
_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _gf_div(a: int, b: int) -> int:
    if b == 0:
        raise ZeroDivisionError("GF(256) division by zero")
    if a == 0:
        return 0
    return _GF_EXP[(_GF_LOG[a] + 255 - _GF_LOG[b]) % 255]


def _gf_poly_mul(p: List[int], q: List[int]) -> List[int]:
    r = [0] * (len(p) + len(q) - 1)
    for j, qj in enumerate(q):
        for i, pi in enumerate(p):
            r[i + j] ^= _gf_mul(pi, qj)
    return r


def _gf_poly_eval(p: List[int], x: int) -> int:
    y = p[0]
    for c in p[1:]:
        y = _gf_mul(y, x) ^ c
    return y


def _rs_gen_poly(nsym: int = 8) -> List[int]:
    g = [1]
    for i in range(nsym):
        g = _gf_poly_mul(g, [1, _GF_EXP[i]])
    return g


_RS_GEN_8 = _rs_gen_poly(8)


def rs_encode_16_8(data: bytes) -> bytes:
    """Systematic RS(16, 8) over GF(256), matching backend/src/core/ecc.ts."""
    if len(data) != 8:
        raise ValueError(f"Expected 8 data bytes, got {len(data)}")
    msg = list(data) + [0] * 8
    for i in range(8):
        coef = msg[i]
        if coef != 0:
            for j in range(1, len(_RS_GEN_8)):
                msg[i + j] ^= _gf_mul(_RS_GEN_8[j], coef)
    return bytes(data) + bytes(msg[8:])


def rs_decode_16_8(codeword: bytes, erasures: Optional[Sequence[int]] = None) -> Optional[bytes]:
    """Decode a 16-byte RS(16,8) codeword with optional known erasure byte indices (0..15).

    Supports up to t errors and e erasures with 2*t + e <= 8.
    """
    if len(codeword) != 16:
        return None
    erase_pos = sorted({int(p) for p in (erasures or []) if 0 <= int(p) < 16})
    if len(erase_pos) > 8:
        return None

    msg = list(codeword)
    for p in erase_pos:
        msg[p] = 0

    synd = [_gf_poly_eval(msg, _GF_EXP[i]) for i in range(8)]
    if max(synd) == 0:
        return bytes(msg[:8])

    # Build erasure locator polynomial Lambda_e(x) = prod(1 - X_p * x) in ascending order
    erase_loc = [1]
    for p in erase_pos:
        xi = _GF_EXP[(15 - p) % 255]
        erase_loc = _gf_poly_mul(erase_loc, [1, xi])

    # Forney syndromes: F(x) = synd(x) * erase_loc(x) mod x^8, shifted by len(erase_pos)
    fsynd = [0] * 8
    for i in range(8):
        s = 0
        for j in range(min(i + 1, len(erase_loc))):
            s ^= _gf_mul(erase_loc[j], synd[i - j])
        fsynd[i] = s

    n_erase = len(erase_pos)
    rem_synd = fsynd[n_erase:]  # length = 8 - n_erase
    err_loc = [1]
    old_loc = [1]
    for i in range(len(rem_synd)):
        delta = rem_synd[i]
        for j in range(1, len(err_loc)):
            delta ^= _gf_mul(err_loc[j], rem_synd[i - j])
        old_loc.insert(0, 0)
        if delta != 0:
            if len(old_loc) > len(err_loc):
                new_loc = [_gf_mul(c, delta) for c in old_loc]
                old_loc = [_gf_mul(c, _gf_div(1, delta)) for c in err_loc]
                err_loc = new_loc
            for k in range(len(old_loc)):
                err_loc[k] ^= _gf_mul(old_loc[k], delta)

    n_err = len(err_loc) - 1
    if 2 * n_err + n_erase > 8:
        return None

    # Combined locator = err_loc * erase_loc (ascending order)
    total_loc = _gf_poly_mul(err_loc, erase_loc)

    # Chien search on err_loc to find unknown error positions
    err_pos: List[int] = []
    if n_err > 0:
        for pos in range(16):
            if pos in erase_pos:
                continue
            xi_inv = _GF_EXP[(255 - (15 - pos)) % 255]
            val = 0
            xp = 1
            for c in err_loc:
                val ^= _gf_mul(c, xp)
                xp = _gf_mul(xp, xi_inv)
            if val == 0:
                err_pos.append(pos)
        if len(err_pos) != n_err:
            return None

    all_pos = sorted(set(erase_pos) | set(err_pos))
    if not all_pos:
        return None

    # Error evaluator Omega(x) = synd(x) * total_loc(x) mod x^8
    omega = [0] * 8
    for i in range(8):
        s = 0
        for j in range(min(i + 1, len(total_loc))):
            s ^= _gf_mul(total_loc[j], synd[i - j])
        omega[i] = s

    for pos in all_pos:
        xi = _GF_EXP[(15 - pos) % 255]
        xi_inv = _GF_EXP[(255 - (15 - pos)) % 255]
        num = 0
        xp = 1
        for c in omega:
            num ^= _gf_mul(c, xp)
            xp = _gf_mul(xp, xi_inv)
        den = 0
        xp = 1
        for j in range(1, len(total_loc), 2):
            den ^= _gf_mul(total_loc[j], xp)
            xp = _gf_mul(xp, _gf_mul(xi_inv, xi_inv))
        if den == 0:
            return None
        mag = _gf_mul(xi, _gf_div(num, den))
        msg[pos] ^= mag

    if max(_gf_poly_eval(msg, _GF_EXP[i]) for i in range(8)) != 0:
        return None
    return bytes(msg[:8])


def rs_decode_with_confidence_erasures(
    bits: Sequence[int],
    confs: Sequence[float],
    max_erasure_bytes: int = 6,
) -> Optional[bytes]:
    """Try hard RS(16,8) decode first, then iteratively erase lowest-confidence bytes."""
    cw = bits_to_bytes(bits)
    res = rs_decode_16_8(cw)
    if res is not None:
        return res

    # Rank bytes 0..15 by minimum bit confidence in that byte
    byte_confs = [
        min(confs[b * 8 : (b + 1) * 8]) if (b + 1) * 8 <= len(confs) else 0.0
        for b in range(16)
    ]
    ranked_bytes = sorted(range(16), key=lambda b: byte_confs[b])

    for e in range(1, min(max_erasure_bytes, 8) + 1):
        res = rs_decode_16_8(cw, erasures=ranked_bytes[:e])
        if res is not None:
            return res
    return None


def bytes_to_bits(data: bytes) -> List[int]:
    return [(b >> shift) & 1 for b in data for shift in range(7, -1, -1)]


def bits_to_bytes(bits: Sequence[int]) -> bytes:
    out = bytearray()
    for i in range(0, len(bits), 8):
        val = 0
        for b in bits[i : i + 8]:
            val = (val << 1) | (b & 1)
        out.append(val)
    return bytes(out)


# ---------------------------------------------------------------------------
# Content-Anchored Carrier Selection
# ---------------------------------------------------------------------------

def _aa_sequence(seq: str) -> List[str]:
    return [CODON_TO_AA.get(seq[i * 3 : i * 3 + 3].upper(), "X") for i in range(len(seq) // 3)]


def _anchor_tag(key: bytes, window: str, occ: int = 0) -> bytes:
    return hmac.new(key, f"anchor|{window}|{occ}".encode("utf-8"), hashlib.sha256).digest()


_ANCHOR_PAD = "-"


def _aa_window_at(aas: Sequence[str], idx: int, step: int = 1) -> str:
    """Return the 5-AA context window centered at *idx*, padded at both ends with '-'."""
    n = len(aas)
    return "".join(
        aas[idx + step * j] if 0 <= idx + step * j < n else _ANCHOR_PAD
        for j in (-2, -1, 0, 1, 2)
    )


def _select_carriers_from_aas(
    aas: Sequence[str],
    codon_usage: dict,
    key: bytes,
    n_carriers: Optional[int] = None,
    min_gap: int = 1,
    min_codon_pos: int = 0,
) -> List[int]:
    """Select eligible carrier codon indices from *aas* via keyed 5-AA HMAC anchors."""
    ranking = rank_codons_by_frequency(codon_usage)
    n_codons = len(aas)
    eligible = [
        i for i in range(min_codon_pos, n_codons)
        if aas[i] in ranking and len(ranking[aas[i]]) >= 2
    ]
    if not eligible:
        return []

    seen_motifs: Dict[str, int] = {}
    scored: List[Tuple[bytes, int]] = []
    for pos in eligible:
        w = _aa_window_at(aas, pos, step=1)
        occ = seen_motifs.get(w, 0)
        seen_motifs[w] = occ + 1
        tag = _anchor_tag(key, w, occ)
        scored.append((tag, pos))

    if (n_carriers is None or n_carriers >= len(eligible)) and min_gap <= 1:
        return eligible

    scored.sort(key=lambda item: (item[0], item[1]))
    chosen: List[int] = []
    target_n = len(eligible) if n_carriers is None else n_carriers
    for _, pos in scored:
        if min_gap <= 1 or all(abs(pos - c) >= min_gap for c in chosen):
            chosen.append(pos)
            if len(chosen) >= target_n:
                break
    return sorted(chosen)


def select_content_anchored_carriers(
    seq: str,
    codon_usage: dict,
    key: bytes,
    n_carriers: Optional[int] = None,
    min_gap: int = 1,
    min_codon_pos: int = 0,
) -> List[int]:
    """Select eligible carrier codon indices using a keyed hash of local 5-AA context.

    Returns the selected codon indices sorted in 5' -> 3' genomic order so
    sequential HEDGES decoding can track local frame shifts.
    """
    return _select_carriers_from_aas(
        _aa_sequence(seq),
        codon_usage,
        key,
        n_carriers=n_carriers,
        min_gap=min_gap,
        min_codon_pos=min_codon_pos,
    )


# ---------------------------------------------------------------------------
# HEDGES-Style Convolutional Keystream & Beam-Search Indel Decoder
# ---------------------------------------------------------------------------

_PREV_BITS_MASK = 0x3F  # 6 bits of convolutional state


def _hedges_key_bit(key: bytes, bit_idx: int, prev_state: int) -> int:
    msg = f"hedges|{bit_idx}|{prev_state & _PREV_BITS_MASK}".encode("ascii")
    return hmac.new(key, msg, hashlib.sha256).digest()[0] & 1


def _build_pair_map(
    codon_usage: dict,
) -> Tuple[Dict[str, Tuple[str, str]], Dict[str, int], Dict[str, Tuple[List[str], List[str]]]]:
    ranking = rank_codons_by_frequency(codon_usage)
    pairs: Dict[str, Tuple[str, str]] = {}
    codon_to_bit: Dict[str, int] = {}
    parity_sets: Dict[str, Tuple[List[str], List[str]]] = {}
    for aa, ranked in ranking.items():
        if len(ranked) >= 2:
            c0, c1 = ranked[0], ranked[1]
            pairs[aa] = (c0, c1)
            s0 = [c for i, c in enumerate(ranked) if i % 2 == 0]
            s1 = [c for i, c in enumerate(ranked) if i % 2 == 1]
            parity_sets[aa] = (s0, s1)
            for c in s0:
                codon_to_bit[c] = 0
            for c in s1:
                codon_to_bit[c] = 1
    return pairs, codon_to_bit, parity_sets


def encode_hedges_cds(
    seq: str,
    bits: Sequence[int],
    codon_usage: dict,
    key: bytes,
    max_carriers: Optional[int] = None,
    min_gap: int = 1,
    min_codon_pos: int = 0,
    anchor_key: Optional[bytes] = None,
    content_anchored: bool = True,
) -> Tuple[str, List[int]]:
    """Encode *bits* into *seq* using HEDGES keystream over content-anchored carriers."""
    pairs, _, _ = _build_pair_map(codon_usage)
    aas = _aa_sequence(seq)
    if content_anchored:
        carriers = select_content_anchored_carriers(
            seq,
            codon_usage,
            anchor_key or key,
            n_carriers=max_carriers,
            min_gap=min_gap,
            min_codon_pos=min_codon_pos,
        )
    else:
        carriers = [i for i, aa in enumerate(aas) if i >= min_codon_pos and aa in pairs]
        if max_carriers is not None:
            carriers = carriers[:max_carriers]
    if len(carriers) < len(bits):
        raise ValueError(f"Need {len(bits)} eligible codons, found {len(carriers)}")

    codons = [seq[i * 3 : i * 3 + 3].upper() for i in range(len(aas))]
    state = 0
    for k, pos in enumerate(carriers):
        bit = int(bits[k % len(bits)]) & 1
        zk = _hedges_key_bit(key, k, state)
        sym = bit ^ zk
        codons[pos] = pairs[aas[pos]][sym]
        state = ((state << 1) | bit) & _PREV_BITS_MASK
    return "".join(codons), carriers


def encode_dp_hedges_cds(
    seq: str,
    bits: Sequence[int],
    codon_usage: dict,
    key: bytes,
    max_carriers: Optional[int] = None,
    min_gap: int = 1,
    min_codon_pos: int = 0,
    anchor_key: Optional[bytes] = None,
) -> Tuple[str, List[int]]:
    """Distribution-Preserving HEDGES (DP-HEDGES).

    Emits a synonymous codon from parity set S_sym (even vs odd RSCU rank)
    sampled proportionally to host codon frequencies using a keyed PRF, while
    preserving exact parity decodability for the HEDGES indel beam decoder.
    """
    pairs, _, parity_sets = _build_pair_map(codon_usage)
    codon_table = codon_usage.get("codon_table", {})
    aas = _aa_sequence(seq)
    if max_carriers is not None or min_gap > 1 or min_codon_pos > 0:
        carriers = select_content_anchored_carriers(
            seq,
            codon_usage,
            anchor_key or key,
            n_carriers=max_carriers,
            min_gap=min_gap,
            min_codon_pos=min_codon_pos,
        )
    else:
        carriers = [i for i, aa in enumerate(aas) if aa in pairs]
    if len(carriers) < len(bits):
        raise ValueError(f"Need {len(bits)} eligible codons, found {len(carriers)}")

    codons = [seq[i * 3 : i * 3 + 3].upper() for i in range(len(aas))]
    state = 0
    for k, pos in enumerate(carriers):
        bit = int(bits[k % len(bits)]) & 1
        zk = _hedges_key_bit(key, k, state)
        sym = bit ^ zk
        aa = aas[pos]
        candidates = parity_sets[aa][sym]
        if len(candidates) == 1:
            codons[pos] = candidates[0]
        else:
            weights = [max(float(codon_table.get(c, {}).get("frequency", 1e-3)), 1e-6) for c in candidates]
            total_w = sum(weights)
            u_bytes = hmac.new(key, f"dp_sample|{k}|{pos}".encode("ascii"), hashlib.sha256).digest()[:8]
            u = (int.from_bytes(u_bytes, "big") / float(1 << 64)) * total_w
            acc = 0.0
            picked = candidates[-1]
            for c, w in zip(candidates, weights):
                acc += w
                if u <= acc:
                    picked = c
                    break
            codons[pos] = picked
        state = ((state << 1) | bit) & _PREV_BITS_MASK

    return "".join(codons), carriers


def _codon_match_cost(
    obs_codon: str,
    expected_codons: Sequence[str],
    sub_cost: float = 1.15,
) -> float:
    """Minimum nucleotide edit cost from *obs_codon* to any codon in *expected_codons*."""
    if obs_codon in expected_codons:
        return 0.0
    best_diffs = 3
    for exp_c in expected_codons:
        diffs = sum(1 for a, b in zip(obs_codon, exp_c) if a != b)
        if diffs < best_diffs:
            best_diffs = diffs
            if best_diffs == 1:
                break
    return sub_cost * float(best_diffs)


def decode_hedges_cds(
    noisy_seq: str,
    ref_aas: Sequence[str],
    carriers: Sequence[int],
    n_bits: int,
    codon_usage: dict,
    key: bytes,
    beam_width: int = 64,
    indel_penalty: float = 1.6,
    sub_cost: float = 1.15,
    dp_mode: bool = False,
) -> Tuple[List[int], List[float]]:
    """Beam-search HEDGES decoder over (bit_k, nt_pos, prev_state).

    Recovers synchronized bit estimates even when insertions or deletions shift
    downstream nucleotide positions. When *dp_mode* is True, accepts any codon
    in the parity set S_sym with zero substitution penalty.
    """
    pairs, _, parity_sets = _build_pair_map(codon_usage)
    n_seq = len(noisy_seq)
    n_carriers = len(carriers)

    # Beam state: (cost, nt_pos, prev_state, decoded_bits_tuple)
    # Wait: for fast beam search over n_carriers ~ 200-800, store backpointers!
    # Node table: (parent_idx, bit)
    nodes: List[Tuple[int, int]] = [(-1, 0)]
    beam: List[Tuple[float, int, int, int]] = [(0.0, carriers[0] * 3, 0, 0)]

    for k in range(n_carriers):
        pos = carriers[k]
        aa = ref_aas[pos]
        c_pair = pairs[aa]
        # Nominal gap in codons to the next carrier (usually 1, sometimes >1 if M/W/stop in between)
        if k + 1 < n_carriers:
            step_codons = carriers[k + 1] - pos
        else:
            step_codons = 1
        nominal_delta = step_codons * 3

        next_beam: Dict[Tuple[int, int], Tuple[float, int]] = {}

        for cost, nt_pos, state, node_idx in beam:
            if nt_pos + 3 > n_seq:
                continue
            obs = noisy_seq[nt_pos : nt_pos + 3].upper()
            zk = _hedges_key_bit(key, k, state)

            for bit in (0, 1):
                sym = bit ^ zk
                expected_list = parity_sets[aa][sym] if dp_mode else (c_pair[sym],)
                sub_c = _codon_match_cost(obs, expected_list, sub_cost=sub_cost)
                new_state = ((state << 1) | bit) & _PREV_BITS_MASK
                new_node = len(nodes)
                nodes.append((node_idx, bit))

                # Candidate next nucleotide positions:
                # 0 shift (normal), ±1 (1-bp indel), ±2 (2-bp indel), ±3 (codon-level indel)
                for shift, pen in (
                    (0, 0.0),
                    (-1, indel_penalty),
                    (1, indel_penalty),
                    (-2, 2.0 * indel_penalty),
                    (2, 2.0 * indel_penalty),
                    (-3, 2.6 * indel_penalty),
                    (3, 2.6 * indel_penalty),
                ):
                    nxt_pos = nt_pos + nominal_delta + shift
                    if nxt_pos < 0 or nxt_pos > n_seq:
                        continue
                    total_cost = cost + sub_c + pen
                    key_state = (nxt_pos, new_state)
                    prev_best = next_beam.get(key_state)
                    if prev_best is None or total_cost < prev_best[0]:
                        next_beam[key_state] = (total_cost, new_node)

        if not next_beam:
            break

        # Prune to beam_width
        ranked = sorted(
            ((c, np_, st, n_id) for (np_, st), (c, n_id) in next_beam.items()),
            key=lambda x: x[0],
        )[:beam_width]
        beam = ranked

    if not beam:
        return [0] * n_bits, [0.0] * n_bits

    # Backtrack best hypothesis
    _, _, _, best_node = beam[0]
    raw_bits: List[int] = []
    cur = best_node
    while cur > 0:
        parent, b = nodes[cur]
        raw_bits.append(b)
        cur = parent
    raw_bits.reverse()

    # Majority vote across repeated tiles modulo n_bits
    votes = [0.0] * n_bits
    counts = [0] * n_bits
    for idx, b in enumerate(raw_bits):
        m = idx % n_bits
        votes[m] += 1.0 if b == 1 else -1.0
        counts[m] += 1

    final_bits = [1 if votes[i] > 0 else 0 for i in range(n_bits)]
    confs = [abs(votes[i]) / counts[i] if counts[i] > 0 else 0.0 for i in range(n_bits)]
    return final_bits, confs


# ---------------------------------------------------------------------------
# Blind (Key-Only) Content-Anchored Carrier Derivation & HEDGES Decoder
# ---------------------------------------------------------------------------

def _drift_transitions(indel_cost: float) -> Tuple[Tuple[int, float], ...]:
    return (
        (0, 0.0),
        (-1, indel_cost),
        (1, indel_cost),
        (-2, 2.0 * indel_cost),
        (2, 2.0 * indel_cost),
        (-3, 2.6 * indel_cost),
        (3, 2.6 * indel_cost),
    )


def _estimate_frame_aas_blind(
    noisy_seq: str,
    codon_usage: dict,
    max_drift: int = 12,
    indel_cost: float = 1.35,
    sub_cost: float = 1.05,
) -> List[str]:
    """Viterbi frame-drift tracker recovering synchronized amino acids from *noisy_seq* alone."""
    seq = noisy_seq.strip().upper()
    n_seq = len(seq)
    if n_seq < 3:
        return []

    # A length that is a multiple of 3 with no internal stop is itself the frame evidence:
    # there is no indel to track, so skip Viterbi (whose cost model can prefer a cheaper frame).
    naive = _aa_sequence(seq)
    if n_seq % 3 == 0 and "*" not in naive[:-1]:
        return naive

    # Drifts that differ by 3 describe the SAME reading frame with the codon index shifted
    # by one (e.g. -1 "one deletion" vs +2 "two insertions"). Per-codon emission evidence is
    # too weak to separate them, so the frame prior must carry it: fewer net indels wins.
    indel_cost *= 3.0

    pairs, _, _ = _build_pair_map(codon_usage)
    aa_at = [CODON_TO_AA.get(seq[i : i + 3], "X") for i in range(n_seq - 2)]
    n_aa = len(aa_at)
    stop_penalty = 2.5 * sub_cost

    emit_costs: List[float] = [0.0] * n_aa
    for i in range(n_aa):
        aa = aa_at[i]
        is_terminal = i + 6 > n_seq
        if aa == "*":
            emit_costs[i] = 0.0 if is_terminal else stop_penalty
        elif aa in pairs:
            emit_costs[i] = _codon_match_cost(seq[i : i + 3], pairs[aa], sub_cost=sub_cost)
        elif aa in ("M", "W"):
            emit_costs[i] = 0.0
        else:
            emit_costs[i] = sub_cost

    drift_steps = _drift_transitions(indel_cost)
    dp: Dict[int, float] = {0: 0.0}
    backpointers: List[Dict[int, int]] = []
    completed: List[Tuple[float, int, int]] = []
    c_max = (n_seq + max_drift) // 3 + 2

    for c in range(c_max):
        if not dp:
            break
        next_dp: Dict[int, float] = {}
        next_bp: Dict[int, int] = {}
        for d, cost in dp.items():
            nt_pos = 3 * c + d
            if nt_pos < 0:
                continue
            if nt_pos + 3 > n_seq:
                end_pen = max(0, nt_pos - n_seq) * indel_cost
                completed.append((cost + end_pen, c, d))
                continue
            emit_c = emit_costs[nt_pos]
            for delta_d, pen in drift_steps:
                new_d = d + delta_d
                if new_d < -max_drift or new_d > max_drift:
                    continue
                nxt_pos = 3 * (c + 1) + new_d
                if nxt_pos < 0 or nxt_pos > n_seq + 2:
                    continue
                cand_cost = cost + emit_c + pen
                if new_d not in next_dp or cand_cost < next_dp[new_d]:
                    next_dp[new_d] = cand_cost
                    next_bp[new_d] = d
        backpointers.append(next_bp)
        dp = next_dp

    if completed:
        _, end_c, cur_d = min(completed, key=lambda item: item[0])
    elif dp:
        cur_d = min(dp, key=dp.__getitem__)
        end_c = len(backpointers)
    else:
        return _aa_sequence(seq)

    d_path = [0] * end_c
    for c in range(end_c - 1, -1, -1):
        prev_d = backpointers[c].get(cur_d, 0)
        d_path[c] = prev_d
        cur_d = prev_d

    return [
        aa_at[3 * c + d_val]
        for c, d_val in enumerate(d_path)
        if 0 <= 3 * c + d_val < n_aa
    ]


def derive_carriers_blind(
    noisy_seq: str,
    codon_usage: dict,
    key: bytes,
    max_carriers: Optional[int] = None,
    min_gap: int = 1,
    min_codon_pos: int = 0,
    drift: int = 0,
    drift_start_codon: int = 0,
) -> List[int]:
    """Re-derive carrier codon indices from *noisy_seq* and *key* alone (no reference).

    When *drift* is non-zero, applies that nucleotide offset from codon index
    *drift_start_codon* onward instead of running Viterbi frame estimation.
    """
    seq = noisy_seq.strip().upper()
    if drift != 0:
        n_seq = len(seq)
        n_codons = max(0, (n_seq - drift) // 3)
        sync_aas: List[str] = []
        for c in range(n_codons):
            nt_pos = 3 * c + (drift if c >= drift_start_codon else 0)
            if 0 <= nt_pos and nt_pos + 3 <= n_seq:
                sync_aas.append(CODON_TO_AA.get(seq[nt_pos : nt_pos + 3], "X"))
            else:
                sync_aas.append("X")
    else:
        sync_aas = _estimate_frame_aas_blind(seq, codon_usage)
    return _select_carriers_from_aas(
        sync_aas,
        codon_usage,
        key,
        n_carriers=max_carriers,
        min_gap=min_gap,
        min_codon_pos=min_codon_pos,
    )


def decode_hedges_cds_blind(
    noisy_seq: str,
    n_bits: int,
    codon_usage: dict,
    key: bytes,
    beam_width: int = 128,
    max_drift: int = 12,
    indel_cost: float = 1.35,
    sub_cost: float = 1.05,
    max_carriers: Optional[int] = None,
    min_gap: int = 1,
    min_codon_pos: int = 0,
    return_metadata: bool = False,
) -> Union[Tuple[List[int], List[float]], Tuple[List[int], List[float], Dict[str, Any]]]:
    """Key-only blind HEDGES beam-search decoder over (codon c, nt_pos, drift d, k, state).

    Jointly estimates reading-frame drift and local content-anchored carrier
    identity from *noisy_seq* alone without any reference sequence or carrier list.
    Returns ``(final_bits, confs)`` matching :func:`decode_hedges_cds`, or
    ``(final_bits, confs, metadata)`` when *return_metadata* is True.
    """
    empty_meta: Dict[str, Any] = {"carriers": [], "best_carriers": [], "final_drift": 0}
    if n_bits <= 0:
        return ([], [], empty_meta) if return_metadata else ([], [])
    seq = noisy_seq.strip().upper()
    n_seq = len(seq)
    if n_seq < 3:
        empty_bits, empty_confs = [0] * n_bits, [0.0] * n_bits
        return (empty_bits, empty_confs, empty_meta) if return_metadata else (empty_bits, empty_confs)

    pairs, _, _ = _build_pair_map(codon_usage)
    aa_at = [CODON_TO_AA.get(seq[i : i + 3], "X") for i in range(n_seq - 2)]
    n_aa = len(aa_at)

    selected_codons: Optional[Set[int]] = None
    if max_carriers is not None or min_gap > 1 or min_codon_pos > 0:
        sync_aas = _estimate_frame_aas_blind(
            seq,
            codon_usage,
            max_drift=max_drift,
            indel_cost=indel_cost,
            sub_cost=sub_cost,
        )
        selected_codons = set(
            _select_carriers_from_aas(
                sync_aas,
                codon_usage,
                key,
                n_carriers=max_carriers,
                min_gap=min_gap,
                min_codon_pos=min_codon_pos,
            )
        )

    codon_costs: List[Optional[Tuple[float, float]]] = [None] * n_aa
    for i in range(n_aa):
        aa = aa_at[i]
        if aa in pairs:
            c0, c1 = pairs[aa]
            obs = seq[i : i + 3]
            codon_costs[i] = (
                _codon_match_cost(obs, (c0,), sub_cost=sub_cost),
                _codon_match_cost(obs, (c1,), sub_cost=sub_cost),
            )

    zk_cache: Dict[Tuple[int, int], int] = {}

    def _get_zk(k_idx: int, st: int) -> int:
        ck = (k_idx, st)
        val = zk_cache.get(ck)
        if val is None:
            val = _hedges_key_bit(key, k_idx, st)
            zk_cache[ck] = val
        return val

    def _is_local_carrier(nt_pos: int, codon_idx: int) -> bool:
        if codon_idx < min_codon_pos:
            return False
        if selected_codons is not None and codon_idx not in selected_codons:
            return False
        return aa_at[nt_pos] in pairs

    drift_steps = _drift_transitions(indel_cost)
    tile_mismatch_cost = 0.5 * sub_cost
    stop_penalty = 2.5 * sub_cost

    # Node table: (parent_idx, bit, codon_idx)
    nodes: List[Tuple[int, int, int]] = [(-1, 0, -1)]
    # Beam entry: (cost, d, k, state, node_idx, tile0_bits)
    beam: List[Tuple[float, int, int, int, int, int]] = [(0.0, 0, 0, 0, 0, 0)]
    completed: List[Tuple[float, int, int]] = []
    c_max = (n_seq + max_drift) // 3 + 2

    for c in range(c_max):
        if not beam:
            break
        # Deduplicate by (d, k, state) -> (best_cost, node_idx, tile0_bits)
        next_beam: Dict[Tuple[int, int, int], Tuple[float, int, int]] = {}

        for cost, d, k, state, node_idx, tile0_bits in beam:
            nt_pos = 3 * c + d
            if nt_pos < 0:
                continue
            if nt_pos + 3 > n_seq:
                end_pen = max(0, nt_pos - n_seq) * indel_cost
                completed.append((cost + end_pen, node_idx, d))
                continue

            aa = aa_at[nt_pos]
            is_terminal = nt_pos + 6 > n_seq

            if _is_local_carrier(nt_pos, c):
                costs_pair = codon_costs[nt_pos]
                assert costs_pair is not None
                c_sym0, c_sym1 = costs_pair
                zk = _get_zk(k, state)
                for bit in (0, 1):
                    sym = bit ^ zk
                    sc = c_sym0 if sym == 0 else c_sym1
                    if k >= n_bits:
                        ref_bit = (tile0_bits >> (k % n_bits)) & 1
                        if bit != ref_bit:
                            sc += tile_mismatch_cost
                        new_tile0 = tile0_bits
                    else:
                        new_tile0 = (tile0_bits | (1 << k)) if bit == 1 else tile0_bits
                    new_k = k + 1
                    new_state = ((state << 1) | bit) & _PREV_BITS_MASK
                    new_node = -1

                    for delta_d, pen in drift_steps:
                        new_d = d + delta_d
                        if new_d < -max_drift or new_d > max_drift:
                            continue
                        nxt_pos = 3 * (c + 1) + new_d
                        if nxt_pos < 0 or nxt_pos > n_seq + 2:
                            continue
                        tot = cost + sc + pen
                        ks = (new_d, new_k, new_state)
                        prev = next_beam.get(ks)
                        if prev is None or tot < prev[0]:
                            if new_node < 0:
                                new_node = len(nodes)
                                nodes.append((node_idx, bit, c))
                            next_beam[ks] = (tot, new_node, new_tile0)

                # On an indel step, allow non-carrier transition (e.g. M/W damaged into eligible AA)
                for delta_d, pen in drift_steps[1:]:
                    new_d = d + delta_d
                    if new_d < -max_drift or new_d > max_drift:
                        continue
                    nxt_pos = 3 * (c + 1) + new_d
                    if nxt_pos < 0 or nxt_pos > n_seq + 2:
                        continue
                    tot = cost + pen + 1.5 * sub_cost
                    ks = (new_d, k, state)
                    prev = next_beam.get(ks)
                    if prev is None or tot < prev[0]:
                        next_beam[ks] = (tot, node_idx, tile0_bits)
            else:
                base_c = (
                    0.0
                    if (is_terminal or aa in ("M", "W"))
                    else (stop_penalty if aa == "*" else sub_cost)
                )
                indel_noncarrier_c = 0.0 if (is_terminal or aa in ("M", "W")) else 0.3 * sub_cost
                for delta_d, pen in drift_steps:
                    new_d = d + delta_d
                    if new_d < -max_drift or new_d > max_drift:
                        continue
                    nxt_pos = 3 * (c + 1) + new_d
                    if nxt_pos < 0 or nxt_pos > n_seq + 2:
                        continue
                    step_c = base_c if delta_d == 0 else indel_noncarrier_c
                    tot = cost + step_c + pen
                    ks = (new_d, k, state)
                    prev = next_beam.get(ks)
                    if prev is None or tot < prev[0]:
                        next_beam[ks] = (tot, node_idx, tile0_bits)

                # On an indel step, allow carrier transition (carrier damaged into M/W/*)
                if not is_terminal and c >= min_codon_pos:
                    for bit in (0, 1):
                        sc = 0.4 * sub_cost
                        if k >= n_bits:
                            ref_bit = (tile0_bits >> (k % n_bits)) & 1
                            if bit != ref_bit:
                                sc += tile_mismatch_cost
                            new_tile0 = tile0_bits
                        else:
                            new_tile0 = (tile0_bits | (1 << k)) if bit == 1 else tile0_bits
                        new_k = k + 1
                        new_state = ((state << 1) | bit) & _PREV_BITS_MASK
                        new_node = -1
                        for delta_d, pen in drift_steps[1:]:
                            new_d = d + delta_d
                            if new_d < -max_drift or new_d > max_drift:
                                continue
                            nxt_pos = 3 * (c + 1) + new_d
                            if nxt_pos < 0 or nxt_pos > n_seq + 2:
                                continue
                            tot = cost + sc + pen
                            ks = (new_d, new_k, new_state)
                            prev = next_beam.get(ks)
                            if prev is None or tot < prev[0]:
                                if new_node < 0:
                                    new_node = len(nodes)
                                    nodes.append((node_idx, bit, c))
                                next_beam[ks] = (tot, new_node, new_tile0)

        if not next_beam:
            break

        beam = sorted(
            (
                (c_val, d_val, k_val, st_val, n_id, t0)
                for (d_val, k_val, st_val), (c_val, n_id, t0) in next_beam.items()
            ),
            key=lambda x: x[0],
        )[:beam_width]

    if completed:
        _, best_node, final_drift = min(completed, key=lambda x: x[0])
    elif beam:
        best_node = beam[0][4]
        final_drift = beam[0][1]
    else:
        empty_bits, empty_confs = [0] * n_bits, [0.0] * n_bits
        return (empty_bits, empty_confs, empty_meta) if return_metadata else (empty_bits, empty_confs)

    raw_bits: List[int] = []
    best_carriers: List[int] = []
    cur = best_node
    while cur > 0:
        parent, b, carrier_c = nodes[cur]
        raw_bits.append(b)
        best_carriers.append(carrier_c)
        cur = parent
    raw_bits.reverse()
    best_carriers.reverse()

    votes = [0.0] * n_bits
    counts = [0] * n_bits
    for idx, b in enumerate(raw_bits):
        m = idx % n_bits
        votes[m] += 1.0 if b == 1 else -1.0
        counts[m] += 1

    final_bits = [1 if votes[i] > 0 else 0 for i in range(n_bits)]
    confs = [abs(votes[i]) / counts[i] if counts[i] > 0 else 0.0 for i in range(n_bits)]
    if return_metadata:
        meta: Dict[str, Any] = {
            "carriers": best_carriers,
            "best_carriers": best_carriers,
            "final_drift": final_drift,
        }
        return final_bits, confs, meta
    return final_bits, confs
