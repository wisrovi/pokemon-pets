# Lazy Content-Addressed Asset Caching and Webview CSP Isolation in Extended-Catalog IDE Extensions

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, Spain  
wisrovi.rodriguez@gmail.com  

*Supported by wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).*

---

## Abstract

Bundling hundreds of animated sprite assets directly into an IDE extension installer inflates VSIX distribution size, increases activation overhead, and slows marketplace updates. Conversely, fetching remote sprites directly from an unisolated webview exposes users to cross-origin injection and redundant network storms. We present the lazy content-addressed sprite caching and Content Security Policy (CSP) isolation architecture of wPokemon (`SpriteCache` and `WebViewProvider`), which keeps the packaged VSIX archive at $3{,}508{,}532\,\text{bytes}$ ($3.35\,\text{MiB}$) while indexing $480$ extended catalog species on demand. On Node.js v22.20.0, in-flight promise deduplication collapses $20$ concurrent requests for the same uncached sprite into $1$ upstream fetch, bounded LRU eviction strictly retains $80$ sprites across $100$ insertions, and warm cache hits complete in $7.99\,\mu\text{s}$ mean ($p_{95}=12.11\,\mu\text{s}$) compared to $353.85\,\mu\text{s}$ mean ($p_{95}=599.35\,\mu\text{s}$) for cold disk writes ($44.3\times$ speedup). Filename sanitization confines traversal payloads such as `../../etc/passwd` to `etcpasswd.png` inside `globalStorageUri/sprites`.

**Keywords:** Content Security Policy, LRU Caching, In-Flight Deduplication, Webview Isolation, IDE Extensions, Asset Streaming.

---

## I. Introduction

Visual IDE extensions face an engineering trade-off between catalog richness and distribution footprint [1], [2]. Shipping every sprite frame for $480$ extended species inside the extension bundle creates multi-megabyte VSIX archives that slow installation and waste local workspace disk space for species a developer never unlocks.

Moving sprite fetching into the extension webview solves bundle bloat, but introduces two serious risks: unmediated remote fetches weaken webview isolation [3], and uncoordinated multi-entity rendering triggers duplicate fetches plus unbounded disk growth [4]. wPokemon resolves both constraints by delegating all remote asset retrieval to the Node.js extension host via `SpriteCache`, enforcing strict local resource roots in `WebViewProvider`, and projecting cached files into the webview only through host-minted `asWebviewUri` handles.

## II. Motivation and Problem Statement

When an IDE sidebar renders a developer's garden, multiple animated entities may request the same sprite simultaneously during scene initialization or import. Without request coalescing, $k$ entities trigger $k$ redundant writes to disk. Without bounded replacement, long-lived extensions accumulate orphaned PNG files indefinitely in user storage. Finally, accepting species keys or sprite identifiers without strict path normalization violates the principle of least privilege and risks writing outside the cache directory [5].

## III. Related Work

Browser-enforced Content Security Policy (CSP) was formalized by Stamm et al. [3] to restrict script, style, and resource origins against injection attacks. Classic protection principles by Saltzer and Schroeder [5] motivate complete mediation and path confinement when untrusted identifiers cross trust boundaries. Web cache replacement policies surveyed by Podlipnig and Böszörményi [4] establish Least Recently Used (LRU) eviction as a low-overhead baseline when object sizes are uniform and recency tracks active working sets.

Within the wPokemon research series, Paper 1 [6] establishes the passive coding-reward loop that unlocks new species over time, and Paper 3 [7] models the Canvas 2D runtime that consumes cached sprite URIs. This paper isolates the host-side caching, deduplication, and CSP boundary that keep the packaged extension compact while serving those runtime sprites safely.

## IV. Architecture and Design

The asset pipeline splits responsibilities across two trust domains:

1. **Extension Host (`SpriteCache`):** Owns HTTPS/file retrieval, filename sanitization, in-flight promise coalescing (`Map<string, Promise<string | null>>`), and disk LRU eviction inside `globalStorageUri/sprites`.
2. **Webview Sandbox (`WebViewProvider`):** Configures `localResourceRoots` strictly to `media/` and `globalStorageUri/sprites`, enforces CSP headers with per-render nonces, and resolves sprite paths via `webview.asWebviewUri(...)`.

The webview never constructs arbitrary filesystem paths and never writes to `globalStorageUri`. Instead, missing species sprites trigger an asynchronous host lookup that returns a safe webview URI once persisted locally.

## V. Implementation Details

### A. Path Sanitization and Bounded LRU

In `extension/src/sprite-cache.ts`, `SpriteCache` strips all non-alphanumeric characters outside `[a-zA-Z0-9_-]` before appending `.png`, ensuring traversal strings collapse to flat filenames (for example, `../../etc/passwd` maps deterministically to `etcpasswd.png`).

When a cache miss completes and writes bytes atomically to disk, `evictOldestIfNeeded()` inspects all `.png` entries in the cache folder, sorts them by modification time (`mtimeMs`), and unlinks oldest entries whenever count exceeds `maxCachedSprites` ($80$). On cache hits, `utimesSync` refreshes access timestamps so active garden species stay hot.

### B. In-Flight Request Coalescing

If a sprite is requested concurrently by $N$ callers before the first disk write settles, `ensureSpriteCached()` checks an in-memory `inFlight` map keyed by sanitized sprite name. Subsequent callers await the same Promise, guaranteeing at most one upstream fetch per uncached species, followed by a `finally` cleanup regardless of fetch outcome.

## VI. Experimental Setup

All measurements were executed directly in Node.js v22.20.0 against the real compiled `SpriteCache` implementation and packaged artifacts on Linux:

- **In-flight deduplication:** $20$ concurrent `Promise.all` calls for an uncached species key against an instrumented fetch counter.
- **LRU ablation:** Sequential insertion of $100$ distinct sprites under `maxCachedSprites = 80`.
- **Latency distribution:** $100$ cold miss disk writes versus $100$ warm hit lookups measured with `process.hrtime.bigint()`.
- **Security & packaging audit:** Path traversal sanitization check on `../../etc/passwd`, VSIX file size inspection (`wpokemon-1.9.8.vsix`), and catalog entry count from `extended-pokedex.json`.

## VII. Results and Quantitative Analysis

Table I and Fig. 1 summarize the measured latency and deduplication results. Warm cache hits average $7.99\,\mu\text{s}$ ($p_{50}=5.84\,\mu\text{s}$, $p_{95}=12.11\,\mu\text{s}$, $p_{99}=134.73\,\mu\text{s}$), delivering a $44.3\times$ mean speedup over cold miss writes ($353.85\,\mu\text{s}$ mean, $p_{50}=297.97\,\mu\text{s}$, $p_{95}=599.35\,\mu\text{s}$, $p_{99}=3{,}961.95\,\mu\text{s}$). Across $20$ simultaneous requests, upstream fetches dropped by $95.0\%$ ($20 \rightarrow 1$), with all callers resolving to the identical local path. The shipped `wpokemon-1.9.8.vsix` package occupies $3{,}508{,}532\,\text{bytes}$ ($3.35\,\text{MiB}$) while supporting $480$ extended catalog species.

**Table I: Measured `SpriteCache` Performance and Packaging Metrics (Node.js v22.20.0)**

| Operation / Metric | Mean | $p_{50}$ | $p_{95}$ | $p_{99}$ |
| --- | ---: | ---: | ---: | ---: |
| Cold Miss Write ($\mu\text{s}$) | 353.85 | 297.97 | 599.35 | 3961.95 |
| Warm Cache Hit ($\mu\text{s}$) | 7.99 | 5.84 | 12.11 | 134.73 |

![Cold miss write latency versus warm cache hit latency ($44.3\times$ speedup) and concurrent fetch deduplication.](figures/p11_cache_latency_comparison.pdf)  
*Fig. 1. Cold miss write latency versus warm cache hit latency ($44.3\times$ speedup) and concurrent fetch deduplication.*

## VIII. Ablation Study

We evaluated cache bounding and concurrency coalescing independently (Fig. 2):

1. **Without LRU cap:** Inserting $100$ extended sprites retains all $100$ files indefinitely; with `maxCachedSprites = 80`, exactly $20$ oldest entries are evicted and $80$ remain on disk.
2. **Without in-flight deduplication:** $20$ concurrent lookups issue $20$ upstream transfers; enabling the `inFlight` map enforces $1$ transfer.
3. **Without character whitelisting:** Relative paths could escape the cache subdirectory; stripping non-whitelisted characters confines `../../etc/passwd` to `etcpasswd.png`.

![LRU eviction across 100 inserted sprites (cap = 80) and concurrent request coalescing (20 requests $\rightarrow$ 1 fetch).](figures/p11_lru_eviction_profile.pdf)  
*Fig. 2. LRU eviction across 100 inserted sprites (cap = 80) and concurrent request coalescing (20 requests $\rightarrow$ 1 fetch).*

## IX. Case Study: End-to-End Extended Species Hydration

When a developer unlocks an extended-catalog species through passive coding rewards [6], the webview requests the sprite by key. `WebViewProvider` forwards the request to `SpriteCache.ensureSpriteCached()`, which checks disk presence, deduplicates concurrent calls, stores the PNG inside `globalStorageUri/sprites`, updates LRU timestamps, and returns a CSP-compatible `asWebviewUri` string so the Canvas engine [7] renders the sprite without relaxing webview CSP rules.

## X. Threats to Validity

**Internal validity:** Benchmark measurements run against an in-process mock fetcher to isolate filesystem, LRU sorting, and promise-map overhead without internet jitter. Real WAN latency will dominate initial cold misses, making warm hit caching and deduplication even more valuable in practice.  
**External validity:** Disk `mtimeMs` granularity depends on host filesystem resolution; rapid burst inserts within the same millisecond can break strict LRU tie-ordering, though total file count remains bounded at $80$.

## XI. Broader Impact and Ethical Considerations

Separating asset caching into the host extension process prevents webview script compromises from pivoting into arbitrary local filesystem reads or unapproved network exfiltration. Keeping VSIX bundles compact ($3.35\,\text{MiB}$) also reduces bandwidth waste across CI/CD runners and remote container environments such as `code-server`.

## XII. Limitations and Future Work

Current eviction triggers scan directory entries synchronously via `readdirSync` and sort by `mtimeMs`, which is fast at $N=80$ but would benefit from an in-memory doubly linked list if `maxCachedSprites` grows by orders of magnitude. Adding SHA-256 content digests would further enable cross-version cache validation when upstream sprite sheets update.

## XIII. Conclusion

wPokemon demonstrates that IDE extensions can index $480$ extended catalog assets on a $3.35\,\text{MiB}$ VSIX budget without weakening webview CSP isolation. Host-side `SpriteCache` combines strict path sanitization, in-flight deduplication ($20 \rightarrow 1$), bounded LRU eviction ($80$ files), and $7.99\,\mu\text{s}$ warm hits ($44.3\times$ faster than cold writes) to deliver responsive, isolated visual rendering.

## References

1. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, pp. 19–29, 2014. DOI: `10.1145/2635868.2635892`.
2. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011. DOI: `10.1007/s11219-010-9104-9`.
3. S. Stamm, B. Sterne, and G. Markham, "Reining in the Web with Content Security Policy," *Proceedings of the 19th International Conference on World Wide Web (WWW)*, pp. 921–930, ACM, 2010. DOI: `10.1145/1772690.1772784`.
4. S. Podlipnig and L. Böszörményi, "A Survey of Web Cache Replacement Strategies," *ACM Computing Surveys*, vol. 35, no. 4, pp. 374–398, ACM, 2003. DOI: `10.1145/954339.954341`.
5. J. H. Saltzer and M. D. Schroeder, "The Protection of Information in Computer Systems," *Proceedings of the IEEE*, vol. 63, no. 9, pp. 1278–1308, 1975. DOI: `10.1109/PROC.1975.9939`.
6. W. S. Rodriguez Villamizar, "wPokemon Paper 1: Passive Coding-Activity Telemetry and Gamified Developer Productivity in IDE Extensions," Preprint, wisrovi/pokemon-pets, 2026. URL: [https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_1_passive_productivity](https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_1_passive_productivity).
7. W. S. Rodriguez Villamizar, "wPokemon Paper 3: Deterministic Multi-Entity Sprite Simulation and A* Garden Engine for IDE Sidebars," Preprint, wisrovi/pokemon-pets, 2026. URL: [https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_3_canvas_engine_ai](https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_3_canvas_engine_ai).
