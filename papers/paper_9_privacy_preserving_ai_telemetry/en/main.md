# Privacy-Preserving Local AI CLI Telemetry Without Prompt Exfiltration: Bounded Metadata Scanning for IDE Workflows

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Affiliation:** AI Leader & Solutions Architect, *wisrovi-suit*, Badajoz, Extremadura, Spain  
**Email:** wisrovi.rodriguez@gmail.com  
**Funding/Support:** Supported by wisrovi-suit (https://github.com/wisrovi/w-cli).

---

## Abstract

Measuring developer engagement with local AI coding assistants (such as Claude Code, Codex, and Gemini CLI) typically requires parsing verbose JSONL transcripts, risking accidental exfiltration of proprietary source code or corporate prompts and incurring linear disk-read overhead. We present a zero-content, bounded metadata telemetry architecture implemented in wPokemon (`evaluateLocalAiFocus` and `KeystrokeFlowTracker`). Instead of opening session logs, our scanner inspects filesystem `statSync` size and modification timestamps across at most $40$ directory entries per assistant root, while tracking typing cadence in memory with zero disk I/O. Across $720$ synthetic AI session files ($8.41\,\text{MB}$ of JSONL logs), bounded metadata scanning executes in $647.84\,\mu\text{s}$ mean ($p_{95}=692.05\,\mu\text{s}$), achieving a $63.11\times$ speedup over full JSONL parsing ($40{,}884.45\,\mu\text{s}$) and a $2.71\times$ speedup over unbounded `statSync` ($1{,}755.22\,\mu\text{s}$) while reading $0$ bytes of prompt content. In-memory `KeystrokeFlowTracker` evaluates $10{,}000$ sliding windows in $0.52\,\mu\text{s}$ mean.

**Keywords:** Privacy-Preserving Telemetry, AI Coding Assistants, Filesystem Metadata, Developer Flow, Zero-Exfiltration, Visual Studio Code.

---

## 1. Introduction

Modern software engineers increasingly alternate between manual editing and terminal-based AI coding agents. Productivity suites that want to acknowledge AI-assisted engineering sessions face an acute privacy hazard: session transcripts under `~/.claude/projects`, `~/.codex/sessions`, and `~/.gemini/antigravity-cli/brain` contain raw proprietary code snippets, internal API schemas, and sensitive prompts. Reading or uploading those files for telemetry violates enterprise data-governance boundaries.

Even when processing stays local, parsing multi-megabyte JSONL logs on every IDE tick wastes CPU cycles and triggers unnecessary disk reads that degrade editor responsiveness [1], [2]. We address both problems by decoupling activity estimation from content inspection:

1. **Zero-Content Metadata Scanning (`evaluateLocalAiFocus`):** Reads only `st.size` and `st.mtimeMs` via `fs.statSync`, never calling `fs.readFileSync` on any transcript.
2. **Per-Directory Entry Cap:** Bounds `readdirSync` iteration to `entries.slice(0, 40)` per AI root, keeping scan latency sub-millisecond regardless of historical log growth.
3. **Idempotent Daily Cap:** Grants at most $+150$ coins once per UTC day (`lastClaimedDay !== todayKey`) at $64\,\text{KB}$ ($\approx 16{,}384$ tokens), preventing unbounded reward farming.
4. **In-Memory Flow Tracking (`KeystrokeFlowTracker`):** Computes sliding-window typing velocity in RAM with zero disk writes.

---

## 2. Related Work

Meyer et al. demonstrated that developers equate productivity with sustained progress and low interruption [3], reinforcing Csikszentmihalyi's Flow model [4]. Mark et al. and Parnin and Rugaber quantified the high cognitive cost of interruptions during programming tasks [1], [2]. Systematic reviews of software engineering gamification [5] note that telemetry collectors often over-collect behavioral traces. By restricting collection to file-system byte counts and in-memory keystroke counters, our approach eliminates prompt leakage by design and extends prior zero-focus-steal and quality-gated telemetry in wPokemon [6], [7].

---

## 3. Proposed Architecture and Methodology

Fig. 1 shows the two parallel, zero-prompt telemetry paths in the extension host.

![Fig. 1. Privacy-preserving telemetry architecture: evaluateLocalAiFocus reads bounded statSync metadata only, while KeystrokeFlowTracker operates strictly in RAM.](figures/fig1_privacy_telemetry_arch.pdf)

*Fig. 1. Privacy-preserving telemetry architecture: `evaluateLocalAiFocus` reads bounded `statSync` metadata only, while `KeystrokeFlowTracker` operates strictly in RAM.*

### 3.1 Bounded Metadata Token Estimation

Given a UTC day boundary $t_{\text{day}}$, `evaluateLocalAiFocus` inspects the three candidate AI CLI directories. For up to $40$ entries per directory, if $\text{mtimeMs} \ge t_{\text{day}}$, it accumulates `st.size` for files or a fixed $8{,}192$-byte proxy for subdirectories. It computes focus percentage and estimated tokens as:

$$
\begin{aligned}
\text{focusPct} &= \min\!\left(100,\; \text{round}\!\left(\frac{\text{todayBytes}}{65{,}536} \times 100\right)\right), \\
\hat{T} &= \text{round}\!\left(\frac{\text{todayBytes}}{4}\right).
\end{aligned}
$$

Because file contents are never opened, prompt strings never enter the extension's V8 heap.

### 3.2 Sliding-Window Keystroke Flow

`KeystrokeFlowTracker` buffers keystroke counts over $P=6$ sliding windows with threshold $\theta=18$. Calling `evaluateWindow()` averages the window buffer, sets `inFlow = true` when the latest count or rolling mean meets $\theta$, and scales the multiplier within $[1.5, 3.0]$ without touching disk.

---

## 4. Experimental Setup and Implementation

All measurements ran on Node.js v22.20.0 against compiled modules `extension/out/ai-usage.js` and `extension/out/flow-tracker.js`. We generated synthetic AI workspace trees across four scales ($20$, $40$, $120$, and $240$ JSONL files per directory, totaling $60$ to $720$ files of $11{,}680$ bytes each). At each scale, we ran $30$ iterations comparing (1) bounded metadata scanning (`slice(0, 40)`), (2) unbounded `statSync` over all entries, and (3) full JSONL parsing (`readFileSync` + `JSON.parse`). We also verified same-day reward idempotency and benchmarked $10{,}000$ `KeystrokeFlowTracker` evaluations.

---

## 5. Results and Discussion

### 5.1 Ablation Study: Scaling and Prompt Exposure

Table I and Fig. 2 report latency and prompt-byte exposure across workspace sizes. Full JSONL parsing scales linearly with directory size, rising from $3{,}986.62\,\mu\text{s}$ ($60$ files) to $40{,}884.45\,\mu\text{s}$ ($720$ files) while reading $8{,}409{,}600$ bytes ($8.02\,\text{MiB}$) of prompt payloads into memory. Unbounded `statSync` avoids reading contents but still climbs to $1{,}755.22\,\mu\text{s}$ at $720$ files. Bounded metadata scanning remains sub-millisecond at $647.84\,\mu\text{s}$ ($p_{95}=692.05\,\mu\text{s}$), yielding a $63.11\times$ speedup over JSONL parsing and reading $0$ prompt bytes.

**Table I: AI Telemetry Scaling Ablation (Mean Latency in $\mu$s)**

| Total Files | Bounded ($\mu$s) | Unbounded ($\mu$s) | Full JSONL ($\mu$s) | Prompt Read (B) | Speedup |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 60 | 310.45 | 244.29 | 3,986.62 | 700,800 | $12.84\times$ |
| 120 | 379.45 | 314.73 | 6,839.27 | 1,401,600 | $18.02\times$ |
| 360 | 481.00 | 919.14 | 20,309.90 | 4,204,800 | $42.22\times$ |
| 720 | 647.84 | 1,755.22 | 40,884.45 | 8,409,600 | $63.11\times$ |

![Fig. 2. Scaling ablation: (a) bounded metadata scanning stays sub-millisecond across 720 files; (b) zero prompt bytes enter memory.](figures/fig2_ablation_scaling.pdf)

*Fig. 2. Scaling ablation: (a) bounded metadata scanning stays sub-millisecond across $720$ files; (b) zero prompt bytes enter memory.*

### 5.2 Idempotency and Flow Tracker Overhead

On the first daily evaluation above $64\,\text{KB}$, `evaluateLocalAiFocus` grants $150$ coins (`focusPct = 100`, `buffActive = true`); repeating the call on the same `todayKey` returns $0$ coins. Across $10{,}000$ sliding-window evaluations, `KeystrokeFlowTracker` averages $0.52\,\mu\text{s}$ ($p_{95}=0.73\,\mu\text{s}$, $p_{99}=0.77\,\mu\text{s}$) with zero disk operations.

### 5.3 Threats to Validity

Byte-size heuristics ($\text{bytes}/4$) approximate token volume rather than exact BPE tokenizer counts, and the $40$-entry `readdirSync` slice assumes active session files appear within the first $40$ directory entries returned by the OS filesystem. If an assistant stores $>40$ older entries sorted ahead of today's file, active bytes may be undercounted.

---

## 6. Data and Code Availability

Source modules (`extension/src/ai-usage.ts`, `extension/src/flow-tracker.ts`) and benchmark harness (`evidencias/bench_paper9.js`) are available at https://github.com/wisrovi/pokemon-pets under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## 7. Broader Impact and Ethics

By structurally forbidding `fs.readFileSync` on AI assistant transcripts, the architecture eliminates accidental secret or prompt leakage into telemetry payloads while preserving lightweight developer motivation.

---

## 8. Conclusion and Future Work

Bounded filesystem metadata scanning and in-memory sliding windows provide privacy-guaranteed AI activity telemetry with $63.11\times$ lower latency than JSONL parsing at $720$ files and $0$ prompt bytes read. Future work will sort directory entries by `mtime` or use OS file-watcher events to guarantee recency above $40$ entries.

---

## Acknowledgment

The author thanks the open-source contributors of the `wisrovi-suit` ecosystem.

---

## References

[1] G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.  
[2] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.  
[3] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.  
[4] M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990, isbn: 978-0060920432.  
[5] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.  
[6] W. S. Rodriguez Villamizar, "Zero-Focus-Steal Passive Gamification in IDEs: Architecture and Telemetry-Driven Feedback in wPokemon," wPokemon Technical Series, Paper 1, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_1_passive_gamification  
[7] W. S. Rodriguez Villamizar, "Quality-Weighted Passive Gamification and Anti-Burnout Guardrails in IDEs: Integrating Terminal Quality Gates into Developer Telemetry," wPokemon Technical Series, Paper 5, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_5_quality_gates_antiburnout
