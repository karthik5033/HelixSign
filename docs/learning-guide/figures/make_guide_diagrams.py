import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

plt.rcParams["font.family"] = "DejaVu Sans"
plt.rcParams["axes.edgecolor"] = "#334155"


def draw_box(ax, x, y, w, h, title, body, fc="#f8fafc", ec="#334155", title_fc="#1e293b", lw=1.4):
    box = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.02,rounding_size=0.04",
        facecolor=fc, edgecolor=ec, linewidth=lw,
    )
    ax.add_patch(box)
    ax.text(
        x + w / 2, y + h - 0.12, title,
        ha="center", va="top", fontsize=9.5, fontweight="bold", color=title_fc,
    )
    if body:
        ax.text(
            x + w / 2, y + h / 2 - 0.08, body,
            ha="center", va="center", fontsize=7.6, color="#334155", linespacing=1.35,
        )


def draw_arrow(ax, x1, y1, x2, y2, label="", color="#475569", ls="-", rad=0.0):
    arr = FancyArrowPatch(
        (x1, y1), (x2, y2),
        arrowstyle="-|>,head_length=5,head_width=3",
        color=color, linewidth=1.3, linestyle=ls,
        connectionstyle=f"arc3,rad={rad}",
    )
    ax.add_patch(arr)
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        ax.text(
            mx, my + 0.06, label,
            ha="center", va="bottom", fontsize=7.2, color=color,
            bbox=dict(boxstyle="round,pad=0.15", facecolor="white", edgecolor="none", alpha=0.85),
        )


def make_architecture():
    fig, ax = plt.subplots(figsize=(9.5, 4.8), dpi=300)
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 5.2)
    ax.axis("off")

    # Frontend
    draw_box(
        ax, 0.25, 1.3, 2.45, 3.4,
        "Frontend (Next.js :3000)",
        "11-Step 3D Simulation\n"
        "Stamp & Verify Studio\n"
        "Stealth & Stress Lab\n"
        "Attack Arena & Trace\n"
        "Registry & Benchmark\n\n"
        "Rewrites:\n"
        "/api/* -> Backend\n"
        "/ml/* -> ML Service",
        fc="#fff7ed", ec="#ea580c", title_fc="#9a3412",
    )

    # Backend
    draw_box(
        ax, 3.35, 1.65, 3.15, 3.05,
        "Backend API (Next.js :3001)",
        "Core Crypto & Coding (src/core/)\n"
        "• HKDF-SHA256 & HMAC-SHA256\n"
        "• RS(16,8) over GF(256)\n"
        "• Fisher-Yates Carrier Layout\n"
        "• Banded Global Alignment\n\n"
        "Services & Routes (/api/*)\n"
        "stamp | verify | trace | stealth\n"
        "stress | attack | benchmark | registry",
        fc="#eff6ff", ec="#2563eb", title_fc="#1e40af",
    )

    # SQLite
    draw_box(
        ax, 3.35, 0.25, 3.15, 1.05,
        "SQLite Registry (node:sqlite)",
        "Tables: stamps, entity_codes\n"
        "Local: data/helixsign.db | Vercel: /tmp/helixsign.db",
        fc="#f1f5f9", ec="#475569", title_fc="#0f172a",
    )

    # ML Service
    draw_box(
        ax, 7.15, 1.3, 2.6, 3.4,
        "ML Service (FastAPI :8000)",
        "Steganalysis Detectors:\n"
        "• k-mer XGBoost (3,4,6-mers)\n"
        "• 1D-CNN (256-bp window)\n\n"
        "Research Embedders (dpe.py):\n"
        "• global | gene | context\n"
        "• neural (NMC Transformer)\n\n"
        "Channel & Bio Engine:\n"
        "• /ml/embed, /ml/extract\n"
        "• /ml/detect, /ml/channel",
        fc="#ecfdf5", ec="#059669", title_fc="#065f46",
    )

    # Stub badge
    draw_box(
        ax, 7.15, 0.25, 2.6, 0.75,
        "Standalone Fallback",
        "USE_STUBS=true runs TS stubs\nin Backend if ML is offline",
        fc="#fefce8", ec="#ca8a04", title_fc="#854d0e",
    )

    draw_arrow(ax, 2.72, 3.2, 3.33, 3.2, "/api/*", color="#1d4ed8")
    draw_arrow(ax, 4.92, 1.63, 4.92, 1.32, "SQL", color="#475569")
    draw_arrow(ax, 6.52, 3.2, 7.13, 3.2, "HTTP JSON", color="#059669")
    draw_arrow(ax, 2.72, 1.85, 7.13, 1.85, "/ml/channel", color="#059669", ls="--", rad=0.18)

    fig.tight_layout(pad=0.2)
    fig.savefig("docs/learning-guide/figures/fig_architecture.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


def make_payload_ecc():
    fig, ax = plt.subplots(figsize=(9.5, 3.8), dpi=300)
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4.0)
    ax.axis("off")

    # Row 1: 8-byte payload
    ax.text(0.2, 3.65, "1. 8-Byte (64-bit) Authenticated Payload", fontsize=9.5, fontweight="bold", color="#0f172a")
    fields = [
        ("Owner (16b)\n'Acme Bio'\n0x9B40", "#dbeafe", "#2563eb"),
        ("Project (16b)\n'GFP Reporter'\n0xC39F", "#dbeafe", "#2563eb"),
        ("Batch (16b)\n'Batch-01'\n0x1DB2", "#dbeafe", "#2563eb"),
        ("MAC (16b)\nHMAC-SHA256\n0xC9FD", "#ffedd5", "#ea580c"),
    ]
    for idx, (txt, fc, ec) in enumerate(fields):
        x = 0.2 + idx * 2.35
        box = FancyBboxPatch((x, 2.65), 2.2, 0.82, boxstyle="round,pad=0.02,rounding_size=0.04", facecolor=fc, edgecolor=ec, lw=1.3)
        ax.add_patch(box)
        ax.text(x + 1.1, 3.06, txt, ha="center", va="center", fontsize=8.0, color="#0f172a", linespacing=1.3)

    # Row 2: RS(16,8) Codeword
    ax.text(0.2, 2.25, "2. Systematic Reed-Solomon RS(16, 8) Codeword over GF(256) — 16 Bytes (128 Bits)", fontsize=9.5, fontweight="bold", color="#0f172a")
    draw_box(
        ax, 0.2, 1.35, 4.65, 0.72,
        "Data Bytes [0..7] (8 Bytes)",
        "9B 40 C3 9F 1D B2 C9 FD",
        fc="#eff6ff", ec="#2563eb", title_fc="#1e40af",
    )
    draw_box(
        ax, 5.05, 1.35, 4.65, 0.72,
        "RS Parity Bytes [8..15] (8 Bytes, up to 4 errors / 8 erasures)",
        "35 0F 72 DA 1C 99 E9 E2",
        fc="#f1f5f9", ec="#334155", title_fc="#0f172a",
    )

    # Row 3: Tiling across sfGFP
    ax.text(0.2, 0.95, "3. Keyed Tiling Across sfGFP (717 bp = 239 Codons, 209 Eligible Carriers)", fontsize=9.5, fontweight="bold", color="#0f172a")
    draw_box(
        ax, 0.2, 0.15, 5.8, 0.65,
        "Full Tile 1 (128 Carrier Codons)",
        "Bits 0..127 -> Key-shuffled codons [160, 70, 8, 199, 105, 59, ...]",
        fc="#fff7ed", ec="#ea580c", title_fc="#9a3412",
    )
    draw_box(
        ax, 6.2, 0.15, 3.5, 0.65,
        "Partial Tile 2 (81 Codons)",
        "Repeats bits 0..80 (weighted vote)",
        fc="#fef3c7", ec="#d97706", title_fc="#92400e",
    )

    draw_arrow(ax, 4.9, 2.62, 4.9, 2.40, "", color="#475569")
    draw_arrow(ax, 4.9, 1.32, 4.9, 1.10, "", color="#475569")

    fig.tight_layout(pad=0.2)
    fig.savefig("docs/learning-guide/figures/fig_payload_ecc.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    make_architecture()
    make_payload_ecc()
    print("Generated fig_architecture.png and fig_payload_ecc.png")
