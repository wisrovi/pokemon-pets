---
name: wpokemon-paper-authoring
description: Use when creating, updating, benchmarking, compiling, or translating IEEE research papers in the wPokemon papers/ directory.
---

# wPokemon Paper Authoring (IEEE Standard)

## Overview
Defines the mandatory workflow to author, benchmark, compile, and mirror IEEE double-column papers (`en/` and `es/`) in `/home/william.rodriguez/Documents/pokemon-pets/papers/`.

## Strict Authorship & Zero-Fabrication Rules
- **Author:** `William Steve Rodriguez Villamizar (wisrovi rodriguez)`
- **Affiliation:** `AI Leader & Solutions Architect`, `wisrovi-suit (https://github.com/wisrovi/w-cli)`, Badajoz, Extremadura, Spain (`wisrovi.rodriguez@gmail.com`).
- **Forbidden:** NEVER mention `eCaptureDtech` anywhere in any paper, BibTeX entry, or figure.
- **Zero-Fabrication:** Every metric, latency, RSS, payload size, and ablation number MUST come from a reproducible script stored in `papers/<paper_id>/evidencias/` (e.g., `bench_paper*.js` -> `bench_paper*.json`).
- **Verified Bibliography:** Every entry in `references.bib` MUST be a real publication with verified authors, title, venue, year, and DOI/ISBN. Every BibTeX key MUST be cited in `main.tex` and `main.md`.

## Document & Layout Standard
- **Format:** `\documentclass[conference]{IEEEtran}`, 3–6 pages double-column (target **4–6 pages**), `\raggedbottom`, `microtype`, `cleveref`, `booktabs`.
- **Research Questions & External Baselines:** Frame each paper around 2–3 explicit Research Questions (`RQ1–RQ3`) evaluated against real, reproducible external baselines measured on the same host (not isolated self-only numbers).
- **Statistical Rigor ($N \ge 30$):** Report multi-run distributions (`p50`, `p95`, `p99`, mean, std dev) from `evidencias/*.json` rather than single-shot point estimates.
- **13 Canonical Sections:** Abstract & Keywords, Author Info, Introduction, Related Work, Proposed Architecture/Methodology, Experimental Setup, Results & Discussion (including an empirical **Ablation Study** and **Threats to Validity**), Data & Code Availability (`https://github.com/wisrovi/pokemon-pets`, Dual Licensing PolyForm Noncommercial / AGPLv3), Broader Impact / Ethics, Conclusion & Future Work, Acknowledgment, References (`IEEEtran`).
- **3-Tier Vector Figures Only:** Combine clean architecture/dataflow diagrams, empirical `matplotlib` charts generated directly from `evidencias/*.json` (boxplots/error bars/CDFs), and high-resolution single-column system captures converted to `.pdf` in `en/figures/` and `es/figures/`. Always use single-column `\begin{figure}[htbp]` (NEVER `\begin{figure*}`) and `\includegraphics[width=\linewidth,height=0.28\textheight,keepaspectratio]{...}`.
- **Formalization & Micro-Listings:** Include concise formal definitions (threat models, invariants, or pre-condition contracts) and short real code listings where appropriate.
- **Zero Overflow:** Wrap wide tables with `\setlength{\tabcolsep}{3.5pt}\footnotesize` or `\resizebox{\columnwidth}{!}{...}`, and break long `\texttt{...}` paths with `\allowbreak`. Verify `grep -n "Overfull" main.log` returns 0 matches.
- **Anti-AI Voice:** High sentence-length burstiness, active voice, raw measurements over adjectives, zero LLM buzzwords ("delve", "tapestry", "realm", "paramount", "transformative", excessive "furthermore").

## Role Separation & Subagent Delegation
1. **Editor Principal (Main Agent):** Writes and refines ONLY `en/main.tex` and `en/references.bib`.
2. **Ayudante-Editor (Subagent via `invoke_subagent`):**
   - Compiles `en/main.tex` -> `en/main.pdf` using the 4-step sequence: `pdflatex -interaction=nonstopmode main.tex && bibtex main && pdflatex -interaction=nonstopmode main.tex && pdflatex -interaction=nonstopmode main.tex`.
   - Generates `en/main.md` mirroring `en/main.tex` 1:1.
   - Translates faithfully into `es/main.tex`, copies `en/references.bib` -> `es/references.bib`, generates `es/main.md`, uses consistent Spanish decimal commas in `es/` tables/prose, and compiles `es/main.pdf` via the same 4-step sequence.
   - Verifies `pdfinfo` page count (3–6 pages) and `0` `Overfull \hbox` warnings in both logs.
