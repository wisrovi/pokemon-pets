# Impact of Passive RPG Telemetry and AI-Token Milestones on Developer Commit Cadence: A Controlled Longitudinal Study Protocol

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Affiliation:** AI Leader & Solutions Architect, wisrovi-suit, Badajoz, Extremadura, Spain  
**Email:** wisrovi.rodriguez@gmail.com  
**Funding / Support:** Supported by wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).

---

## Abstract

Software engineering gamification studies often measure short-term engagement rather than sustained commit cadence or cognitive interruption cost. We define a pre-registered 4-week randomized crossover study protocol evaluating wPokemon's passive RPG telemetry and AI-focus milestones across professional developer cohorts. Participants alternate between a control IDE configuration and wPokemon (with Stealth Mode enabled by default), while anonymized Git cadence, streak continuity, System Usability Scale (SUS), and NASA-TLX workload scores are recorded. Statistical evaluation combines non-parametric Mann-Whitney U tests with 10,000-iteration bootstrap 95% confidence intervals.

**Index Terms:** Empirical Software Engineering, Longitudinal Study Protocol, Commit Cadence, Passive Gamification, Flow State.

---

## I. Introduction

Architectural benchmarks confirm that passive IDE hooks execute in microseconds, yet microbenchmarks alone cannot prove behavioral impact on working engineers. Prior reviews note a shortage of longitudinal field studies in software engineering gamification [1], [2]. This registered protocol establishes an unbiased experimental design to quantify whether passive Git and AI-token milestones improve daily coding consistency without raising cognitive load [3], [4].

---

## II. Related Work

Meyer et al. characterized how developers perceive productivity relative to context switching [5]. Flow theory [6] and ambient display heuristics [7] predict that peripheral, non-intrusive feedback supports sustained focus, whereas active gamification triggers [8] risk resumption lag.

---

## III. Experimental Protocol and Hypotheses

We formulate three falsifiable null hypotheses over a 4-week crossover trial ($N \ge 24$ developers, 2 weeks control vs. 2 weeks treatment, randomized order):

- $H_{01}$: Passive RPG rewards yield no difference in daily conventional commit frequency compared to control.
- $H_{02}$: Streak continuity (consecutive active coding days) does not differ between treatment and control.
- $H_{03}$: Perceived cognitive workload (NASA-TLX) and resumption disruption do not increase under wPokemon.

---

## IV. Data Collection and Statistical Plan

Telemetry records only aggregated counts (commits/day, saves/day, conventional commit ratio, and daily AI-focus attainment flags); source code and prompt contents are never collected. At the end of each 2-week block, participants complete SUS and NASA-TLX instruments. Differences will be tested via two-sided Wilcoxon signed-rank tests ($\alpha = 0.05$) with Holm-Bonferroni correction and 10,000-resample bootstrap 95% confidence intervals.

---

## V. Data and Code Availability Statement

The anonymized aggregation schema and extension instrumentation are hosted at [https://github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets) under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## VI. Ethics Statement

Participation requires informed opt-in consent, strict exclusion of proprietary code or prompt text, and zero employer surveillance; individual metrics remain local to the developer until explicit anonymized export.

---

## VII. Conclusion

This protocol provides a reproducible template for validating behavioral productivity gains from passive IDE gamification once multi-week cohort data are gathered.

---

## Acknowledgment

The author thanks the `wisrovi-suit` project for instrumentation support.

---

## References

[1] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.

[2] J. Hamari, J. Koivisto, and H. Sarsa, "Does Gamification Work? -- A Literature Review of Empirical Studies on Gamification," in *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034, doi: 10.1109/HICSS.2014.377.

[3] G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.

[4] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.

[5] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.

[6] M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990, isbn: 978-0060920432.

[7] J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176, doi: 10.1145/642611.642642.

[8] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15, doi: 10.1145/2181037.2181040.
