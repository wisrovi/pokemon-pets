# Impacto de la Telemetría RPG Pasiva y los Hitos de Tokens de IA en la Cadencia de Commits de Desarrolladores: Un Protocolo de Estudio Longitudinal Controlado

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Afiliación:** Líder de IA y Arquitecto de Soluciones, wisrovi-suit, Badajoz, Extremadura, España  
**Correo electrónico:** wisrovi.rodriguez@gmail.com  
**Financiación / Soporte:** Respaldado por wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).

---

## Resumen

Los estudios sobre gamificación en ingeniería de software suelen medir el compromiso a corto plazo en lugar de la cadencia sostenida de commits o el costo de interrupción cognitiva. Definimos un protocolo de estudio cruzado aleatorizado prerregistrado de 4 semanas que evalúa la telemetría RPG pasiva de wPokemon y los hitos de enfoque en IA en cohortes de desarrolladores profesionales. Los participantes alternan entre una configuración de IDE de control y wPokemon (con el Modo Sigilo habilitado por defecto), mientras se registran de forma anonimizada la cadencia de Git, la continuidad de rachas, la Escala de Usabilidad del Sistema (SUS) y las puntuaciones de carga de trabajo NASA-TLX. La evaluación estadística combina pruebas no paramétricas U de Mann-Whitney con intervalos de confianza bootstrap al 95% de 10.000 iteraciones.

**Palabras clave:** Ingeniería de Software Empírica, Protocolo de Estudio Longitudinal, Cadencia de Commits, Gamificación Pasiva, Estado de Flujo.

---

## I. Introducción

Los benchmarks arquitectónicos confirman que los hooks pasivos del IDE se ejecutan en microsegundos; sin embargo, los microbenchmarks por sí solos no pueden demostrar el impacto conductual en ingenieros en activo. Revisiones previas señalan una escasez de estudios de campo longitudinales en gamificación para ingeniería de software [1], [2]. Este protocolo registrado establece un diseño experimental imparcial para cuantificar si los hitos pasivos de Git y de tokens de IA mejoran la consistencia diaria de programación sin incrementar la carga cognitiva [3], [4].

---

## II. Trabajos Relacionados

Meyer et al. caracterizaron cómo los desarrolladores perciben la productividad en relación con el cambio de contexto [5]. La teoría del flujo [6] y las heurísticas de pantallas ambientales [7] predicen que la retroalimentación periférica y no intrusiva favorece la concentración sostenida, mientras que los disparadores de gamificación activa [8] conllevan riesgo de latencia de reanudación.

---

## III. Protocolo Experimental e Hipótesis

Formulamos tres hipótesis nulas falsables a lo largo de un ensayo cruzado de 4 semanas ($N \ge 24$ desarrolladores, 2 semanas de control frente a 2 semanas de tratamiento, orden aleatorizado):

- $H_{01}$: Las recompensas RPG pasivas no producen diferencia en la frecuencia diaria de commits convencionales en comparación con el control.
- $H_{02}$: La continuidad de rachas (días consecutivos de programación activa) no difiere entre el tratamiento y el control.
- $H_{03}$: La carga de trabajo cognitiva percibida (NASA-TLX) y la disrupción de reanudación no aumentan bajo wPokemon.

---

## IV. Recolección de Datos y Plan Estadístico

La telemetría registra únicamente conteos agregados (commits/día, guardados/día, proporción de commits convencionales y banderas diarias de cumplimiento de enfoque en IA); nunca se recopilan el código fuente ni el contenido de los prompts. Al finalizar cada bloque de 2 semanas, los participantes completan los instrumentos SUS y NASA-TLX. Las diferencias se evaluarán mediante pruebas bilaterales de rangos con signo de Wilcoxon ($\alpha = 0,05$) con corrección de Holm-Bonferroni e intervalos de confianza bootstrap al 95% con 10.000 remuestreos.

---

## V. Declaración de Disponibilidad de Datos y Código

El esquema de agregación anonimizado y la instrumentación de la extensión están alojados en [https://github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets) bajo Licencia Dual (PolyForm Noncommercial / AGPLv3).

---

## VI. Declaración Ética

La participación requiere consentimiento informado explícito (opt-in), exclusión estricta de código propietario o texto de prompts y cero vigilancia patronal; las métricas individuales permanecen locales en el entorno del desarrollador hasta su exportación anonimizada explícita.

---

## VII. Conclusión

Este protocolo proporciona una plantilla reproducible para validar las ganancias conductuales de productividad derivadas de la gamificación pasiva en el IDE una vez que se recopilen datos de cohortes de múltiples semanas.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por el soporte en la instrumentación.

---

## Referencias

[1] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.

[2] J. Hamari, J. Koivisto, and H. Sarsa, "Does Gamification Work? -- A Literature Review of Empirical Studies on Gamification," in *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034, doi: 10.1109/HICSS.2014.377.

[3] G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.

[4] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.

[5] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.

[6] M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990, isbn: 978-0060920432.

[7] J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176, doi: 10.1145/642611.642642.

[8] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15, doi: 10.1145/2181037.2181040.
