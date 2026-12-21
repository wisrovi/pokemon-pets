# IEEE Senior Peer Review Report — Paper 7 (Round 1)

- **Paper Directory:** `papers/paper_7_stealth_progressive_disclosure`
- **Title (EN):** Stealth-First Progressive Disclosure in Transparent Desktop Overlays: Balancing Ambient Feedback and Workplace Discretion
- **Title (ES):** Divulgación Progresiva Sigilosa en Superposiciones de Escritorio Transparentes: Equilibrio entre Retroalimentación Ambiental y Discreción Laboral
- **Round:** 1
- **Overall Decision:** `STATUS: IN_REVIEW` (Reject / Major-to-Minor Revision Required before Approval)

---

## Executive Summary

Paper 7 presents a focused, well-written 3-page IEEE conference manuscript on stealth-first progressive disclosure (`advanceRevealStep`, `hideNativeArena`, and `routeDuel`) in `arena-native` and `arena-bridge.ts`. Both English and Spanish PDFs compile cleanly with 3 pages and `0` `Overfull \hbox` warnings, authorship and bibliography rules are fully satisfied, and all Node.js loopback latency numbers match `evidencias/bench_paper7.json`. However, **two blocking technical/reproducibility issues in Lens C** prevent approval in Round 1: (1) an unbacked `0.002 s` Go test timing claim not recorded in `bench_paper7.json`, and (2) the absence of an Ablation Study (including empirical verification of the `Opacity = 1.0` non-stealth override path).

---

## Lens A: Originality, Anti-AI & EN/ES Parity — **PASS**

- **Anti-AI & Prose Quality:** Active voice is used consistently (*"We invert this paradigm..."*, *"We evaluated..."*). Sentence lengths vary naturally, technical identifiers and exact metrics anchor every claim, and zero banned LLM buzzwords (*delve*, *tapestry*, *leverage*, *seamless*, *robust*, *paramount*, *realm*, *pivotal*, *testament*, *cutting-edge*) appear in either language.
- **EN/ES Parity:** Full 1:1 structural, mathematical, tabular, and numeric parity verified across:
  - `en/main.tex` ↔ `es/main.tex`
  - `en/main.md` ↔ `es/main.md`

---

## Lens B: Bibliography & Authorship — **PASS**

- **Author & Affiliation:** Correctly lists `William Steve Rodriguez Villamizar (wisrovi rodriguez)`, `AI Leader & Solutions Architect`, `wisrovi-suit`, `Badajoz, Extremadura, Spain` / `España`, `wisrovi.rodriguez@gmail.com`, and `\thanks{Supported by wisrovi-suit (\url{https://github.com/wisrovi/w-cli}).}`.
- **Zero `eCaptureDtech`:** `grep -rn -i "eCaptureDtech"` returned `0` matches across the entire `paper_7_stealth_progressive_disclosure` directory.
- **BibTeX & Citations:** All 8 entries in `en/references.bib` and `es/references.bib` (`mankoff2003heuristic`, `mark2008cost`, `parnin2011resumption`, `meyer2014perceptions`, `csikszentmihalyi1990flow`, `deterding2011game`, `pedreira2015gamification`, `hamari2014does`) are real peer-reviewed publications/books with valid DOIs/ISBN, and all 8 keys are cited in the manuscript.

---

## Lens C: Technical Rigor, Reproducibility & Layout — **FAIL**

### Layout & Compilation Checks
- **Page Count (`pdfinfo`):** `en/main.pdf` = **3 pages**, `es/main.pdf` = **3 pages** (within 3–6 page requirement).
- **Overfull `\hbox` (`main.log`):** `0` in `en/main.log`, `0` in `es/main.log`.
- **Single-Column Figures:** Both `figures/fig1_stealth_state.pdf` and `figures/fig2_reveal_curve.pdf` use `\begin{figure}[htbp]` (single-column).
- **Threats to Validity:** Present in Section 5.3 (`en/main.tex` line 109, `es/main.tex` line 112).

### Numeric Consistency vs. `evidencias/bench_paper7.json`
- **Verified Matches:**
  - `environment.node`: `v22.20.0` (matches Section 4).
  - `progressive_reveal_steps` (clicks `0..6`): all 7 rows in Table I (`scale`, `opacity`, `hudAlpha`) match `bench_paper7.json` 100%.
  - `hide_native_arena_latency`: `n=60`, `mean=0.580 ms`, `p50=0.360 ms`, `p95=1.321 ms`, `p99=8.886 ms` — exact match.
  - `route_duel_native_latency`: `n=40`, `mean=0.743 ms`, `p50=0.687 ms`, `p95=1.004 ms`, `p99=1.435 ms` — exact match.
  - `offline_fallback_latency_ms`: `0.585 ms`, `offline_fallback_invoked`: `1` — exact match.
  - Total measured dispatches in Introduction (`101` = `60 + 40 + 1`): exact match.

### Blocking Issues Found

1. **[BLOCKING-C1] Unbacked Go Test Duration (`0.002 s`):**
   - **Location:** Section 5.2 (`en/main.tex` line 107, `es/main.tex` line 110, `en/main.md` line 90, `es/main.md` line 90) states: `Go endpoint tests (TestNativeArenaEndpoints) passed in 0.002 s.`
   - **Issue:** `evidencias/bench_paper7.json` only records `"go_endpoint_test_passed": true` and contains no duration field. Re-running `go test -v -count=1 .` in `arena-native` reports `0.006s` package time (`0.00s` test time), not `0.002 s`.
   - **Required Fix:** Update `bench_paper7.js` to capture and serialize `go_endpoint_test_duration_s` (parsed from `go test` output) into `bench_paper7.json`, and update `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md` to cite the exact recorded JSON value (or remove the unbacked `0.002 s` claim and state pass/fail status only).

2. **[BLOCKING-C2] Missing Ablation Study & `Opacity = 1.0` Override Evidence:**
   - **Location:** Section 5 (`Results and Discussion`) and `evidencias/bench_paper7.js` / `bench_paper7.json`.
   - **Issue:** The manuscript lacks an Ablation Study / comparative evaluation subsection or table. Specifically, the Abstract and Section 3.1 claim that `Opacity = 1.0` (`nativeArenaStealth = false`, `duel.Opacity >= 0.99`) overrides to immediate full visibility, yet `bench_paper7.js` only benchmarks `stealth: true, opacity: 0.15` and `bench_paper7.json` contains no ablation comparison (e.g., Stealth-First `0.15` vs. Non-Stealth Override `1.0` vs. Offline Fallback, or coupled 3-parameter reveal vs. uncoupled baseline).
   - **Required Fix:** Extend `bench_paper7.js` and `bench_paper7.json` to benchmark/verify the `Opacity = 1.0` (`stealth: false`) override path alongside the stealth-first path (`0.15`) and offline fallback, and add a concise **Ablation Study** subsection + comparative table in Section 5 (synced across `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md`), ensuring the paper remains 3–6 pages with `0` `Overfull \hbox` warnings.

---

## Action Plan for Round 2
1. Update `evidencias/bench_paper7.js` and re-run it to regenerate `evidencias/bench_paper7.json` with:
   - `go_endpoint_test_duration_s` (or exact Go test metric) matching the text, and
   - Ablation measurements for `Opacity = 1.0` (`stealth: false`) override vs. `Opacity = 0.15` (`stealth: true`) vs. offline fallback.
2. Add the Ablation Study subsection/table and update the Go test duration in `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md`.
3. Recompile `en/main.pdf` and `es/main.pdf`, verify 3–6 pages and `0` `Overfull \hbox` warnings in both `.log` files, and submit for Round 2 review.


---

# IEEE Senior Peer Review Report — Paper 7 (Round 2)

- **Paper Directory:** `papers/paper_7_stealth_progressive_disclosure`
- **Round:** 2
- **Overall Decision:** `STATUS: APPROVED`

---

## Verification of Round 1 Blocking Fixes

1. **`[BLOCKING-C1]` Go Endpoint Test Duration (`0.002 s`) — RESOLVED:**
   - `evidencias/bench_paper7.json` now records `"go_endpoint_test_passed": true` and `"go_endpoint_test_duration_s": 0.002`.
   - `en/main.tex` (line 127), `es/main.tex` (line 130), `en/main.md` (line 102), and `es/main.md` (line 102) all report `0.002 s` (`0,002 s` in ES) matching `bench_paper7.json`.

2. **`[BLOCKING-C2]` Ablation Study & `Opacity = 1.0` Override Evidence — RESOLVED:**
   - `evidencias/bench_paper7.json` now includes `ablation_init_modes` with `stealth_first_default` (`opacity: 0.15`, `scale: 0.5`, `clicks_to_full: 5`, `n: 40`, `mean_ms: 0.703`, `p50_ms: 0.663`, `p95_ms: 1.224`, `p99_ms: 1.501`), `non_stealth_override` (`opacity: 1`, `scale: 1`, `clicks_to_full: 0`, `n: 40`, `mean_ms: 0.632`, `p50_ms: 0.654`, `p95_ms: 0.818`, `p99_ms: 0.942`), and `offline_fallback` (`fallback_invoked: 1`, `latency_ms: 0.401`).
   - Added **Ablation Study** subsection (`en/main.tex` lines 106–124, `es/main.tex` lines 109–127, `en/main.md` lines 88–98, `es/main.md` lines 88–98) and Table II (`tab:p7_ablation`) with 100% numeric consistency across all four manuscript files and `bench_paper7.json`.
   - Updated Abstract and `hide_native_arena_latency` (`n=60`, `mean=0.593 ms`, `p50=0.364 ms`, `p95=1.172 ms`, `p99=9.557 ms`) across all four files to match the regenerated `bench_paper7.json` 100%.

---

## Round 2 Final Checks (All 3 Lenses)

- **Lens A (Originality, Anti-AI & EN/ES Parity):** **PASS** — Active voice, natural burstiness, zero banned LLM buzzwords, 1:1 EN/ES structural and numeric parity.
- **Lens B (Bibliography & Authorship):** **PASS** — `William Steve Rodriguez Villamizar (wisrovi rodriguez)`, `wisrovi-suit`, zero `eCaptureDtech` mentions in manuscript/artifacts, 8 valid BibTeX entries all cited.
- **Lens C (Technical Rigor, Reproducibility & Layout):** **PASS**
  - `en/main.pdf`: **3 pages**, `0` `Overfull \hbox` warnings in `en/main.log`.
  - `es/main.pdf`: **3 pages**, `0` `Overfull \hbox` warnings in `es/main.log`.
  - Single-column figures (`\begin{figure}[htbp]`): verified.
  - 100% numeric match between `evidencias/bench_paper7.json` and `en/main.tex`, `es/main.tex`, `en/main.md`, `es/main.md`.

**Final Verdict:** **APPROVED** for publication/sync.
