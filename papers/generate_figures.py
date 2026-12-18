import json
import os
import shutil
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
    ax.text(x + w / 2, y + h * 0.62, title, ha="center", va="center", fontweight="bold", fontsize=8.5, color="#111827")
    if sub:
        ax.text(x + w / 2, y + h * 0.28, sub, ha="center", va="center", fontsize=7.0, color="#374151")


def draw_arrow(ax, x0, y0, x1, y1, label=""):
    ax.annotate(
        "", xy=(x1, y1), xytext=(x0, y0),
        arrowprops=dict(arrowstyle="->", color="#4b5563", lw=1.2)
    )
    if label:
        ax.text((x0 + x1) / 2, (y0 + y1) / 2 + 0.03, label, ha="center", va="bottom", fontsize=7, color="#374151")


def save_both(fig, paper_dir, filename):
    for lang in ("en", "es"):
        out = os.path.join(PAPERS_DIR, paper_dir, lang, "figures", filename)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        fig.savefig(out, format="pdf", bbox_inches="tight")
    plt.close(fig)


# === PAPER 1 ===
def gen_paper1():
    pdir = "paper_1_passive_gamification"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper1.json")))

    # Fig 1: Architecture
    fig, ax = plt.subplots(figsize=(6.2, 2.7))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    draw_box(ax, 0.02, 0.62, 0.25, 0.28, "VS Code Events", "Save / Git / Keystrokes", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.25, 0.28, "Local AI Logs", "Claude / Codex / Gemini", fc="#f5f3ff", ec="#6d28d9")
    draw_box(ax, 0.37, 0.38, 0.28, 0.32, "Passive Event Bus", "Cooldown + Flow + AI Eval", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.74, 0.62, 0.24, 0.28, "WebGL2 Sidebar", "Stealth & Garden State", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.74, 0.14, 0.24, 0.28, "Auto-Duel Trigger", "200 Commits / +1% Crit", fc="#fef2f2", ec="#b91c1c")
    draw_arrow(ax, 0.27, 0.76, 0.37, 0.58, "0.93 us")
    draw_arrow(ax, 0.27, 0.28, 0.37, 0.48, "17.6 us")
    draw_arrow(ax, 0.65, 0.60, 0.74, 0.76, "async")
    draw_arrow(ax, 0.65, 0.46, 0.74, 0.28, "milestone")
    save_both(fig, pdir, "fig1_passive_arch.pdf")

    # Fig 2: Ablation CPU ms/hr + Hook Latency
    ab = data["ablation_passive_vs_polling"]
    modes = ["Passive\n(wPokemon)", "Poll\n500ms", "Poll\n100ms", "Poll\n50ms"]
    cpus = [x["cpu_ms_per_hr"] for x in ab]
    # Reorder: passive, 500, 100, 50
    order = [0, 3, 2, 1]
    cpus_ord = [cpus[i] for i in order]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    colors = ["#059669", "#64748b", "#475569", "#dc2626"]
    bars = ax1.bar(modes, cpus_ord, color=colors, width=0.55)
    ax1.set_ylabel("CPU Time (ms / hour)")
    ax1.set_title("(a) Host CPU Overhead (1h Session)")
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, cpus_ord):
        ax1.text(b.get_x() + b.get_width() / 2, v + 0.4, f"{v:.2f}", ha="center", va="bottom", fontsize=7.5)

    hl = data["hook_latencies"]
    names = ["Keystroke\nFlow", "Git\nCommit", "File\nSave", "AI Log\nEval"]
    keys = ["keystroke_flow", "record_commit", "record_save", "ai_focus_eval"]
    p50s = [hl[k]["p50_us"] for k in keys]
    p95s = [hl[k]["p95_us"] for k in keys]
    x = np.arange(len(names))
    w = 0.35
    ax2.bar(x - w / 2, p50s, width=w, label="p50 (us)", color="#2563eb")
    ax2.bar(x + w / 2, p95s, width=w, label="p95 (us)", color="#f59e0b")
    ax2.set_xticks(x)
    ax2.set_xticklabels(names)
    ax2.set_ylabel("Latency (microseconds)")
    ax2.set_title("(b) Event Hook Latency (N=10,000)")
    ax2.legend(frameon=False)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_hooks.pdf")


# === PAPER 2 ===
def gen_paper2():
    pdir = "paper_2_multiwindow_lan_edge_sync"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper2.json")))

    # Fig 1: Architecture
    fig, ax = plt.subplots(figsize=(6.2, 2.7))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    draw_box(ax, 0.02, 0.62, 0.26, 0.28, "VS Code Windows", "Multi-PID Instances", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.26, 0.28, "SaveLock (POSIX)", "Atomic mkdir + PID", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.38, 0.38, 0.26, 0.32, "WindowSession", "Leader / Follower Bus", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.72, 0.62, 0.26, 0.28, "LAN P2P Hub", "mDNS / HTTP :47835", fc="#f5f3ff", ec="#6d28d9")
    draw_box(ax, 0.72, 0.14, 0.26, 0.28, "Cloudflare D1 Edge", "Delta Save (110 B)", fc="#fff7ed", ec="#c2410c")
    draw_arrow(ax, 0.15, 0.62, 0.15, 0.42, "lock")
    draw_arrow(ax, 0.28, 0.28, 0.38, 0.48, "0% loss")
    draw_arrow(ax, 0.64, 0.58, 0.72, 0.76, "0.78 ms")
    draw_arrow(ax, 0.64, 0.46, 0.72, 0.28, "-99.4% B")
    save_both(fig, pdir, "fig1_sync_arch.pdf")

    # Fig 2: Lost updates ablation + Delta Payload
    la = data["lock_ablation"]
    concs = [2, 4, 8]
    lost_on = [next(r["lost_rate_pct"] for r in la if r["concurrency"] == c and r["use_lock"]) for c in concs]
    lost_off = [next(r["lost_rate_pct"] for r in la if r["concurrency"] == c and not r["use_lock"]) for c in concs]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    x = np.arange(len(concs))
    w = 0.35
    ax1.bar(x - w / 2, lost_off, width=w, label="No SaveLock", color="#dc2626")
    ax1.bar(x + w / 2, lost_on, width=w, label="With SaveLock", color="#059669")
    ax1.set_xticks(x)
    ax1.set_xticklabels([f"{c} Procs" for c in concs])
    ax1.set_ylabel("Lost Update Rate (%)")
    ax1.set_ylim(0, 100)
    ax1.set_title("(a) Concurrent Write Integrity")
    ax1.legend(frameon=False)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)

    df = data["delta_vs_full_sync"]
    pets = [f"{r['pet_count']} Pets" for r in df]
    full_kb = [r["full_state_bytes"] / 1024.0 for r in df]
    delta_kb = [r["delta_payload_bytes"] / 1024.0 for r in df]
    x2 = np.arange(len(pets))
    ax2.bar(x2 - w / 2, full_kb, width=w, label="Full State", color="#64748b")
    ax2.bar(x2 + w / 2, delta_kb, width=w, label="Delta Sync", color="#2563eb")
    ax2.set_xticks(x2)
    ax2.set_xticklabels(pets)
    ax2.set_ylabel("Payload Size (KiB)")
    ax2.set_title("(b) Edge Sync Bandwidth")
    ax2.legend(frameon=False)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_sync.pdf")


# === PAPER 3 ===
def gen_paper3():
    pdir = "paper_3_hybrid_webgl2_native_offload"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper3.json")))

    # Fig 1: Hybrid Architecture
    fig, ax = plt.subplots(figsize=(6.2, 2.7))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    draw_box(ax, 0.02, 0.40, 0.27, 0.34, "Extension Host", "ArenaBridge Router", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.38, 0.62, 0.28, 0.28, "WebGL2 Garden", "Day/Night + Stealth", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.38, 0.14, 0.28, 0.28, "Native Daemon", "wpokemon-arena (6 MB)", fc="#fef2f2", ec="#b91c1c")
    draw_box(ax, 0.74, 0.40, 0.24, 0.34, "Degraded / Fallback", "In-Garden Duel Mode", fc="#fefce8", ec="#a16207")
    draw_arrow(ax, 0.29, 0.62, 0.38, 0.76, "postMessage")
    draw_arrow(ax, 0.29, 0.48, 0.38, 0.28, "0.29 ms IPC")
    draw_arrow(ax, 0.66, 0.28, 0.74, 0.50, "if absent")
    save_both(fig, pdir, "fig1_hybrid_arch.pdf")

    # Fig 2: Frame-time ablation
    rb = data["renderer_ablation_chrome"]
    keys = ["stealth_20e_0p", "light_20e_50p", "medium_60e_200p", "heavy_150e_500p"]
    labels = ["Stealth\n(20e, 0p)", "Light\n(20e, 50p)", "Medium\n(60e, 200p)", "Heavy\n(150e, 500p)"]
    c2d = [rb[k]["canvas2d"]["mean_ms"] for k in keys]
    wgl = [rb[k]["webgl2"]["mean_ms"] for k in keys]

    fig, ax = plt.subplots(figsize=(5.6, 2.5))
    x = np.arange(len(labels))
    w = 0.35
    b1 = ax.bar(x - w / 2, c2d, width=w, label="Canvas 2D (Software)", color="#f97316")
    b2 = ax.bar(x + w / 2, wgl, width=w, label="WebGL2 (Hardware/ANGLE)", color="#0284c7")
    ax.set_xticks(x)
    ax.set_xticklabels(labels)
    ax.set_ylabel("Mean Frame Time (ms)")
    ax.set_title("Webview Frame Time Across Entity & Particle Loads (N=120)")
    ax.legend(frameon=False)
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(b1, c2d):
        ax.text(b.get_x() + b.get_width() / 2, v + 0.004, f"{v:.3f}", ha="center", va="bottom", fontsize=7)
    for b, v in zip(b2, wgl):
        ax.text(b.get_x() + b.get_width() / 2, v + 0.004, f"{v:.3f}", ha="center", va="bottom", fontsize=7)
    fig.tight_layout()
    save_both(fig, pdir, "fig2_render_ablation.pdf")


if __name__ == "__main__":
    gen_paper1()
    gen_paper2()
    gen_paper3()
    print("FIGURES_GENERATED_OK")
