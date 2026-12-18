# Deterministic Leader-Follower State Locking and Hybrid LAN-Edge Synchronization for Multi-Instance IDE Extensions

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
*AI Leader & Solutions Architect, wisrovi-suit*  
Badajoz, Extremadura, Spain  
`wisrovi.rodriguez@gmail.com`

*Supported by wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Abstract

Developers routinely open multiple Visual Studio Code windows or remote `code-server` containers against shared user storage. Without inter-process coordination, concurrent extension hosts overwrite local JSON saves, duplicate timer rewards, and exhaust serverless database quotas. We present a hybrid synchronization architecture for wPokemon combining atomic POSIX directory locking (`SaveLock`), deterministic Leader-Follower session arbitration (`WindowSession`), zero-config LAN peer-to-peer raid discovery (`LanP2PService`), and delta-encoded edge persistence on Cloudflare Workers and D1. Under an 8-process concurrent write benchmark ($280$ operations), unprotected read-modify-write loses $81.43\%$ of updates ($228/280$) and triggers $88$ JSON read errors, whereas `SaveLock` achieves $0\%$ lost updates and $0$ read errors with $0.992\,\text{ms}$ mean lock wait. Furthermore, delta payloads reduce edge sync bandwidth by $93.65\%$ to $99.45\%$ ($110\,\text{B}$ vs. $20{,}030\,\text{B}$ for 150 pets), while local LAN heartbeats complete in $0.782\,\text{ms}$ at the median.

**Keywords:** Distributed State Synchronization, POSIX Directory Locking, Delta State, Peer-to-Peer LAN, Edge Computing, IDE Extensions.

---

## I. Introduction

Modern software engineers rarely work inside a single editor window. Multi-repository workflows spawn three to six concurrent VS Code or `code-server` Extension Host processes sharing a single global storage directory. During early development of wPokemon, concurrent saves produced silent state rollbacks, duplicate timer rewards, and truncated JSON files.

Standard Node.js file writes (`fs.writeFileSync`) provide neither mutual exclusion nor cross-process ordering. At the team layer, polling full save states against a serverless SQLite backend (Cloudflare D1) rapidly hits free-tier row-write limits.

We resolve both bottlenecks with a two-tier architecture:

1. **Local Multi-Process Integrity:** An atomic POSIX directory lock (`SaveLock`) paired with PID liveness verification (`process.kill(pid, 0)`) and a `WindowSession` Leader-Follower protocol.
2. **Hybrid LAN-Edge Sync:** Zero-config LAN P2P hub discovery (`LanP2PService`) for sub-millisecond team raids, coupled with compact delta payloads for quota-protected Cloudflare D1 persistence.

---

## II. Related Work

Ordering concurrent state mutations across independent processes is a classical distributed systems problem [1]. While Conflict-Free Replicated Data Types (CRDTs) allow optimistic concurrent updates without locks [2], local filesystem JSON blobs require serialized writes to prevent partial-file corruption. Almeida et al. introduced Delta State Replicated Data Types ($\delta$-CRDTs) to transmit only incremental state mutations rather than full snapshots [3], directly inspiring our delta cloud-save protocol.

In IDE tooling, Meyer et al. noted frequent context and window switching among developers [4], while Parnin and Rugaber showed that tooling failures disrupt resumption [5]. Unlike prior IDE gamification plugins [6], [7] or ambient displays [8] that assume single-window execution, wPokemon enforces strict multi-process invariants.

---

## III. Proposed Architecture and Methodology

Figure 1 shows how local POSIX locking, LAN P2P discovery, and edge delta synchronization interact across concurrent instances.

![Multi-instance synchronization architecture: SaveLock serializes local writes across PIDs while WindowSession routes LAN P2P and Delta Edge updates.](figures/fig1_sync_arch.pdf)  
*Fig. 1. Multi-instance synchronization architecture: `SaveLock` serializes local writes across PIDs while `WindowSession` routes LAN P2P and Delta Edge updates.*

### A. Atomic POSIX Directory Locking (`SaveLock`)

Because Node.js lacks portable advisory `flock` bindings across platforms, `SaveLock` exploits the atomicity of `mkdirSync(dir)` on POSIX filesystems. Once `mkdirSync` succeeds, the process creates an exclusive marker file (`wx` flag) encoding its PID and UUID:

$$\text{marker} = \texttt{owner-}\langle\text{pid}\rangle\texttt{-}\langle\text{uuid}\rangle \tag{1}$$

Before returning ownership, `tryAcquire()` verifies that no foreign marker exists inside the directory. If an existing lock directory is encountered, `reclaimAbandoned()` checks owner liveness via `process.kill(pid, 0)`. Only a definitive `ESRCH` error authorizes lock reclamation; permission errors (`EPERM`) conservatively preserve the lock.

### B. Delta Cloud Save and LAN P2P Hub

Instead of uploading the full farm array on every coding milestone, `CloudSyncService` emits compact JSON deltas containing only changed counters and metadata. For co-located teams on isolated networks, `LanP2PService` elects or attaches to a local HTTP hub on port `47835` alongside UDP multicast discovery, delivering raid challenges without hitting external cloud workers.

---

## IV. Experimental Setup and Implementation

All measurements ran on an 8-core Intel Core i7-9700F Linux host with Node.js v22.20.0. To reproduce real multi-window VS Code contention, we forked $C \in \{2, 4, 8\}$ independent OS child processes (distinct PIDs), each performing $35$ read-modify-write coin increments on a shared `save.json`. We compared `SaveLock` + atomic `renameSync` against unprotected read-modify-write. Delta payload reduction was measured across synthetic farms of $10$, $50$, and $150$ pets. LAN P2P heartbeat latency was measured over $30$ round-trip HTTP requests to a live `LanP2PService` hub.

---

## V. Results and Discussion

### A. Ablation Study: Concurrent Write Integrity

Table I and Figure 2a quantify the impact of removing `SaveLock`. At $C=2$ processes, unprotected writes lose $50.00\%$ of updates ($35/70$) and suffer $22$ truncated JSON read errors. At $C=8$ processes ($280$ expected updates), unprotected writes lose $81.43\%$ ($228/280$) with $88$ read errors. Enabling `SaveLock` eliminates both failure modes completely ($0\%$ lost updates, $0$ read errors) at a mean lock wait of $0.271\,\text{ms}$ ($C=2$) to $0.992\,\text{ms}$ ($C=8$).

**TABLE I: Multi-Process Write Contention Ablation**

| Procs ($C$) | `SaveLock` | Expected | Lost (%) | Read Errs | Wait (ms) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 2 | On  | 70  | 0 (0.00%)    | 0  | 0.271 |
| 2 | Off | 70  | 35 (50.00%)  | 22 | --    |
| 4 | On  | 140 | 0 (0.00%)    | 0  | 0.423 |
| 4 | Off | 140 | 107 (76.43%) | 32 | --    |
| 8 | On  | 280 | 0 (0.00%)    | 0  | 0.992 |
| 8 | Off | 280 | 228 (81.43%) | 88 | --    |

![(a) Lost update rate across 2--8 concurrent processes with and without SaveLock. (b) Payload size reduction from Full State to Delta Sync.](figures/fig2_ablation_sync.pdf)  
*Fig. 2. (a) Lost update rate across 2–8 concurrent processes with and without `SaveLock`. (b) Payload size reduction from Full State to Delta Sync.*

### B. Delta Bandwidth Reduction and LAN Latency

As shown in Figure 2b, transmitting a $110\,\text{B}$ delta instead of full state snapshots cuts payload size from $1{,}732\,\text{B}$ to $110\,\text{B}$ ($93.65\%$ reduction) at $10$ pets, $8{,}030\,\text{B}$ to $110\,\text{B}$ ($98.63\%$) at $50$ pets, and $20{,}030\,\text{B}$ to $110\,\text{B}$ ($99.45\%$) at $150$ pets. Locally, `LanP2PService` heartbeats achieve $p_{50}=0.782\,\text{ms}$ and $p_{95}=2.822\,\text{ms}$ ($mean=1.878\,\text{ms}$, $\max=28.861\,\text{ms}$).

---

## VI. Data and Code Availability Statement

All source code, Docker Vitest suites, and the multi-process benchmark (`evidencias/bench_paper2.js`) are available at https://github.com/wisrovi/pokemon-pets under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## VII. Broader Impact and Ethics Statement

Delta-encoded synchronization reduces redundant cloud database writes by over $93\%$, extending free-tier edge compute longevity for small teams and lowering network energy consumption. Local LAN P2P discovery allows air-gapped teams to collaborate without transmitting telemetry outside their private subnet.

---

## VIII. Conclusion and Future Work

Combining POSIX atomic directory locking with delta-encoded edge sync and LAN P2P hubs eliminates multi-window data corruption while cutting cloud payload sizes by up to $99.45\%$. Future work will formalize CRDT conflict resolution for offline-first team raid inventories.

---

## Acknowledgment

The author thanks the `wisrovi-suit` project for infrastructure support.

---

## References

[1] L. Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978, doi: 10.1145/359545.359563.

[2] M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-Free Replicated Data Types," in *Stabilization, Safety, and Security of Distributed Systems (SSS)*, Springer, 2011, pp. 386–400, doi: 10.1007/978-3-642-24550-3_29.

[3] P. S. Almeida, A. Shoker, and C. Baquero, "Delta State Replicated Data Types," *Journal of Parallel and Distributed Computing*, vol. 111, pp. 162–173, 2018, doi: 10.1016/j.jpdc.2017.08.003.

[4] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.

[5] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.

[6] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.

[7] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15, doi: 10.1145/2181037.2181040.

[8] J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176, doi: 10.1145/642611.642642.
