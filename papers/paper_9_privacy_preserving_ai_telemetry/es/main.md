# Telemetría Local de CLI de IA con Preservación de Privacidad sin Exfiltración de Prompts: Escaneo Acotado de Metadatos para Flujos de IDE

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Afiliación:** AI Leader & Solutions Architect, *wisrovi-suit*, Badajoz, Extremadura, España  
**Correo:** wisrovi.rodriguez@gmail.com  
**Financiación/Soporte:** Con el apoyo de wisrovi-suit (https://github.com/wisrovi/w-cli).

---

## Resumen

Medir la interacción de los desarrolladores con asistentes locales de codificación basados en IA (como Claude Code, Codex y Gemini CLI) suele requerir el análisis de extensas transcripciones JSONL, lo que conlleva el riesgo de exfiltración accidental de código fuente propietario o prompts corporativos y genera una sobrecarga lineal de lectura en disco. Presentamos una arquitectura de telemetría basada en metadatos acotados y contenido cero implementada en wPokemon (`evaluateLocalAiFocus` y `KeystrokeFlowTracker`). En lugar de abrir los registros de sesión, nuestro escáner inspecciona el tamaño y las marcas temporales de modificación del sistema de archivos mediante `statSync` sobre un máximo de $40$ entradas de directorio por raíz de asistente, mientras registra la cadencia de escritura en memoria con cero E/S en disco. A través de $720$ archivos sintéticos de sesión de IA ($8{,}41\,\text{MB}$ de registros JSONL), el escaneo acotado de metadatos se ejecuta en una media de $647{,}84\,\mu\text{s}$ ($p_{95}=692{,}05\,\mu\text{s}$), logrando una aceleración de $63{,}11\times$ respecto al análisis completo de JSONL ($40.884{,}45\,\mu\text{s}$) y una aceleración de $2{,}71\times$ respecto a `statSync` no acotado ($1.755{,}22\,\mu\text{s}$), leyendo $0$ bytes de contenido de prompts. En memoria, `KeystrokeFlowTracker` evalúa $10.000$ ventanas deslizantes en una media de $0{,}52\,\mu\text{s}$.

**Palabras clave:** Telemetría con Preservación de Privacidad, Asistentes de Codificación IA, Metadatos del Sistema de Archivos, Flujo del Desarrollador, Cero Exfiltración, Visual Studio Code.

---

## 1. Introducción

Los ingenieros de software modernos alternan cada vez más entre la edición manual y los agentes de codificación basados en IA en terminal. Las suites de productividad que desean reconocer las sesiones de ingeniería asistidas por IA enfrentan un riesgo agudo de privacidad: las transcripciones de sesión bajo `~/.claude/projects`, `~/.codex/sessions` y `~/.gemini/antigravity-cli/brain` contienen fragmentos de código propietario en bruto, esquemas internos de API y prompts sensibles. Leer o subir esos archivos para telemetría vulnera los límites empresariales de gobernanza de datos.

Incluso cuando el procesamiento permanece local, analizar registros JSONL de varios megabytes en cada ciclo del IDE desperdicia ciclos de CPU y provoca lecturas de disco innecesarias que degradan la capacidad de respuesta del editor [1], [2]. Abordamos ambos problemas desacoplando la estimación de actividad de la inspección de contenido:

1. **Escaneo de Metadatos sin Contenido (`evaluateLocalAiFocus`):** Lee únicamente `st.size` y `st.mtimeMs` mediante `fs.statSync`, sin invocar nunca `fs.readFileSync` sobre ninguna transcripción.
2. **Límite de Entradas por Directorio:** Acota la iteración de `readdirSync` a `entries.slice(0, 40)` por raíz de IA, manteniendo la latencia de escaneo por debajo del milisegundo independientemente del crecimiento histórico de los registros.
3. **Tope Diario Idempotente:** Otorga como máximo $+150$ monedas una vez por día UTC (`lastClaimedDay !== todayKey`) al alcanzar $64\,\text{KB}$ ($\approx 16.384$ tokens), evitando la acumulación ilimitada de recompensas.
4. **Seguimiento de Flujo en Memoria (`KeystrokeFlowTracker`):** Calcula la velocidad de escritura en ventana deslizante en RAM con cero escrituras en disco.

---

## 2. Trabajos Relacionados

Meyer et al. demostraron que los desarrolladores equiparan la productividad con el progreso sostenido y la baja interrupción [3], reforzando el modelo de Flujo de Csikszentmihalyi [4]. Mark et al. y Parnin y Rugaber cuantificaron el elevado coste cognitivo de las interrupciones durante las tareas de programación [1], [2]. Revisiones sistemáticas sobre gamificación en ingeniería de software [5] señalan que los recolectores de telemetría suelen recopilar trazas conductuales en exceso. Al restringir la recolección a conteos de bytes del sistema de archivos y contadores de pulsaciones en memoria, nuestro enfoque elimina por diseño la filtración de prompts y extiende la telemetría previa sin robo de foco y con compuertas de calidad en wPokemon [6], [7].

---

## 3. Arquitectura Propuesta y Metodología

La Fig. 1 muestra las dos rutas paralelas de telemetría sin prompts en el host de la extensión.

![Fig. 1. Arquitectura de telemetría con preservación de privacidad: evaluateLocalAiFocus lee únicamente metadatos acotados con statSync, mientras que KeystrokeFlowTracker opera estrictamente en RAM.](figures/fig1_privacy_telemetry_arch.pdf)

*Fig. 1. Arquitectura de telemetría con preservación de privacidad: `evaluateLocalAiFocus` lee únicamente metadatos acotados con `statSync`, mientras que `KeystrokeFlowTracker` opera estrictamente en RAM.*

### 3.1 Estimación Acotada de Tokens mediante Metadatos

Dado un límite diario UTC $t_{\text{day}}$, `evaluateLocalAiFocus` inspecciona los tres directorios candidatos de CLI de IA. Para hasta $40$ entradas por directorio, si $\text{mtimeMs} \ge t_{\text{day}}$, acumula `st.size` para archivos o un proxy fijo de $8.192$ bytes para subdirectorios. Calcula el porcentaje de enfoque y los tokens estimados como:

$$
\begin{aligned}
\text{focusPct} &= \min\!\left(100,\; \text{round}\!\left(\frac{\text{todayBytes}}{65.536} \times 100\right)\right), \\
\hat{T} &= \text{round}\!\left(\frac{\text{todayBytes}}{4}\right).
\end{aligned}
$$

Dado que el contenido de los archivos nunca se abre, las cadenas de los prompts jamás entran en el heap V8 de la extensión.

### 3.2 Flujo de Pulsaciones en Ventana Deslizante

`KeystrokeFlowTracker` almacena en búfer los conteos de pulsaciones a lo largo de $P=6$ ventanas deslizantes con umbral $\theta=18$. Al invocar `evaluateWindow()` se promedia el búfer de ventanas, se establece `inFlow = true` cuando el último conteo o la media móvil alcanza $\theta$, y se escala el multiplicador dentro de $[1{,}5, 3{,}0]$ sin acceder al disco.

---

## 4. Configuración Experimental e Implementación

Todas las mediciones se ejecutaron en Node.js v22.20.0 sobre los módulos compilados `extension/out/ai-usage.js` y `extension/out/flow-tracker.js`. Generamos árboles sintéticos de espacios de trabajo de IA en cuatro escalas ($20$, $40$, $120$ y $240$ archivos JSONL por directorio, totalizando entre $60$ y $720$ archivos de $11.680$ bytes cada uno). En cada escala ejecutamos $30$ iteraciones comparando (1) escaneo acotado de metadatos (`slice(0, 40)`), (2) `statSync` no acotado sobre todas las entradas y (3) análisis completo de JSONL (`readFileSync` + `JSON.parse`). También verificamos la idempotencia de recompensas en el mismo día y evaluamos $10.000$ ejecuciones de `KeystrokeFlowTracker`.

---

## 5. Resultados y Discusión

### 5.1 Estudio de Ablación: Escalado y Exposición de Prompts

La Tabla I y la Fig. 2 reportan la latencia y la exposición de bytes de prompts en distintos tamaños de espacio de trabajo. El análisis completo de JSONL escala linealmente con el tamaño del directorio, aumentando de $3.986{,}62\,\mu\text{s}$ ($60$ archivos) a $40.884{,}45\,\mu\text{s}$ ($720$ archivos) mientras carga $8.409.600$ bytes ($8{,}02\,\text{MiB}$) de contenido de prompts en memoria. `statSync` no acotado evita leer el contenido, pero aun así asciende a $1.755{,}22\,\mu\text{s}$ con $720$ archivos. El escaneo acotado de metadatos se mantiene por debajo del milisegundo en $647{,}84\,\mu\text{s}$ ($p_{95}=692{,}05\,\mu\text{s}$), logrando una aceleración de $63{,}11\times$ frente al análisis JSONL y leyendo $0$ bytes de prompts.

**Tabla I: Ablación de Escalado de Telemetría IA (Latencia Media en $\mu$s)**

| Archivos Totales | Acotado ($\mu$s) | No Acotado ($\mu$s) | JSONL Completo ($\mu$s) | Prompts Leídos (B) | Aceleración |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 60 | 310,45 | 244,29 | 3.986,62 | 700.800 | $12{,}84\times$ |
| 120 | 379,45 | 314,73 | 6.839,27 | 1.401.600 | $18{,}02\times$ |
| 360 | 481,00 | 919,14 | 20.309,90 | 4.204.800 | $42{,}22\times$ |
| 720 | 647,84 | 1.755,22 | 40.884,45 | 8.409.600 | $63{,}11\times$ |

![Fig. 2. Ablación de escalado: (a) el escaneo acotado de metadatos permanece por debajo del milisegundo hasta 720 archivos; (b) cero bytes de prompts entran en memoria.](figures/fig2_ablation_scaling.pdf)

*Fig. 2. Ablación de escalado: (a) el escaneo acotado de metadatos permanece por debajo del milisegundo hasta $720$ archivos; (b) cero bytes de prompts entran en memoria.*

### 5.2 Idempotencia y Sobrecarga del Rastreador de Flujo

En la primera evaluación diaria por encima de $64\,\text{KB}$, `evaluateLocalAiFocus` otorga $150$ monedas (`focusPct = 100`, `buffActive = true`); repetir la llamada en el mismo `todayKey` devuelve $0$ monedas. A lo largo de $10.000$ evaluaciones de ventana deslizante, `KeystrokeFlowTracker` promedia $0{,}52\,\mu\text{s}$ ($p_{95}=0{,}73\,\mu\text{s}$, $p_{99}=0{,}77\,\mu\text{s}$) con cero operaciones en disco.

### 5.3 Amenazas a la Validez

Las heurísticas basadas en tamaño de bytes ($\text{bytes}/4$) aproximan el volumen de tokens en lugar de conteos exactos de tokenizadores BPE, y el corte de $40$ entradas de `readdirSync` asume que los archivos de sesión activos aparecen entre las primeras $40$ entradas de directorio devueltas por el sistema de archivos del SO. Si un asistente almacena $>40$ entradas antiguas ordenadas antes del archivo de hoy, los bytes activos podrían subestimarse.

---

## 6. Disponibilidad de Datos y Código

Los módulos fuente (`extension/src/ai-usage.ts`, `extension/src/flow-tracker.ts`) y el banco de pruebas (`evidencias/bench_paper9.js`) están disponibles en https://github.com/wisrovi/pokemon-pets bajo Doble Licencia (PolyForm Noncommercial / AGPLv3).

---

## 7. Impacto Social y Ética

Al prohibir estructuralmente `fs.readFileSync` sobre las transcripciones de asistentes de IA, la arquitectura elimina la filtración accidental de secretos o prompts en las cargas útiles de telemetría, preservando al mismo tiempo una motivación ligera para el desarrollador.

---

## 8. Conclusiones y Trabajo Futuro

El escaneo acotado de metadatos del sistema de archivos y las ventanas deslizantes en memoria proporcionan telemetría de actividad de IA con garantías de privacidad, con una latencia $63{,}11\times$ menor que el análisis JSONL en $720$ archivos y $0$ bytes de prompts leídos. El trabajo futuro ordenará las entradas de directorio por `mtime` o utilizará eventos de observadores de archivos del SO para garantizar la vigencia más allá de $40$ entradas.

---

## Agradecimientos

El autor agradece a los colaboradores de código abierto del ecosistema `wisrovi-suit`.

---

## Referencias

[1] G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.  
[2] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.  
[3] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.  
[4] M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990, isbn: 978-0060920432.  
[5] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.  
[6] W. S. Rodriguez Villamizar, "Zero-Focus-Steal Passive Gamification in IDEs: Architecture and Telemetry-Driven Feedback in wPokemon," wPokemon Technical Series, Paper 1, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_1_passive_gamification  
[7] W. S. Rodriguez Villamizar, "Quality-Weighted Passive Gamification and Anti-Burnout Guardrails in IDEs: Integrating Terminal Quality Gates into Developer Telemetry," wPokemon Technical Series, Paper 5, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_5_quality_gates_antiburnout
