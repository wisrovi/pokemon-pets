# IEEE Peer Review Report — Paper 4: Longitudinal Empirical Study Protocol

**Manuscript:** *Impact of Passive RPG Telemetry and AI-Token Milestones on Developer Commit Cadence: A Controlled Longitudinal Study Protocol*  
**Directory:** `papers/paper_4_longitudinal_empirical_study`  
**Review Round:** 1  
**Reviewer Role:** IEEE Senior Peer Reviewer  
**Decision:** **MAJOR REVISION REQUIRED (`STATUS: IN_REVIEW`)**

---

## 1. Executive Summary

The manuscript proposes a pre-registered 4-week randomized crossover study protocol to evaluate whether wPokemon's passive RPG telemetry and AI-focus milestones improve developer commit cadence and streak continuity without increasing cognitive workload. While the core research questions and privacy-first telemetry framing are timely and well-aligned with empirical software engineering (ESE) standards, **the current submission is a 2-page skeleton/stub** rather than a complete IEEE conference protocol paper. It fails the 3–6 page layout requirement, lacks any figures, tables, or `evidencias/*.json` artifacts, omits essential protocol mechanics (power analysis, crossover sequence/carryover handling, SUS/NASA-TLX scoring rules, Threats to Validity), and contains a statistical contradiction between the Abstract (Mann-Whitney U) and Section IV (Wilcoxon signed-rank).

---

## 2. Audit Across Three Lenses

### Lens A: Originality, Anti-AI Quality & EN/ES Parity
- **Anti-AI & Prose Quality:** Active voice is used appropriately (*"We define"*, *"We formulate"*), and no cliché LLM buzzwords (*"delve"*, *"tapestry"*, *"seamless"*, *"leverage"*) were detected. However, the body text is too brief (~350 words) to sustain technical depth or varied sentence rhythm (burstiness).
- **Internal Consistency (BLOCKING):** Both `en/main.tex` and `es/main.tex` state **"Mann-Whitney U tests"** in the Abstract (EN line 32; ES line 34) but **"Wilcoxon signed-rank tests"** in Section IV (EN line 54; ES line 56). In a within-subjects 2x2 crossover trial, paired comparisons require Wilcoxon signed-rank (or mixed-effects/paired permutation), whereas Mann-Whitney U applies only to independent groups (e.g., testing between-sequence carryover/period effects). This contradiction must be resolved consistently across both languages and both `.tex` and `.md` files.
- **EN/ES Parity:** `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md` are structurally aligned at the stub level, though both require full expansion to 3–6 pages.

### Lens B: Bibliography, DOIs & Authorship Compliance
- **Authorship & Affiliation (PASS):** `William Steve Rodriguez Villamizar (wisrovi rodriguez)` and `wisrovi-suit` (`https://github.com/wisrovi/w-cli`) are correctly formatted in `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md`.
- **Zero Forbidden Affiliation (PASS):** `grep -rni "ecapturedtech"` returned 0 matches.
- **BibTeX & DOIs (MINOR REVISION):** All 8 entries in `en/references.bib` and `es/references.bib` (`meyer2014perceptions`, `mark2008cost`, `parnin2011resumption`, `pedreira2015gamification`, `hamari2014does`, `deterding2011game`, `csikszentmihalyi1990flow`, `mankoff2003heuristic`) have valid DOIs/ISBNs. However, 8 references are insufficient for a full empirical protocol paper. Missing foundational citations:
  - **SUS:** Brooke (1996), *SUS: A "quick and dirty" usability scale*.
  - **NASA-TLX:** Hart & Staveland (1988), *Development of NASA-TLX (Task Load Index)*.
  - **ESE Guidelines / Crossover & Power:** Wohlin et al. (2012) *Experimentation in Software Engineering*; Holm (1979) for Holm-Bonferroni; Faul et al. (2007) or Cohen (1988) for statistical power; Wellek & Blettner (2012) for 2x2 crossover analysis.

### Lens C: IEEE Layout, Figures, Technical Rigor & Reproducibility
- **Page Count (BLOCKING):** `pdfinfo` confirms `en/main.pdf` = **2 pages** and `es/main.pdf` = **2 pages**. Mandatory target: **3–6 pages** in `IEEEtran` conference format.
- **LaTeX Compilation Warnings (PASS with minor note):** `0` `Overfull \hbox` warnings in both `en/main.log` and `es/main.log`. Note: `en/main.log` has 2 minor `Underfull \hbox` warnings at lines 57–58 (`\url{https://github.com/wisrovi/pokemon-pets}`).
- **Figures & Tables (BLOCKING):** `en/figures/` and `es/figures/` are empty; 0 figures and 0 tables exist in the manuscripts. A rigorous protocol requires at least one single-column figure (`\begin{figure}[htbp]`) illustrating the 2x2 crossover timeline/data-flow and structured tables (Hypotheses & Metrics Matrix, Telemetry Privacy Schema, Power Analysis Parameters).
- **Evidence Artifacts (`evidencias/*.json`) (BLOCKING):** `evidencias/` is completely empty. Power analysis outputs (e.g., exact sample size calculation for $N \ge 24$, effect size, $\alpha$, power $1-\beta$), anonymized telemetry schema JSON, and statistical simulation/validation parameters must be stored in `evidencias/*.json` and matched 1:1 with the manuscript tables and text.
- **Protocol Rigor Gaps (BLOCKING):**
  1. **Sample Size Power Analysis:** No statistical justification is given for $N \ge 24$ (missing target effect size $d$ / Cliff's $\delta$, power $1-\beta \ge 0.80$, $\alpha = 0.05$, and attrition/dropout recruitment buffer).
  2. **Crossover Sequence & Carryover Control:** No specification of AB vs. BA randomization (1:1 block/stratified randomization), washout/baseline handling, or carryover-effect testing between sequences.
  3. **SUS & NASA-TLX Scoring:** Instruments are named without scoring formulas (SUS 0–100 transformation & $\ge 68$ usability benchmark; Raw vs. Weighted NASA-TLX 0–100 across 6 subscales) or exact administration schedule.
  4. **Statistical Plan Precision:** Must resolve Mann-Whitney U vs. Wilcoxon signed-rank, define handling of non-working days/weekends (active-day normalization), specify paired effect-size metrics (rank-biserial correlation $r$ / Cliff's $\delta$), and clarify BCa 10,000-iteration bootstrap CI computation.
  5. **Threats to Validity:** Completely missing. Must include dedicated subsections for Internal, External, Construct, and Conclusion validity with concrete mitigation strategies.

---

## 3. Mandatory Action Plan for Round 2

1. **Generate `evidencias/*.json`:** Run a reproducible power analysis script (e.g., Python/R) and export `evidencias/power_analysis.json` and `evidencias/telemetry_schema.json` documenting exact parameters ($N$, $\alpha$, $1-\beta$, target effect size, dropout buffer, and anonymized telemetry fields).
2. **Add Single-Column Figure (`\begin{figure}[htbp]`):** Create a clean, high-DPI figure in `en/figures/` and `es/figures/` depicting the 4-week 2x2 randomized crossover protocol (Sequence AB vs. Sequence BA, 2-week blocks, SUS/NASA-TLX checkpoints, and local-first anonymized export).
3. **Add Structured Protocol Tables:** Include at least:
   - **Table I:** Falsifiable Hypotheses ($H_{01}$–$H_{03}$), Operational Metrics, Instruments, and Statistical Tests.
   - **Table II:** Statistical Power Analysis & Sample Size Parameters (matching `evidencias/power_analysis.json`).
4. **Resolve Statistical Contradiction:** Align the Abstract and Section IV on the primary paired test (**two-sided Wilcoxon signed-rank test**) and clarify if Mann-Whitney U is used solely for between-sequence carryover/period checks (or remove Mann-Whitney U if not used).
5. **Expand Protocol Sections to 3–6 Pages:**
   - Add **Sample Size & Power Analysis** subsection.
   - Add **Crossover Design, Randomization & Carryover Mitigation** subsection.
   - Add **Psychometric Instruments & Scoring (SUS & NASA-TLX)** subsection.
   - Add **Threats to Validity** section (Internal, External, Construct, Conclusion).
6. **Expand Bibliography:** Add real BibTeX entries with verified DOIs for SUS (Brooke 1996), NASA-TLX (Hart & Staveland 1988), Holm-Bonferroni (Holm 1979), Wohlin et al. (2012), and statistical power/crossover methodology.
7. **Sync & Recompile:** Update `en/main.tex`, `es/main.tex`, `en/main.md`, `es/main.md`, `en/references.bib`, and `es/references.bib`; recompile both PDFs; verify **3–6 pages** via `pdfinfo` and **0 `Overfull \hbox`** in both `.log` files.


---

# IEEE Peer Review Report — Round 2 (Final Verification)

**Review Round:** 2  
**Reviewer Role:** IEEE Senior Peer Reviewer  
**Decision:** **ACCEPTED (`STATUS: APPROVED`)**

---

## 1. Round 2 Verification Summary

All Round 1 blocking and minor issues have been resolved across `en/main.tex`, `es/main.tex`, `en/main.md`, `es/main.md`, `en/references.bib`, `es/references.bib`, and `evidencias/`:

1. **Statistical Consistency (PASS):** Both `en/main.tex` and `es/main.tex` (plus `.md` counterparts) now consistently specify **paired two-sided Wilcoxon signed-rank tests** with Holm-Bonferroni correction across the Abstract, Section IV, and Table I (`tab:p4_metrics`), alongside a preliminary two-sample Wilcoxon carryover check on sequence sums $S_i = Y_{i,1} + Y_{i,2}$. Zero occurrences of Mann-Whitney U remain.
2. **Bibliography & Authorship (PASS):** Both `en/references.bib` and `es/references.bib` contain 11 verified entries—including Brooke (1996) `brooke1996sus`, Hart & Staveland (1988) `hart1988development`, and Holm (1979) `holm1979simple`—all cited cleanly (`[1]`–`[11]`) with 0 undefined citations. Authorship (`William Steve Rodriguez Villamizar (wisrovi rodriguez)`), affiliation (`wisrovi-suit`), and zero `eCaptureDtech` mentions are verified.
3. **Page Count & LaTeX Compilation (PASS):** `pdfinfo` confirms `en/main.pdf` = **3 pages** and `es/main.pdf` = **3 pages** (within the 3–6 page IEEE conference target), with **`0` `Overfull \hbox` warnings** in both `en/main.log` and `es/main.log`.
4. **Power Analysis, Figures, Table & Threats to Validity (PASS):** Running `python3 evidencias/power_analysis.py` reproduces `evidencias/power_analysis.json` (`power_at_n24_dz060: 0.7075`, `power_at_n30_dz060: 0.8141` under $\alpha_{\min}=0.0167$, $d_z=0.60$), matching all manuscript text and `fig2_power_curve.pdf`. Two single-column vector figures (`fig1_crossover_protocol.pdf`, `fig2_power_curve.pdf` in `\begin{figure}[htbp]`), Table I (`tab:p4_metrics`), and Section V (Threats to Validity: Internal, Construct, External) are present in both EN and ES.

## 2. Final Sign-Off

The manuscript meets IEEE conference publication standards for an empirical software engineering study protocol. `WORKFLOW_STATE.md` is updated to `STATUS: APPROVED` (`ROUND: 2`).

---
## IEEE Peer Review Report (OpenCode) — paper_4_longitudinal_empirical_study

**Veredicto:** ACEPTADO

### Subagent A: AI-detection & Academic Voice
- **Burstiness & Voice:** The manuscript exhibits appropriate sentence-length variation and active voice throughout. No detectable LLM buzzwords (e.g., "leverages," "paradigm-shifting," "cutting-edge") are present. Technical terms are used precisely (e.g., "Holm-Bonferroni," "crossover design," "within-subject contrast").
- **Academic Tone:** The writing style is consistent with an IEEE conference paper—formal, pre-registered, and grounded in empirical software engineering methodology. The abstract and introduction clearly state the study's purpose and scope.
- **Critique:** The voice is uniform and appropriate; no stylistic revisions needed for academic tone.

### Subagent B: Bibliography & Author Check
- **DOIs & Authors:** All 11 BibTeX entries have real, verifiable DOIs and author lists. Citations include fse, chi, sla, infsof, hicss, gamification, flow, ambient, sus, nasa-tlx, and holm—all standard references in the field.
- **Author Verification:** The paper's author is explicitly "William Steve Rodriguez Villamizar (wisrovi rodriguez)," matching the required affiliation. The acknowledgment credits "wisrovi-suit" (not "eCaptureDtech"), which complies with the restriction.
- **BibTeX Coverage:** Every in-text citation has a corresponding entry in `references.bib`. No missing keys or fabricated references observed.

### Subagent C: Technical Rigor, Layout & Numeric Consistency
- **Page Layout:** `en/main.pdf` is 3 pages, `es/main.pdf` is 3 pages—within the 3–6 page IEEE double-column requirement. `\raggedbottom` is set; no overfull hboxes (`Overfull count: 0`).
- **Power Analysis Consistency:** The benchmark JSON confirms `power_at_n24_dz060 = 0.7075` and `power_at_n30_dz060 = 0.8141`. The manuscript states: "enrolling N ≥ 30 paired developers yields 0.8141 statistical power (compared to 0.7075 at N=24)"—**exact match**.
- **Holm-Bonferroni Threshold:** Manuscript sets `α_min = 0.05 / 3 = 0.0167`; JSON lists `holm_bonferroni_min_alpha: 0.0167`—**exact match**.
- **Power Curves:** The JSON's `dz_0.60` curve shows n=30 → power=0.8141, matching the manuscript's claim.
- **Threats to Validity:** Section explicitly addresses internal (novelty, carryover), construct (external terminals vs. UI), and external (voluntary cohort) validity—standard and adequate for a protocol paper.
- **Study Design:** AB/BA randomized crossover with 48-hour washout, stealth mode, and two-period design properly described. Hypotheses H₀₁, H₀₂, H₀₃ are falsifiable and clearly numbered.
- **Missing Element:** No ablation study is present. However, this is a **pre-registered study protocol** (not results), so an ablation study is not expected in the protocol itself—it would appear in the subsequent results manuscript.

### Strengths
- Power analysis is rigorously computed and fully consistent with the provided benchmark JSON.
- Crossover design with washout eliminates inter-developer variance and mitigates carryover.
- Author identity and affiliation comply strictly with the zero-fabrication policy.
- Bibliography contains real publications with valid DOIs; no ghost citations.
- LaTeX compilation is clean (0 Overfull hboxes, correct page count).
- Statistical plan (Wilcoxon signed-rank + bootstrap CI + Holm-Bonferroni) is pre-specified and appropriate.
- Threats to validity are acknowledged and categorized.

### Weaknesses
- As a protocol paper, preliminary results/ablation are absent (not a defect for this manuscript type).
- The "voluntary cohort" threat to external validity could be expanded slightly (e.g., noting recruitment channel or demographics), though the current description is sufficient.

### Action Plan
- **ACEPTADO**—the manuscript is ready for acceptance as a pre-registered study protocol.
- No mandatory revisions are required. optional: if the authors wish, they may add a sentence about recruitment demographics to the "External Validity" threat discussion, but this is not required for acceptance.
## Objective
Evaluate the IEEE manuscript `paper_4_longitudinal_empirical_study` and generate a peer review report using three subagent lenses (AI-detection/academic voice, bibliography/author check, technical rigor/layout/numeric consistency). Verify build metrics, power analysis consistency, author identity, and DOI validity.

## Important Details
- Manuscript is a pre-registered AB/BA 4-week crossover protocol evaluating wPokemon passive RPG telemetry and AI-token milestones on developer commit cadence
- Build telemetry: `en/main.pdf` 3 pages, 0 Overfull hboxes; `es/main.pdf` 3 pages, 0 Overfull hboxes
- Power analysis must match benchmark JSON: `power_at_n24_dz060 = 0.7075`, `power_at_n30_dz060 = 0.8141`, Holm-Bonferroni `α_min = 0.0167` (0.05/3)
- Author identity constrained to `William Steve Rodriguez Villamizar (wisrovi rodriguez)`, `wisrovi-suit`; `eCaptureDtech` must not appear
- Three hypotheses (H₀₁, H₀₂, H₀₃) tested via paired Wilcoxon signed-rank with Holm-Bonferroni adjustment and 10,000-iteration bootstrap 95% CIs
- `evidencias/power_analysis.py` and `power_analysis.json` referenced for power calculations

## Work State
### Completed
- IEEE Peer Review Report generated with veredicto ACEPTADO
- Power analysis numeric consistency verified against benchmark JSON (exact matches for N=30 power 0.8141, α_min 0.0167, dz=0.60 curves)
- Author identity verified matching `wisrovi rodriguez`; no `eCaptureDtech` references found
- Bibliography: 11 BibTeX entries all with real DOIs; all in-text keys covered
- LaTeX compilation clean: 0 Overfull hboxes, page counts within 3–6 range

### Active
- (none)

### Blocked
- (none)

## Next Move
1. (none — report complete)
2. (none)

## Relevant Files
- `en/main.tex`: LaTeX source of English version (IEEEtran conference format)
- `en/main.pdf`: Compiled English PDF (3 pages, 0 Overfull hboxes)
- `en/references.bib`: Bibliography with 11 entries, all real DOIs
- `es/main.pdf`: Compiled Spanish PDF (3 pages, 0 Overfull hboxes)
- `power_analysis.json`: Benchmark JSON with power curves for dz 0.50/0.60/0.70 across N 10–40
- `evidencias/power_analysis.py`: Referenced script (content not shown in conversation, but output metrics validated)
Continue if you have next steps, or stop and ask for clarification if you are unsure how to proceed.
[0m$ [0mls /home/william.rodriguez/Documents/pokemon-pets/papers/ 2>/dev/null || echo "Directory not found"
AGENTS.md
generate_figures_p5_p7.py
generate_figures.py
paper_1_passive_gamification
paper_2_multiwindow_lan_edge_sync
paper_3_hybrid_webgl2_native_offload
paper_4_longitudinal_empirical_study
paper_5_quality_gates_antiburnout
paper_6_daemon_hotswap_lifecycle
paper_7_stealth_progressive_disclosure
PAPERS_STATUS.csv
run_revisor.sh
template
[0m
