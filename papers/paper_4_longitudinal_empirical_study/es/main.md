# Impacto de la Telemetría RPG Pasiva y los Hitos de Tokens de IA en la Cadencia de Commits de Desarrolladores: Un Protocolo de Estudio Longitudinal Controlado

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Afiliación:** Líder de IA y Arquitecto de Soluciones, wisrovi-suit, Badajoz, Extremadura, España  
**Correo electrónico:** wisrovi.rodriguez@gmail.com  
**Financiación / Soporte:** Respaldado por wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).

---

## Resumen

Los estudios sobre gamificación en ingeniería de software suelen medir clics a corto plazo en lugar de la cadencia sostenida de commits o el costo de interrupción cognitiva. Definimos un protocolo de estudio cruzado aleatorizado AB/BA prerregistrado de 4 semanas que evalúa la telemetría RPG pasiva de wPokemon y los hitos de enfoque en IA en cohortes de desarrolladores profesionales. Bajo un análisis de potencia ajustado para tres hipótesis de Holm-Bonferroni ($\alpha_{\min}=0,0167$, efecto medio $d_z=0,60$), la inscripción de $N \ge 30$ desarrolladores emparejados alcanza una potencia estadística de $0,8141$ (frente a $0,7075$ con $N=24$). Los participantes alternan entre bloques de 2 semanas de control y de wPokemon separados por un periodo de lavado de 48 horas, mientras que la cadencia normalizada de Git, la continuidad de rachas, la Escala de Usabilidad del Sistema (SUS) y las puntuaciones de carga de trabajo NASA-TLX se analizan mediante pruebas bilaterales de rangos con signo de Wilcoxon e intervalos de confianza bootstrap al 95% de 10.000 iteraciones.

**Palabras clave:** Ingeniería de Software Empírica, Protocolo de Estudio Longitudinal, Diseño Cruzado, Análisis de Potencia, SUS, NASA-TLX.

---

## I. Introducción

Los microbenchmarks demuestran que los hooks pasivos del IDE se ejecutan en microsegundos; sin embargo, la eficiencia del host por sí sola no puede demostrar el impacto conductual en ingenieros en activo. Revisiones sistemáticas previas señalan una escasez de estudios de campo longitudinales controlados en gamificación para ingeniería de software [1], [2]. Este protocolo prerregistrado establece un diseño experimental imparcial para medir si los hitos pasivos de Git y de tokens de IA mejoran la consistencia diaria de programación sin elevar la carga cognitiva [3], [4].

---

## II. Trabajos Relacionados

Meyer et al. demostraron que los desarrolladores juzgan la productividad por la finalización ininterrumpida de tareas y la baja fricción por cambio de contexto [5]. La teoría del flujo [6] y las heurísticas de pantallas ambientales [7] predicen que la retroalimentación periférica preserva la concentración, mientras que los disparadores de gamificación activa [8] conllevan riesgo de latencia de reanudación. Para aislar empíricamente estos efectos, combinamos telemetría objetiva de Git con instrumentos validados de factores humanos: SUS [9] y NASA-TLX [10].

---

## III. Protocolo Experimental e Hipótesis

Adoptamos un diseño cruzado aleatorizado de dos secuencias y dos periodos (AB/BA) (Figura 1) para que cada participante actúe como su propia línea base, eliminando la varianza entre desarrolladores en tamaño de repositorio y estilo de programación.

![Figura 1: Protocolo cruzado aleatorizado AB/BA de 4 semanas con un periodo de lavado de 48 horas y encuestas SUS/NASA-TLX al final de cada bloque.](figures/fig1_crossover_protocol.pdf)

*Figura 1: Protocolo cruzado aleatorizado AB/BA de 4 semanas con un periodo de lavado de 48 horas y encuestas SUS/NASA-TLX al final de cada bloque.*

Los participantes se aleatorizan 1:1 en la secuencia AB (primero wPokemon, luego Control) o BA (primero Control, luego wPokemon), con el Modo Sigilo habilitado por defecto durante el tratamiento. Un periodo obligatorio de lavado de 48 horas durante el fin de semana separa los dos bloques de 2 semanas para atenuar los efectos de novedad y arrastre. Evaluamos tres hipótesis nulas falsables:

- $H_{01}$: Las recompensas RPG pasivas no producen diferencia en la tasa diaria normalizada de commits convencionales ($R_{\text{conv}}$) en comparación con el control.
- $H_{02}$: La continuidad de rachas (racha más larga de días consecutivos de programación activa por bloque) no difiere entre el tratamiento y el control.
- $H_{03}$: La carga de trabajo cognitiva percibida (NASA-TLX) aumenta o la usabilidad (SUS) se degrada bajo wPokemon.

### A. Elegibilidad de Participantes y Esquema de Telemetría

Los participantes elegibles deben ser usuarios activos de Visual Studio Code que realicen commits en al menos un repositorio Git cuatro o más días por semana. Tras la inscripción, un script automatizado de incorporación fija la configuración de la extensión para que `Stealth Mode` permanezca activo y las ventanas emergentes no esenciales se mantengan suprimidas. La telemetría diaria emite un resumen JSON anonimizado que contiene únicamente contadores enteros: días activos de programación ($D_{\text{active}}$), guardados totales, conteo de commits convencionales ($C_{\text{conv}}$), commits totales, indicadores de cumplimiento de enfoque en IA e identificador de bloque (`A` o `B`). Las rutas de archivos fuente, los fragmentos de diff y las cadenas de prompts de LLM se excluyen explícitamente antes de la serialización.

### B. Justificación de Potencia Estadística

Dado que se evalúan tres hipótesis simultáneamente, controlamos la tasa de error por familia en $\alpha = 0,05$ mediante el procedimiento secuencial de Holm [11], fijando el umbral más estricto en $\alpha_{\min} = 0,05 / 3 = 0,0167$. Tal como se calcula en `evidencias/power_analysis.py` y se representa en la Figura 2, apuntar a un tamaño del efecto emparejado medio ($d_z = 0,60$) alcanza únicamente una potencia de $0,7075$ con $N=24$, mientras que $N \ge 30$ desarrolladores emparejados alcanza una potencia de $0,8141$ (superando el umbral estándar de $0,80$).

![Figura 2: Potencia estadística emparejada en diseño cruzado para tamaños muestrales N en [10, 40] bajo Holm-Bonferroni (alpha_min = 0,0167).](figures/fig2_power_curve.pdf)

*Figura 2: Potencia estadística emparejada en diseño cruzado para tamaños muestrales $N \in [10, 40]$ bajo Holm-Bonferroni ($\alpha_{\min}=0,0167$).*

---

## IV. Recolección de Datos y Plan Estadístico

La Tabla I define todos los criterios de valoración primarios y secundarios. Para evitar penalizar horarios a tiempo parcial o días festivos, los conteos de commits se normalizan por día activo de programación ($D_{\text{active}}$, días con $\ge 1$ guardado de archivo en el IDE). Las puntuaciones SUS se calculan en la escala canónica $0\text{--}100$ [9], y la carga de trabajo NASA-TLX sin ponderar promedia las seis subescalas de $0\text{--}100$ [10].

**Tabla I: Criterios de Valoración, Normalización y Pruebas Estadísticas del Protocolo**

| Criterio | Definición / Fórmula | Escala | Prueba Primaria |
| :--- | :--- | :--- | :--- |
| Cadencia de Commits | $C_{\text{conv}} / D_{\text{active}}$ | commits/día | Wilcoxon |
| Continuidad de Rachas | $\max$ días activos consecutivos | días $[0,14]$ | Wilcoxon |
| Carga Cognitiva | Media NASA-TLX bruta | $[0, 100]$ | Wilcoxon |
| Usabilidad | SUS estándar de 10 ítems | $[0, 100]$ | Descriptiva |

Las tres hipótesis se evaluarán mediante pruebas bilaterales emparejadas de rangos con signo de Wilcoxon con ajuste de Holm-Bonferroni [11] e intervalos de confianza bootstrap al 95% con 10.000 remuestreos. Formalmente, para cada participante $i \in \{1,\dots,N\}$, calculamos el contraste intrasujeto $\Delta_i = Y_{i,\text{wPokemon}} - Y_{i,\text{Control}}$ y evaluamos $H_0: \text{mediana}(\Delta_i) = 0$. Para verificar que el periodo de lavado de 48 horas elimina el efecto de arrastre periodo-por-tratamiento, una prueba preliminar de Wilcoxon de dos muestras compara las sumas de secuencia $S_i = Y_{i,1} + Y_{i,2}$ entre las ramas AB y BA; si resulta significativa ($p < 0,05$), la inferencia primaria recurrirá a los contrastes entre sujetos del primer periodo ($Y_{i,1}$). Los días ausentes por enfermedad o permiso planificado se gestionan de forma nativa mediante el denominador $D_{\text{active}}$ sin imputación artificial.

---

## V. Amenazas a la Validez

**Validez Interna:** Los efectos de novedad durante la semana 1 pueden inflar el compromiso inicial; el lavado de 48 horas y la comparación de secuencias AB/BA evalúan explícitamente el sesgo de periodo y de arrastre. **Validez de Constructo:** Los desarrolladores pueden realizar commits desde terminales externas en lugar de la vista SCM de VS Code; por ello, todas las métricas de Git se enganchan al estado `HEAD` del repositorio en lugar de clics en la interfaz. **Validez Externa:** Las cohortes voluntarias pueden sesgarse hacia desarrolladores ya abiertos a la personalización del IDE.

---

## VI. Declaración de Disponibilidad de Datos y Código

El script de análisis de potencia (`evidencias/power_analysis.py`), las curvas JSON (`power_analysis.json`) y los hooks de telemetría anonimizada están disponibles en [https://github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets) bajo Licencia Dual (PolyForm Noncommercial / AGPLv3).

---

## VII. Declaración Ética

La participación requiere consentimiento informado explícito (opt-in), exclusión estricta de código propietario o texto de prompts de LLM y cero vigilancia patronal; las métricas permanecen locales hasta su exportación anonimizada explícita.

---

## VIII. Conclusión

Este protocolo cruzado AB/BA prerregistrado ($N \ge 30$, potencia $0,8141$) proporciona una guía estadísticamente rigurosa para medir los impactos en la productividad conductual y la carga cognitiva de la gamificación pasiva en el IDE.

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

[9] J. Brooke, "SUS: A Quick and Dirty Usability Scale," in *Usability Evaluation in Industry*, P. W. Jordan, B. Thomas, I. L. McClelland, and B. Weerdmeester, Eds. Taylor & Francis, 1996, pp. 189–194.

[10] S. G. Hart and L. E. Staveland, "Development of NASA-TLX (Task Load Index): Results of Empirical and Theoretical Research," in *Human Mental Workload*, ser. Advances in Psychology, vol. 52, North-Holland, 1988, pp. 139–183, doi: 10.1016/S0166-4115(08)62386-9.

[11] S. Holm, "A Simple Sequentially Rejective Multiple Test Procedure," *Scandinavian Journal of Statistics*, vol. 6, no. 2, pp. 65–70, 1979.
