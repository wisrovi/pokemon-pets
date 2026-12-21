# Stealth-First Progressive Disclosure in Transparent Desktop Overlays: Balancing Ambient Feedback and Workplace Discretion

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, Spain  
wisrovi.rodriguez@gmail.com  

*Supported by wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Abstract

Desktop ambient companions often fail in corporate engineering environments because they default to high-contrast, full-opacity visuals that disrupt video calls, pair programming, and screen sharing. We invert this paradigm with a stealth-first progressive disclosure model implemented in wPokemon's transparent Go/Ebitengine overlay (`arena-native`) and TypeScript bridge (`arena-bridge.ts`). By default, duels initialize at $0.15$ window opacity, $0.50$ sprite scale, and $0.20$ HUD alpha. Users who want richer visuals step progressively across five clicks up to full intensity ($1.00$), while a sixth click wraps deterministically back to stealth ($0.15$), and an explicit `Opacity = 1.0` payload overrides to immediate full visibility when configured. In loopback benchmarks and Go endpoint tests, `hideNativeArena` dismisses the overlay in $0.364\text{ ms}$ median ($p_{95}=1.172\text{ ms}$), `routeDuel` dispatches stealth payloads in $0.663\text{ ms}$ median ($40/40$ routed natively), full-opacity overrides dispatch in $0.654\text{ ms}$ median, and offline fallback executes in $0.401\text{ ms}$.

**Keywords:** Ambient Displays, Progressive Disclosure, Stealth Interfaces, Transparent Overlays, Workplace Discretion, HCI.

---

## 1. Introduction

Software developers spend hours daily in live screen-sharing sessions, code reviews, and stand-ups. Standard desktop widgets and IDE gamification overlays assume private single-user screens and launch at full brightness and scale [1], [2]. When an animated battle unexpectedly pops up at $100\%$ opacity during a client demo, the developer suffers immediate social friction and loses focus [3], [4].

Instead of forcing users to hunt for a "stealth" checkbox after an interruption occurs, wPokemon v1.9.3 inverts the default state: *stealth-first, reveal-on-demand*. Every overlay duel starts ultra-discreetly unless explicitly revealed or overridden via configuration, aligning with ambient display heuristics for peripheral awareness without visual intrusion [5].

Our contributions are:
1. A closed-form 6-click progressive disclosure state machine (`advanceRevealStep`) coupling window opacity, sprite scale, and HUD alpha.
2. An explicit non-stealth override (`Opacity >= 0.99`) and single-call panic dismissal (`hideNativeArena`) verified by Go and Node.js tests.
3. End-to-end latency profiling of stealth-payload routing and deterministic offline fallback across $101$ measured dispatches.

---

## 2. Related Work

Mankoff et al. established heuristic guidelines for ambient displays, emphasizing unobtrusive transitions and low peripheral distraction [5]. Csikszentmihalyi's flow model [6] and Meyer et al.'s developer productivity study [7] both underscore that tools must preserve uninterrupted attention. While prior gamification research evaluates engagement points [1], [8], workplace discretion for transparent desktop overlays has received little formalization.

---

## 3. Proposed Architecture and Methodology

Figure 1 summarizes the state transitions between stealth initialization, progressive clicks, panic hiding, and wrap-around reset.

![Stealth-first progressive disclosure state machine in arena-native: starts at 0.15 opacity, reveals over clicks 1–5, wraps at click 6, and hides in 0.364 ms via POST /hide.](figures/fig1_stealth_state.pdf)  
*Figure 1: Stealth-first progressive disclosure state machine in `arena-native`: starts at $0.15$ opacity, reveals over clicks $1\text{--}5$, wraps at click $6$, and hides in $0.364\text{ ms}$ via `POST /hide`.*

### 3.1 Linear Interpolation and Wrap-Around (`advanceRevealStep`)

Given click count $c \in \{0,1,2,3,4,5\}$ (with $c > 5$ wrapping deterministically to $c = 0$) and bounded target scale $s_{\text{target}} \in [0.75, 2.20]$, the normalized reveal factor $t = c / 5.0$ drives three coupled visual parameters simultaneously:

$$\text{scale}(t) = 0.50 + t \cdot (s_{\text{target}} - 0.50) \quad (1)$$

$$\text{opacity}(t) = 0.15 + t \cdot (1.00 - 0.15) \quad (2)$$

$$\alpha_{\text{HUD}}(t) = 0.20 + t \cdot 0.80 \quad (3)$$

When a user configures `nativeArenaStealth = false` (`duel.Opacity >= 0.99`), the initializer sets $c = 5$ immediately so full visibility requires zero clicks.

---

## 4. Experimental Setup and Implementation

We evaluated the state machine and HTTP control plane using `papers/paper_7_stealth_progressive_disclosure/evidencias/bench_paper7.js` alongside the Go suite `TestNativeArenaEndpoints` in `arena-native`. First, we verified the exact outputs of `advanceRevealStep` across clicks $0\text{--}6$ ($s_{\text{target}}=1.0$). Second, we measured `hideNativeArena` latency ($N=60$ calls) and `routeDuel` stealth-payload dispatch ($N=40$ online calls plus offline fallback) over loopback HTTP on Node.js v22.20.0.

---

## 5. Results and Discussion

### 5.1 Progressive Disclosure Curve

Table I and Figure 2 document every discrete step of the 6-click cycle. At $c=0$, sprites render at half scale ($0.50$) and $15\%$ opacity, keeping text and battle effects barely perceptible on shared screens. Each click increments opacity by $+0.17$, reaching full clarity ($1.00$) at $c=5$, before click $6$ snaps instantaneously back to stealth ($c=0$).

**Table I: Stealth-First Progressive Reveal Schedule ($s_{\text{target}} = 1.0$)**

| Input Click | Effective Step $c$ | Sprite Scale | Opacity | HUD Alpha |
| :---: | :---: | :---: | :---: | :---: |
| 0 (Default) | 0 | 0.50 | 0.15 | 0.20 |
| 1 | 1 | 0.60 | 0.32 | 0.36 |
| 2 | 2 | 0.70 | 0.49 | 0.52 |
| 3 | 3 | 0.80 | 0.66 | 0.68 |
| 4 | 4 | 0.90 | 0.83 | 0.84 |
| 5 (Full) | 5 | 1.00 | 1.00 | 1.00 |
| 6 (Wrap) | 0 | 0.50 | 0.15 | 0.20 |

![Coupled progression of window opacity, sprite scale, and HUD alpha across clicks 0–6 with deterministic wrap-around.](figures/fig2_reveal_curve.pdf)  
*Figure 2: Coupled progression of window opacity, sprite scale, and HUD alpha across clicks $0\text{--}6$ with deterministic wrap-around.*

### 5.2 Ablation Study: Stealth-First vs. Full-Opacity Override

Table II compares the default stealth-first initialization against the explicit `Opacity = 1.0` override and offline fallback. Both online modes route $40/40$ duels natively at sub-millisecond median latency ($0.663\text{ ms}$ stealth vs. $0.654\text{ ms}$ full-opacity), confirming that workplace discretion imposes zero routing penalty while reducing initial visual footprint to $15\%$ opacity and $0.50$ sprite scale.

**Table II: Initialization Mode Ablation ($N = 40$ Online, $1$ Offline)**

| Mode | Init Opacity | Scale | Clicks to Full | Route $p_{50}$ / $p_{95}$ |
| :--- | :---: | :---: | :---: | :---: |
| Stealth-First Default | 0.15 | 0.50 | 5 | $0.663$ / $1.224\text{ ms}$ |
| Non-Stealth Override | 1.00 | 1.00 | 0 | $0.654$ / $0.818\text{ ms}$ |
| Offline Fallback | -- | -- | -- | $0.401\text{ ms}$ (1/1) |

### 5.3 Control-Plane Latency and Fallback

Go endpoint tests (`TestNativeArenaEndpoints`) passed uncached in $0.002\text{ s}$ (`bench_paper7.json`). Over loopback HTTP, `hideNativeArena` dismissed active overlays in $p_{50}=0.364\text{ ms}$ ($\text{mean}=0.593\text{ ms}$, $p_{95}=1.172\text{ ms}$, $p_{99}=9.557\text{ ms}$). Meanwhile, `routeDuel` dispatched $40/40$ stealth payloads in $p_{50}=0.663\text{ ms}$ ($\text{mean}=0.703\text{ ms}$, $p_{95}=1.224\text{ ms}$, $p_{99}=1.501\text{ ms}$), $40/40$ non-stealth payloads in $p_{50}=0.654\text{ ms}$ ($\text{mean}=0.632\text{ ms}$, $p_{95}=0.818\text{ ms}$, $p_{99}=0.942\text{ ms}$), and fell back to the in-garden runner in $0.401\text{ ms}$ when offline ($1/1$ invoked).

### 5.4 Threats to Validity

Loopback HTTP timings isolate control-plane dispatch rather than X11/Win32 compositor repaint latency, and perceived workplace discretion during live video calls remains to be quantified in the longitudinal cohort study.

---

## 6. Data and Code Availability Statement

All source code, Go tests, and `bench_paper7.js` are hosted at https://github.com/wisrovi/pokemon-pets under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## 7. Broader Impact and Ethics Statement

Defaulting ambient overlays to $0.15$ opacity protects developer privacy during unplanned screen shares while giving users explicit, reversible control over visual prominence.

---

## 8. Conclusion and Future Work

Stealth-first progressive disclosure combines $0.15$-opacity workplace safety with a 6-click reveal cycle and sub-millisecond panic hiding ($0.364\text{ ms}$). Future work will integrate automatic OS meeting-app detection (e.g., active microphone/screen-capture locks) to clamp opacity at $0.15$ automatically.

---

## Acknowledgment

The author thanks the `wisrovi-suit` project for cross-platform overlay testing support.

---

## References

1. Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.
2. S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15, doi: 10.1145/2181037.2181040.
3. G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.
4. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.
5. J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176, doi: 10.1145/642611.642642.
6. M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990, isbn: 978-0060920432.
7. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.
8. J. Hamari, J. Koivisto, and H. Sarsa, "Does Gamification Work? -- A Literature Review of Empirical Studies on Gamification," in *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034, doi: 10.1109/HICSS.2014.377.
