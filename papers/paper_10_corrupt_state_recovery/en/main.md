# Corrupt-State Recovery and Deterministic Schema Sanitization in Local IDE Storage: Crash-Safe Persistence in wPokemon

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Affiliation:** AI Leader & Solutions Architect, wisrovi-suit, Badajoz, Extremadura, Spain  
**Email:** wisrovi.rodriguez@gmail.com  
**Acknowledgment Note:** Supported by wisrovi-suit (<https://github.com/wisrovi/w-cli>).

---

## Abstract

Abrupt IDE shutdowns, concurrent editor windows, and schema drift frequently corrupt local JSON state files, causing silent progress loss or crash loops on startup. We present the crash-safe persistence and deterministic schema sanitization engine of wPokemon (`SaveManager`), which combines exclusive temp-file atomic writes (`wx` + `renameSync`), a three-tier backup fallback chain (`.bak` $\rightarrow$ `.session.bak` $\rightarrow$ `.tmp`), forensic archival of damaged files, anti-downgrade version guards, and 14 type-safe schema validators. Across $N=200$ real disk persistence cycles on Node.js v22.20.0, atomic `saveGame()` completes in $0.339\,\text{ms}$ mean ($p_{95}=0.490\,\text{ms}$) and `loadGame()` with full schema validation completes in $0.053\,\text{ms}$ mean ($p_{95}=0.115\,\text{ms}$). In a 7-scenario corruption and concurrency test matrix, `SaveManager` achieves $100\%$ recovery and conflict protection while 500 ms debounced coalescing reduces 100 rapid mutations to 1 disk write ($99.0\%$ I/O reduction).

**Index Terms:** Crash Consistency, Atomic File Persistence, Schema Sanitization, JSON State Recovery, IDE Extensions, Fault Tolerance.

---

## I. Introduction

Long-lived IDE extensions persist user state locally in JSON files. In practice, three failure modes threaten that state: (1) mid-write process termination leaving a truncated JSON file; (2) concurrent editor windows overwriting newer state on disk; and (3) schema drift, legacy typos, or out-of-bounds values breaking startup invariants.

Writing directly via `fs.writeFileSync` truncates the target file before flushing new bytes, guaranteeing data loss if the host crashes mid-write [1]. Similarly, falling back to an empty state whenever `JSON.parse` throws silently wipes months of accumulated developer telemetry [2], [3]. `SaveManager` eliminates silent data loss through four invariants:

1. **Exclusive Atomic Writes:** Writes to a UUID-suffixed temporary file with `flag: 'wx', flush: true` followed by POSIX `fs.renameSync`.
2. **Three-Tier Recovery + Forensic Archival:** On primary corruption, falls back across `.bak`, `.session.bak`, and `.tmp`, archiving the damaged primary as `save.before-repair.<ts>.<uuid>.json`.
3. **External-Modification & Anti-Downgrade Guards:** Compares `diskSnapshot` before writing and throws `SaveVersionError` when encountering newer `SAVE_VERSION` files.
4. **14 Deterministic Validators:** Clamps economy bounds, strips unknown retired IDs, and migrates legacy preset typos before persisting.

---

## II. Related Work

Pillai et al. demonstrated that application-level crash consistency requires explicit write ordering, atomic rename semantics, and careful recovery paths across file systems [1]. Lamport's ordering principles highlight why concurrent writers must detect stale state before mutating shared storage [4]. Within software engineering tools [5], [2], local persistence engines rarely document deterministic sanitization guarantees; `SaveManager` pairs crash-safe file replacement with strict schema repair and builds on our multi-window locking architecture [6].

---

## III. Proposed Architecture and Methodology

Fig. 1 outlines the load, recovery, validation, and atomic write pipeline.

![Crash-safe persistence pipeline: corrupt primaries trigger fallback recovery and forensic archival, followed by 14 deterministic schema validators and atomic renameSync.](figures/fig1_recovery_pipeline.pdf)
*Fig. 1. Crash-safe persistence pipeline: corrupt primaries trigger fallback recovery and forensic archival, followed by 14 deterministic schema validators and atomic `renameSync`.*

### A. Atomic Replacement and Backup Rotation

`atomicWrite(file, json)` creates `${file}.${UUID}.tmp` using `flag: 'wx'` so concurrent writers cannot collide on the same temporary path, flushes buffers, and atomically swaps via `fs.renameSync`. Before overwriting a valid `save.json`, `writeToDisk()` rotates a session-initial copy (`.session.bak`) once per session and updates `.bak` on every valid change, ensuring a corrupt primary never overwrites healthy backups.

### B. Stale-Write Rejection and Schema Repair

Prior to writing, `writeToDisk()` acquires `SaveLock` on `.guard` and verifies that the on-disk file still equals `this.diskSnapshot`. Any external modification sets `writeBlocked = true` and aborts without overwriting. During `loadGame()`, 14 validators clamp `money` to $[0, 999{,}999{,}999]$, bound house levels to $[1, 3]$, repair legacy `OBJECCT_12` typos, and strip unknown achievement or form keys.

---

## IV. Experimental Setup and Implementation

We benchmarked the compiled `SaveManager` module (`extension/out/save-manager.js`) on Node.js v22.20.0 against real temporary directories on disk. First, we executed $200$ consecutive `saveGame()` cycles followed by $200$ `loadGame()` cycles on a rich state containing $6$ pets, houses, gyms, decorations, and inventory items. Second, we constructed a 7-scenario fault-injection matrix covering truncated primaries, cascaded backup fallbacks, future-version anti-downgrade, external modification conflicts, schema sanitization, and 500 ms debounce coalescing across $100$ mutations.

---

## V. Results and Discussion

### A. Disk Persistence Latency and Debounce Ablation

Table I and Fig. 2 show the real disk I/O measurements. Atomic `saveGame()` (including backup rotation, lock acquisition, flush, and `renameSync`) averages $0.339\,\text{ms}$ ($p_{50}=0.318\,\text{ms}$, $p_{95}=0.490\,\text{ms}$). Full `loadGame()` with 14-pass schema validation averages $0.053\,\text{ms}$ ($p_{95}=0.115\,\text{ms}$). In the debounce ablation, coalescing $100$ rapid `updateMoney` mutations through `scheduleSave()` ($500\,\text{ms}$ window) produces exactly $1$ atomic disk write ($99.0\%$ I/O reduction).

**Table I: Real Disk Persistence Latency ($N = 200$ Cycles, Node.js v22.20.0)**

| Operation | Mean (ms) | $p_{50}$ (ms) | $p_{95}$ (ms) | $p_{99}$ (ms) |
| :--- | :---: | :---: | :---: | :---: |
| `atomicSaveGame` | 0.339 | 0.318 | 0.490 | 0.804 |
| `loadAndValidate` | 0.053 | 0.041 | 0.115 | 0.261 |

![Persistence evaluation: (a) sub-millisecond atomic save and load validation; (b) 500 ms debounced coalescing cuts 100 mutations to 1 disk write (99.0%).](figures/fig2_ablation_recovery.pdf)
*Fig. 2. Persistence evaluation: (a) sub-millisecond atomic save and load validation; (b) 500 ms debounced coalescing cuts 100 mutations to 1 disk write ($99.0\%$).

### B. Fault-Injection Matrix

Across all seven fault-injection scenarios (`S1`–`S7`), `SaveManager` passed $100\%$ of assertions: truncated primaries recovered cleanly from `.bak` while archiving $1$ forensic copy (`S1`); cascaded corruption fell back to `.session.bak` (`S2`) and `.tmp` (`S3`); future `SAVE_VERSION` files blocked downgrade (`S4`); external disk edits triggered write rejection (`S5`); and out-of-bounds money, invalid houses, `OBJECCT_12` typos, and forged achievement keys were deterministically sanitized (`S6`).

### C. Threats to Validity

Our benchmarks ran on a Linux local filesystem where `fs.renameSync` provides atomic intra-directory replacement. On network-mounted filesystems (e.g., SMB/NFS) lacking strict POSIX rename atomicity or advisory lock coherence, concurrent multi-host writes could still experience race windows if `.guard` creation is not atomic on the server.

---

## VI. Data and Code Availability

The persistence engine (`extension/src/save-manager.ts`), recovery test suite (`extension/src/test/save-recovery.test.ts`), and benchmark script (`evidencias/bench_paper10.js`) are available at <https://github.com/wisrovi/pokemon-pets> under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## VII. Broader Impact and Ethics

Forensic archival (`save.before-repair.*`) and non-destructive stale-write refusal protect users against irreversible state loss caused by IDE crashes or cloud-sync conflicts.

---

## VIII. Conclusion and Future Work

Combining `wx` temp-file atomic replacement, three-tier backup fallback, external-edit detection, and 14 deterministic schema validators yields sub-millisecond persistence ($0.339\,\text{ms}$ save, $0.053\,\text{ms}$ load) with $100\%$ recovery across tested corruption modes. Future work will integrate CRC32 checksum headers for faster pre-parse integrity checks.

---

## Acknowledgment

The author thanks the open-source contributors of the `wisrovi-suit` ecosystem.

---

## References

1. T. S. Pillai, V. Chidambaram, R. Alagappan, S. Al-Kiswany, A. C. Arpaci-Dusseau, and R. H. Arpaci-Dusseau, "All File Systems Are Not Created Equal: On the Complexity of Crafting Crash-Consistent Applications," in *11th USENIX Symposium on Operating Systems Design and Implementation (OSDI 14)*, 2014, pp. 433–448.
2. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.
3. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011.
4. L. Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978.
5. Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.
6. W. S. Rodriguez Villamizar, "Deterministic leader-follower state locking and hybrid LAN-edge synchronization for multi-instance IDE extensions," wPokemon Technical Series, Paper 2, 2026. [Online]. Available: <https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_2_multiwindow_lan_edge_sync>
