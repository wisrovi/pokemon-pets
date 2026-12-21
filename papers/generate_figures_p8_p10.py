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
    ax.text(x + w / 2, y + h * 0.62, title, ha="center", va="center", fontweight="bold", fontsize=8.2, color="#111827")
    if sub:
        ax.text(x + w / 2, y + h * 0.28, sub, ha="center", va="center", fontsize=6.8, color="#374151")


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


def gen_paper8():
    pdir = "paper_8_serverless_edge_d1_sync"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper8.json")))

    fig, ax = plt.subplots(figsize=(6.2, 2.5))
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    draw_box(ax, 0.02, 0.58, 0.26, 0.30, "IDE CloudSync", "If-None-Match + Delta", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.26, 0.30, "Auth Header", "SHA-256(id:token)", fc="#f5f3ff", ec="#6d28d9")
    draw_box(ax, 0.37, 0.36, 0.27, 0.34, "Edge Isolate", "teamVersions ETag Map", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.73, 0.58, 0.25, 0.30, "304 Fast-Path", "0 D1 Reads / 0 B Body", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.73, 0.14, 0.25, 0.30, "Cloudflare D1", "Rate Limit <= 120/day", fc="#fff7ed", ec="#c2410c")
    draw_arrow(ax, 0.28, 0.73, 0.37, 0.56, "15s min")
    draw_arrow(ax, 0.28, 0.29, 0.37, 0.48, "Bearer")
    draw_arrow(ax, 0.64, 0.58, 0.73, 0.73, "99/100 hit")
    draw_arrow(ax, 0.64, 0.44, 0.73, 0.29, "miss / POST")
    save_both(fig, pdir, "fig1_edge_sync_arch.pdf")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    ab = data["ablation_etag_polling_100"]
    labels = ["Unconditional\n(200 OK)", "Conditional\n(ETag 304)"]
    reads = [ab["without_etag"]["d1_reads"], ab["with_etag"]["d1_reads"]]
    bars = ax1.bar(labels, reads, color=["#dc2626", "#059669"], width=0.48)
    ax1.set_ylabel("Total D1 Read Queries")
    ax1.set_title("(a) D1 Reads across 100 Polls")
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, reads):
        ax1.text(b.get_x() + b.get_width() / 2, v + 14, str(v), ha="center", va="bottom", fontsize=7.8)

    ds = data["delta_cloud_save"]
    s_labels = ["Full Save\nSnapshot", "Delta JSON\nPatch"]
    s_bytes = [ds["full_snapshot_bytes"], ds["delta_patch_bytes"]]
    bars2 = ax2.bar(s_labels, s_bytes, color=["#f59e0b", "#2563eb"], width=0.48)
    ax2.set_ylabel("Payload Size (Bytes)")
    ax2.set_title("(b) Cloud Save Payload (-96.45%)")
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars2, s_bytes):
        ax2.text(b.get_x() + b.get_width() / 2, v + 45, f"{v} B", ha="center", va="bottom", fontsize=7.8)

    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_d1_etag.pdf")


def gen_paper9():
    pdir = "paper_9_privacy_preserving_ai_telemetry"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper9.json")))

    fig, ax = plt.subplots(figsize=(6.2, 2.5))
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    draw_box(ax, 0.02, 0.58, 0.27, 0.30, "Local AI CLI Dirs", ".claude / .codex / .gemini", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.27, 0.30, "KeystrokeStream", "In-Memory Window", fc="#f5f3ff", ec="#6d28d9")
    draw_box(ax, 0.37, 0.36, 0.27, 0.34, "Metadata Scanner", "statSync <= 40 entries", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.72, 0.58, 0.26, 0.30, "Zero-Prompt Output", "focusPct + estTokens", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.72, 0.14, 0.26, 0.30, "Daily Cap Guard", "+150 Coins (1x/day)", fc="#fff7ed", ec="#c2410c")
    draw_arrow(ax, 0.29, 0.73, 0.37, 0.56, "size/mtime")
    draw_arrow(ax, 0.29, 0.29, 0.37, 0.46, "0.52 us")
    draw_arrow(ax, 0.64, 0.58, 0.72, 0.73, "0 B prompt")
    draw_arrow(ax, 0.64, 0.44, 0.72, 0.29, "dayKey")
    save_both(fig, pdir, "fig1_privacy_telemetry_arch.pdf")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    sc = data["scaling_ablation"]
    total_files = [r["total_files"] for r in sc]
    bounded_ms = [r["bounded_metadata"]["mean_us"] / 1000.0 for r in sc]
    unbounded_ms = [r["unbounded_stat"]["mean_us"] / 1000.0 for r in sc]
    jsonl_ms = [r["full_jsonl_parse"]["mean_us"] / 1000.0 for r in sc]

    ax1.plot(total_files, jsonl_ms, marker="o", color="#dc2626", label="Full JSONL Parse")
    ax1.plot(total_files, unbounded_ms, marker="s", color="#f59e0b", label="Unbounded stat()")
    ax1.plot(total_files, bounded_ms, marker="^", color="#059669", label="Bounded Meta (<=40)")
    ax1.set_yscale("log")
    ax1.set_xlabel("Total AI Session Files")
    ax1.set_ylabel("Scan Latency (ms, log)")
    ax1.set_title("(a) Latency Scaling")
    ax1.legend(frameon=False, fontsize=7.0)
    ax1.grid(True, linestyle="--", alpha=0.4)

    mb_read = [r["full_jsonl_parse"]["prompt_bytes_read"] / (1024 * 1024) for r in sc]
    zero_read = [0.0 for _ in sc]
    x = np.arange(len(total_files)); w = 0.35
    ax2.bar(x - w / 2, mb_read, width=w, color="#dc2626", label="Full JSONL (MB)")
    ax2.bar(x + w / 2, zero_read, width=w, color="#059669", label="Bounded Meta (0 MB)")
    ax2.set_xticks(x); ax2.set_xticklabels([str(f) for f in total_files])
    ax2.set_xlabel("Total AI Session Files")
    ax2.set_ylabel("Prompt Bytes Read (MB)")
    ax2.set_title("(b) Prompt Data Exposure")
    ax2.legend(frameon=False, fontsize=7.0)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)

    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_scaling.pdf")


def gen_paper10():
    pdir = "paper_10_corrupt_state_recovery"
    data = json.load(open(os.path.join(PAPERS_DIR, pdir, "evidencias/bench_paper10.json")))

    fig, ax = plt.subplots(figsize=(6.2, 2.5))
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    draw_box(ax, 0.02, 0.58, 0.25, 0.30, "save.json", "Primary Disk State", fc="#ecfeff", ec="#0e7490")
    draw_box(ax, 0.02, 0.14, 0.25, 0.30, "Fallback Chain", ".bak -> .session -> .tmp", fc="#f5f3ff", ec="#6d28d9")
    draw_box(ax, 0.36, 0.36, 0.28, 0.34, "validateSave()", "14 Deterministic Guards", fc="#fefce8", ec="#a16207")
    draw_box(ax, 0.73, 0.58, 0.25, 0.30, "Atomic Write", "wx tmp + renameSync", fc="#ecfdf5", ec="#047857")
    draw_box(ax, 0.73, 0.14, 0.25, 0.30, "Forensic Archive", "before-repair.*.json", fc="#fff7ed", ec="#c2410c")
    draw_arrow(ax, 0.27, 0.73, 0.36, 0.56, "parseSave")
    draw_arrow(ax, 0.27, 0.29, 0.36, 0.46, "on corrupt")
    draw_arrow(ax, 0.64, 0.58, 0.73, 0.73, "500ms")
    draw_arrow(ax, 0.64, 0.44, 0.73, 0.29, "preserve")
    save_both(fig, pdir, "fig1_recovery_pipeline.pdf")

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.4, 2.5))
    io = data["io_latency_200_cycles"]
    ops = ["atomicSaveGame", "loadAndValidate"]
    p50 = [io["atomic_save_game"]["p50_ms"], io["load_and_validate"]["p50_ms"]]
    p95 = [io["atomic_save_game"]["p95_ms"], io["load_and_validate"]["p95_ms"]]
    x = np.arange(len(ops)); w = 0.34
    ax1.bar(x - w / 2, p50, width=w, color="#2563eb", label="p50 (ms)")
    ax1.bar(x + w / 2, p95, width=w, color="#f59e0b", label="p95 (ms)")
    ax1.set_xticks(x); ax1.set_xticklabels(["Atomic Save", "Load+Validate"])
    ax1.set_ylabel("Latency (ms)")
    ax1.set_title("(a) Disk Persistence (N=200)")
    ax1.legend(frameon=False)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)

    deb_labels = ["Naive Sync\n(No Debounce)", "Debounced\n(500ms Window)"]
    deb_writes = [100, 1]
    bars = ax2.bar(deb_labels, deb_writes, color=["#dc2626", "#059669"], width=0.48)
    ax2.set_ylabel("Atomic Disk Writes")
    ax2.set_title("(b) I/O Coalescing (-99.0%)")
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    for b, v in zip(bars, deb_writes):
        ax2.text(b.get_x() + b.get_width() / 2, v + 2, str(v), ha="center", va="bottom", fontsize=7.8)

    fig.tight_layout()
    save_both(fig, pdir, "fig2_ablation_recovery.pdf")


if __name__ == "__main__":
    gen_paper8()
    gen_paper9()
    gen_paper10()
    print("Generated all figures for Papers 8-10.")
