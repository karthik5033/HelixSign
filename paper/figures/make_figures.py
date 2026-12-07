"""
make_figures.py — Generate publication-quality IEEEtran figures for the HelixSign paper.

Reads empirical JSON artifacts from ml/artifacts/ relative to the repository root
and writes 300-dpi PNG and PDF figures into paper/figures/.

Usage (from repo root):
    python paper/figures/make_figures.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Dict, List, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch
import numpy as np


REPO_ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS_DIR = REPO_ROOT / "ml" / "artifacts"
OUT_DIR = Path(__file__).resolve().parent

# Colorblind-safe Okabe-Ito palette
PALETTE = {
    "blue": "#0072B2",
    "vermilion": "#D55E00",
    "green": "#009E73",
    "purple": "#CC79A7",
    "orange": "#E69F00",
    "sky": "#56B4E9",
    "dark": "#222222",
    "gray": "#666666",
    "light_gray": "#EAEAEA",
}

SCHEME_LABELS = {
    "naive": "Naive",
    "helixsign": "Rank-2\nRSCU",
    "dpe_global": "DPE\nGlobal",
    "dpe_gene": "DPE\nGene",
    "dpe_context": "DPE\nContext",
    "dpe_neural": "DPE\nNeural",
}

SCHEME_LABELS_INLINE = {
    "naive": "Naive",
    "helixsign": "Rank-2 RSCU",
    "dpe_global": "DPE-Global",
    "dpe_gene": "DPE-Gene",
    "dpe_context": "DPE-Context",
    "dpe_neural": "DPE-Neural",
}


def setup_style() -> None:
    plt.rcParams.update({
        "font.family": "serif",
        "font.serif": ["Times New Roman", "Times", "DejaVu Serif"],
        "mathtext.fontset": "stix",
        "font.size": 8.5,
        "axes.titlesize": 9.0,
        "axes.labelsize": 8.5,
        "xtick.labelsize": 7.5,
        "ytick.labelsize": 7.5,
        "legend.fontsize": 7.5,
        "axes.linewidth": 0.7,
        "grid.linewidth": 0.4,
        "lines.linewidth": 1.4,
        "patch.linewidth": 0.7,
        "figure.dpi": 300,
        "savefig.dpi": 300,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    })


def save_figure(fig: plt.Figure, stem: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for ext in ("png", "pdf"):
        out_path = OUT_DIR / f"{stem}.{ext}"
        fig.savefig(out_path, dpi=300, bbox_inches="tight", pad_inches=0.04)
    plt.close(fig)


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


# ---------------------------------------------------------------------------
# (a) fig_pipeline: End-to-end embedding and verification schematic
# ---------------------------------------------------------------------------

def _draw_box(
    ax: plt.Axes,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    facecolor: str,
    edgecolor: str = "#333333",
    fontsize: float = 6.8,
    bold: bool = False,
) -> Tuple[float, float, float, float]:
    box = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle="round,pad=0.012,rounding_size=0.025",
        facecolor=facecolor,
        edgecolor=edgecolor,
        linewidth=0.85,
    )
    ax.add_patch(box)
    ax.text(
        x + w / 2.0,
        y + h / 2.0,
        text,
        ha="center",
        va="center",
        fontsize=fontsize,
        fontweight="bold" if bold else "normal",
        color="#111111",
        linespacing=1.15,
    )
    return (x, y, w, h)


def _draw_arrow(
    ax: plt.Axes,
    start: Tuple[float, float],
    end: Tuple[float, float],
    color: str = "#333333",
    style: str = "-",
    rad: float = 0.0,
) -> None:
    arr = FancyArrowPatch(
        start,
        end,
        arrowstyle="-|>,head_length=3.5,head_width=2.2",
        linestyle=style,
        linewidth=0.9,
        color=color,
        connectionstyle=f"arc3,rad={rad}",
    )
    ax.add_patch(arr)


def make_fig_pipeline() -> None:
    fig, ax = plt.subplots(figsize=(7.16, 2.55))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 3.6)
    ax.axis("off")

    # Background lane bands
    ax.add_patch(FancyBboxPatch(
        (0.08, 1.90), 9.84, 1.55,
        boxstyle="round,pad=0.02,rounding_size=0.06",
        facecolor="#F7FAFC", edgecolor="#CBD5E1", linewidth=0.6, linestyle="--",
    ))
    ax.text(0.20, 3.30, "Embedding Path (Sender)", fontsize=7.2, fontweight="bold",
            color=PALETTE["blue"], va="center")

    ax.add_patch(FancyBboxPatch(
        (0.08, 0.12), 9.84, 1.48,
        boxstyle="round,pad=0.02,rounding_size=0.06",
        facecolor="#FFF9F5", edgecolor="#FED7AA", linewidth=0.6, linestyle="--",
    ))
    ax.text(0.20, 1.44, "Verification Path (Receiver)", fontsize=7.2, fontweight="bold",
            color=PALETTE["vermilion"], va="center")

    # Top row: Embedding pipeline
    y_top, h_box = 2.15, 0.88
    _draw_box(ax, 0.22, y_top, 1.42, h_box,
              "Payload (64 b)\nOwner | Proj | Batch\n+ 16-b HMAC", "#EBF5FB", PALETTE["blue"])
    _draw_box(ax, 1.92, y_top, 1.38, h_box,
              "RS(16,8) ECC\nover GF(256)\n(128-b tile)", "#EBF5FB", PALETTE["blue"])
    _draw_box(ax, 3.58, y_top, 1.48, h_box,
              "Keyed Carriers\nHKDF-SHA256\n+ Fisher-Yates", "#FEF5E7", PALETTE["orange"])
    _draw_box(ax, 5.34, y_top, 1.72, h_box,
              "DPE Block Coding\nGroup-balanced\n(Global / Gene /\nContext / NMC)", "#E8F8F5", PALETTE["green"])
    _draw_box(ax, 7.34, y_top, 1.25, h_box,
              "Synonymous\nCodon Swap\n(100% AA eq.)", "#E8F8F5", PALETTE["green"])
    _draw_box(ax, 8.85, y_top, 0.96, h_box,
              "Stamped\nGene\n(CDS)", "#EDE9FE", PALETTE["purple"], bold=True)

    _draw_arrow(ax, (1.66, y_top + h_box / 2), (1.90, y_top + h_box / 2))
    _draw_arrow(ax, (3.32, y_top + h_box / 2), (3.56, y_top + h_box / 2))
    _draw_arrow(ax, (5.08, y_top + h_box / 2), (5.32, y_top + h_box / 2))
    _draw_arrow(ax, (7.08, y_top + h_box / 2), (7.32, y_top + h_box / 2))
    _draw_arrow(ax, (8.61, y_top + h_box / 2), (8.83, y_top + h_box / 2))

    # Channel connector on right
    _draw_arrow(ax, (9.33, y_top - 0.02), (9.33, 1.24), color=PALETTE["gray"], style="--")
    ax.text(9.42, 1.68, "Bio / Seq.\nChannel", fontsize=6.4, color=PALETTE["gray"],
            ha="left", va="center")

    # Bottom row: Verification pipeline (right to left)
    y_bot = 0.30
    _draw_box(ax, 8.50, y_bot, 1.30, h_box,
              "Observed\nSequence\n(Subs / Indels)", "#FDEBD0", PALETTE["vermilion"])
    _draw_box(ax, 6.66, y_bot, 1.54, h_box,
              "Registry Lookup &\nBanded Alignment\n(Erasure Offsets)", "#FEF5E7", PALETTE["orange"])
    _draw_box(ax, 4.80, y_bot, 1.56, h_box,
              "Block / Codon\nExtraction\n(No Key Needed)", "#E8F8F5", PALETTE["green"])
    _draw_box(ax, 2.74, y_bot, 1.76, h_box,
              "Tile Vote +\nRS Errors & Erasures\nDecode (2t+e <= 8)", "#EBF5FB", PALETTE["blue"])
    _draw_box(ax, 0.22, y_bot, 2.22, h_box,
              "HMAC-SHA256 Verification\n& Provenance Output\n(Owner, Project, Batch)", "#EBF5FB", PALETTE["blue"], bold=True)

    _draw_arrow(ax, (8.48, y_bot + h_box / 2), (8.22, y_bot + h_box / 2))
    _draw_arrow(ax, (6.64, y_bot + h_box / 2), (6.38, y_bot + h_box / 2))
    _draw_arrow(ax, (4.78, y_bot + h_box / 2), (4.52, y_bot + h_box / 2))
    _draw_arrow(ax, (2.72, y_bot + h_box / 2), (2.46, y_bot + h_box / 2))

    # Secret key dashed indicator
    ax.text(4.32, 3.24, "Master Secret K", fontsize=6.6, fontweight="bold",
            color="#444444", ha="center",
            bbox=dict(boxstyle="round,pad=0.18", fc="white", ec="#888888", lw=0.6))
    _draw_arrow(ax, (4.32, 3.12), (4.32, 3.05), color="#555555", style=":")
    _draw_arrow(ax, (4.65, 3.19), (6.15, 3.05), color="#555555", style=":")

    save_figure(fig, "fig_pipeline")


# ---------------------------------------------------------------------------
# (b) fig_warden_heatmap: Train-scheme x Test-scheme AUC heatmaps
# ---------------------------------------------------------------------------

def make_fig_warden_heatmap(iw_data: dict) -> None:
    schemes = iw_data["schemes"]
    tick_labels = [SCHEME_LABELS[s] for s in schemes]
    n = len(schemes)

    fig, axes = plt.subplots(1, 2, figsize=(7.16, 3.15), sharey=True)
    det_specs = [
        ("kmer_detector", "(a) k-mer XGBoost Warden"),
        ("cnn_detector", "(b) 1D CNN Warden"),
    ]

    im_handle = None
    for ax, (det_key, panel_label) in zip(axes, det_specs):
        agg = iw_data["aggregate"][det_key]
        mat = np.zeros((n, n), dtype=float)
        stds = np.zeros((n, n), dtype=float)
        for i, train_s in enumerate(schemes):
            for j, test_s in enumerate(schemes):
                cell = agg[f"train_{train_s}__test_{test_s}"]
                mat[i, j] = cell["mean"]
                stds[i, j] = cell["std"] if cell["std"] is not None else 0.0

        im_handle = ax.imshow(mat, vmin=0.45, vmax=1.0, cmap="YlGnBu", aspect="equal")
        ax.set_xticks(range(n))
        ax.set_xticklabels(tick_labels)
        ax.set_yticks(range(n))
        ax.set_yticklabels(tick_labels)
        ax.set_xlabel("Test Scheme")
        ax.set_title(panel_label, fontsize=8.5, pad=6)

        for i in range(n):
            for j in range(n):
                val = mat[i, j]
                txt_color = "white" if val >= 0.78 else "#111111"
                weight = "bold" if i == j else "normal"
                ax.text(
                    j, i, f"{val:.3f}",
                    ha="center", va="center",
                    fontsize=7.2, fontweight=weight, color=txt_color,
                )
                if i == j:
                    rect = plt.Rectangle(
                        (j - 0.5, i - 0.5), 1, 1,
                        fill=False, edgecolor=PALETTE["vermilion"], linewidth=1.3,
                    )
                    ax.add_patch(rect)

    axes[0].set_ylabel("Training Scheme")
    fig.subplots_adjust(right=0.88, wspace=0.14)
    cbar_ax = fig.add_axes([0.90, 0.17, 0.018, 0.66])
    cbar = fig.colorbar(im_handle, cax=cbar_ax)
    cbar.set_label("ROC AUC (3-seed mean)", fontsize=8.0)
    cbar.ax.tick_params(labelsize=7.2)

    save_figure(fig, "fig_warden_heatmap")


# ---------------------------------------------------------------------------
# (c) fig_informed_vs_uninformed: Grouped bars with std error bars
# ---------------------------------------------------------------------------

def make_fig_informed_vs_uninformed(iw_data: dict) -> None:
    schemes = iw_data["schemes"]
    x_labels = [SCHEME_LABELS[s] for s in schemes]
    x = np.arange(len(schemes))
    width = 0.35

    fig, axes = plt.subplots(1, 2, figsize=(7.16, 2.75), sharey=True)
    det_specs = [
        ("kmer_detector", "(a) k-mer XGBoost"),
        ("cnn_detector", "(b) 1D CNN"),
    ]

    for ax, (det_key, panel_label) in zip(axes, det_specs):
        agg = iw_data["aggregate"][det_key]
        uninformed_means: List[float] = []
        uninformed_stds: List[float] = []
        informed_means: List[float] = []
        informed_stds: List[float] = []

        for s in schemes:
            inf_cell = agg[f"train_{s}__test_{s}"]
            informed_means.append(inf_cell["mean"])
            informed_stds.append(inf_cell["std"] or 0.0)

            # Uninformed baseline: detector trained on naive for all non-naive schemes;
            # for naive itself, cross-scheme detector trained on helixsign.
            train_ref = "helixsign" if s == "naive" else "naive"
            un_cell = agg[f"train_{train_ref}__test_{s}"]
            uninformed_means.append(un_cell["mean"])
            uninformed_stds.append(un_cell["std"] or 0.0)

        bars1 = ax.bar(
            x - width / 2, uninformed_means, width, yerr=uninformed_stds,
            capsize=2.5, color=PALETTE["sky"], edgecolor="#333333",
            label="Uninformed (Naive-trained*)", error_kw={"elinewidth": 0.8},
        )
        bars2 = ax.bar(
            x + width / 2, informed_means, width, yerr=informed_stds,
            capsize=2.5, color=PALETTE["vermilion"], edgecolor="#333333",
            label="Informed (Same-scheme)", error_kw={"elinewidth": 0.8},
        )

        ax.axhline(0.5, color=PALETTE["gray"], linestyle="--", linewidth=0.9, label="Chance (0.50)")
        ax.set_xticks(x)
        ax.set_xticklabels(x_labels)
        ax.set_ylim(0.40, 1.07)
        ax.grid(axis="y", alpha=0.35)
        ax.set_axisbelow(True)
        ax.set_title(panel_label, fontsize=8.5, pad=5)

        for rect in list(bars1) + list(bars2):
            h = rect.get_height()
            ax.text(
                rect.get_x() + rect.get_width() / 2.0,
                h + 0.015,
                f"{h:.2f}",
                ha="center", va="bottom", fontsize=6.4,
            )

    axes[0].set_ylabel("ROC AUC")
    axes[1].legend(loc="upper right", frameon=True, framealpha=0.92, edgecolor="#CCCCCC")
    fig.tight_layout(w_pad=1.2)
    save_figure(fig, "fig_informed_vs_uninformed")


# ---------------------------------------------------------------------------
# (d) fig_noise: Recovery & non-erased BER vs noise rate
# ---------------------------------------------------------------------------

def make_fig_noise(noise_data: dict) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(7.16, 2.75))

    # Left panel: Substitution channel (recovery + BER)
    ax_l = axes[0]
    sub = noise_data["substitution_benchmark"]
    sub_rates = sorted(sub.keys(), key=float)
    x_sub = np.array([float(r) * 100.0 for r in sub_rates])
    rec_sub = np.array([sub[r]["mean_recovery"] * 100.0 for r in sub_rates])
    std_sub = np.array([sub[r]["std_recovery"] * 100.0 for r in sub_rates])
    ber_sub = np.array([sub[r]["mean_ber_non_erased"] * 100.0 for r in sub_rates])

    l1 = ax_l.errorbar(
        x_sub, rec_sub, yerr=std_sub, marker="o", markersize=4, capsize=2.5,
        color=PALETTE["blue"], label="Bit Recovery (%)",
    )
    ax_l.set_xlabel("Substitution Rate (%)")
    ax_l.set_ylabel("Bit Recovery (%)", color=PALETTE["blue"])
    ax_l.tick_params(axis="y", labelcolor=PALETTE["blue"])
    ax_l.set_ylim(85.0, 101.5)
    ax_l.grid(True, alpha=0.35)
    ax_l.set_title("(a) Substitution Channel (No ECC)", fontsize=8.5, pad=5)

    ax_l2 = ax_l.twinx()
    l2 = ax_l2.plot(
        x_sub, ber_sub, marker="s", markersize=3.8, linestyle="--",
        color=PALETTE["vermilion"], label="Raw BER (%)",
    )
    ax_l2.set_ylabel("Raw BER (%)", color=PALETTE["vermilion"])
    ax_l2.tick_params(axis="y", labelcolor=PALETTE["vermilion"])
    ax_l2.set_ylim(-0.5, 10.5)

    lines = [l1] + l2
    labels = [l.get_label() for l in lines]
    ax_l.legend(lines, labels, loc="center right", frameon=True, framealpha=0.92, edgecolor="#CCCCCC")

    # Right panel: Indel channels (recovery vs rate)
    ax_r = axes[1]
    indel_channels = [
        ("insertion_benchmark", "Insertion-only", PALETTE["orange"], "^", "-"),
        ("deletion_benchmark", "Deletion-only", PALETTE["purple"], "v", "--"),
        ("combined_indel_benchmark", "Combined Indels", PALETTE["green"], "D", "-"),
    ]
    for ch_key, ch_label, color, marker, ls in indel_channels:
        ch = noise_data[ch_key]
        rates = sorted(ch.keys(), key=float)
        xr = np.array([float(r) * 100.0 for r in rates])
        yr = np.array([ch[r]["mean_recovery"] * 100.0 for r in rates])
        sr = np.array([ch[r]["std_recovery"] * 100.0 for r in rates])
        ax_r.errorbar(
            xr, yr, yerr=sr, marker=marker, markersize=4, linestyle=ls,
            capsize=2.5, color=color, label=ch_label,
        )

    ax_r.set_xlabel("Per-Base Indel Rate (%)")
    ax_r.set_ylabel("Bit Recovery (%)")
    ax_r.set_ylim(-5.0, 72.0)
    ax_r.grid(True, alpha=0.35)
    ax_r.set_title("(b) Indel Channels (Conservative Frame Gate)", fontsize=8.5, pad=5)
    ax_r.legend(loc="upper right", frameon=True, framealpha=0.92, edgecolor="#CCCCCC")

    fig.tight_layout(w_pad=1.5)
    save_figure(fig, "fig_noise")


# ---------------------------------------------------------------------------
# (e) fig_sweep: Capacity vs stealth frontier (sweep_*.json)
# ---------------------------------------------------------------------------

def make_fig_sweep() -> None:
    points: List[Tuple[int, float, float]] = []
    for path in sorted(ARTIFACTS_DIR.glob("sweep_*.json")):
        m = re.search(r"sweep_(\d+)\.json$", path.name)
        if not m:
            continue
        data = load_json(path)
        n_carriers = int(data.get("n_carriers", m.group(1)))
        auc = data["aggregate"]["kmer_detector"]["train_dpe_context__test_dpe_context"]["mean"]
        acc = data["per_seed"][0]["kmer_detector"]["dpe_context"]["dpe_context"]["accuracy"]
        points.append((n_carriers, float(auc), float(acc)))

    points.sort(key=lambda item: item[0])
    carriers = np.array([p[0] for p in points])
    aucs = np.array([p[1] for p in points])
    accs = np.array([p[2] for p in points])

    fig, ax = plt.subplots(figsize=(3.5, 2.5))
    ax.plot(
        carriers, aucs, marker="o", markersize=4.5,
        color=PALETTE["blue"], label="Informed k-mer AUC",
    )
    ax.plot(
        carriers, accs, marker="s", markersize=4.0, linestyle="--",
        color=PALETTE["green"], label="Warden Accuracy",
    )
    ax.axhline(0.5, color=PALETTE["gray"], linestyle=":", linewidth=1.0, label="Chance (0.50)")

    for c, a in zip(carriers, aucs):
        offset_y = 0.018 if c != 128 else -0.032
        ax.text(c, a + offset_y, f"{a:.3f}", ha="center", va="bottom" if offset_y > 0 else "top",
                fontsize=6.6, color=PALETTE["blue"])

    ax.set_xscale("log", base=2)
    ax.set_xticks(carriers)
    ax.set_xticklabels([str(c) for c in carriers])
    ax.set_xlabel("Carrier Sites per Gene (slack = 6 bits)")
    ax.set_ylabel("Informed-Warden Score")
    ax.set_ylim(0.45, 0.92)
    ax.grid(True, alpha=0.35)
    ax.legend(loc="upper left", frameon=True, framealpha=0.92, edgecolor="#CCCCCC")

    fig.tight_layout()
    save_figure(fig, "fig_sweep")


# ---------------------------------------------------------------------------
# (f) fig_dpe_grouping: Illustrative diagram of group-balanced coding
# ---------------------------------------------------------------------------

def make_fig_dpe_grouping() -> None:
    fig, ax = plt.subplots(figsize=(7.16, 2.45))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 3.2)
    ax.axis("off")

    # Left: Ordered block outcomes
    ax.text(1.45, 2.95, "1. Block Outcomes Sorted by $p_o$", fontsize=7.6,
            fontweight="bold", ha="center", color="#111111")
    outcomes = [
        ("TTC-TTC", 0.25, PALETTE["blue"]),
        ("TTC-TTT", 0.20, PALETTE["sky"]),
        ("TTT-TTC", 0.20, PALETTE["green"]),
        ("TTT-TTT", 0.15, PALETTE["orange"]),
        ("CTG-TTC", 0.12, PALETTE["purple"]),
        ("CTG-TTT", 0.08, PALETTE["vermilion"]),
    ]
    y_cursor = 2.45
    for idx, (label, prob, col) in enumerate(outcomes):
        bar_w = prob * 8.0
        ax.add_patch(FancyBboxPatch(
            (0.25, y_cursor - 0.28), bar_w, 0.28,
            boxstyle="round,pad=0.01,rounding_size=0.02",
            facecolor=col, edgecolor="#222222", alpha=0.88, linewidth=0.7,
        ))
        ax.text(0.30 + bar_w + 0.08, y_cursor - 0.14, f"{label} ({prob:.2f})",
                va="center", ha="left", fontsize=6.5, color="#111111")
        y_cursor -= 0.39

    # Middle: LPT greedy partitioning into 2^t = 2 groups (t = 1 bit)
    _draw_arrow(ax, (3.15, 1.45), (3.85, 1.45))
    ax.text(3.50, 1.78, "LPT Greedy\nPartition\n($2^t$ groups)", fontsize=6.6,
            ha="center", va="bottom", color="#222222")

    ax.text(5.20, 2.95, "2. Balanced Groups ($W_g \\approx 2^{-t}$)", fontsize=7.6,
            fontweight="bold", ha="center", color="#111111")

    # Group 0 stacked bar (0.25 + 0.15 + 0.08 = 0.48)
    ax.text(4.20, 2.38, "Group $g=0$ (bit 0)\n$W_0 = 0.48$", fontsize=6.6,
            ha="left", va="center", color="#111111", fontweight="bold")
    g0_items = [("0.25", 0.25, PALETTE["blue"]), ("0.15", 0.15, PALETTE["orange"]), ("0.08", 0.08, PALETTE["vermilion"])]
    x0 = 4.20
    for txt, p, col in g0_items:
        w = p * 4.5
        ax.add_patch(FancyBboxPatch(
            (x0, 1.75), w, 0.36,
            boxstyle="square,pad=0.0", facecolor=col, edgecolor="#222222", alpha=0.88, linewidth=0.7,
        ))
        ax.text(x0 + w / 2, 1.93, txt, ha="center", va="center", fontsize=6.2, color="white", fontweight="bold")
        x0 += w

    # Group 1 stacked bar (0.20 + 0.20 + 0.12 = 0.52)
    ax.text(4.20, 1.25, "Group $g=1$ (bit 1)\n$W_1 = 0.52$", fontsize=6.6,
            ha="left", va="center", color="#111111", fontweight="bold")
    g1_items = [("0.20", 0.20, PALETTE["sky"]), ("0.20", 0.20, PALETTE["green"]), ("0.12", 0.12, PALETTE["purple"])]
    x1 = 4.20
    for txt, p, col in g1_items:
        w = p * 4.5
        ax.add_patch(FancyBboxPatch(
            (x1, 0.62), w, 0.36,
            boxstyle="square,pad=0.0", facecolor=col, edgecolor="#222222", alpha=0.88, linewidth=0.7,
        ))
        ax.text(x1 + w / 2, 0.80, txt, ha="center", va="center", fontsize=6.2, color="white", fontweight="bold")
        x1 += w

    # Ideal target dashed line at mass = 0.50
    ax.plot([4.20 + 0.50 * 4.5, 4.20 + 0.50 * 4.5], [0.48, 2.20],
            color="#222222", linestyle="--", linewidth=0.8)
    ax.text(4.20 + 0.50 * 4.5, 0.32, "Ideal $2^{-t}=0.50$", fontsize=6.2, ha="center", color="#444444")

    # Right: Keyed selection & exact decoding
    _draw_arrow(ax, (6.75, 1.93), (7.45, 1.93))
    _draw_arrow(ax, (6.75, 0.80), (7.45, 0.80))

    _draw_box(ax, 7.50, 1.56, 2.30, 1.10,
              "3. Keyed Sampling\nPayload bits select group $g$.\nSecret key draws $o \\in g$\nwith prob. $p_o / W_g$.",
              "#E8F8F5", PALETTE["green"], fontsize=6.5)
    _draw_box(ax, 7.50, 0.30, 2.30, 0.98,
              "4. Exact Decoding\nObserved tuple $o$ maps\nuniquely back to $g$\n(key not required).",
              "#EBF5FB", PALETTE["blue"], fontsize=6.5)

    save_figure(fig, "fig_dpe_grouping")


def main() -> None:
    setup_style()
    iw_data = load_json(ARTIFACTS_DIR / "informed_warden_v2.json")
    noise_data = load_json(ARTIFACTS_DIR / "noise_benchmark.json")

    make_fig_pipeline()
    make_fig_warden_heatmap(iw_data)
    make_fig_informed_vs_uninformed(iw_data)
    make_fig_noise(noise_data)
    make_fig_sweep()
    make_fig_dpe_grouping()
    print(f"Generated 6 figures (PNG + PDF) in {OUT_DIR}")


if __name__ == "__main__":
    main()
