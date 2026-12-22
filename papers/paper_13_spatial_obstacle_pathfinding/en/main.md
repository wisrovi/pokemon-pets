# Frame-Cached Multi-Layer Obstacle Indexing and Bounded A* Pathfinding for Multi-Entity IDE Canvases

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Affiliation:** AI Leader & Solutions Architect, wisrovi-suit, Badajoz, Extremadura, Spain  
**Email:** wisrovi.rodriguez@gmail.com  
**Acknowledgment:** Supported by wisrovi-suit (`https://github.com/wisrovi/w-cli`).

---

## Abstract

Real-time IDE sidebar canvases host dozens of autonomous animated entities sharing dense decoration layouts inside a browser webview. Recomputing obstacle bounding boxes per entity on every animation tick creates redundant $O(N \cdot D)$ geometry work that competes with the developer's editor thread. We present the frame-cached multi-layer obstacle indexing and bounded A* pathfinding subsystem of wPokemon (`Navigation` in `navigation.js` and `runtime.js`), which separates obstacle extraction into three locomotion layers—Land ($144$ rectangles), Water ($61$), and Flying ($19$) across $180$ scene decorations—with bridge walkability exemptions. Across $100$ measured frames with $12$ active entities on Node.js v22.20.0, per-frame obstacle caching cuts `getObstacleRects` invocations by $75\%$ ($1{,}200 \rightarrow 300$ calls) and reduces frame obstacle-extraction cost from $577.21\,\mu\text{s}$ mean ($p_{95}=1{,}224.25\,\mu\text{s}$) to $118.33\,\mu\text{s}$ mean ($p_{95}=204.54\,\mu\text{s}$), a $4.88\times$ speedup. Across $200$ grid queries, bounded A* resolves $100\%$ of paths in $3{,}813.68\,\mu\text{s}$ mean ($p_{95}=4{,}842.42\,\mu\text{s}$).

**Keywords:** A* Pathfinding, Spatial Indexing, Frame Caching, Canvas 2D Simulation, Obstacle Avoidance, IDE Extensions.

---

## I. Introduction

Interactive developer environments must preserve smooth editor responsiveness while running secondary visual extensions [1], [2]. In wPokemon, autonomous entities roam a decorated garden populated with walls, ponds, bridges, trees, and buildings. Because terrestrial, aquatic, and flying species obey distinct traversal rules—for example, aquatic species swim across water tiles while terrestrial species treat water as impassable unless a bridge overlaps—naive shared collision maps either block valid movement or force every entity to rebuild geometry filters independently each frame.

## II. Motivation and Problem Statement

Consider a scene with $D=180$ placed decorations and $N=12$ active entities rendered per tick. Evaluating obstacle foot-boxes and species exemptions inside every entity's update step executes $N \times D$ geometric checks per frame ($1{,}200$ `getObstacleRects` calls over $100$ frames). Eliminating this redundant work requires caching obstacle projections per locomotion class once per frame while keeping A* route planning bounded in grid size so pathfinding never stalls rendering [3].

## III. Related Work

Hart, Nilsson, and Raphael [4] established the A* graph search algorithm, proving admissibility and optimal node expansion under consistent heuristics. Podlipnig and Böszörményi [5] survey recency-based caching principles applicable when working-set geometry remains stable over short time windows.

Within the wPokemon literature, Paper 3 [6] introduces the broader Canvas 2D simulation loop and behavioral state machines. This paper provides a focused formalization and quantitative ablation of the spatial layer indexing (`land`, `water`, `flying`) and bounded A* grid pathfinding implemented in `extension/media/core/navigation.js`.

## IV. Architecture and Design

The navigation pipeline decouples geometry extraction from path search:

1. **Locomotion Layer Partitioning:** Each entity maps deterministically to one of three obstacle profiles (`land`, `water`, `flying`) via `WATER_SPECIES` and `FLYING_SPECIES` lookup sets.
2. **Foot-Box Projection (`getFootBox`):** Decorations expose compact ground-contact hitboxes rather than full sprite bounding rectangles, allowing companions to walk behind tall roofs or canopies naturally.
3. **Bridge Walkability Exemptions:** Water rectangles overlapped by bridge items are exempted for terrestrial movement, creating valid crossings without splitting water tiles manually.
4. **Frame-Level Cache:** `runtime.js` computes at most three obstacle lists per frame (one per active locomotion layer) and reuses them across all $N$ entities.

## V. Implementation Details

In `extension/media/core/navigation.js`, `getObstacleRects(speciesKey, placedDecorations)` iterates placed items, computes each item's foot-box via `getFootBox()`, applies water/bridge rules according to locomotion class, and returns axis-aligned obstacle rectangles. When an entity requests a long-range waypoint, bounded A* quantizes the garden into discrete $16\,\text{px}$ grid cells, marks obstacle-intersecting cells impassable, and expands neighbors using Manhattan distance $h(n) = |x_n - x_g| + |y_n - y_g|$ [4].

## VI. Experimental Setup

All measurements were executed directly in Node.js v22.20.0 importing the actual `extension/media/core/navigation.js` module against a dense $180$-decoration garden ($144$ land, $61$ water, and $19$ flying obstacles) and $12$ mixed-locomotion entities:

- **Obstacle extraction ablation ($100$ frames):** Direct comparison between per-entity `getObstacleRects` calls ($1{,}200$ total calls) and per-frame layer caching ($300$ total calls).
- **Bounded A* benchmark ($200$ queries):** $200$ pathfinding queries across the dense $180$-decoration grid measuring latency percentiles via `process.hrtime.bigint()` and path completion rate.

## VII. Results and Quantitative Analysis

Table I and Fig. 1 summarize the frame extraction ablation and A* timings. Frame caching reduces mean obstacle-extraction cost per frame from $577.21\,\mu\text{s}$ ($p_{50}=464.89\,\mu\text{s}$, $p_{95}=1{,}224.25\,\mu\text{s}$, $p_{99}=1{,}751.25\,\mu\text{s}$) to $118.33\,\mu\text{s}$ ($p_{50}=111.21\,\mu\text{s}$, $p_{95}=204.54\,\mu\text{s}$, $p_{99}=219.43\,\mu\text{s}$), yielding a $4.88\times$ speedup and a $75\%$ call reduction. Across $200$ A* queries on the $180$-decoration scene, $100\%$ of paths resolved successfully in $3{,}813.68\,\mu\text{s}$ mean ($p_{50}=3{,}724.31\,\mu\text{s}$, $p_{95}=4{,}842.42\,\mu\text{s}$, $p_{99}=6{,}571.43\,\mu\text{s}$).

**Table I: Obstacle Caching Ablation (100 Frames) and Bounded A* Latency (Node.js v22.20.0)**

| Workload | Mean ($\mu\text{s}$) | $p_{50}$ ($\mu\text{s}$) | $p_{95}$ ($\mu\text{s}$) | $p_{99}$ ($\mu\text{s}$) |
| :--- | ---: | ---: | ---: | ---: |
| Uncached Scans (1,200 calls) | 577.21 | 464.89 | 1224.25 | 1751.25 |
| Frame-Cached (300 calls) | 118.33 | 111.21 | 204.54 | 219.43 |
| A* Grid Query ($n=200$) | 3813.68 | 3724.31 | 4842.42 | 6571.43 |

![Per-frame obstacle indexing ablation: frame-level layer caching achieves a 4.88x speedup and 75% fewer calls.](figures/p13_obstacle_cache_ablation.pdf)  
*Fig. 1. Per-frame obstacle indexing ablation: frame-level layer caching achieves a $4.88\times$ speedup and $75\%$ fewer calls.*

## VIII. Ablation Study

Fig. 2 illustrates the multi-layer obstacle cardinality across the $180$-decoration layout ($144$ land, $61$ water, $19$ flying) alongside A* query latency. Because flying entities ignore ground and water items while aquatic entities traverse ponds, partitioning into $3$ cached layers reduces per-frame work from $O(N \cdot D)$ to $O(3 \cdot D)$ independently of entity count $N$. As entity count scales beyond $12$, the speedup grows proportionally to $N / 3$.

![Locomotion layer obstacle cardinalities (144 land, 61 water, 19 flying) and bounded A* query latency (n=200, 100% success).](figures/p13_astar_layer_and_latency.pdf)  
*Fig. 2. Locomotion layer obstacle cardinalities ($144$ land, $61$ water, $19$ flying) and bounded A* query latency ($n=200$, $100\%$ success).*

## IX. Case Study: Mixed-Terrain Garden Navigation

During an active coding session, a terrestrial companion seeks a resting house separated by a pond and wooden bridge. Using the frame-cached `land` obstacle list ($144$ rectangles), `Navigation` excludes water tiles overlapped by the bridge item, enabling A* to route across the bridge in under $4.9\,\text{ms}$ at $p_{95}$, while a flying companion in the same frame uses the $19$-rectangle `flying` layer to traverse directly overhead.

## X. Threats to Validity

**Internal validity:** Benchmark queries were executed in Node.js v22.20.0 without browser Canvas paint overhead, isolating pure pathfinding and geometry extraction time.  
**External validity:** A* grid resolution ($16\,\text{px}$ cells) trades sub-tile precision for predictable sub-$5\,\text{ms}$ $p_{95}$ latency; very narrow sub-$16\,\text{px}$ gaps between user-placed decorations are treated as closed passages.

## XI. Broader Impact and Ethical Considerations

Decoupling spatial pathfinding cost from entity population keeps secondary sidebar animations within a tiny fraction of a $16.6\,\text{ms}$ frame budget, preventing editor lag and battery drain on developer laptops.

## XII. Limitations and Future Work

Even with frame-level caching, rebuilding all $3$ layer lists every tick can be skipped whenever placed decorations have not mutated since the previous frame, introducing dirty-flag invalidation across decoration edit events to drive steady-state extraction cost near zero.

## XIII. Conclusion

Frame-cached multi-layer obstacle indexing in wPokemon reduces per-frame geometry calls by $75\%$ ($1{,}200 \rightarrow 300$) and achieves a $4.88\times$ speedup ($577.21\,\mu\text{s} \rightarrow 118.33\,\mu\text{s}$) across $12$ entities and $180$ decorations, while bounded $16\,\text{px}$ A* resolves $100\%$ of queries in $3.81\,\text{ms}$ mean.

## References

[1] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, pp. 19–29, 2014. DOI: `10.1145/2635868.2635892`  
[2] G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, pp. 107–110, 2008. DOI: `10.1145/1357054.1357072`  
[3] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011. DOI: `10.1007/s11219-010-9104-9`  
[4] P. E. Hart, N. J. Nilsson, and B. Raphael, "A Formal Basis for the Heuristic Determination of Minimum Cost Paths," *IEEE Transactions on Systems Science and Cybernetics*, vol. 4, no. 2, pp. 100–107, 1968. DOI: `10.1109/TSSC.1968.300136`  
[5] S. Podlipnig and L. Böszörményi, "A Survey of Web Cache Replacement Strategies," *ACM Computing Surveys*, vol. 35, no. 4, pp. 374–398, 2003. DOI: `10.1145/954339.954341`  
[6] W. S. Rodriguez Villamizar, "wPokemon Paper 3: Deterministic Multi-Entity Sprite Simulation and A* Garden Engine for IDE Sidebars," Preprint, wisrovi/pokemon-pets, 2026. URL: `https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_3_canvas_engine_ai`
