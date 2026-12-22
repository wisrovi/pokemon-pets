
---
## IEEE Peer Review Report (OpenCode) — paper_13_spatial_obstacle_pathfinding

**Veredicto:** ACEPTADO

### Subagent A: AI-detection & academic voice
- **Burstiness & Active Voice:** The paper demonstrates strong sentence-length burstiness with concrete numbers over adjectives. Active voice is used consistently ("We present," "We show," "We quantify"). No passive voice obfuscation detected.
- **LLM Buzzword Check:** Zero LLM buzzwords identified. Terms like "leverages," "showcases," "transformative," or "cutting-edge" are absent. Technical terminology is precise ("bounded A*," "foot-box projection," " locomotion layers").
- **Readability:** The paper reads as authentic senior-author work—technical, precise, and free of the formulaic AI-generated padding often seen in submissions.

### Subagent B: Bibliography & author check
- **Author Verification:** Author is correctly listed as William Steve Rodriguez Villamizar (wisrovi rodriguez), affiliation "AI Leader & Solutions Architect, wisrovi-suit, Badajoz, Extremadura, Spain," email wisrovi.rodriguez@gmail.com. Matches the strict author information requirements.
- **BibTeX & DOIs:** All 6 bibliography entries have verified real DOIs and authors. No fabricated citations. The `@misc{rodriguez2026engine}` entry correctly references the wPokemon paper repository.
- **Prohibition Check:** No mention of `eCaptureDtech` anywhere in the paper. The acknowledgment correctly credits `wisrovi-suit` (\url{https://github.com/wisrovi/w-cli}).
- **Citation Coverage:** All in-text BibTeX keys (`hart1968formal`, `meyer2014perceptions`, `parnin2011resumption`, `mark2008cost`, `podlipnig2003survey`, `rodriguez2026engine`) are present and properly formatted in `references.bib`.

### Subagent C: Technical rigor, layout, ablation, validity, numeric consistency
- **Layout:** en/main.pdf is 3 pages, es/main.pdf is 3 pages. Both have 0 Overfull hbox counts—within the 3–6 page IEEE double-column requirement.
- **Ablation Study:** Table~\ref{tab:p13-metrics} and Fig.~\ref{fig:p13-ablation} present a rigorous frame-caching ablation. All numbers match the benchmark JSON exactly:
  - Uncached: mean 577.21 μs, p95 1,224.25 μs, 1,200 calls
  - Frame-cached: mean 118.33 μs, p95 204.54 μs, 300 calls
  - 75% call reduction, 4.88× speedup verified via 577.21/118.33 ≈ 4.88
- **A* Benchmark:** 200 queries, 100% success rate. Numbers match JSON: mean 3,813.68 μs, p50 3,724.31 μs, p95 4,842.42 μs, p99 6,571.43 μs.
- **Layer Cardinalities:** 144 land, 61 water, 19 flying obstacles across 180 decorations—consistent throughout.
- **Threats to Validity:** Section IX covers internal validity (Node.js isolate, no Canvas paint) and external validity (16 px grid resolution trade-off, narrow gap treatment). Both are appropriately scoped.
- **Technical Narrative:** The decoupling of geometry extraction from path search is well-justified. The three-location layer partition (land/water/flying) with bridge walkability exemptions is a clean design. The frame-level cache computing three lists per frame and reusing across all N entities is correctly described.
- **Broader Impact:** Properly frames the benefit (keeps sidebar animations within frame budget, prevents editor lag/battery drain).

### Strengths
- Numerically consistent across manuscript, Table, Figures, and benchmark JSON
- Tight IEEE format (3 pages, 0 Overfull hbox in both language versions)
- Rigorous ablation with before/after metrics that are reproducible
- Clear threat-to-validity discussion that does not hand-wave
- Author and bibliography compliance with all wPokemon paper mandates
- Active voice, bursty sentence structure, zero LLM buzzwords

### Weaknesses
- None significant enough to block acceptance. The paper is internally coherent and meets all specified requirements.

### Action Plan
- Accept as-is. No revisions required. The work is complete and properly executed.
- If a minor copyedit is desired, ensure the `wisrovi-suit` URL in the acknowledgment uses the exact form `\url{https://github.com/wisrovi/w-cli}` (already correct).
