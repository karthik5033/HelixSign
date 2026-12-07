"""
train_nmc.py — Train the MaskedCodonModel (NMC) host model for DPE.

Usage:
    cd ml
    python training/train_nmc.py [--epochs 12] [--batch-size 16] [--lr 3e-4]

Outputs:
    - artifacts/nmc/nmc.pt         (best checkpoint by validation bits/site)
    - artifacts/nmc_training.json  (config, baselines, per-epoch history)
"""
import argparse
import json
import math
import random
import sys
import time
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import torch
import torch.nn.functional as F

ML_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_DIR))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.dpe import build_model, load_dicodon
from genestamp_ml.nmc import (
    CODON_TO_ID,
    MASK_ID,
    PAD_ID,
    MaskedCodonModel,
)
from train_detector import load_split_sequences

ARTIFACTS_DIR = ML_DIR / "artifacts"
DEFAULT_OUT_PATH = ARTIFACTS_DIR / "nmc" / "nmc.pt"
SUMMARY_PATH = ARTIFACTS_DIR / "nmc_training.json"


def _seq_to_codons(seq: str) -> List[str]:
    usable_len = len(seq) - (len(seq) % 3)
    return [seq[i:i + 3].upper() for i in range(0, usable_len, 3)]


def _encode_genes(
    seqs: Sequence[str],
    codon_usage: dict,
    aa_to_id: Dict[str, int],
    aa_pad_id: int,
) -> List[Tuple[List[str], List[int], List[int], List[bool]]]:
    codon_table = codon_usage.get("codon_table", {})
    eligible_aas = set(codon_usage.get("eligible_amino_acids", []))
    encoded: List[Tuple[List[str], List[int], List[int], List[bool]]] = []
    for seq in seqs:
        codons = _seq_to_codons(seq)
        if not codons:
            continue
        codon_ids: List[int] = []
        aa_ids: List[int] = []
        eligible: List[bool] = []
        for c in codons:
            aa = codon_table.get(c, {}).get("amino_acid")
            codon_ids.append(CODON_TO_ID.get(c, MASK_ID))
            aa_ids.append(aa_to_id.get(aa, aa_pad_id) if aa is not None else aa_pad_id)
            eligible.append(aa in eligible_aas and c in CODON_TO_ID)
        encoded.append((codons, codon_ids, aa_ids, eligible))
    return encoded


def _build_dicodon_counts(train_seqs: Sequence[str]) -> Dict[str, Dict[str, int]]:
    counts: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for seq in train_seqs:
        codons = _seq_to_codons(seq)
        for prev, cur in zip(codons, codons[1:]):
            counts[prev][cur] += 1
    return {prev: dict(inner) for prev, inner in counts.items()}


def _sample_mask_positions(
    eligible_flags: Sequence[bool],
    mask_rate: float,
    rng: random.Random,
) -> List[int]:
    eligible = [i for i, ok in enumerate(eligible_flags) if ok]
    if not eligible:
        return []
    n_mask = max(1, int(round(mask_rate * len(eligible))))
    n_mask = min(n_mask, len(eligible))
    return sorted(rng.sample(eligible, n_mask))


def _collate_masked_batch(
    items: Sequence[Tuple[List[int], List[int], List[int]]],
    aa_pad_id: int,
) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, int]:
    """Pad a batch of ``(codon_ids, aa_ids, masked_positions)``."""
    batch_size = len(items)
    max_len = max(len(c_ids) for c_ids, _, _ in items)

    codons_t = torch.full((batch_size, max_len), PAD_ID, dtype=torch.long)
    aas_t = torch.full((batch_size, max_len), aa_pad_id, dtype=torch.long)
    pad_t = torch.ones((batch_size, max_len), dtype=torch.bool)
    targets_t = torch.full((batch_size, max_len), -100, dtype=torch.long)

    total_masked = 0
    for b, (c_ids, a_ids, masked_pos) in enumerate(items):
        seq_len = len(c_ids)
        codons_t[b, :seq_len] = torch.tensor(c_ids, dtype=torch.long)
        aas_t[b, :seq_len] = torch.tensor(a_ids, dtype=torch.long)
        pad_t[b, :seq_len] = False
        for pos in masked_pos:
            targets_t[b, pos] = codons_t[b, pos].item()
            codons_t[b, pos] = MASK_ID
            total_masked += 1

    return codons_t, aas_t, pad_t, targets_t, total_masked


def _prepare_eval_set(
    encoded_val: Sequence[Tuple[List[str], List[int], List[int], List[bool]]],
    max_len: int,
    mask_rate: float,
    seed: int,
) -> List[Tuple[List[str], List[int], List[int], List[int]]]:
    """Truncate validation genes to *max_len* and fix a deterministic mask."""
    rng = random.Random(seed)
    eval_items: List[Tuple[List[str], List[int], List[int], List[int]]] = []
    for codons, c_ids, a_ids, elig in encoded_val:
        c_str = codons[:max_len]
        c_trunc = c_ids[:max_len]
        a_trunc = a_ids[:max_len]
        e_trunc = elig[:max_len]
        masked_pos = _sample_mask_positions(e_trunc, mask_rate, rng)
        if masked_pos:
            eval_items.append((c_str, c_trunc, a_trunc, masked_pos))
    return eval_items


def _evaluate_count_baselines(
    eval_items: Sequence[Tuple[List[str], List[int], List[int], List[int]]],
    codon_usage: dict,
    dicodon: Dict[str, Dict[str, int]],
) -> Tuple[float, float, int]:
    """Compute bits per masked site for ``global`` and ``context`` on *eval_items*."""
    codon_table = codon_usage.get("codon_table", {})
    global_model = build_model(codon_usage, mode="global")

    global_bits = 0.0
    context_bits = 0.0
    total_sites = 0

    for codons_str, _c_ids, _a_ids, masked_pos in eval_items:
        masked_set = set(masked_pos)
        ctx_model = build_model(
            codon_usage,
            codons_str,
            masked_pos,
            mode="context",
            dicodon=dicodon,
        )
        for pos in masked_pos:
            codon = codons_str[pos]
            aa = codon_table[codon]["amino_acid"]
            g_probs = dict(global_model.family(aa, None))
            prev = (
                codons_str[pos - 1]
                if (pos > 0 and (pos - 1) not in masked_set)
                else None
            )
            c_probs = dict(ctx_model.family(aa, prev))
            global_bits += -math.log2(g_probs[codon])
            context_bits += -math.log2(c_probs[codon])
            total_sites += 1

    return global_bits / total_sites, context_bits / total_sites, total_sites


@torch.no_grad()
def _evaluate_neural(
    model: MaskedCodonModel,
    eval_items: Sequence[Tuple[List[str], List[int], List[int], List[int]]],
    batch_size: int,
    device: torch.device,
) -> float:
    model.eval()
    total_nats = 0.0
    total_sites = 0
    batch_inputs = [(c_ids, a_ids, m_pos) for _, c_ids, a_ids, m_pos in eval_items]

    for start in range(0, len(batch_inputs), batch_size):
        chunk = batch_inputs[start:start + batch_size]
        codons_t, aas_t, pad_t, targets_t, n_masked = _collate_masked_batch(
            chunk, model.aa_pad_id
        )
        if n_masked == 0:
            continue
        codons_t = codons_t.to(device)
        aas_t = aas_t.to(device)
        pad_t = pad_t.to(device)
        targets_t = targets_t.to(device)

        logits = model(codons_t, aas_t, pad_t)
        loss_sum = F.cross_entropy(
            logits.float().view(-1, 64),
            targets_t.view(-1),
            ignore_index=-100,
            reduction="sum",
        )
        total_nats += float(loss_sum.item())
        total_sites += n_masked

    return (total_nats / total_sites) / math.log(2.0)


def _train_one_epoch(
    model: MaskedCodonModel,
    encoded_train: Sequence[Tuple[List[str], List[int], List[int], List[bool]]],
    optimizer: torch.optim.Optimizer,
    scheduler: Optional[torch.optim.lr_scheduler.LRScheduler],
    batch_size: int,
    max_len: int,
    mask_rate: float,
    device: torch.device,
    use_amp: bool,
    amp_dtype: torch.dtype,
    scaler: Optional[Any],
    rng: random.Random,
    epoch: int,
    total_epochs: int,
) -> float:
    model.train()
    indices = list(range(len(encoded_train)))
    rng.shuffle(indices)

    n_steps = max(1, math.ceil(len(indices) / batch_size))
    log_every = max(1, n_steps // 6)

    total_nats = 0.0
    total_sites = 0
    step_nats = 0.0
    step_sites = 0
    t0 = time.monotonic()

    for step, start in enumerate(range(0, len(indices), batch_size), start=1):
        batch_idx = indices[start:start + batch_size]
        batch_items: List[Tuple[List[int], List[int], List[int]]] = []
        for idx in batch_idx:
            _c_str, c_ids, a_ids, elig = encoded_train[idx]
            seq_len = len(c_ids)
            if seq_len > max_len:
                win_start = rng.randint(0, seq_len - max_len)
                win_end = win_start + max_len
                c_win = c_ids[win_start:win_end]
                a_win = a_ids[win_start:win_end]
                e_win = elig[win_start:win_end]
            else:
                c_win = c_ids
                a_win = a_ids
                e_win = elig
            masked_pos = _sample_mask_positions(e_win, mask_rate, rng)
            if masked_pos:
                batch_items.append((c_win, a_win, masked_pos))

        if not batch_items:
            continue

        codons_t, aas_t, pad_t, targets_t, n_masked = _collate_masked_batch(
            batch_items, model.aa_pad_id
        )
        if n_masked == 0:
            continue

        codons_t = codons_t.to(device, non_blocking=True)
        aas_t = aas_t.to(device, non_blocking=True)
        pad_t = pad_t.to(device, non_blocking=True)
        targets_t = targets_t.to(device, non_blocking=True)

        optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device_type=device.type, dtype=amp_dtype, enabled=use_amp):
            logits = model(codons_t, aas_t, pad_t)
            loss_sum = F.cross_entropy(
                logits.float().view(-1, 64),
                targets_t.view(-1),
                ignore_index=-100,
                reduction="sum",
            )
            loss = loss_sum / n_masked

        if scaler is not None:
            scaler.scale(loss).backward()
            scaler.unscale_(optimizer)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(optimizer)
            scaler.update()
        else:
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()

        if scheduler is not None:
            scheduler.step()

        nats_val = float(loss_sum.item())
        total_nats += nats_val
        total_sites += n_masked
        step_nats += nats_val
        step_sites += n_masked

        if step % log_every == 0 or step == n_steps:
            elapsed = time.monotonic() - t0
            eta = (elapsed / step) * (n_steps - step)
            cur_bits = (step_nats / step_sites) / math.log(2.0)
            print(
                f"  epoch {epoch:>2}/{total_epochs}  "
                f"step {step:>3}/{n_steps}  "
                f"train={cur_bits:.4f} bits/site  "
                f"elapsed={elapsed:.1f}s  eta={eta:.1f}s"
            )
            step_nats = 0.0
            step_sites = 0

    return (total_nats / total_sites) / math.log(2.0)


def main() -> None:
    parser = argparse.ArgumentParser(description="Train MaskedCodonModel (NMC) for DPE.")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--mask-rate", type=float, default=0.2)
    parser.add_argument("--max-len", type=int, default=1024)
    parser.add_argument(
        "--device",
        type=str,
        default="cuda" if torch.cuda.is_available() else "cpu",
    )
    parser.add_argument("--out", type=str, default=str(DEFAULT_OUT_PATH))
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--amp",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Enable mixed precision (bf16/fp16) autocast on CUDA (default: on).",
    )
    args = parser.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)

    device = torch.device(args.device)
    use_amp = bool(args.amp and device.type == "cuda")
    amp_dtype = torch.bfloat16
    scaler: Optional[Any] = None
    if use_amp:
        if hasattr(torch.cuda, "is_bf16_supported") and torch.cuda.is_bf16_supported():
            amp_dtype = torch.bfloat16
        else:
            amp_dtype = torch.float16
            grad_scaler_cls = getattr(getattr(torch, "amp", None), "GradScaler", None)
            scaler = (
                grad_scaler_cls("cuda")
                if grad_scaler_cls is not None
                else torch.cuda.amp.GradScaler()
            )

    print("=== Neural Masked Codon (NMC) Training ===")
    print(f"Device: {device}  AMP: {use_amp} ({amp_dtype if use_amp else 'fp32'})")

    codon_usage = load_codon_usage()
    train_seqs, _train_ids = load_split_sequences("train")
    val_seqs, _val_ids = load_split_sequences("validation")
    print(f"Loaded {len(train_seqs)} train genes, {len(val_seqs)} validation genes")

    model = MaskedCodonModel(max_len=args.max_len, codon_usage=codon_usage).to(device)
    n_params = sum(p.numel() for p in model.parameters())
    print(f"MaskedCodonModel parameters: {n_params:,}")

    encoded_train = _encode_genes(
        train_seqs, codon_usage, model.aa_to_id, model.aa_pad_id
    )
    encoded_val = _encode_genes(
        val_seqs, codon_usage, model.aa_to_id, model.aa_pad_id
    )

    eval_items = _prepare_eval_set(
        encoded_val, args.max_len, args.mask_rate, seed=args.seed
    )
    dicodon = load_dicodon()
    if dicodon is None:
        print("artifacts/dicodon_ecoli.json not found; counting dicodons from train split...")
        dicodon = _build_dicodon_counts(train_seqs)

    global_bits, context_bits, val_masked_sites = _evaluate_count_baselines(
        eval_items, codon_usage, dicodon
    )
    print(
        f"Validation baselines ({val_masked_sites} masked sites): "
        f"global={global_bits:.4f} bits/site  "
        f"context={context_bits:.4f} bits/site"
    )

    total_steps = args.epochs * max(1, math.ceil(len(encoded_train) / args.batch_size))
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=total_steps, eta_min=args.lr * 0.05
    )

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    rng = random.Random(args.seed)
    history: List[dict] = []
    best_val_bits = float("inf")
    best_epoch = 0

    baselines = {
        "global_bits_per_site": global_bits,
        "context_bits_per_site": context_bits,
        "val_masked_sites": val_masked_sites,
    }
    train_args = {
        "epochs": args.epochs,
        "batch_size": args.batch_size,
        "lr": args.lr,
        "mask_rate": args.mask_rate,
        "max_len": args.max_len,
        "device": str(device),
        "out": str(out_path),
        "seed": args.seed,
        "amp": bool(args.amp),
    }

    for epoch in range(1, args.epochs + 1):
        t_ep = time.monotonic()
        train_bits = _train_one_epoch(
            model=model,
            encoded_train=encoded_train,
            optimizer=optimizer,
            scheduler=scheduler,
            batch_size=args.batch_size,
            max_len=args.max_len,
            mask_rate=args.mask_rate,
            device=device,
            use_amp=use_amp,
            amp_dtype=amp_dtype,
            scaler=scaler,
            rng=rng,
            epoch=epoch,
            total_epochs=args.epochs,
        )
        val_bits = _evaluate_neural(model, eval_items, args.batch_size, device)
        ep_sec = time.monotonic() - t_ep
        cur_lr = float(optimizer.param_groups[0]["lr"])

        entry = {
            "epoch": epoch,
            "train_bits_per_site": train_bits,
            "val_bits_per_site": val_bits,
            "lr": cur_lr,
            "elapsed_sec": round(ep_sec, 2),
        }
        history.append(entry)

        marker = ""
        if val_bits < best_val_bits:
            best_val_bits = val_bits
            best_epoch = epoch
            marker = "  [best]"
            cpu_state = {k: v.detach().cpu() for k, v in model.state_dict().items()}
            torch.save(
                {
                    "model_state_dict": cpu_state,
                    "config": model.config_dict(),
                    "best_epoch": best_epoch,
                    "best_val_bits_per_site": best_val_bits,
                    "baselines": baselines,
                    "history": history,
                    "train_args": train_args,
                },
                out_path,
            )

        print(
            f"Epoch {epoch:>2}/{args.epochs} summary: "
            f"train={train_bits:.4f} bits/site  "
            f"val={val_bits:.4f} bits/site  "
            f"(context={context_bits:.4f}, global={global_bits:.4f})  "
            f"[{ep_sec:.1f}s]{marker}"
        )

    # Refresh best checkpoint so it carries the complete training history.
    if out_path.exists():
        best_ckpt = torch.load(out_path, map_location="cpu", weights_only=True)
        best_ckpt["history"] = history
        torch.save(best_ckpt, out_path)

    summary = {
        "config": model.config_dict(),
        "train_args": train_args,
        "train_genes": len(encoded_train),
        "val_genes": len(encoded_val),
        "baselines": baselines,
        "best_epoch": best_epoch,
        "best_val_bits_per_site": best_val_bits,
        "checkpoint_path": str(out_path),
        "history": history,
    }
    with open(SUMMARY_PATH, "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2)

    print(f"\nBest val: {best_val_bits:.4f} bits/site at epoch {best_epoch}")
    print(f"Checkpoint saved to {out_path}")
    print(f"Training summary saved to {SUMMARY_PATH}")


if __name__ == "__main__":
    main()
