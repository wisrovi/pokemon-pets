# Offloading Particle Physics from IDE Webviews: A Hybrid WebGL2 and Native Daemon Architecture with Real-Time Stealth Degradation

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, Spain  
wisrovi.rodriguez@gmail.com  

*Supported by wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Abstract

Sandboxed IDE Webviews execute inside Electron renderer processes alongside syntax highlighting, language servers, and terminal buffers. Rendering particle-heavy animations or real-time battle physics inside a Canvas 2D Webview steals frame budget and induces editor stutter. We present a hybrid rendering architecture for wPokemon that splits the ambient WebGL2 garden from a lightweight native battle daemon (`wpokemon-arena`), while supporting instant visual degradation (`Stealth Mode`) for office and screen-sharing environments. In headless Chromium benchmarks ($N=120$ frames per load), WebGL2 reduces mean frame time under heavy load ($150$ entities, $500$ particles) from $0.144\,\text{ms}$ (Canvas 2D) to $0.029\,\text{ms}$ ($4.97\times$ speedup), while Stealth Mode drops frame time to $0.004\,\text{ms}$. Meanwhile, the native `wpokemon-arena` daemon occupies $6.08\,\text{MiB}$ RSS and responds to health probes in $0.294\,\text{ms}$ at the median ($p_{95}=1.227\,\text{ms}$), gracefully falling back to in-garden duels when absent.

**Keywords:** WebGL2, Canvas 2D, Native Offloading, IDE Webviews, Stealth Interfaces, Frame Time Profiling.

---

## 1. Introduction

Visual Studio Code extensions render custom graphical interfaces inside isolated iframe Webviews. Because those Webviews share GPU/compositor budgets with the main Electron renderer, naive Canvas 2D loops with hundreds of alpha-blended particles cause frame drops when users scroll source files or inspect diffs.

A second practical constraint arises in corporate engineering teams: developers frequently switch contexts [1], incur measurable resumption lag after interruptions [2], and share screens during stand-ups and pair programming. Bright battle effects or floating labels inside an IDE sidebar become an immediate visual distraction [3], [4].

We resolve both problems in wPokemon through two mechanisms:

1. **Hybrid Offloading:** Ambient garden rendering runs on a WebGL2 quad pipeline, while intensive arena battles route via `ArenaBridge` over loopback HTTP to a native daemon (`wpokemon-arena`), with automatic in-garden fallback when no binary is installed.
2. **Real-Time Stealth Degradation:** A single click on a combatant or toolbar toggle dims and fades visual effects, shrinks sprites, and drops particle emission to zero.

---

## 2. Related Work

Horak et al. compared SVG, HTML5 Canvas, and WebGL across large graph workloads, demonstrating that Canvas 2D scales poorly as primitive counts climb whereas WebGL sustains interactive frame rates [5]. Mobeen and Feng similarly established WebGL as a viable hardware-accelerated layer inside browser sandboxes [6]. In the HCI domain, Mankoff et al. emphasized peripheral unobtrusiveness for ambient displays [4]. Prior IDE gamification extensions [7], [8] rely exclusively on DOM or Canvas 2D loops inside the Webview; wPokemon is the first to combine WebGL2 ambient rendering with optional native-daemon offloading and real-time stealth degradation.

---

## 3. Proposed Architecture and Methodology

Figure 1 depicts the routing topology managed by `ArenaBridge` (`extension/src/arena-bridge.ts`).

![Hybrid rendering architecture](figures/fig1_hybrid_arch.pdf)  
*Figure 1: Hybrid rendering architecture: `ArenaBridge` routes battles to `wpokemon-arena` ($6.08\,\text{MiB}$ RSS) when healthy, or falls back to the WebGL2 garden.*

### 3.1 WebGL2 Garden and Stealth Degradation

The sidebar garden batches entity sprites, day-night color grading uniforms, and water reflection shaders into dynamic vertex buffers (`GL_DYNAMIC_DRAW`), minimizing Webview draw calls across tile layers and animated companions. When `Stealth Mode` is engaged, particle emitters halt ($P = 0$), nameplates become translucent, sprite scale contracts, and battle visual intensity fades immediately without interrupting the underlying simulation state or reward timers.

### 3.2 Native Daemon Routing and Graceful Fallback

Before dispatching a battle payload, `checkNativeArenaHealth` probes the configured loopback HTTP endpoint (`/health`) with a bounded short timeout. When the standalone Go/Ebitengine daemon (`wpokemon-arena`) responds healthy, `routeDuel` serializes the combatant roster, AI critical-hit modifiers, and stealth flags into a JSON payload and offloads physics and rendering outside Electron. If the daemon is absent or unreachable—such as inside headless `code-server` containers without local binaries—the router falls back deterministically to the in-garden WebGL2 duel loop so battle progression never stalls.

---

## 4. Experimental Setup and Implementation

We evaluated both subsystems on an 8-core Intel Core i7-9700F Linux host. First, we measured loopback health-check latency ($N=40$ probes) and resident set size (`RSS`) of the live `wpokemon-arena` binary on port `47840`. Second, we built a reproducible Chromium headless benchmark (ANGLE SwiftShader WebGL2 backend, $960\times 540$ viewport, $N=120$ frames per scenario) comparing Canvas 2D against WebGL2 across four entity/particle loads: Stealth ($20\text{e}, 0\text{p}$), Light ($20\text{e}, 50\text{p}$), Medium ($60\text{e}, 200\text{p}$), and Heavy ($150\text{e}, 500\text{p}$).

---

## 5. Results and Discussion

### 5.1 Native Daemon Footprint and IPC Latency

The live `wpokemon-arena` process consumed only $6,224\,\text{KiB}$ ($6.08\,\text{MiB}$) of RSS memory. Across $40$ health probes, `checkNativeArenaHealth` achieved $p_{50}=0.294\,\text{ms}$, $mean=0.611\,\text{ms}$, $p_{95}=1.227\,\text{ms}$, and $p_{99}=9.666\,\text{ms}$, confirming sub-millisecond median routing overhead prior to battle dispatch.

### 5.2 Ablation Study: Canvas 2D vs. WebGL2 vs. Stealth

Table 1 and Figure 2 show frame-time scaling across workloads. Under heavy particle load ($150$ entities, $500$ particles), Canvas 2D mean frame time climbs to $0.144\,\text{ms}$ ($p_{99}=0.600\,\text{ms}$), whereas WebGL2 stays at $0.029\,\text{ms}$ ($4.97\times$ faster). Engaging Stealth Mode ($0$ particles) cuts WebGL2 mean frame time to $0.004\,\text{ms}$ ($7.25\times$ below heavy WebGL2 and $36\times$ below heavy Canvas 2D).

*Table 1: Webview Frame Time Ablation ($N = 120$ Frames)*

| Scenario | C2D Mean | C2D $p_{99}$ | WebGL2 Mean | WebGL2 $p_{99}$ |
| :--- | :---: | :---: | :---: | :---: |
| Stealth (20e, 0p) | 0.011 ms | 0.100 ms | 0.004 ms | 0.100 ms |
| Light (20e, 50p) | 0.031 ms | 0.100 ms | 0.016 ms | 0.200 ms |
| Medium (60e, 200p) | 0.046 ms | 0.200 ms | 0.016 ms | 0.100 ms |
| Heavy (150e, 500p) | 0.144 ms | 0.600 ms | 0.029 ms | 0.300 ms |

### 5.3 Threats to Validity and Limitations

Our Webview microbenchmark evaluates a synthetic `GL_POINTS` particle proxy under ANGLE SwiftShader rather than full textured sprite atlases on discrete GPUs, and Chromium's `performance.now()` timer rounds to $0.1\,\text{ms}$ granularity (yielding $p_{50}=0\,\text{ms}$ on sub-tenth-millisecond frames). Consequently, relative speedup ratios between Canvas 2D and WebGL2 hold under software rasterization, while absolute frame times on hardware GPUs may be even lower.

![Mean frame time ablation](figures/fig2_render_ablation.pdf)  
*Figure 2: Mean frame time (ms) across Stealth, Light, Medium, and Heavy entity/particle workloads comparing Canvas 2D and WebGL2.*

---

## 6. Data and Code Availability Statement

All source code, bridge modules, and the Chromium benchmark (`evidencias/bench_paper3.js`) are published at https://github.com/wisrovi/pokemon-pets under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## 7. Broader Impact and Ethics Statement

Offloading heavy battle graphics and offering instant Stealth Mode lets developers use motivational tooling in professional workplaces without risking embarrassment during screen shares or draining laptop battery through unthrottled Canvas 2D loops.

---

## 8. Conclusion and Future Work

Pairing a WebGL2 sidebar renderer with an optional $6.08\,\text{MiB}$ native arena daemon and real-time Stealth degradation keeps IDE frame times sub-millisecond even under $500$-particle loads. Future work will evaluate WebGPU compute shaders for terrain water simulation.

---

## Acknowledgment

The author thanks the `wisrovi-suit` project for test infrastructure.

---

## References

[1] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software developers' perceptions of productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.

[2] C. Parnin and S. Rugaber, "Resumption strategies for interrupted programming tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011.

[3] G. Mark, D. Gudith, and U. Klocke, "The cost of interrupted work: More speed and stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110.

[4] J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic evaluation of ambient displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176.

[5] T. Horak, U. Kister, and R. Dachselt, "Comparing rendering performance of common web technologies for large graphs," *IEEE Transactions on Visualization and Computer Graphics*, 2018.

[6] M. M. Mobeen and L. Feng, "High-performance volume rendering on the ubiquitous webgl platform," in *IEEE 14th International Conference on High Performance Computing and Communication (HPCC)*, 2012, pp. 381–388.

[7] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in software engineering -- a systematic mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.

[8] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From game design elements to gamefulness: Defining gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15.
