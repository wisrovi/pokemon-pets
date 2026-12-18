# Zero-Focus-Steal Passive Gamification in IDEs: Architecture and Telemetry-Driven Feedback in wPokemon

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Role:** AI Leader & Solutions Architect, wisrovi-suit  
**Location:** Badajoz, Extremadura, Spain  
**Email:** wisrovi.rodriguez@gmail.com  
*Supported by wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Abstract

Conventional gamification plugins inside Integrated Development Environments (IDEs) demand explicit user clicks, break deep concentration, and penalize host responsiveness. We present wPokemon, a passive, event-driven productivity system for Visual Studio Code that converts real coding telemetry—file saves, Git commits, keystroke flow windows, and local AI assistant activity logs—into ambient RPG progression without stealing editor focus. In an ablation benchmark of 10,000 events per hook on an 8-core Linux host, passive event hooks execute in $0.931\,\mu\text{s}$ per save ($p_{95}=1.353\,\mu\text{s}$), $0.556\,\mu\text{s}$ per commit, and $0.205\,\mu\text{s}$ per keystroke window, consuming $1.59\,\text{ms/h}$ of host CPU versus $19.13\,\text{ms/h}$ for $50\,\text{ms}$ active polling ($12.0\times$ lower overhead) with zero modal interruptions. Additionally, a deterministic legacy migration engine preserves 100% of coins and entities across 200 synthetic upstream farms ($p_{50}=69.18\,\mu\text{s}$).

**Keywords:** Passive Gamification, Developer Productivity, Flow Preservation, Ambient Displays, Visual Studio Code, Telemetry.

---

## 1. Introduction

Software developers lose substantial cognitive momentum when tools interrupt deep problem-solving. Empirical studies show that resuming a suspended programming task takes minutes rather than seconds [parnin2011resumption], and frequent interruptions elevate stress and perceived time pressure [mark2008cost]. Yet many IDE gamification plugins behave like active mini-games: they pop up modal dialogs, require manual feeding loops, or poll workspace state on tight timers.

That design contradicts how developers define a productive day. Meyer et al. demonstrated that developers associate high productivity with uninterrupted task completion and clear progress feedback [meyer2014perceptions]. When a sidebar pet forces manual attention, it degrades the exact workflow it claims to improve.

We built **wPokemon** around a strict invariant: *zero focus steal*. Instead of polling or demanding clicks, the extension attaches lightweight callbacks to native VS Code lifecycle hooks and local AI CLI logs. Every 200 commits automatically triggers a background arena duel; local AI log milestones grant a bounded daily reward and a passive $+10\%$ Arena HP buff without parsing prompt contents.

Our core contributions are:
1. A passive event-driven telemetry bus (`CodingRewardsTracker`, `KeystrokeFlowTracker`, and `evaluateLocalAiFocus`) with bounded $O(1)$ cooldown maps.
2. A quantitative ablation comparing event-driven hooks against active polling intervals ($50\,\text{ms}$, $100\,\text{ms}$, $500\,\text{ms}$) on Node.js v22.
3. A deterministic zero-loss migration pipeline from upstream `Pokemon-Pets` storage directories validated over 200 trials.

---

## 2. Related Work

Deterding et al. formalized gamification as the use of game design elements in non-game contexts [deterding2011game]. Hamari et al. later showed in a systematic review that gamification outcomes depend heavily on context and user traits [hamari2014does]. In software engineering specifically, Pedreira et al. surveyed 29 empirical studies and noted that most tools target issue trackers or version control dashboards with points and leaderboards [pedreira2015gamification].

Psychological flow theory [csikszentmihalyi1990flow] establishes immediate feedback and unbroken concentration as prerequisites for optimal experience. Mankoff et al. addressed peripheral awareness through ambient displays, defining heuristics that penalize distracting visual transitions [mankoff2003heuristic]. Unlike prior IDE pet extensions that rely on manual interaction, wPokemon synthesizes ambient display principles with passive Git/AI telemetry.

---

## 3. Proposed Architecture and Methodology

Figure 1 illustrates the decoupled event pipeline inside the VS Code Extension Host. Three design constraints govern every module: bounded memory, privacy-preserving local inspection, and non-blocking dispatch.

![Passive event-driven architecture in wPokemon](figures/fig1_passive_arch.pdf)
*Figure 1: Passive event-driven architecture in wPokemon. Native IDE hooks and local AI log metadata feed a bounded telemetry bus without modal interruptions.*

### 3.1 Cooldown-Bounded Save and Commit Hooks
`CodingRewardsTracker` maintains a per-file cooldown map capped at $M_{\max} = 500$ entries. Upon a file-save event at timestamp $t$, a reward $r(f, t)$ is emitted only if $t - t_{\text{last}}(f) \ge \Delta_{\text{cd}}$. Conventional commits matching bracketed tags (e.g., `[FEATURE]`) or Angular prefixes receive a deterministic bonus. Every 200 commits, an automatic duel flag dispatches asynchronously without opening blocking modals.

### 3.2 Privacy-Preserving AI Focus Evaluation
Rather than intercepting API keys or network traffic, `evaluateLocalAiFocus` inspects file modification timestamps and byte sizes inside local CLI directories (`.claude/projects`, `.codex/sessions`, `.gemini/antigravity-cli/brain`), capped at 40 entries per directory. Once daily log growth reaches $B_{\text{target}} = 64\,\text{KiB}$, the engine awards a fixed daily coin grant ($+150$) and a passive $+10\%$ Arena HP buff, preventing unbounded XP farming.

### 3.3 Zero-Loss Legacy Migration
To eliminate adoption friction for existing users of `Anasfiguigui.pokemon-pets`, `migrateLegacySaveIfNeeded` scans sibling global storage directories case-insensitively and atomically transfers `save.json` or `pets.json` on first boot if no target save exists.

---

## 4. Experimental Setup and Implementation

All benchmarks ran on an Intel Core i7-9700F (8 cores, 3.00 GHz) running Linux x64 and Node.js v22.20.0 against the compiled production modules in `extension/out/`. We measured $N = 10{,}000$ consecutive invocations per hook using high-resolution `perf_hooks` timers. For the ablation study, we modeled a standard 1-hour coding session ($120$ file saves, $12$ commits, $7{,}200$ keystrokes) and compared passive callbacks against active workspace polling at $50\,\text{ms}$, $100\,\text{ms}$, and $500\,\text{ms}$. Legacy migration was evaluated across $200$ synthetic farms containing $5$ to $54$ pets and $10$ decorations each.

---

## 5. Results and Discussion

Table 1 summarizes the per-event execution latency across all four telemetry hooks. Keystroke flow tracking and commit classification remain sub-microsecond at the median ($0.103\,\mu\text{s}$ and $0.393\,\mu\text{s}$), while local AI directory scanning averages $17.551\,\mu\text{s}$ ($p_{95}=29.340\,\mu\text{s}$).

**Table 1: Event Hook Execution Latency ($N = 10{,}000$)**

| Hook Module | Mean ($\mu$s) | $p_{50}$ ($\mu$s) | $p_{95}$ ($\mu$s) | $p_{99}$ ($\mu$s) |
| :--- | :---: | :---: | :---: | :---: |
| `KeystrokeFlowTracker` | 0.205 | 0.103 | 0.197 | 2.357 |
| `onGitCommit` | 0.556 | 0.393 | 0.676 | 1.535 |
| `onFileSave` | 0.931 | 0.679 | 1.353 | 2.421 |
| `evaluateLocalAiFocus` | 17.551 | 14.383 | 29.340 | 51.559 |

### 5.1 Ablation Study: Passive Hooks vs. Active Polling
As shown in Figure 2, removing event-driven dispatch in favor of active $50\,\text{ms}$ polling increases Extension Host invocations from $7{,}332$ to $72{,}000$ per hour and raises CPU time from $1.59\,\text{ms/h}$ to $19.13\,\text{ms/h}$ ($12.0\times$ higher). Even $100\,\text{ms}$ polling consumes $8.00\,\text{ms/h}$ ($5.0\times$ higher). Crucially, passive hooks produce zero modal interruptions per hour.

![Ablation results](figures/fig2_ablation_hooks.pdf)
*Figure 2: Ablation results: (a) 1-hour Extension Host CPU overhead across polling modes, and (b) $p_{50}/p_{95}$ microsecond latency per telemetry hook.*

### 5.2 Legacy Migration Reliability
Across $200$ isolated trials, `migrateLegacySaveIfNeeded` preserved $200/200$ farms ($100\%$ coin and entity parity) with a median latency of $69.18\,\mu\text{s}$ ($p_{95}=135.15\,\mu\text{s}$, mean $537.91\,\mu\text{s}$ due to cold filesystem allocation).

---

## 6. Data and Code Availability Statement

All source code, unit tests ($27$ suites, $778$ passing tests via Docker), and benchmark scripts (`evidencias/bench_paper1.js`) are available at https://github.com/wisrovi/pokemon-pets under Dual Licensing (PolyForm Noncommercial / AGPLv3). Reproducing the benchmarks requires only Node.js v22+ and executing `node` on `papers/paper_1_passive_gamification/evidencias/bench_paper1.js`.

---

## 7. Broader Impact and Ethics Statement

By inspecting only local file byte counts instead of prompt contents, `evaluateLocalAiFocus` avoids exfiltrating proprietary source code or LLM conversations. Passive execution also minimizes background wakeups on developer laptops, lowering idle energy draw compared to polling extensions.

---

## 8. Conclusion and Future Work

Passive, cooldown-bounded event hooks allow an IDE companion to reward real software engineering habits at $1.59\,\text{ms/h}$ of CPU cost without disrupting developer flow. Future work will pair this telemetry engine with a 4-week controlled field study measuring commit cadence and NASA-TLX cognitive load across team cohorts.

---

## Acknowledgment

The author thanks the `wisrovi-suit` project for providing the testing infrastructure and benchmark environment.

---

## References

- **[parnin2011resumption]** C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011. DOI: 10.1007/s11219-010-9104-9
- **[mark2008cost]** G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110. DOI: 10.1145/1357054.1357072
- **[meyer2014perceptions]** A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29. DOI: 10.1145/2635868.2635892
- **[deterding2011game]** S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15. DOI: 10.1145/2181037.2181040
- **[hamari2014does]** J. Hamari, J. Koivisto, and H. Sarsa, "Does Gamification Work? -- A Literature Review of Empirical Studies on Gamification," in *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034. DOI: 10.1109/HICSS.2014.377
- **[pedreira2015gamification]** Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015. DOI: 10.1016/j.infsof.2014.08.007
- **[csikszentmihalyi1990flow]** M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990. ISBN: 978-0060920432
- **[mankoff2003heuristic]** J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176. DOI: 10.1145/642611.642642
