# Zero-Downtime Hot-Swapping and Binary Integrity Validation for Cross-Platform IDE Companion Daemons

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
*AI Leader & Solutions Architect, wisrovi-suit*  
Badajoz, Extremadura, Spain  
`wisrovi.rodriguez@gmail.com`  
*Supported by wisrovi-suit (`https://github.com/wisrovi/w-cli`).*

---

## Abstract

Distributing standalone native companion binaries alongside Visual Studio Code extensions introduces operational failure modes: truncated HTTP downloads, HTML error pages saved as executables, unbounded sprite caches, and forceful process termination during active sessions. We present the cross-platform daemon lifecycle and storage engine implemented in wPokemon v1.9.3 (`arena-bridge.ts`, `sprite-cache.ts`, and `arena-native`). The architecture combines atomic temporary-file downloads, `ELF`/`PE` magic-byte verification (`isValidExecutablePayload`), version-negotiated hot-swapping guarded by `HTTP 409 Conflict` during active duels, and a bounded 80-file LRU sprite cache. Across 25,000 binary payload checks, magic-header validation achieves 100% accuracy (0 false positives, 0 false negatives) at 0.086 $\mu\text{s}$ mean latency ($p_{95}=0.090\,\mu\text{s}$). Under 50 active-duel upgrade attempts, the `409` guard blocks 50/50 unsafe restarts (0% interrupted duels vs. 100% under unguarded kills) while completing 50/50 idle shutdowns cleanly ($p_{50}=345.66\,\mu\text{s}$). Meanwhile, `SpriteCache` LRU eviction reduces retained files across 300 requests by 73.33% (80 vs. 300).

**Keywords:** Daemon Lifecycle, Hot-Swapping, Binary Validation, ELF, PE, LRU Cache, IDE Extensions.

---

## 1. Introduction

Offloading heavy rendering from Electron Webviews to a native Go/Ebitengine daemon (`wpokemon-arena`) keeps IDE frame budgets intact [4], [5], yet shipping native binaries inside a JavaScript extension creates brittle deployment edges. Packaging both Linux and Windows executables inside a single VSIX bloats extension downloads, while fetching binaries at runtime risks saving HTML 404 captives or partial buffers over flaky corporate proxies.

A second hazard emerges during extension upgrades. When a user updates the extension to v1.9.3 while an older v1.9.2 daemon is already running on port `47840`, blindly issuing `SIGKILL` aborts active battles and leaves stale state, whereas skipping the upgrade leaves version skew [1], [6].

We solve both problems through a four-stage lifecycle:

1. **Platform & URL Guarding:** `getNativeArenaPlatformSupport` and `parseLocalhostArenaUrl` restrict auto-start to local x64/ia32 desktop sessions and loopback hosts.
2. **Atomic Binary Integrity:** Downloads stage to PID-scoped temporary files and must pass a 1 MB floor plus `ELF` (`0x7F ELF`) or `PE` (`MZ`) header validation before atomic rename.
3. **Conflict-Guarded Hot-Swap:** `ensureNativeArenaRunning` compares `/health` `version` against `NATIVE_ARENA_EXPECTED_VERSION` and sends `POST /shutdown`, which returns `409 Conflict` whenever an active duel is in progress.
4. **Bounded SpriteCache LRU:** `SpriteCache` deduplicates concurrent fetches and evicts oldest `.png` files above an 80-sprite cap.

---

## 2. Related Work

Distributed state consistency and safe transition protocols underpin reliable background services [1]–[3]. On the graphics side, browser-sandboxed canvases suffer scaling limits under high entity counts [4], [5], motivating native companion processes. In developer tooling, unplanned interruptions and broken toolchains impose steep resumption costs [7], [8]. Unlike ad-hoc spawn scripts, wPokemon treats the companion daemon as a versioned, conflict-aware service with deterministic binary verification.

---

## 3. Proposed Architecture and Methodology

Figure 1 outlines the cross-platform upgrade and cache-management pipeline shared by `arena-bridge.ts` and `arena-native`.

![Cross-platform daemon lifecycle: atomic ELF/PE verification, 409-guarded POST /shutdown hot-swap, and 80-file LRU sprite eviction.](figures/fig1_hotswap_arch.pdf)
*Figure 1: Cross-platform daemon lifecycle: atomic `ELF`/`PE` verification, `409`-guarded `POST /shutdown` hot-swap, and 80-file LRU sprite eviction.*

### 3.1 Atomic Staging and Magic-Header Verification

Before replacing an outdated binary, the extension verifies both payload size ($\ge 1,000,000$ bytes) and platform magic bytes: `0x7F 0x45 0x4C 0x46` on Linux (`ELF`) or `0x4D 0x5A` (`MZ`) on Windows (`PE`). Payloads failing either check are unlinked immediately from temporary staging without touching the active executable.

### 3.2 Version-Negotiated Hot-Swap (`409 Conflict`)

When `checkNativeArenaHealthInfo` detects a running daemon whose semantic version differs from `1.9.3`, the host invokes `requestNativeArenaShutdown`. Inside `arena-native`, a mutex-protected duel counter rejects shutdown requests with `HTTP 409` while a battle is live, deferring the swap until the arena returns to idle.

---

## 4. Experimental Setup and Implementation

All benchmarks ran on Node.js v22.20.0 against `extension/out/arena-bridge.js` and `extension/out/sprite-cache.js`. First, we evaluated `isValidExecutablePayload` across $N=5,000$ batches (25,000 total checks) spanning valid 1 MiB ELF/PE payloads, HTML 404 pages, 4-byte truncated headers, and ZIP archives. Second, we tested `SpriteCache` across 300 sequential sprite fetches comparing an 80-file LRU cap against an unbounded 500-file configuration. Third, we ran 100 upgrade probes (50 during active duels, 50 while idle) against an HTTP server implementing `/health` and `POST /shutdown` (`409` vs. `200`).

---

## 5. Results and Discussion

### 5.1 Binary Validation Accuracy and Latency

Table I summarizes the binary integrity results. Across 25,000 checks, `isValidExecutablePayload` achieved 100% accuracy (10,000 true positives, 15,000 true negatives, 0 false positives/negatives) with a median latency of $0.022\,\mu\text{s}$ ($\text{mean}=0.086\,\mu\text{s}$, $p_{95}=0.090\,\mu\text{s}$, $p_{99}=0.248\,\mu\text{s}$).

**Table I: Lifecycle, Integrity, and Hot-Swap Benchmark Summary**

| Subsystem Metric | Measured Result | Latency ($p_{50}$ / $p_{95}$) |
| :--- | :---: | :---: |
| ELF/PE Header Guard (25k checks) | 100% accuracy | 0.022 / 0.090 $\mu\text{s}$ |
| `409` Guard (Active Duels, $n=50$) | 0/50 interrupted | 345.66 / 1041.49 $\mu\text{s}$ |
| Idle Clean Shutdown ($n=50$) | 50/50 succeeded | -- |
| `SpriteCache` LRU (cap=80) | 80/300 retained | 86.74 ms total |

### 5.2 Ablation Study: Hot-Swap Guard and LRU Eviction

Figure 2 presents both ablation experiments. Without the `409 Conflict` guard, issuing forceful restarts across 50 active-duel upgrade attempts interrupts 50/50 duels (100% disruption). With the `409` guard, 50/50 active upgrades defer safely (0% disruption) while 50/50 idle shutdowns complete cleanly. For storage, `SpriteCache` LRU eviction caps retained files at 80 across 300 sprite requests (73.33% disk file reduction) and completes in 86.74 ms versus 127.50 ms unbounded.

![(a) Active-duel disruption rate (Unguarded SIGKILL vs. 409-guarded /shutdown). (b) Retained sprite files across 300 requests.](figures/fig2_ablation_lifecycle.pdf)
*Figure 2: (a) Active-duel disruption rate (Unguarded SIGKILL vs. 409-guarded `/shutdown`). (b) Retained sprite files across 300 requests.*

### 5.3 Threats to Validity

Magic-byte and size checks detect truncated downloads and HTML error responses rather than adversarial cryptographic tampering; future releases can layer SHA-256 manifest signatures over the same atomic staging step.

---

## 6. Data and Code Availability Statement

All source code, unit tests, and `bench_paper6.js` are available at `https://github.com/wisrovi/pokemon-pets` under Dual Licensing (PolyForm Noncommercial / AGPLv3). Reproducing Table I requires executing `node` on `papers/paper_6_daemon_hotswap_lifecycle/evidencias/bench_paper6.js`.

---

## 7. Broader Impact and Ethics Statement

Restricting daemon communication to loopback addresses (`127.0.0.1`/`localhost`) prevents remote network exposure, while bounded LRU caching prevents unbounded disk growth on developer laptops.

---

## 8. Conclusion and Future Work

Combining atomic `ELF`/`PE` header validation, `409`-guarded `/shutdown` hot-swapping, and 80-file LRU sprite eviction eliminates active-duel upgrade disruption and cuts cache footprint by 73.33%. Future work will integrate signed SHA-256 checksums into `/health` and download manifests.

---

## Acknowledgment

The author thanks the `wisrovi-suit` project for cross-platform build and test infrastructure.

---

## References

1. L. Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978, doi: 10.1145/359545.359563.
2. M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-Free Replicated Data Types," in *Stabilization, Safety, and Security of Distributed Systems (SSS)*, Springer, 2011, pp. 386–400, doi: 10.1007/978-3-642-24550-3_29.
3. P. S. Almeida, A. Shoker, and C. Baquero, "Delta State Replicated Data Types," *Journal of Parallel and Distributed Computing*, vol. 111, pp. 162–173, 2018, doi: 10.1016/j.jpdc.2017.08.003.
4. T. Horak, U. Kister, and R. Dachselt, "Comparing Rendering Performance of Common Web Technologies for Large Graphs," *IEEE Transactions on Visualization and Computer Graphics*, 2018, doi: 10.1109/TVCG.2018.2865235.
5. M. M. Mobeen and L. Feng, "High-Performance Volume Rendering on the Ubiquitous WebGL Platform," in *IEEE 14th International Conference on High Performance Computing and Communication (HPCC)*, 2012, pp. 381–388, doi: 10.1109/HPCC.2012.58.
6. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.
7. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.
8. G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.
