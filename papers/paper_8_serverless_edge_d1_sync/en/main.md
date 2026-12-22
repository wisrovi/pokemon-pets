# Serverless Edge Sync and Conditional ETag 304 Caching on Cloudflare D1: Quota-Safe State Replication for IDE Teams

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, Spain  
wisrovi.rodriguez@gmail.com  

*Supported by wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Abstract

Free-tier serverless databases enforce strict daily row-read and write quotas that naive polling loops exhaust within hours. We present the edge synchronization architecture of wPokemon (`worker/src/index.ts` and `CloudSyncService`), combining passwordless SHA-256 bearer verification, an in-isolate `teamVersions` ETag cache serving HTTP `304 Not Modified` responses with zero database queries, delta-patched cloud save uploads, and per-trainer daily rate limits on Cloudflare D1. In a 100-poll benchmark with 4 mid-run state mutations on Node.js v22.20.0, conditional `If-None-Match` caching serves 99 responses as HTTP `304`, reducing D1 read queries from 716 to 124 (82.68% reduction) and HTTP payload volume from 65,440 bytes to 653 bytes (99.00% reduction). Delta cloud save patches shrink upload payloads from 2,255 bytes to 80 bytes (96.45% reduction), while server-side rate limiting enforces `MAX_EVENTS_PER_DAY = 120` by rejecting excess bursts with HTTP `429`.

**Index Terms—** Serverless Edge Computing, Cloudflare D1, HTTP ETag Caching, Delta Synchronization, Rate Limiting, IDE Extensions.

---

## I. Introduction

Distributed developer tools that synchronize team leaderboards, shared milestones, and cloud backups across editor instances face an asymmetric cost problem. Read polls occur far more frequently than actual state mutations. When an IDE extension polls a serverless SQL backend every 15 seconds across dozens of developers, unconditional `SELECT` queries rapidly exhaust free-tier read quotas even when no teammate has committed code.

Heavyweight distributed consensus or persistent WebSocket brokers introduce operational complexity that solo developers and small engineering teams rarely want to host [1], [2]. Instead, standard HTTP conditional caching [3] paired with delta-state payloads [4] can eliminate redundant database reads while keeping the backend stateless and cheap.

To make team synchronization sustainable on zero-cost serverless infrastructure, wPokemon implements four mechanisms:

1. **In-Isolate ETag Fast-Path:** The Cloudflare Worker maintains a per-team version tag in `teamVersions`. Matching `If-None-Match` headers return HTTP `304` immediately without touching D1.
2. **Passwordless SHA-256 Identity:** Trainers authenticate via `SHA-256(trainerId:token)` computed with Web Crypto (`crypto.subtle.digest`) and derived automatically from OS username and hostname.
3. **Delta Cloud Save Merging:** `POST /api/save/sync` accepts partial `{ patch }` objects bounded at 256 KB (`262,144` bytes) and merges them server-side into `cloud_save_json`.
4. **Quota-Safe Rate Limiting:** `rate_limits` tracks daily event batches per trainer (`MAX_EVENTS_PER_DAY = 120`) and enforces raid cooldowns (`900` s).

---

## II. Related Work

Fielding et al. standardized strong and weak entity tags (`ETag`) and `If-None-Match` semantics in RFC 9110 to avoid transferring unchanged representations [3]. Almeida et al. formalized delta-state replication, showing that shipping only mutated state fragments cuts network overhead compared to full-state transfers [4]. Conflict-free replicated data types [2] address multi-master divergence, whereas our workload centers on team-scoped aggregation with authoritative SQLite persistence on D1, complementing prior hybrid LAN-edge synchronization in wPokemon [5]. In software engineering gamification [6], [7], lightweight telemetry backends must avoid adding latency or hosting overhead to the developer's workflow.

---

## III. Proposed Architecture and Methodology

Fig. 1 illustrates the request flow between `CloudSyncService` in the IDE extension host and `handleWorkerRequest` at the Cloudflare edge.

![Edge synchronization pipeline: matching If-None-Match headers short-circuit at the Worker isolate (304 Not Modified) with zero D1 reads.](figures/fig1_edge_sync_arch.pdf)  
*Fig. 1. Edge synchronization pipeline: matching `If-None-Match` headers short-circuit at the Worker isolate (`304 Not Modified`) with zero D1 reads.*

### A. Conditional ETag Invalidation

On `GET /api/team/sync`, the Worker looks up `getTeamVersion(teamCode)` in the isolate's `teamVersions` map. If the client's `If-None-Match` header matches, the handler immediately returns `304 Not Modified` with an empty body. Only a cache miss triggers the six D1 queries covering `team_bosses`, `team_missions`, pending and resolved `raids`, the top-10 `trainers` leaderboard, and daily `tournaments`. Any mutating endpoint (`/api/auth/register`, `/api/teams/create`, `/api/teams/join`, or event batches) invokes `bumpTeamVersion`, invalidating stale tags.

### B. Client Gating, Delta Saves, and Quotas

On the client, `CloudSyncService.pollTeamSync` enforces two pre-flight guards before issuing any network call: the window must be focused or the webview visible, and elapsed time since `lastPollAt` must exceed `POLL_MIN_INTERVAL_MS` (15 s). For cloud persistence, `POST /api/save/sync` rejects payloads above 262,144 bytes with HTTP `413` and merges partial `patch` dictionaries into the stored JSON blob. Finally, `POST /api/events/batch` queries `rate_limits` for `(trainer_id, day_key)` and returns HTTP `429` once `event_count >= 120`.

---

## IV. Experimental Setup and Implementation

We benchmarked the exact Worker handler (`worker/src/index.ts`, bundled via `esbuild` for Node.js v22.20.0) coupled with the compiled `CloudSyncService` (`extension/out/cloud-sync.js`). An instrumented in-memory `D1DatabaseLike` adapter recorded every `first()`, `all()`, and `run()` call. We evaluated three workloads: (1) a 100-poll synchronization ablation with 4 activity mutations comparing conditional ETag polling against unconditional `200 OK` polling; (2) full-snapshot vs. delta-patch cloud save uploads plus a 270,000-byte overflow test; and (3) a 125-request burst against `MAX_EVENTS_PER_DAY = 120`.

---

## V. Results and Discussion

### A. Ablation Study: Conditional ETag 304 vs. Unconditional Polling

Table I and Fig. 2 summarize the 100-poll ablation. Unconditional polling executes 716 D1 read queries and transfers 65,440 bytes of JSON. Enabling `If-None-Match` in `CloudSyncService` serves 99 out of 100 polls as HTTP `304`, cutting D1 reads to 124 (82.68% reduction) and HTTP payload bytes to 653 (99.00% reduction). Mean in-process handler latency remains sub-millisecond in both modes (218.05 µs vs. 194.58 µs).

*TABLE I: 100-Poll Sync Ablation with 4 Mutations (Node.js v22.20.0)*

| Polling Mode | 304 Hits | 200 OK | D1 Reads | Payload (B) | Mean (µs) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Unconditional (`200`) | 0 | 100 | 716 | 65,440 | 194.58 |
| Conditional (ETag) | 99 | 1 | 124 | 653 | 218.05 |
| **Reduction** | -- | -- | **82.68%** | **99.00%** | -- |

![Ablation results: (a) ETag 304 cuts D1 read queries by 82.68%; (b) delta patching shrinks cloud save payloads by 96.45%.](figures/fig2_ablation_d1_etag.pdf)  
*Fig. 2. Ablation results: (a) ETag `304` cuts D1 read queries by 82.68%; (b) delta patching shrinks cloud save payloads by 96.45%.*

### B. Delta Cloud Save and Daily Quota Guardrails

Uploading a full 6-pet, 24-decoration save requires 2,255 bytes, whereas a delta `patch` updating money and inventory takes 80 bytes—a 96.45% payload reduction returning HTTP `200`. Submitting a 270,000-byte blob triggers HTTP `413` before any D1 write occurs. Under the 125-request burst test, exactly 120 requests succeed (`200 OK`) and the remaining 5 are rejected (`429`).

### C. Threats to Validity

In multi-region edge deployments, Cloudflare Worker isolates do not share a single global `Map` instance; thus `teamVersions` acts as a per-isolate soft cache. On cold starts or cross-POP routing, a client falls back cleanly to a single `200 OK` D1 read and re-establishes its ETag. Our instrumented D1 adapter measures exact SQL statement counts and handler CPU time rather than WAN round-trip latency.

---

## VI. Data and Code Availability

The Worker source (`worker/src/index.ts`), SQLite D1 schema (`worker/schema.sql`), client sync module (`extension/src/cloud-sync.ts`), and benchmark script (`evidencias/bench_paper8.js`) are publicly available at https://github.com/wisrovi/pokemon-pets under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## VII. Broader Impact and Ethics

Passwordless OS-derived authentication removes credential-storage friction but risks collision if two teammates share identical short usernames and hostnames; users can override `trainerId` in settings. Strict daily caps and 256 KB payload limits prevent both accidental IDE loops and malicious quota exhaustion on shared serverless tiers.

---

## VIII. Conclusion and Future Work

Pairing an in-isolate HTTP `304` fast-path with delta cloud saves and daily D1 rate limits makes multi-developer IDE synchronization viable on free-tier edge infrastructure, cutting D1 reads by 82.68% and polling bandwidth by 99.00%. Future work will evaluate Durable Objects for cross-POP ETag invalidation consistency.

---

## Acknowledgment

The author thanks the open-source contributors of the `wisrovi-suit` ecosystem.

---

## References

[1] L. Lamport, "Time, clocks, and the ordering of events in a distributed system," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978.

[2] M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-free replicated data types," in *Stabilization, Safety, and Security of Distributed Systems (SSS)*. Springer, 2011, pp. 386–400.

[3] R. T. Fielding, M. Nottingham, and J. Reschke, "HTTP semantics," IETF, RFC 9110, 2022.

[4] P. S. Almeida, A. Shoker, and C. Baquero, "Delta state replicated data types," *Journal of Parallel and Distributed Computing*, vol. 111, pp. 162–173, 2018.

[5] W. S. Rodriguez Villamizar, "Deterministic leader-follower state locking and hybrid LAN-edge synchronization for multi-instance IDE extensions," wPokemon Technical Series, Paper 2, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_2_multiwindow_lan_edge_sync

[6] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in software engineering -- a systematic mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.

[7] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software developers' perceptions of productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.
