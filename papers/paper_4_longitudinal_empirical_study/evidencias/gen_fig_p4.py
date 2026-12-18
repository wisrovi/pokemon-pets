import json
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches

P4_DIR = "/home/william.rodriguez/Documents/pokemon-pets/papers/paper_4_longitudinal_empirical_study"
plt.rcParams.update({"font.family": "serif", "font.size": 9, "figure.dpi": 300})

def save_both(fig, filename):
    for lang in ("en", "es"):
        out = os.path.join(P4_DIR, lang, "figures", filename)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        fig.savefig(out, format="pdf", bbox_inches="tight")
    plt.close(fig)

# Fig 1: AB/BA Crossover Protocol
fig, ax = plt.subplots(figsize=(6.2, 2.5))
ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")

def box(x, y, w, h, title, sub, fc, ec):
    p = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.03", lw=1.2, ec=ec, fc=fc)
    ax.add_patch(p)
    ax.text(x + w/2, y + h*0.64, title, ha="center", va="center", fontweight="bold", fontsize=8.0, color="#111827")
    ax.text(x + w/2, y + h*0.28, sub, ha="center", va="center", fontsize=6.8, color="#374151")

box(0.02, 0.34, 0.16, 0.34, "Enroll (N>=30)", "1:1 Randomize", "#f1f5f9", "#475569")
box(0.24, 0.62, 0.22, 0.28, "Seq AB: Block 1", "wPokemon (2 wks)", "#ecfdf5", "#047857")
box(0.24, 0.12, 0.22, 0.28, "Seq BA: Block 1", "Control IDE (2 wks)", "#eff6ff", "#1d4ed8")
box(0.52, 0.34, 0.16, 0.34, "Washout (48h)", "SUS + NASA-TLX", "#fefce8", "#a16207")
box(0.74, 0.62, 0.23, 0.28, "Seq AB: Block 2", "Control IDE (2 wks)", "#eff6ff", "#1d4ed8")
box(0.74, 0.12, 0.23, 0.28, "Seq BA: Block 2", "wPokemon (2 wks)", "#ecfdf5", "#047857")

for (x0, y0, x1, y1) in [
    (0.18, 0.54, 0.24, 0.74), (0.18, 0.48, 0.24, 0.26),
    (0.46, 0.74, 0.52, 0.56), (0.46, 0.26, 0.52, 0.46),
    (0.68, 0.56, 0.74, 0.74), (0.68, 0.46, 0.74, 0.26),
]:
    ax.annotate("", xy=(x1, y1), xytext=(x0, y0), arrowprops=dict(arrowstyle="->", color="#4b5563", lw=1.1))

save_both(fig, "fig1_crossover_protocol.pdf")

# Fig 2: Power Curve
data = json.load(open(os.path.join(P4_DIR, "evidencias/power_analysis.json")))
fig, ax = plt.subplots(figsize=(5.4, 2.5))
colors = {"dz_0.50": "#64748b", "dz_0.60": "#2563eb", "dz_0.70": "#059669"}
labels = {"dz_0.50": r"$d_z = 0.50$", "dz_0.60": r"$d_z = 0.60$ (Target)", "dz_0.70": r"$d_z = 0.70$"}
for k, pts in data["power_curves"].items():
    xs = [p["n"] for p in pts]
    ys = [p["power"] for p in pts]
    ax.plot(xs, ys, marker="o", markersize=3, color=colors[k], label=labels[k])

ax.axhline(0.80, color="#dc2626", linestyle="--", linewidth=1.0, label=r"Target Power ($1-\beta = 0.80$)")
ax.axvline(30, color="#111827", linestyle=":", linewidth=1.0)
ax.annotate(f"N=30 (0.814)", xy=(30, 0.8141), xytext=(31.5, 0.72), fontsize=7.5,
            arrowprops=dict(arrowstyle="->", color="#111827", lw=0.9))
ax.set_xlabel("Sample Size (N paired developers)")
ax.set_ylabel("Statistical Power (1 - beta)")
ax.set_title(r"Power Analysis under Holm-Bonferroni ($\alpha_{\min} = 0.0167$)")
ax.set_ylim(0.25, 1.02)
ax.grid(True, linestyle="--", alpha=0.4)
ax.legend(frameon=False, fontsize=7.5)
fig.tight_layout()
save_both(fig, "fig2_power_curve.pdf")
print("P4_FIGS_OK")
