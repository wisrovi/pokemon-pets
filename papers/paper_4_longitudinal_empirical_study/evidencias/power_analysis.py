import json
import math

def norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))

def paired_power(n: int, dz: float, alpha: float) -> float:
    # Normal approximation to non-central t for paired design (conservative two-sided)
    z_crit = {
        0.05: 1.95996,
        0.0167: 2.3932,
        0.025: 2.2414,
    }.get(round(alpha, 4), 2.3932)
    ncp = dz * math.sqrt(n)
    # Power = P(Z > z_crit - ncp) + P(Z < -z_crit - ncp)
    return (1.0 - norm_cdf(z_crit - ncp)) + norm_cdf(-z_crit - ncp)

curves = {}
for dz in (0.50, 0.60, 0.70):
    pts = []
    for n in range(10, 42, 2):
        pts.append({"n": n, "power": round(paired_power(n, dz, 0.0167), 4)})
    curves[f"dz_{dz:.2f}"] = pts

n24_power = round(paired_power(24, 0.60, 0.0167), 4)
n30_power = round(paired_power(30, 0.60, 0.0167), 4)

out = {
    "design": "AB/BA_randomized_crossover",
    "alpha_familywise": 0.05,
    "hypotheses_count": 3,
    "holm_bonferroni_min_alpha": 0.0167,
    "target_effect_size_dz": 0.60,
    "power_at_n24_dz060": n24_power,
    "power_at_n30_dz060": n30_power,
    "power_curves": curves,
}
out_path = "/home/william.rodriguez/Documents/pokemon-pets/papers/paper_4_longitudinal_empirical_study/evidencias/power_analysis.json"
with open(out_path, "w") as f:
    json.dump(out, f, indent=2)
print("POWER_OK:", f"n24={n24_power}, n30={n30_power}")
