# IEEE Senior Peer Review Report — Paper 1 (`paper_1_passive_gamification`)

**Reviewer:** IEEE Senior Peer Reviewer (20+ years IEEE/ACM/CHI experience)  
**Target Directory:** `/home/william.rodriguez/Documents/pokemon-pets/papers/paper_1_passive_gamification`  
**Manuscript Title (EN):** *Zero-Focus-Steal Passive Gamification in IDEs: Architecture and Telemetry-Driven Feedback in wPokemon*  
**Manuscript Title (ES):** *Gamificación Pasiva sin Robo de Foco en IDEs: Arquitectura y Retroalimentación Basada en Telemetría en wPokemon*  
**Verdict:** **MINOR REVISION REQUIRED (`STATUS: IN_REVIEW`)**

---

## 1. Executive Summary
The manuscript presents **wPokemon**, an event-driven, zero-focus-steal passive gamification engine for Visual Studio Code. All empirical numbers in the English and Spanish LaTeX/Markdown manuscripts match `evidencias/bench_paper1.json` with 100% precision, the bibliography consists of real peer-reviewed publications with valid DOIs/ISBN, author/affiliation metadata strictly follows `wisrovi-suit` rules with zero mention of `eCaptureDtech`, and the prose is concise, active, and free of LLM buzzwords.

However, **two LaTeX layout defects (`Overfull \hbox`)** were detected in both `en/main.log` and `es/main.log` that cause visible column/margin overflow in the compiled 3-page PDFs (`en/main.pdf` and `es/main.pdf`). These must be resolved before final approval.

---

## 2. Three-Lens Evaluation

### Lens A — Originality & Anti-AI Audit: **PASS**
- **Voice & Burstiness:** Predominantly active voice (*"We present wPokemon..."*, *"We built wPokemon..."*, *"We measured..."*) with natural variation between short declarative sentences and dense quantitative reporting.
- **LLM Buzzwords:** Zero occurrences of banned/cliché LLM phrasing (*delve, tapestry, testament, pivotal, landscape, synergy, revolutionary, game-changer, paramount, harness, cutting-edge, meticulous, seamless, leverage*).
- **Cross-File Consistency:** `en/main.md` and `es/main.md` faithfully mirror `en/main.tex` and `es/main.tex`. The Spanish translation uses idiomatic technical terminology and proper `babel` configuration (`[spanish,es-nodecimaldot,es-tabla]`). No mechanical duplication across sections.

### Lens B — Bibliography & Author Compliance: **PASS**
- **Author:** `William Steve Rodriguez Villamizar (wisrovi rodriguez)` — verified in `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md`.
- **Affiliation & Funding:** `wisrovi-suit` (`https://github.com/wisrovi/w-cli`) — verified in `\thanks`, `\IEEEauthorblockA`, and `\section*{Acknowledgment}`.
- **Forbidden Terms:** `grep -ri "ecapturedtech"` returned zero matches across the entire paper directory.
- **BibTeX Verification (`en/references.bib` & `es/references.bib`):** All 8 entries (`deterding2011game`, `pedreira2015gamification`, `hamari2014does`, `mark2008cost`, `parnin2011resumption`, `meyer2014perceptions`, `csikszentmihalyi1990flow`, `mankoff2003heuristic`) are real, foundational works with valid DOIs/ISBN, and all 8 are cited in-text.

### Lens C — Technical Rigor, Reproducibility & Formatting: **FAIL (Layout Overflow)**
- **PDF Existence & Page Count:**
  - `en/main.pdf`: Exists, 3 pages, US Letter (`612 x 792 pts`).
  - `es/main.pdf`: Exists, 3 pages, US Letter (`612 x 792 pts`).
- **Numerical Parity vs. `evidencias/bench_paper1.json`:** **100% EXACT MATCH**
  - Environment: Intel Core i7-9700F (8 cores, 3.00 GHz), Linux x64, Node.js v22.20.0.
  - `KeystrokeFlowTracker`: mean `0.205`, $p_{50}$ `0.103`, $p_{95}$ `0.197`, $p_{99}$ `2.357` $\mu$s.
  - `onGitCommit`: mean `0.556`, $p_{50}$ `0.393`, $p_{95}$ `0.676`, $p_{99}$ `1.535` $\mu$s.
  - `onFileSave`: mean `0.931`, $p_{50}$ `0.679`, $p_{95}$ `1.353`, $p_{99}$ `2.421` $\mu$s.
  - `evaluateLocalAiFocus`: mean `17.551`, $p_{50}$ `14.383`, $p_{95}$ `29.340`, $p_{99}$ `51.559` $\mu$s.
  - Ablation (1h session): Passive (`7,332` calls/h, `1.59 ms/h`, `0` modal interruptions) vs. 50ms polling (`72,000` calls/h, `19.13 ms/h`, `12.0x`) vs. 100ms polling (`8.00 ms/h`, `5.0x`).
  - Legacy migration (`200` trials): `200/200` (`100%` parity), $p_{50}$ `69.18` $\mu$s (`69.182`), $p_{95}$ `135.15` $\mu$s (`135.146`), mean `537.91` $\mu$s (`537.913`).
  - Unit test suites: `27` files verified in `extension/src/test/`.
- **Figures & Ablation:** Both `fig1_passive_arch.pdf` and `fig2_ablation_hooks.pdf` exist and use single-column `\begin{figure}[htbp]` placement. Ablation study is present in Section V-A.
- **Blocking LaTeX Formatting Issues (`Overfull \hbox`):**
  1. **Section VI (Data & Code Availability):** `en/main.tex` (lines 111–112) and `es/main.tex` (lines 114–115) trigger `Overfull \hbox (120.7pt too wide)` because `\texttt{node papers/paper\_1\_passive\_gamification/evidencias/bench\_paper1.js}` does not line-wrap and protrudes 120.7 pt (~1.67 in) into the margin/adjacent column.
  2. **Table 1 (`tab:p1_hooks`):** `en/main.tex` (lines 86–96) triggers `Overfull \hbox (11.9655pt too wide)` and `es/main.tex` (lines 89–99) triggers `Overfull \hbox (14.18942pt too wide)` because the 5-column `tabular` slightly exceeds `\columnwidth`.

---

## 3. Required Action Plan (To Reach `STATUS: APPROVED`)
1. **Fix `120.7pt` Overfull `\hbox` in Section VI (`en/main.tex` line 111 & `es/main.tex` line 114):**
   Replace `\texttt{node papers/paper\_1\_passive\_gamification/evidencias/bench\_paper1.js}` with a wrappable `\path{...}` command (available via `hyperref`/`url`), e.g.:
   `\texttt{node} \path{papers/paper_1_passive_gamification/evidencias/bench_paper1.js}`
2. **Fix Table 1 Overfull `\hbox` in `en/main.tex` (line 86) & `es/main.tex` (line 89):**
   Reduce inter-column padding with `\setlength{\tabcolsep}{3.5pt}` (or wrap `tabular` in `\resizebox{\columnwidth}{!}{...}` with `\usepackage{graphicx}`) inside `\begin{table}[htbp] ... \end{table}` so Table 1 fits cleanly within `\columnwidth`.
3. **Recompile `en/main.pdf` and `es/main.pdf`:**
   Run `pdflatex` + `bibtex` + `pdflatex` (x2) in both `en/` and `es/` and verify zero `Overfull \hbox` warnings > 1pt in `main.log`.

---

## 4. Round 2 Verification Report

**Review Date:** 2026-12-18  
**Round 2 Verdict:** **ACCEPTED / APPROVED (`STATUS: APPROVED`)**

### Verification of Round 1 Action Plan
1. **Section VI Path Wrapping (`en/main.tex` L113 & `es/main.tex` L116):** **VERIFIED**
   - Updated to `\texttt{papers/\allowbreak paper\_1\_passive\_gamification/\allowbreak evidencias/\allowbreak bench\_paper1.js}`.
   - The `120.7pt` `Overfull \hbox` overflow is completely eliminated.
2. **Table 1 Layout (`en/main.tex` L82–98 & `es/main.tex` L85–101):** **VERIFIED**
   - Added `\setlength{\tabcolsep}{3.5pt}` and `\footnotesize` inside `\begin{table}[htbp]`.
   - Both `11.97pt` (EN) and `14.19pt` (ES) `Overfull \hbox` overflows are completely eliminated.
3. **PDF Compilation & Log Cleanliness:** **VERIFIED**
   - `en/main.pdf`: 3 pages, US Letter (`612 x 792 pts`). `en/main.log` reports **0** `Overfull \hbox` warnings and **0** LaTeX/BibTeX warnings or errors.
   - `es/main.pdf`: 3 pages, US Letter (`612 x 792 pts`). `es/main.log` reports **0** `Overfull \hbox` warnings and **0** LaTeX/BibTeX warnings or errors.
4. **Numeric & Compliance Re-Audit:** **VERIFIED**
   - All quantitative metrics in `en/main.tex`, `es/main.tex`, `en/main.md`, and `es/main.md` match `evidencias/bench_paper1.json` with 100% precision.
   - Author (`William Steve Rodriguez Villamizar (wisrovi rodriguez)`), affiliation (`wisrovi-suit`), zero `eCaptureDtech` mentions, and all 8 BibTeX entries remain compliant.

### Final Decision
All three lenses (Originality & Anti-AI, Bibliography & Author Compliance, Technical Rigor & Formatting) **PASS** with zero blocking issues. The manuscript is **APPROVED** for publication.
