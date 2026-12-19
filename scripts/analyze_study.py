#!/usr/bin/env python3
"""
Controlled Longitudinal Productivity Study Analyzer for wPokemon.

Reads anonymized daily metrics exported from Cloudflare D1 (`study_daily_metrics`),
aggregates across devices per (participant_id, day_key, study_mode), filters to
active coding days, and computes paired Wilcoxon signed-rank tests + 95% Bootstrap
Confidence Intervals (10,000 resamples) comparing `baseline` vs `normal` modes.

Usage:
    npx wrangler d1 execute wpokemon_team_db --remote \
        --command "SELECT * FROM study_daily_metrics;" --json > study_export.json
    python3 scripts/analyze_study.py study_export.json --min-days 5
"""

import argparse
import json
import math
import random
import statistics
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple


METRICS = [
    ("commits_total", "Total Commits / Active Day"),
    ("conventional_commits", "Conventional Commits / Active Day"),
    ("pushes_total", "Git Pushes / Active Day"),
    ("tasks_passed", "Builds & Tests Passed / Active Day"),
    ("task_success_rate", "Build/Test Success Rate (%)"),
    ("errors_cleared", "Diagnostics Cleared / Active Day"),
    ("flow_ticks", "Flow Mode Minutes / Active Day"),
    ("ai_estimated_tokens", "Estimated AI Tokens / Active Day"),
    ("pylint_pass_rate", "Pylint >= 9.3 Pass Rate (%)"),
    ("coverage_pass_count", "Coverage > 80% Runs / Active Day"),
    ("precommit_pass_rate", "Pre-commit First-Try Pass Rate (%)"),
    ("clean_refactors", "Clean <=200L Refactors / Active Day"),
]


def load_rows(path: Path) -> List[Dict[str, Any]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(raw, list) and raw and isinstance(raw[0], dict) and "results" in raw[0]:
        return list(raw[0]["results"])
    if isinstance(raw, list):
        return raw
    if isinstance(raw, dict) and "results" in raw:
        return list(raw["results"])
    raise ValueError("Unsupported JSON format; expected wrangler D1 --json output or row list.")


def wilcoxon_signed_rank_p(x: List[float], y: List[float]) -> float:
    """Two-sided paired Wilcoxon signed-rank test (normal approximation with tie correction)."""
    diffs = [b - a for a, b in zip(x, y) if abs(b - a) > 1e-12]
    n = len(diffs)
    if n < 3:
        return 1.0
    abs_diffs = sorted((abs(d), 1 if d > 0 else -1) for d in diffs)
    ranks: List[Tuple[float, int]] = []
    tie_correction = 0.0
    i = 0
    while i < n:
        j = i
        while j + 1 < n and abs(abs_diffs[j + 1][0] - abs_diffs[i][0]) < 1e-12:
            j += 1
        t = j - i + 1
        if t > 1:
            tie_correction += (t ** 3 - t) / 48.0
        avg_rank = (i + 1 + j + 1) / 2.0
        for k in range(i, j + 1):
            ranks.append((avg_rank, abs_diffs[k][1]))
        i = j + 1

    w_pos = sum(r for r, sign in ranks if sign > 0)
    w_neg = sum(r for r, sign in ranks if sign < 0)
    w = min(w_pos, w_neg)
    mean_w = n * (n + 1) / 4.0
    var_w = (n * (n + 1) * (2 * n + 1) / 24.0) - tie_correction
    sd_w = math.sqrt(max(0.0, var_w))
    if sd_w == 0:
        return 1.0
    z = abs(w - mean_w) / sd_w
    # Two-sided p-value from standard normal CDF via erfc
    return math.erfc(z / math.sqrt(2.0))


def bootstrap_ci(values: List[float], resamples: int = 10000, seed: int = 42) -> Tuple[float, float, float]:
    if not values:
        return (0.0, 0.0, 0.0)
    rng = random.Random(seed)
    n = len(values)
    means = []
    for _ in range(resamples):
        sample = [values[rng.randrange(n)] for _ in range(n)]
        means.append(sum(sample) / n)
    means.sort()
    lo = means[int(0.025 * resamples)]
    hi = means[int(0.975 * resamples)]
    return (sum(values) / n, lo, hi)


def is_workday(day_key: str, holiday_mmdd: Set[str]) -> bool:
    """Returns True if YYYY-MM-DD is Mon-Fri and not in holiday MM-DD set."""
    try:
        d = date.fromisoformat(day_key[:10])
    except ValueError:
        return True
    if d.weekday() >= 5:
        return False
    return f"{d.month:02d}-{d.day:02d}" not in holiday_mmdd


def aggregate_daily(rows: List[Dict[str, Any]]) -> Dict[Tuple[str, str, str], Dict[str, float]]:
    """Sums metrics across multiple devices for the same (participant_id, day_key, study_mode)."""
    daily: Dict[Tuple[str, str, str], Dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for r in rows:
        pid = str(r.get("participant_id", ""))
        day = str(r.get("day_key", ""))
        mode = str(r.get("study_mode", ""))
        if not pid or not day or mode not in ("baseline", "normal"):
            continue
        bucket = daily[(pid, day, mode)]
        for field in (
            "commits_total", "conventional_commits", "pushes_total",
            "saves_count", "files_changed", "lines_changed",
            "tasks_passed", "tasks_failed", "errors_cleared",
            "flow_ticks", "active_ticks", "shadow_duels", "webview_open_seconds",
            "pylint_pass_count", "pylint_fail_count", "coverage_pass_count",
            "precommit_pass_count", "precommit_fail_count", "clean_refactors", "suppressions_removed",
        ):
            bucket[field] += float(r.get(field, 0) or 0)
        bucket["ai_estimated_tokens"] = max(
            bucket["ai_estimated_tokens"],
            float(r.get("ai_estimated_tokens", 0) or 0),
        )
    return daily


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze wPokemon 1-month study metrics.")
    parser.add_argument("json_path", type=Path, help="Path to wrangler D1 JSON export")
    parser.add_argument("--min-days", type=int, default=5, help="Minimum active days per mode (default: 5)")
    parser.add_argument("--workdays-only", action="store_true", help="Exclude weekends and major holidays (12-25, 01-01, 01-06)")
    args = parser.parse_args()

    rows = load_rows(args.json_path)
    daily = aggregate_daily(rows)
    holidays = {"12-25", "01-01", "01-06"}

    # Group active days by (participant_id, mode)
    per_user: Dict[str, Dict[str, List[Dict[str, float]]]] = defaultdict(lambda: {"baseline": [], "normal": []})
    for (pid, day, mode), stats in daily.items():
        if args.workdays_only and not is_workday(day, holidays):
            continue
        if stats["active_ticks"] >= 15 or stats["commits_total"] >= 1:
            total_tasks = stats["tasks_passed"] + stats["tasks_failed"]
            stats["task_success_rate"] = (stats["tasks_passed"] / total_tasks * 100.0) if total_tasks > 0 else 0.0
            total_pylint = stats["pylint_pass_count"] + stats["pylint_fail_count"]
            stats["pylint_pass_rate"] = (stats["pylint_pass_count"] / total_pylint * 100.0) if total_pylint > 0 else 0.0
            total_precommit = stats["precommit_pass_count"] + stats["precommit_fail_count"]
            stats["precommit_pass_rate"] = (stats["precommit_pass_count"] / total_precommit * 100.0) if total_precommit > 0 else 0.0
            per_user[pid][mode].append(stats)

    eligible = [
        pid for pid, modes in per_user.items()
        if len(modes["baseline"]) >= args.min_days and len(modes["normal"]) >= args.min_days
    ]

    print(f"# wPokemon Productivity Study Report\n")
    print(f"- Total participants in export: **{len(per_user)}**")
    print(f"- Eligible paired participants (>= {args.min_days} active days in both modes): **{len(eligible)}**\n")

    if len(eligible) < 2:
        print("Not enough eligible participants yet for paired statistical analysis.")
        return 0

    print("| Metric | Baseline Mean (Med) | Normal Mean (Med) | Mean Change (%) | 95% Bootstrap CI | Wilcoxon p |")
    print("| :--- | ---: | ---: | ---: | :--- | ---: |")

    for key, label in METRICS:
        base_vals: List[float] = []
        norm_vals: List[float] = []
        pct_changes: List[float] = []
        for pid in eligible:
            b_mean = statistics.mean(d[key] for d in per_user[pid]["baseline"])
            n_mean = statistics.mean(d[key] for d in per_user[pid]["normal"])
            base_vals.append(b_mean)
            norm_vals.append(n_mean)
            if b_mean > 0:
                pct_changes.append(((n_mean - b_mean) / b_mean) * 100.0)

        mean_pct, ci_lo, ci_hi = bootstrap_ci(pct_changes)
        p_val = wilcoxon_signed_rank_p(base_vals, norm_vals)
        print(
            f"| {label} | {statistics.mean(base_vals):.2f} ({statistics.median(base_vals):.2f}) | "
            f"{statistics.mean(norm_vals):.2f} ({statistics.median(norm_vals):.2f}) "
            f"| {mean_pct:+.1f}% | [{ci_lo:+.1f}%, {ci_hi:+.1f}%] | {p_val:.4f} |"
        )

    return 0


if __name__ == "__main__":
    sys.exit(main())
