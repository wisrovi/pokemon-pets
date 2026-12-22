# Zero-Loss Namespace Isolation and Non-Destructive Legacy State Migration in Side-by-Side IDE Extensions

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, Spain  
wisrovi.rodriguez@gmail.com  

*Supported by wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).*

---

## Abstract

When an IDE extension evolves from an existing community plugin, shared command identifiers, configuration keys, and storage paths cause silent state overwrites and activation failures whenever both extensions are installed side by side. We present the zero-loss namespace isolation and non-destructive legacy migration architecture implemented in wPokemon (`legacy-migration.ts` and `package.json` manifest isolation). All $49$ configuration properties, $23$ commands, and the explorer view (`wpokemon`) are strictly scoped under `wpokemon.*`, yielding $0$ collisions with upstream `Anasfiguigui.pokemon-pets` while raising the local entity cap to $100$. On startup or explicit import, `migrateLegacySaveIfNeeded()` discovers sibling `globalStorageUri` directories case-insensitively and performs a non-destructive copy only if target state is absent. Across $100$ benchmarked migration cycles on a production snapshot ($12$ pets, $184$ decorations, $30$ plants, $712{,}183$ currency), full migration completes in $0.387\,\text{ms}$ mean ($p_{95}=0.577\,\text{ms}$) with $100\%$ lossless preservation and strict idempotence on existing target files.

**Keywords:** Namespace Isolation, State Migration, IDE Extensions, Non-Destructive Storage, Compatibility, Software Evolution.

---

## I. Introduction

Forking or succeeding a popular IDE extension often leaves users in a transitional period where both the legacy extension and the new extension coexist inside the same editor profile [1], [2]. If both packages register identical command names, view IDs, or configuration schemas, Visual Studio Code emits runtime command-registration errors and mixes settings across unrelated extension hosts. Conversely, forcing a clean-slate namespace without automated migration discards user gardens, decorations, and progression accumulated over months.

wPokemon resolves this tension through two complementary mechanisms: complete static manifest isolation under the `wpokemon.*` namespace and non-destructive, idempotent legacy storage discovery in `extension/src/legacy-migration.ts`.

## II. Motivation and Problem Statement

Early coexistence between wPokemon and the upstream `Anasfiguigui.pokemon-pets` extension exposed three concrete failure modes:

1. **Command and View Collisions:** Shared command strings cause "command not found" or host routing errors when one extension overrides the other.
2. **Silent Coordinate and Inventory Loss:** Naive import scripts that transfer only companion lists omit garden decorations, planted flora, and coordinate pairs.
3. **Destructive Overwrites:** Blindly copying legacy files into an active storage folder risks erasing newer progress created after upgrading.

## III. Related Work

Saltzer and Schroeder's separation of privilege and least common mechanism principles [3] establish why independent software components should avoid shared mutable namespaces. File-system crash consistency studies by Pillai et al. [4] highlight the hazards of in-place mutations during state transitions, while Shapiro et al. [5] formalize idempotent state convergence properties.

Within the wPokemon series, Paper 10 [6] addresses atomic persistence, schema sanitization, and corrupt-file recovery inside `SaveManager`. This paper complements Paper 10 by guaranteeing that namespace boundaries prevent cross-extension interference and that initial state onboarding from legacy directories is non-destructive and lossless.

## IV. Architecture and Design

The isolation and onboarding boundary enforces three invariants:

1. **Strict Prefix Isolation:** Every command, configuration property, and view container in `extension/package.json` carries the `wpokemon` prefix (`wpokemon.*`, view `wpokemon`).
2. **Case-Insensitive Sibling Discovery:** `findLegacyStorageDir()` inspects the parent `globalStorage` directory for `anasfiguigui.pokemon-pets`, ignoring self-references and verifying presence of `save.json` or `pets.json`.
3. **Read-Only Source Semantics:** `migrateLegacySaveIfNeeded()` copies bytes from the legacy folder into wPokemon's isolated storage only when neither `save.json` nor `pets.json` exists locally, leaving the upstream directory completely unmodified.

## V. Implementation Details

In `extension/src/legacy-migration.ts`, `migrateLegacySaveIfNeeded(currentStorageDir)` first checks whether target `save.json` or `pets.json` already exists; if so, it returns `{ migrated: false }` immediately in constant time without touching disk state. Otherwise, `findLegacyStorageDir()` enumerates sibling directories, matches `LEGACY_STORAGE_FOLDER_LOWER` case-insensitively, creates the target directory recursively if needed, and copies `save.json` (or `pets.json` fallback) via `fs.copyFileSync`. In addition, the extension raises the companion capacity limit to $100$ entities so imported gardens with large rosters are never truncated.

## VI. Experimental Setup

We evaluated namespace isolation and migration performance using Node.js v22.20.0 against a real exported production configuration snapshot containing $12$ pets, $184$ decorations, $30$ plants, and $712{,}183$ currency units:

- **Manifest isolation audit:** Programmatic scan of `extension/package.json` verifying all configuration keys, registered commands, and view identifiers against legacy prefixes.
- **100-cycle migration benchmark:** Repeated fresh-directory migrations timed via `process.hrtime.bigint()`, checking exact field counts and monetary values post-copy.
- **Non-destructive guard check:** Re-running `migrateLegacySaveIfNeeded()` when target `save.json` already exists.

## VII. Results and Quantitative Analysis

Table I and Fig. 1 report the migration timings and isolation counts. Across $100$ full migration cycles, mean latency is $0.387\,\text{ms}$ ($p_{50}=0.343\,\text{ms}$, $p_{95}=0.577\,\text{ms}$, $p_{99}=2.491\,\text{ms}$). Every entity class—$12$ pets, $184$ decorations with coordinates, $30$ plants, and $712{,}183$ currency—transfers with $100\%$ fidelity. The manifest scan confirms $49$ configuration properties, $23$ commands, $1$ explorer view (`wpokemon`), a capacity cap of $100$, and $0$ collisions with legacy namespaces.

**Table I: Measured Migration Latency (100 Cycles) and Namespace Isolation Audit**

| Metric / Audit Check | Measured Value |
| :--- | ---: |
| Migration Mean / $p_{50}$ Latency | 0.387 ms / 0.343 ms |
| Migration $p_{95}$ / $p_{99}$ Latency | 0.577 ms / 2.491 ms |
| Lossless Preservation (12 pets, 184 decor, 30 plants) | 100% |
| Isolated Config Properties / Commands | 49 / 23 |
| Legacy Namespace Collisions | 0 |
| Non-Destructive Skip on Existing State | Verified (`true`) |

![Legacy state migration duration percentiles across 100 full copy cycles ($0.387\,\text{ms}$ mean, $100\%$ lossless).](figures/p12_migration_latency_percentiles.pdf)
*Fig. 1: Legacy state migration duration percentiles across 100 full copy cycles ($0.387\,\text{ms}$ mean, $100\%$ lossless).*

## VIII. Ablation Study

Fig. 2 summarizes the structural isolation surface. Removing the existence pre-check in `migrateLegacySaveIfNeeded()` would overwrite active wPokemon saves whenever a legacy sibling folder remains present on disk; keeping the guard guarantees strict idempotence (`non_destructive_skip_on_existing = true`). Similarly, leaving legacy command names unprefixed in `package.json` reintroduces side-by-side host collisions, whereas prefixing all $23$ commands and $49$ settings drives collisions to $0$.

![Namespace isolation surface (49 config properties, 23 commands, 0 collisions) and lossless migrated entity counts.](figures/p12_namespace_isolation_matrix.pdf)
*Fig. 2: Namespace isolation surface (49 config properties, 23 commands, 0 collisions) and lossless migrated entity counts.*

## IX. Case Study: Side-by-Side Coexistence Walkthrough

A developer running both `Anasfiguigui.pokemon-pets` and wPokemon side by side activates wPokemon for the first time. On activation, `migrateLegacySaveIfNeeded()` locates the sibling `anasfiguigui.pokemon-pets/save.json`, copies the full JSON payload into wPokemon's `globalStorageUri` in under $0.6\,\text{ms}$ at $p_{95}$, and hands the restored payload to `SaveManager` [6]. Subsequent restarts skip migration immediately, and both extensions run simultaneously with zero command or setting interference.

## X. Threats to Validity

**Internal validity:** Benchmark timings reflect local SSD copies of a single real user snapshot ($184$ decorations, $12$ pets); network-mounted home directories could exhibit higher $p_{99}$ I/O latency, though copying occurs at most once per installation.

**External validity:** Case-insensitive sibling directory matching assumes standard VS Code `globalStorage` layout where extensions share a parent directory; custom portable `--user-data-dir` flags isolate separate profiles by design.

## XI. Broader Impact and Ethical Considerations

Non-destructive migration protects developer trust during software upgrades by ensuring users can trial a successor extension without risking irreversible loss or mutation of their original extension's data.

## XII. Limitations and Future Work

Because migration executes only when target `save.json` and `pets.json` are absent, users who test wPokemon before wanting to import legacy data must trigger an explicit import action via the settings panel. Adding differential merge support between two active saves remains future work.

## XIII. Conclusion

Strict manifest prefixing ($49$ settings, $23$ commands, $0$ collisions) combined with non-destructive sibling storage discovery (`migrateLegacySaveIfNeeded`) enables seamless side-by-side coexistence and $100\%$ lossless state onboarding in $0.387\,\text{ms}$ mean latency.

## References

1. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, pp. 19–29, 2014, doi: 10.1145/2635868.2635892.
2. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.
3. J. H. Saltzer and M. D. Schroeder, "The Protection of Information in Computer Systems," *Proceedings of the IEEE*, vol. 63, no. 9, pp. 1278–1308, 1975, doi: 10.1109/PROC.1975.9939.
4. T. S. Pillai, V. Chidambaram, R. Alagappan, S. Al-Kiswany, A. C. Arpaci-Dusseau, and R. H. Arpaci-Dusseau, "All File Systems Are Not Created Equal: On the Complexity of Crafting Crash-Consistent Applications," *Proceedings of the 11th USENIX Symposium on Operating Systems Design and Implementation (OSDI)*, pp. 433–448, 2014, doi: 10.5555/2685048.2685082.
5. M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-Free Replicated Data Types," *Symposium on Self-Stabilizing Systems (SSS)*, pp. 386–400, 2011, doi: 10.1007/978-3-642-24550-3_29.
6. W. S. Rodriguez Villamizar, "wPokemon Paper 10: Corrupt-State Recovery and Deterministic Schema Sanitization in Local IDE Storage," Preprint, wisrovi/pokemon-pets, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_10_corrupt_state_recovery
