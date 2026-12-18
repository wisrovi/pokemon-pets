---
name: wpokemon-paper-review-and-sync
description: Use when running IEEE peer review on wPokemon papers, resolving review verdicts, or syncing approved papers to READMEs and websites.
---

# wPokemon Paper Review & Website Sync

## Overview
Governs independent 3-lens IEEE peer review (`IEEE_REVIEW_VERDICT.md` + `WORKFLOW_STATE.md`) and downstream synchronization across READMEs and marketing/portfolio sites.

## Independent Peer Review Protocol
Run review via an independent `ieee-reviewer` subagent (or `papers/run_revisor.sh` with a clean `OPENCODE_CONFIG` disabling heavy global MCPs). The reviewer audits 3 lenses:
1. **Lens A (Anti-AI & Parity):** Burstiness, active voice, zero LLM buzzwords, 1:1 EN/ES parity across `.tex` and `.md`.
2. **Lens B (Bibliography & Authorship):** Valid DOIs/authors, every BibTeX entry cited, `William Steve Rodriguez Villamizar (wisrovi rodriguez)` / `wisrovi-suit`, zero `eCaptureDtech` mentions.
3. **Lens C (Technical Rigor & Layout):** Every table/prose metric matches `evidencias/*.json`, single-column `figures/*.pdf`, 3–6 pages via `pdfinfo`, and `0` `Overfull \hbox` warnings in `en/main.log` and `es/main.log`.

## Review Loop
- Reviewer appends findings to `IEEE_REVIEW_VERDICT.md` and sets `WORKFLOW_STATE.md` to `STATUS: IN_REVIEW` or `STATUS: APPROVED` (+ writes `DONE` to `.freebuff_done`).
- While `STATUS: IN_REVIEW`: Editor fixes `en/main.tex`, `ayudante-editor` recompiles and syncs `en/` + `es/`, and the reviewer runs the next round until `STATUS: APPROVED`.

## Post-Approval Sync Checklist
Once a paper reaches `STATUS: APPROVED` (or `PROTOCOL_READY` for empirical study protocols):
1. Update `papers/PAPERS_STATUS.csv`.
2. Update `README.md` and `extension/README.md` (`## Scientific Research & Technical Whitepapers`, 100% English).
3. Update `docs/index.html` (`https://wpokemon.wisrovi.dev/`) Research Papers tab with EN/ES `i18n` strings.
4. Update `/home/william.rodriguez/Documents/w_libraries/w_libraries/w-cli/index.html` (`https://wisrovi.dev/`) preprints table (`WP-01..WP-0N`), filter count, and `preprintsList` JS array.
5. Verify with `./extension/run_tests_docker.sh` and headless Chrome DOM checks (`google-chrome --headless --dump-dom`).
