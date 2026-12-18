# Impact of Passive RPG Telemetry and AI-Token Milestones on Developer Commit Cadence: A Controlled Longitudinal Study Protocol

**Author:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Affiliation:** AI Leader & Solutions Architect, wisrovi-suit, Badajoz, Extremadura, Spain  
**Email:** wisrovi.rodriguez@gmail.com  
**Funding / Support:** Supported by wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).

---

## Abstract

Software engineering gamification studies frequently measure short-term clicks rather than sustained commit cadence or cognitive interruption cost. We define a pre-registered 4-week randomized AB/BA crossover study protocol evaluating wPokemon's passive RPG telemetry and AI-focus milestones across professional developer cohorts. Under a power analysis adjusted for three Holm-Bonferroni hypotheses ($\alpha_{\min}=0.0167$, medium effect $d_z=0.60$), enrolling $N \ge 30$ paired developers yields $0.8141$ statistical power (compared to $0.7075$ at $N=24$). Participants alternate between 2-week control and wPokemon blocks separated by a 48-hour washout, while normalized Git cadence, streak continuity, System Usability Scale (SUS), and NASA-TLX workload scores are analyzed via two-sided Wilcoxon signed-rank tests and 10,000-iteration bootstrap 95% confidence intervals.

**Index Terms:** Empirical Software Engineering, Longitudinal Study Protocol, Crossover Design, Power Analysis, SUS, NASA-TLX.

---

## I. Introduction

Microbenchmarks prove that passive IDE hooks execute in microseconds, yet host efficiency alone cannot demonstrate behavioral impact on working engineers. Prior systematic mappings highlight a shortage of controlled longitudinal field studies in software engineering gamification [1], [2]. This pre-registered protocol establishes an unbiased experimental design to measure whether passive Git and AI-token milestones improve daily coding consistency without elevating cognitive workload [3], [4].

---

## II. Related Work

Meyer et al. showed that developers judge productivity by uninterrupted task completion and low context-switching friction [5]. Flow theory [6] and ambient display heuristics [7] predict that peripheral feedback preserves concentration, whereas active gamification triggers [8] risk resumption lag. To isolate these effects empirically, we pair objective Git telemetry with validated human-factors instruments: SUS [9] and NASA-TLX [10].

---

## III. Experimental Protocol and Hypotheses

We adopt a randomized two-sequence, two-period (AB/BA) crossover design (Figure 1) so each participant serves as their own baseline, eliminating inter-developer variance in repository size and coding style.

![Figure 1: Randomized AB/BA 4-week crossover protocol with a 48-hour washout and end-of-block SUS/NASA-TLX surveys.](figures/fig1_crossover_protocol.pdf)

*Figure 1: Randomized AB/BA 4-week crossover protocol with a 48-hour washout and end-of-block SUS/NASA-TLX surveys.*

Participants are randomized 1:1 into sequence AB (wPokemon first, then Control) or BA (Control first, then wPokemon), with Stealth Mode enabled by default during treatment. A mandatory 48-hour weekend washout separates the two 2-week blocks to attenuate novelty and carryover effects. We test three falsifiable null hypotheses:

- $H_{01}$: Passive RPG rewards yield no difference in normalized daily conventional commit rate ($R_{\text{conv}}$) compared to control.
- $H_{02}$: Streak continuity (longest consecutive active coding run per block) does not differ between treatment and control.
- $H_{03}$: Perceived cognitive workload (NASA-TLX) increases or usability (SUS) degrades under wPokemon.

### A. Participant Eligibility and Telemetry Schema

Eligible participants must be active Visual Studio Code users committing to at least one Git repository four or more days per week. Upon enrollment, an automated onboarding script pins extension settings so `Stealth Mode` remains active and non-essential popups stay suppressed. Daily telemetry emits an anonymized JSON summary containing only integer counters: active coding days ($D_{\text{active}}$), total saves, conventional commit count ($C_{\text{conv}}$), total commits, AI-focus attainment flags, and block identifier (`A` or `B`). Source file paths, diff hunks, and LLM prompt strings are explicitly excluded prior to serialization.

### B. Statistical Power Justification

Because three hypotheses are tested simultaneously, we control the family-wise error rate at $\alpha = 0.05$ using Holm's step-down procedure [11], setting the strictest threshold to $\alpha_{\min} = 0.05 / 3 = 0.0167$. As computed in `evidencias/power_analysis.py` and plotted in Figure 2, targeting a medium paired effect size ($d_z = 0.60$) achieves only $0.7075$ power at $N=24$, whereas $N \ge 30$ paired developers reaches $0.8141$ power (exceeding the standard $0.80$ threshold).

![Figure 2: Paired crossover statistical power across sample sizes N in [10, 40] under Holm-Bonferroni (alpha_min = 0.0167).](figures/fig2_power_curve.pdf)

*Figure 2: Paired crossover statistical power across sample sizes $N \in [10, 40]$ under Holm-Bonferroni ($\alpha_{\min}=0.0167$).*

---

## IV. Data Collection and Statistical Plan

Table I defines all primary and secondary endpoints. To avoid penalizing part-time schedules or holidays, commit counts are normalized per active coding day ($D_{\text{active}}$, days with $\ge 1$ IDE file save). SUS scores are computed on the canonical $0\text{--}100$ scale [9], and raw NASA-TLX workload averages the six $0\text{--}100$ subscales [10].

**Table I: Protocol Endpoints, Normalization, and Statistical Tests**

| Endpoint | Definition / Formula | Scale | Primary Test |
| :--- | :--- | :--- | :--- |
| Commit Cadence | $C_{\text{conv}} / D_{\text{active}}$ | commits/day | Wilcoxon |
| Streak Continuity | $\max$ consecutive active days | days $[0,14]$ | Wilcoxon |
| Cognitive Load | Raw NASA-TLX mean | $[0, 100]$ | Wilcoxon |
| Usability | Standard 10-item SUS | $[0, 100]$ | Descriptive |

All three hypotheses will be evaluated via paired two-sided Wilcoxon signed-rank tests with Holm-Bonferroni adjustment [11] and 10,000-resample bootstrap 95% confidence intervals. Formally, for each participant $i \in \{1,\dots,N\}$, we compute the within-subject contrast $\Delta_i = Y_{i,\text{wPokemon}} - Y_{i,\text{Control}}$ and test $H_0: \text{median}(\Delta_i) = 0$. To verify that the 48-hour washout eliminates period-by-treatment carryover, a preliminary two-sample Wilcoxon test compares the sequence sums $S_i = Y_{i,1} + Y_{i,2}$ between the AB and BA arms; if significant ($p < 0.05$), primary inference will fall back to first-period between-subject contrasts ($Y_{i,1}$). Missing days due to illness or planned leave are handled natively through the $D_{\text{active}}$ denominator without artificial imputation.

---

## V. Threats to Validity

**Internal Validity:** Novelty effects during week 1 may inflate initial engagement; the 48-hour washout and sequence AB/BA comparison explicitly test for period and carryover bias. **Construct Validity:** Developers may commit via external terminals rather than the VS Code SCM view; all Git metrics therefore hook repository `HEAD` state rather than UI button clicks. **External Validity:** Voluntary cohorts may skew toward developers already open to IDE customization.

---

## VI. Data and Code Availability Statement

The power analysis script (`evidencias/power_analysis.py`), JSON curves (`power_analysis.json`), and anonymized telemetry hooks are available at [https://github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets) under Dual Licensing (PolyForm Noncommercial / AGPLv3).

---

## VII. Ethics Statement

Participation requires informed opt-in consent, strict exclusion of proprietary code or LLM prompt text, and zero employer surveillance; metrics stay local until explicit anonymized export.

---

## VIII. Conclusion

This pre-registered AB/BA crossover protocol ($N \ge 30$, power $0.8141$) provides a statistically rigorous blueprint for measuring behavioral productivity and cognitive load impacts of passive IDE gamification.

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

[9] J. Brooke, "SUS: A Quick and Dirty Usability Scale," in *Usability Evaluation in Industry*, P. W. Jordan, B. Thomas, I. L. McClelland, and B. Weerdmeester, Eds. Taylor & Francis, 1996, pp. 189–194.

[10] S. G. Hart and L. E. Staveland, "Development of NASA-TLX (Task Load Index): Results of Empirical and Theoretical Research," in *Human Mental Workload*, ser. Advances in Psychology, vol. 52, North-Holland, 1988, pp. 139–183, doi: 10.1016/S0166-4115(08)62386-9.

[11] S. Holm, "A Simple Sequentially Rejective Multiple Test Procedure," *Scandinavian Journal of Statistics*, vol. 6, no. 2, pp. 65–70, 1979.
