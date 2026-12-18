# Gamificación Pasiva sin Robo de Foco en IDEs: Arquitectura y Retroalimentación Basada en Telemetría en wPokemon

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Rol:** AI Leader & Solutions Architect, wisrovi-suit  
**Ubicación:** Badajoz, Extremadura, España  
**Correo electrónico:** wisrovi.rodriguez@gmail.com  
*Financiado por wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Resumen

Los complementos convencionales de gamificación dentro de los Entornos de Desarrollo Integrados (IDEs) exigen clics explícitos del usuario, interrumpen la concentración profunda y penalizan la capacidad de respuesta del sistema anfitrión. Presentamos wPokemon, un sistema de productividad pasivo y orientado a eventos para Visual Studio Code que convierte la telemetría real de programación—guardados de archivos, confirmaciones (commits) de Git, ventanas de flujo de pulsaciones de teclado y registros locales de actividad de asistentes de IA—en progresión ambiental tipo RPG sin robar el foco del editor. En un benchmark de ablación de 10,000 eventos por gancho (hook) sobre un host Linux de 8 núcleos, los ganchos de eventos pasivos se ejecutan en $0.931\,\mu\text{s}$ por guardado ($p_{95}=1.353\,\mu\text{s}$), $0.556\,\mu\text{s}$ por commit y $0.205\,\mu\text{s}$ por ventana de pulsaciones, consumiendo $1.59\,\text{ms/h}$ de CPU del host frente a $19.13\,\text{ms/h}$ para el sondeo activo de $50\,\text{ms}$ ($12.0\times$ menor sobrecarga) con cero interrupciones modales. Adicionalmente, un motor determinista de migración de legado preserva el 100% de las monedas y entidades a través de 200 granjas sintéticas previas ($p_{50}=69.18\,\mu\text{s}$).

**Palabras clave:** Gamificación Pasiva, Productividad del Desarrollador, Preservación del Flujo, Pantallas Ambientales, Visual Studio Code, Telemetría.

---

## 1. Introducción

Los desarrolladores de software pierden un impulso cognitivo considerable cuando las herramientas interrumpen la resolución profunda de problemas. Los estudios empíricos demuestran que retomar una tarea de programación suspendida toma minutos en lugar de segundos [parnin2011resumption], y las interrupciones frecuentes elevan el estrés y la presión temporal percibida [mark2008cost]. Sin embargo, muchos complementos de gamificación para IDEs se comportan como minijuegos activos: despliegan cuadros de diálogo modales, requieren bucles de alimentación manual o sondean el estado del espacio de trabajo mediante temporizadores estrictos.

Ese diseño contradice la manera en que los desarrolladores definen un día productivo. Meyer et al. demostraron que los desarrolladores asocian la alta productividad con la finalización ininterrumpida de tareas y una retroalimentación clara del progreso [meyer2014perceptions]. Cuando una mascota en la barra lateral exige atención manual, degrada exactamente el flujo de trabajo que pretende mejorar.

Construimos **wPokemon** en torno a un invariante estricto: *cero robo de foco*. En lugar de realizar sondeos o exigir clics, la extensión acopla devoluciones de llamada (callbacks) ligeras a los ganchos nativos del ciclo de vida de VS Code y a los registros locales de CLI de IA. Cada 200 commits se desencadena automáticamente un duelo de arena en segundo plano; los hitos de los registros locales de IA otorgan una recompensa diaria acotada y una mejora pasiva de $+10\%$ de HP en Arena sin analizar el contenido de los prompts.

Nuestras contribuciones principales son:
1. Un bus de telemetría pasivo orientado a eventos (`CodingRewardsTracker`, `KeystrokeFlowTracker` y `evaluateLocalAiFocus`) con mapas de enfriamiento (cooldown) acotados en $O(1)$.
2. Una ablación cuantitativa que compara los ganchos orientados a eventos frente a intervalos de sondeo activo ($50\,\text{ms}$, $100\,\text{ms}$, $500\,\text{ms}$) sobre Node.js v22.
3. Una tubería (pipeline) determinista de migración sin pérdida desde directorios de almacenamiento previos de `Pokemon-Pets` validada a lo largo de 200 pruebas.

---

## 2. Trabajos Relacionados

Deterding et al. formalizaron la gamificación como el uso de elementos de diseño de juegos en contextos ajenos al juego [deterding2011game]. Posteriormente, Hamari et al. mostraron en una revisión sistemática que los resultados de la gamificación dependen en gran medida del contexto y de los rasgos del usuario [hamari2014does]. Específicamente en ingeniería de software, Pedreira et al. analizaron 29 estudios empíricos y señalaron que la mayoría de las herramientas se enfocan en gestores de incidencias o paneles de control de versiones mediante puntos y tablas de clasificación [pedreira2015gamification].

La teoría psicológica del flujo [csikszentmihalyi1990flow] establece la retroalimentación inmediata y la concentración ininterrumpida como requisitos previos para una experiencia óptima. Mankoff et al. abordaron la conciencia periférica mediante pantallas ambientales, definiendo heurísticas que penalizan las transiciones visuales distractoras [mankoff2003heuristic]. A diferencia de las extensiones previas de mascotas para IDEs que dependen de la interacción manual, wPokemon sintetiza los principios de las pantallas ambientales con telemetría pasiva de Git e IA.

---

## 3. Arquitectura Propuesta y Metodología

La Figura 1 ilustra la tubería de eventos desacoplada dentro del Extension Host de VS Code. Tres restricciones de diseño rigen cada módulo: memoria acotada, inspección local preservadora de privacidad y despacho no bloqueante.

![Arquitectura pasiva orientada a eventos en wPokemon](figures/fig1_passive_arch.pdf)
*Figura 1: Arquitectura pasiva orientada a eventos en wPokemon. Los ganchos nativos del IDE y los metadatos de registros locales de IA alimentan un bus de telemetría acotado sin interrupciones modales.*

### 3.1 Ganchos de Guardado y Commit Acotados por Enfriamiento
`CodingRewardsTracker` mantiene un mapa de enfriamiento por archivo limitado a $M_{\max} = 500$ entradas. Ante un evento de guardado de archivo en el instante $t$, se emite una recompensa $r(f, t)$ únicamente si $t - t_{\text{last}}(f) \ge \Delta_{\text{cd}}$. Los commits convencionales que coinciden con etiquetas entre corchetes (p. ej., `[FEATURE]`) o prefijos de Angular reciben una bonificación determinista. Cada 200 commits, se despacha asíncronamente una bandera de duelo automático sin abrir ventanas modales bloqueantes.

### 3.2 Evaluación de Enfoque de IA Preservadora de Privacidad
En lugar de interceptar claves API o tráfico de red, `evaluateLocalAiFocus` inspecciona marcas de tiempo de modificación de archivos y tamaños en bytes dentro de directorios CLI locales (`.claude/projects`, `.codex/sessions`, `.gemini/antigravity-cli/brain`), con un límite de 40 entradas por directorio. Una vez que el crecimiento diario de los registros alcanza $B_{\text{target}} = 64\,\text{KiB}$, el motor otorga una recompensa diaria fija de monedas ($+150$) y una mejora pasiva de $+10\%$ de HP en Arena, evitando la acumulación ilimitada de XP.

### 3.3 Migración de Legado sin Pérdida
Para eliminar la fricción de adopción para los usuarios existentes de `Anasfiguigui.pokemon-pets`, `migrateLegacySaveIfNeeded` escanea directorios hermanos de almacenamiento global sin distinción entre mayúsculas y minúsculas y transfiere de forma atómica `save.json` o `pets.json` en el primer arranque si no existe un guardado de destino.

---

## 4. Configuración Experimental e Implementación

Todos los benchmarks se ejecutaron en un procesador Intel Core i7-9700F (8 núcleos, 3.00 GHz) con Linux x64 y Node.js v22.20.0 frente a los módulos compilados de producción en `extension/out/`. Medimos $N = 10{,}000$ invocaciones consecutivas por gancho utilizando temporizadores de alta resolución `perf_hooks`. Para el estudio de ablación, modelamos una sesión estándar de programación de 1 hora ($120$ guardados de archivo, $12$ commits, $7{,}200$ pulsaciones de teclado) y comparamos las devoluciones de llamada pasivas frente al sondeo activo del espacio de trabajo a $50\,\text{ms}$, $100\,\text{ms}$ y $500\,\text{ms}$. La migración de legado se evaluó en $200$ granjas sintéticas que contenían entre $5$ y $54$ mascotas y $10$ decoraciones cada una.

---

## 5. Resultados y Discusión

La Tabla 1 resume la latencia de ejecución por evento en los cuatro ganchos de telemetría. El seguimiento del flujo de pulsaciones y la clasificación de commits permanecen por debajo del microsegundo en la mediana ($0.103\,\mu\text{s}$ y $0.393\,\mu\text{s}$), mientras que el escaneo del directorio local de IA promedia $17.551\,\mu\text{s}$ ($p_{95}=29.340\,\mu\text{s}$).

**Tabla 1: Latencia de Ejecución de Ganchos de Eventos ($N = 10{,}000$)**

| Módulo de Gancho | Media ($\mu$s) | $p_{50}$ ($\mu$s) | $p_{95}$ ($\mu$s) | $p_{99}$ ($\mu$s) |
| :--- | :---: | :---: | :---: | :---: |
| `KeystrokeFlowTracker` | 0.205 | 0.103 | 0.197 | 2.357 |
| `onGitCommit` | 0.556 | 0.393 | 0.676 | 1.535 |
| `onFileSave` | 0.931 | 0.679 | 1.353 | 2.421 |
| `evaluateLocalAiFocus` | 17.551 | 14.383 | 29.340 | 51.559 |

### 5.1 Estudio de Ablación: Ganchos Pasivos frente a Sondeo Activo
Como se muestra en la Figura 2, reemplazar el despacho orientado a eventos por un sondeo activo de $50\,\text{ms}$ incrementa las invocaciones del Extension Host de $7{,}332$ a $72{,}000$ por hora y eleva el tiempo de CPU de $1.59\,\text{ms/h}$ a $19.13\,\text{ms/h}$ ($12.0\times$ mayor). Incluso el sondeo de $100\,\text{ms}$ consume $8.00\,\text{ms/h}$ ($5.0\times$ mayor). De manera crucial, los ganchos pasivos producen cero interrupciones modales por hora.

![Resultados de ablación](figures/fig2_ablation_hooks.pdf)
*Figura 2: Resultados de ablación: (a) sobrecarga de CPU del Extension Host en 1 hora según los modos de sondeo, y (b) latencia en microsegundos $p_{50}/p_{95}$ por gancho de telemetría.*

### 5.2 Fiabilidad de la Migración de Legado
A lo largo de $200$ pruebas aisladas, `migrateLegacySaveIfNeeded` preservó $200/200$ granjas ($100\%$ de paridad en monedas y entidades) con una latencia mediana de $69.18\,\mu\text{s}$ ($p_{95}=135.15\,\mu\text{s}$, media de $537.91\,\mu\text{s}$ debido a la asignación fría del sistema de archivos).

---

## 6. Declaración de Disponibilidad de Datos y Código

Todo el código fuente, las pruebas unitarias ($27$ suites, $778$ pruebas aprobadas vía Docker) y los scripts de benchmark (`evidencias/bench_paper1.js`) están disponibles en https://github.com/wisrovi/pokemon-pets bajo Licenciamiento Dual (PolyForm Noncommercial / AGPLv3). Reproducir los benchmarks requiere únicamente Node.js v22+ y ejecutar `node` en `papers/paper_1_passive_gamification/evidencias/bench_paper1.js`.

---

## 7. Declaración de Impacto Amplio y Ética

Al inspeccionar únicamente los conteos de bytes de archivos locales en lugar del contenido de los prompts, `evaluateLocalAiFocus` evita la exfiltración de código fuente propietario o conversaciones con LLMs. La ejecución pasiva también minimiza los despertares en segundo plano en computadoras portátiles de desarrolladores, reduciendo el consumo energético en reposo en comparación con las extensiones basadas en sondeo.

---

## 8. Conclusión y Trabajo Futuro

Los ganchos de eventos pasivos y acotados por enfriamiento permiten que un compañero de IDE recompense hábitos reales de ingeniería de software con un costo de $1.59\,\text{ms/h}$ de CPU sin interrumpir el flujo del desarrollador. El trabajo futuro combinará este motor de telemetría con un estudio de campo controlado de 4 semanas que mida la cadencia de commits y la carga cognitiva NASA-TLX en cohortes de equipos.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por proporcionar la infraestructura de pruebas y el entorno de benchmark.

---

## Referencias

- **[parnin2011resumption]** C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011. DOI: 10.1007/s11219-010-9104-9
- **[mark2008cost]** G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110. DOI: 10.1145/1357054.1357072
- **[meyer2014perceptions]** A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29. DOI: 10.1145/2635868.2635892
- **[deterding2011game]** S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15. DOI: 10.1145/2181037.2181040
- **[hamari2014does]** J. Hamari, J. Koivisto, and H. Sarsa, "Does Gamification Work? -- A Literature Review of Empirical Studies on Gamification," in *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034. DOI: 10.1109/HICSS.2014.377
- **[pedreira2015gamification]** Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015. DOI: 10.1016/j.infsof.2014.08.007
- **[csikszentmihalyi1990flow]** M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990. ISBN: 978-0060920432
- **[mankoff2003heuristic]** J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176. DOI: 10.1145/642611.642642
