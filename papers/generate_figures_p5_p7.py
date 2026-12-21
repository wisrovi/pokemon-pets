import json
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
import numpy as np

PAPERS_DIR = "/home/william.rodriguez/Documents/pokemon-pets/papers"
plt.rcParams.update({
    "font.family": "serif",
    "font.size": 9,
    "axes.titlesize": 10,
    "axes.labelsize": 9,
    "xtick.labelsize": 8,
    "ytick.labelsize": 8,
    "legend.fontsize": 8,
    "figure.dpi": 300,
})


def draw_box(ax, x, y, w, h, title, sub, fc="#eef2ff", ec="#3730a3"):
    box = patches.FancyBboxPatch(
        (x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.03",
        linewidth=1.2, edgecolor=ec, facecolor=fc
    )
    ax.add_patch(box)
    ax.text(x + w / 2, y + h * 0.62, title, ha="center", va="center", fontweight="bold", fontsize=8.3, color="#111827")
    if sub:
        ax.text(x + w / 2, y + h * 0.28, sub, ha="center", va="center", fontsize=6.9, color="#374151")


def draw_arrow(ax, x0, y0, x1, y1, label=""):
    ax.annotate("", xy=(x1, y1), xytext=(x0, y0), arrowprops=dict(arrowstyle="->", color="#4b5563", lw=1.15))
    if label:
        ax.text((x0 + x1) / 2, (y0 + y1) / 2 + 0.03, label, ha="center", va="bottom", fontsize=6.8, color="#374151")


def save_both(fig, paper_dir, filename):
    for lang in ("en", "es"):
        out = os.path.join(PAPERS_DIR, paper_dir, lang, "figures", filename)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        fig.savefig(out, format="pdf", bbox_inches="tight")
    plt.close(fig)


def gen_paper5():
    pdir = "paper_5_quality_gates_antiburnout"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper5.json")))

    fig, ax = plt.subplots(figsize=(6.2, 2.6))
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    draw_box(ax, 0.02, 0.62, 0.26, 0.28, "Terminal Stream", "pytest / pylint / cov", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.26, 0.28, "Flow Tracker", "60 min Flow / 5 min Break", fc="#f5f3ff", ec="#6d28d9")
    draw_box(ax, 0.37, 0.38, 0.27, 0.32, "Quality & Charge", "Cooldowns + AntiBurnout", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.73, 0.62, 0.25, 0.28, "ArenaCharge [0..200]", "Quality-Weighted Duels", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.73, 0.14, 0.25, 0.28, "D1 Study Metrics", "Workday & Median Stats", fc="#fff7ed", ec="#c2410c")
    draw_arrow(ax, 0.28, 0.76, 0.37, 0.58, "0.43 us")
    draw_arrow(ax, 0.28, 0.28, 0.37, 0.48, "rested")
    draw_arrow(ax, 0.64, 0.58, 0.73, 0.76, "-90% spam")
    draw_arrow(ax, 0.64, 0.46, 0.73, 0.28, "daily")
    save_both(fig, pdir, "fig1_quality_arch.pdf")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    ab = data["ablation_goodhart_spam_120_commits"]
    modes = ["Naive\n(Unweighted)", "wPokemon\n(Cooldown)", "Sustainable\n(Quality+Rest)"]
    charges = [ab["naive_unweighted"]["total_charge"], ab["wpipe_cooldown_guarded"]["total_charge"], data["sustainable_quality_session"]["total_charge"]]
    colors = ["#dc2626", "#f59e0b", "#059669"]
    bars = ax1.bar(modes, charges, color=colors, width=0.52)
    ax1.set_ylabel("Arena Charge Accumulated")
    ax1.set_title("(a) Goodhart Spam Suppression")
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, charges):
        ax1.text(b.get_x() + b.get_width() / 2, v + 40, str(v), ha="center", va="bottom", fontsize=7.5)

    gl = data["gate_latencies"]
    gnames = ["Cmd\nOutcome", "Bypass\nRegex", "Floating\nReqs"]
    gkeys = ["parse_command_outcome", "count_forbidden_bypasses", "count_floating_requirements"]
    p50s = [gl[k]["p50_us"] for k in gkeys]
    p95s = [gl[k]["p95_us"] for k in gkeys]
    x = np.arange(len(gnames)); w = 0.35
    ax2.bar(x - w / 2, p50s, width=w, label="p50 (us)", color="#2563eb")
    ax2.bar(x + w / 2, p95s, width=w, label="p95 (us)", color="#f59e0b")
    ax2.set_xticks(x); ax2.set_xticklabels(gnames)
    ax2.set_ylabel("Latency (microseconds)")
    ax2.set_title("(b) Gate Parser Latency (N=10,000)")
    ax2.legend(frameon=False); ax2.grid(axis="y", linestyle="--", alpha=0.4)
    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_quality.pdf")


def gen_paper6():
    pdir = "paper_6_daemon_hotswap_lifecycle"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper6.json")))

    fig, ax = plt.subplots(figsize=(6.2, 2.6))
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    draw_box(ax, 0.02, 0.62, 0.26, 0.28, "Extension Host", "expectedVersion Check", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.26, 0.28, "Atomic Download", "ELF / PE Magic Guard", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.38, 0.38, 0.26, 0.32, "Hot-Swap Controller", "POST /shutdown (409)", fc="#fef2f2", ec="#b91c1c")
    draw_box(ax, 0.73, 0.62, 0.25, 0.28, "Detached Daemon", "wpokemon-arena v1.9.3", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.73, 0.14, 0.25, 0.28, "SpriteCache LRU", "80-File Bounded Disk", fc="#f5f3ff", ec="#6d28d9")
    draw_arrow(ax, 0.28, 0.76, 0.38, 0.58, "/health")
    draw_arrow(ax, 0.28, 0.28, 0.38, 0.48, "100% valid")
    draw_arrow(ax, 0.64, 0.58, 0.73, 0.76, "if idle")
    draw_arrow(ax, 0.64, 0.46, 0.73, 0.28, "-73.3% files")
    save_both(fig, pdir, "fig1_hotswap_arch.pdf")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    hs = data["hotswap_409_guard"]
    cats = ["Unguarded\nSIGKILL", "409-Guarded\n/shutdown"]
    vals = [hs["unguarded_kill_duels_interrupted"], hs["guarded_duels_interrupted"]]
    bars = ax1.bar(cats, vals, color=["#dc2626", "#059669"], width=0.45)
    ax1.set_ylabel("Active Duels Interrupted (of 50)")
    ax1.set_ylim(0, 60)
    ax1.set_title("(a) Active-Duel Upgrade Safety")
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, vals):
        ax1.text(b.get_x() + b.get_width() / 2, v + 1.5, f"{v}/50", ha="center", va="bottom", fontsize=8)

    sc = data["sprite_cache_lru"]
    sc_cats = ["Unbounded\nCache", "SpriteCache\nLRU (cap=80)"]
    sc_vals = [sc["unbounded_retained_files"], sc["lru_retained_files"]]
    bars2 = ax2.bar(sc_cats, sc_vals, color=["#64748b", "#2563eb"], width=0.45)
    ax2.set_ylabel("Retained PNG Files (of 300)")
    ax2.set_ylim(0, 350)
    ax2.set_title("(b) SpriteCache Storage Footprint")
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars2, sc_vals):
        ax2.text(b.get_x() + b.get_width() / 2, v + 8, str(v), ha="center", va="bottom", fontsize=8)
    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_lifecycle.pdf")


def gen_paper7():
    pdir = "paper_7_stealth_progressive_disclosure"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper7.json")))

    fig, ax = plt.subplots(figsize=(6.2, 2.5))
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    draw_box(ax, 0.02, 0.36, 0.25, 0.34, "Stealth Default", "Clicks=0 (Opacity 0.15)", fc="#f1f5f9", ec="#475569")
    draw_box(ax, 0.36, 0.60, 0.27, 0.30, "Progressive Clicks", "Steps 1..5 (+0.17 Opacity)", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.36, 0.12, 0.27, 0.30, "Panic / Hide API", "POST /hide (0.36 ms)", fc="#fef2f2", ec="#b91c1c")
    draw_box(ax, 0.72, 0.36, 0.26, 0.34, "6th Click Wrap", "Resets to Stealth (0.15)", fc="#ecfdf5", ec="#047857")
    draw_arrow(ax, 0.27, 0.60, 0.36, 0.75, "click 1..5")
    draw_arrow(ax, 0.27, 0.45, 0.36, 0.27, "Ctrl+Alt+H")
    draw_arrow(ax, 0.63, 0.75, 0.72, 0.58, "click 6")
    save_both(fig, pdir, "fig1_stealth_state.pdf")

    steps = data["progressive_reveal_steps"]
    clicks = [s["input_click"] for s in steps]
    opacities = [s["opacity"] for s in steps]
    scales = [s["scale"] for s in steps]
    huds = [s["hudAlpha"] for s in steps]

    fig, ax = plt.subplots(figsize=(5.6, 2.5))
    ax.plot(clicks, opacities, marker="o", label="Window Opacity", color="#2563eb", lw=1.8)
    ax.plot(clicks, scales, marker="s", label="Sprite Scale", color="#059669", lw=1.8)
    ax.plot(clicks, huds, marker="^", linestyle="--", label="HUD Alpha", color="#f59e0b", lw=1.5)
    ax.set_xticks(clicks)
    ax.set_xticklabels([f"C{c}" if c < 6 else "C6\n(Wrap)" for c in clicks])
    ax.set_ylabel("Normalized Visual Intensity")
    ax.set_xlabel("Interactive Reveal Click Index")
    ax.set_title("Stealth-First 6-Click Progressive Disclosure Curve")
    ax.set_ylim(0, 1.12)
    ax.grid(True, linestyle="--", alpha=0.4)
    ax.legend(frameon=False, fontsize=7.5)
    fig.tight_layout()
    save_both(fig, pdir, "fig2_reveal_curve.pdf")


if __name__ == "__main__":
    gen_paper5()
    gen_paper6()
    gen_paper7()
    print("P5_P7_FIGS_OK")
