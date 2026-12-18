# Rules for wPokemon Research Papers (`papers/`)

## Dual Format & Multi-Language Requirement
- Every paper MUST exist in both English (`en/`) and Spanish (`es/`) with identical technical content, figures, and bibliography:
  - `en/main.tex`, `en/references.bib`, `en/main.md`, `en/main.pdf`
  - `es/main.tex`, `es/references.bib`, `es/main.md`, `es/main.pdf`
- Compilation MUST follow the 4-step sequence (`pdflatex -> bibtex -> pdflatex -> pdflatex`) inside each language folder.

## Author Information (Strict)
- Author: `William Steve Rodriguez Villamizar (wisrovi rodriguez)`
- Affiliation: `AI Leader & Solutions Architect`, `wisrovi-suit (https://github.com/wisrovi/w-cli)`, Badajoz, Extremadura, Spain (`wisrovi.rodriguez@gmail.com`).
- NEVER mention `eCaptureDtech` anywhere in the papers.

## Scientific Quality & Zero-Fabrication Policy
- All numbers, latency measurements, contention rates, payload sizes, and ablation results MUST come from real reproducible scripts stored in `evidencias/`.
- All citations in `references.bib` MUST be verified real publications (no fabricated DOIs, titles, or authors).
- IEEE double-column format (3–6 pages), using `microtype`, `cleveref`, `booktabs`, `\raggedbottom`, and single-column figures (`\begin{figure}[htbp]`).
- Anti-AI style: high sentence-length burstiness, active voice, concrete numbers over adjectives, zero LLM buzzwords.
- External IEEE Peer Review via `opencode` using `.agy_prompts/revisor.md` until `STATUS: APPROVED` in `WORKFLOW_STATE.md`.
