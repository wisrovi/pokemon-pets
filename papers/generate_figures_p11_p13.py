#!/usr/bin/env python3
"""Generate vector PDF figures (EN and ES) for Papers 11, 12, and 13 from real benchmarks."""
import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

plt.rcParams.update({
    'font.family': 'sans-serif',
    'font.sans-serif': ['DejaVu Sans'],
    'font.size': 9,
    'axes.titlesize': 10,
    'axes.titleweight': 'bold',
    'axes.labelsize': 9,
    'xtick.labelsize': 8.5,
    'ytick.labelsize': 8.5,
    'legend.fontsize': 8,
    'figure.dpi': 300,
    'pdf.fonttype': 42,
})

BASE = os.path.dirname(os.path.abspath(__file__))


def save_both(fig, paper_dir, filename):
    for lang in ('en', 'es'):
        out_dir = os.path.join(BASE, paper_dir, lang, 'figures')
        os.makedirs(out_dir, exist_ok=True)
        fig.savefig(os.path.join(out_dir, filename), bbox_inches='tight', format='pdf')
    plt.close(fig)


# ==============================================================================
# PAPER 11: Lazy Content-Addressed Asset Caching & Webview CSP Isolation
# ==============================================================================
def gen_p11():
    pdir = 'paper_11_lazy_asset_caching_csp'

    # Fig 1: Cold Miss vs Warm Cache Hit Latency
    fig, ax = plt.subplots(figsize=(5.4, 3.1))
    metrics = ['Mean', 'P50', 'P95']
    cold = [353.85, 297.97, 599.35]
    warm = [7.99, 5.84, 12.11]
    x = [0, 1, 2]
    w = 0.34
    b1 = ax.bar([i - w/2 for i in x], cold, width=w, label='Cold Miss Write (us)', color='#D97706', edgecolor='#1F2937', linewidth=0.6)
    b2 = ax.bar([i + w/2 for i in x], warm, width=w, label='Warm Cache Hit (us)', color='#059669', edgecolor='#1F2937', linewidth=0.6)
    ax.set_xticks(x)
    ax.set_xticklabels(metrics)
    ax.set_ylabel('Latency (microseconds)')
    ax.set_title('SpriteCache Latency: Cold Miss vs. Warm Cache Hit (44.3x Speedup)')
    ax.grid(axis='y', linestyle='--', alpha=0.4)
    ax.set_axisbelow(True)
    ax.set_ylim(0, 720)
    for bar in b1:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2, h + 14, f'{h:.1f}', ha='center', va='bottom', fontsize=7.5)
    for bar in b2:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2, h + 14, f'{h:.1f}', ha='center', va='bottom', fontsize=7.5)
    ax.annotate('20 concurrent requests\n-> 1 upstream fetch', xy=(0.17, 15), xytext=(0.75, 430),
                arrowprops=dict(arrowstyle='->', color='#374151', lw=0.9),
                fontsize=8, bbox=dict(boxstyle='round,pad=0.3', fc='#FEF3C7', ec='#D97706', lw=0.7))
    ax.legend(loc='upper left', frameon=True)
    fig.tight_layout()
    save_both(fig, pdir, 'p11_cache_latency_comparison.pdf')

    # Fig 2: LRU Bounded Cache & In-Flight Dedup
    fig, ax = plt.subplots(figsize=(5.4, 3.0))
    categories = ['Inserted\nSprites', 'Retained\n(LRU Cap)', 'Evicted\nSprites', 'Concurrent\nReq.', 'Actual\nFetches']
    vals = [100, 80, 20, 20, 1]
    colors = ['#3B82F6', '#059669', '#EF4444', '#6366F1', '#10B981']
    bars = ax.bar(categories, vals, width=0.52, color=colors, edgecolor='#1F2937', linewidth=0.6)
    ax.set_ylabel('Count')
    ax.set_title('Bounded LRU Eviction (Cap=80) & In-Flight Deduplication')
    ax.grid(axis='y', linestyle='--', alpha=0.4)
    ax.set_axisbelow(True)
    ax.set_ylim(0, 118)
    for bar, v in zip(bars, vals):
        ax.text(bar.get_x() + bar.get_width()/2, v + 2.5, str(v), ha='center', va='bottom', fontsize=8.5, fontweight='bold')
    fig.tight_layout()
    save_both(fig, pdir, 'p11_lru_eviction_profile.pdf')


# ==============================================================================
# PAPER 12: Zero-Loss Namespace Isolation & Non-Destructive Legacy Migration
# ==============================================================================
def gen_p12():
    pdir = 'paper_12_namespace_isolation_migration'

    # Fig 1: Migration Latency Percentiles (100 cycles)
    fig, ax = plt.subplots(figsize=(5.4, 3.0))
    labels = ['Mean', 'P50', 'P95', 'P99']
    vals = [0.387, 0.343, 0.577, 2.491]
    colors = ['#2563EB', '#059669', '#D97706', '#DC2626']
    bars = ax.bar(labels, vals, width=0.48, color=colors, edgecolor='#1F2937', linewidth=0.6)
    ax.set_ylabel('Duration (ms)')
    ax.set_title('Full Legacy State Migration Latency (100 Cycles, 100% Lossless)')
    ax.grid(axis='y', linestyle='--', alpha=0.4)
    ax.set_axisbelow(True)
    ax.set_ylim(0, 2.95)
    for bar, v in zip(bars, vals):
        ax.text(bar.get_x() + bar.get_width()/2, v + 0.06, f'{v:.3f} ms', ha='center', va='bottom', fontsize=8, fontweight='bold')
    fig.tight_layout()
    save_both(fig, pdir, 'p12_migration_latency_percentiles.pdf')

    # Fig 2: Namespace Isolation & State Preservation Counts
    fig, ax = plt.subplots(figsize=(5.4, 3.0))
    items = ['Config\nProps', 'Commands\nIsolated', 'Legacy\nCollisions', 'Migrated\nPets', 'Migrated\nPlants', 'Migrated\nDecor.']
    counts = [49, 23, 0, 12, 30, 184]
    colors = ['#4F46E5', '#2563EB', '#059669', '#F59E0B', '#10B981', '#EC4899']
    bars = ax.bar(items, counts, width=0.52, color=colors, edgecolor='#1F2937', linewidth=0.6)
    ax.set_ylabel('Element Count')
    ax.set_title('Namespace Isolation Surface & Verified Migrated State Entities')
    ax.grid(axis='y', linestyle='--', alpha=0.4)
    ax.set_axisbelow(True)
    ax.set_ylim(0, 215)
    for bar, v in zip(bars, counts):
        ax.text(bar.get_x() + bar.get_width()/2, v + 4, str(v), ha='center', va='bottom', fontsize=8.5, fontweight='bold')
    fig.tight_layout()
    save_both(fig, pdir, 'p12_namespace_isolation_matrix.pdf')


# ==============================================================================
# PAPER 13: Frame-Cached Multi-Layer Obstacle Indexing & Bounded A* Pathfinding
# ==============================================================================
def gen_p13():
    pdir = 'paper_13_spatial_obstacle_pathfinding'

    # Fig 1: Ablation Uncached vs Frame-Cached Obstacle Indexing
    fig, ax = plt.subplots(figsize=(5.4, 3.1))
    metrics = ['Mean', 'P50', 'P95', 'P99']
    uncached = [577.21, 464.89, 1224.25, 1751.25]
    cached = [118.33, 111.21, 204.54, 219.43]
    x = [0, 1, 2, 3]
    w = 0.35
    b1 = ax.bar([i - w/2 for i in x], uncached, width=w, label='Uncached Per-Entity (1,200 calls)', color='#DC2626', edgecolor='#1F2937', linewidth=0.6)
    b2 = ax.bar([i + w/2 for i in x], cached, width=w, label='Frame-Cached Layers (300 calls)', color='#059669', edgecolor='#1F2937', linewidth=0.6)
    ax.set_xticks(x)
    ax.set_xticklabels(metrics)
    ax.set_ylabel('Frame Cost (microseconds)')
    ax.set_title('Obstacle Indexing Ablation: 12 Entities, 180 Decor (4.88x Speedup)')
    ax.grid(axis='y', linestyle='--', alpha=0.4)
    ax.set_axisbelow(True)
    ax.set_ylim(0, 2050)
    for bar in b1:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2, h + 30, f'{h:.0f}', ha='center', va='bottom', fontsize=7.5)
    for bar in b2:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2, h + 30, f'{h:.0f}', ha='center', va='bottom', fontsize=7.5)
    ax.legend(loc='upper left', frameon=True)
    fig.tight_layout()
    save_both(fig, pdir, 'p13_obstacle_cache_ablation.pdf')

    # Fig 2: Multi-Layer Obstacle Cardinality & Bounded A* Latency
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(5.8, 2.9))
    layers = ['Land', 'Water', 'Flying']
    l_counts = [144, 61, 19]
    b_l = ax1.bar(layers, l_counts, width=0.5, color=['#D97706', '#2563EB', '#8B5CF6'], edgecolor='#1F2937', linewidth=0.6)
    ax1.set_title('Layer Obstacles (180 Decor)')
    ax1.set_ylabel('Rectangles')
    ax1.grid(axis='y', linestyle='--', alpha=0.4)
    ax1.set_axisbelow(True)
    ax1.set_ylim(0, 172)
    for bar, v in zip(b_l, l_counts):
        ax1.text(bar.get_x() + bar.get_width()/2, v + 3, str(v), ha='center', va='bottom', fontsize=8, fontweight='bold')

    q_labels = ['Mean', 'P50', 'P95', 'P99']
    q_vals = [3.81, 3.72, 4.84, 6.57]
    b_q = ax2.bar(q_labels, q_vals, width=0.5, color=['#059669', '#10B981', '#F59E0B', '#EF4444'], edgecolor='#1F2937', linewidth=0.6)
    ax2.set_title('A* Query Latency (n=200, 100%)')
    ax2.set_ylabel('Time (ms)')
    ax2.grid(axis='y', linestyle='--', alpha=0.4)
    ax2.set_axisbelow(True)
    ax2.set_ylim(0, 7.8)
    for bar, v in zip(b_q, q_vals):
        ax2.text(bar.get_x() + bar.get_width()/2, v + 0.15, f'{v:.2f}', ha='center', va='bottom', fontsize=7.5, fontweight='bold')

    fig.tight_layout()
    save_both(fig, pdir, 'p13_astar_layer_and_latency.pdf')


if __name__ == '__main__':
    gen_p11()
    gen_p12()
    gen_p13()
    print('Generated all figures for Papers 11, 12, and 13.')
