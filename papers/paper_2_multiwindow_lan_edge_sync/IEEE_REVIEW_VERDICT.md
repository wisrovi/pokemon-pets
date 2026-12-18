# IEEE Peer Review Verdict — `paper_2_multiwindow_lan_edge_sync`

---
## IEEE Peer Review Report — Revisión 1 (`paper_2_multiwindow_lan_edge_sync`)
**Fecha y Hora:** 2026-12-18 14:30:28
**Artículo evaluado:** `paper_2_multiwindow_lan_edge_sync` (`/home/william.rodriguez/Documents/pokemon-pets/papers/paper_2_multiwindow_lan_edge_sync`)
**Revisor:** IEEE Senior Member / Area Editor

### 1. Resumen Ejecutivo y Veredicto Final
- **Veredicto:** CAMBIOS MENORES
- **Nivel de Innovación:** Moderado-Alto
- **Evaluación de Generación por IA / Autenticidad:** 9/10 (Prosa técnica directa, voz activa, alta variabilidad sintáctica y ausencia total de muletillas genéricas de LLM; cifras respaldadas directamente por `evidencias/bench_paper2.json` y `evidencias/bench_paper2.js`).

**Veredicto conciso:** El manuscrito presenta una arquitectura sólida y reproducible para resolver contención multi-ventana en extensiones IDE mediante bloqueo atómico POSIX (`SaveLock`), sincronización delta en el borde y descubrimiento P2P en LAN. Todas las cifras reportadas coinciden exactamente con `evidencias/bench_paper2.json`, las 8 referencias BibTeX están verificadas con DOIs reales, y la autoría oficial cumple las normas del repositorio sin menciones indebidas. Sin embargo, la Tabla I presenta un desbordamiento horizontal (`Overfull \hbox` de `18.43 pt` en `en/main.log` y `35.81 pt` en `es/main.log`) que invade el margen de columna en los PDFs compilados, por lo que se requieren correcciones menores de maquetación y consistencia antes de la aprobación final.

### 2. Análisis por Subagentes Especializados
- **Subagente A (Originalidad y Detección de IA):**
  - El texto en inglés (`en/main.tex`, `en/main.md`) y español (`es/main.tex`, `es/main.md`) exhibe una voz de ingeniería pragmática, con frases concisas en voz activa y buena alternancia de longitudes (*burstiness*).
  - No se detectan muletillas típicas de LLM ni duplicación mecánica entre el Abstract y la Introducción.
  - Paridad bilingüe verificada: ambos idiomas mantienen exactamente la misma estructura, ecuaciones, tablas, figuras y bibliografía.
- **Subagente B (Estado del Arte y Bibliografía):**
  - Autoría oficial verificada en todos los archivos: `William Steve Rodriguez Villamizar (wisrovi rodriguez)`, afiliación `AI Leader & Solutions Architect, wisrovi-suit (https://github.com/wisrovi/w-cli)`, Badajoz, Extremadura, Spain/España, `wisrovi.rodriguez@gmail.com`.
  - Cero menciones a `eCaptureDtech` en todo el directorio del paper.
  - `en/references.bib` y `es/references.bib` son idénticos y contienen 8 referencias reales verificadas (`lamport1978time`, `shapiro2011conflict`, `almeida2018delta`, `deterding2011game`, `pedreira2015gamification`, `meyer2014perceptions`, `parnin2011resumption`, `mankoff2003heuristic`), todas con tipología correcta y DOIs válidos.
- **Subagente C (Rigor Técnico y Metodología):**
  - Consistencia numérica 100% verificada frente a `evidencias/bench_paper2.json`:
    - Ablación `SaveLock` ($C \in \{2,4,8\}$): todos los valores de operaciones esperadas ($70, 140, 280$), perdidas ($0$ con bloqueo; $35 / 50.00\%$, $107 / 76.43\%$, $228 / 81.43\%$ sin bloqueo), errores de lectura ($0$ vs $22, 32, 88$) y tiempos medios de espera ($0.271, 0.423, 0.992\,\text{ms}$) coinciden exactamente.
    - Reducción de ancho de banda delta: $1{,}732\,\text{B} \to 110\,\text{B}$ ($93.65\%$), $8{,}030\,\text{B} \to 110\,\text{B}$ ($98.63\%$), $20{,}030\,\text{B} \to 110\,\text{B}$ ($99.45\%$). Coincide exactamente.
    - Latencia LAN (`LanP2PService`, 30 ensayos): $p_{50}=0.782\,\text{ms}$, $p_{95}=2.822\,\text{ms}$, $\text{mean}=1.878\,\text{ms}$. Coincide exactamente (nota: `max_ms=28.861` figura en el JSON y conviene mencionarlo brevemente en el texto para transparencia de cola).
  - Artefactos y PDFs: `en/main.pdf` (3 páginas) y `es/main.pdf` (3 páginas) compilados correctamente; figuras vectoriales (`fig1_sync_arch.pdf`, `fig2_ablation_sync.pdf`) en formato de una sola columna (`\begin{figure}[htbp]`).
  - Hallazgo bloqueante de maquetación: `en/main.log` reporta `Overfull \hbox (18.43045pt too wide)` y `es/main.log` reporta `Overfull \hbox (35.80705pt too wide)` en la Tabla I, excediendo el ancho de columna IEEEtran.

### 3. Fortalezas y Puntos Débiles (Pros & Cons)
- **Fortalezas:**
  - Reproducibilidad completa mediante `evidencias/bench_paper2.js` y `evidencias/bench_paper2.json` sobre procesos OS reales (`fork`).
  - Estudio de ablación claro y cuantitativo que demuestra la necesidad de `SaveLock` frente a escrituras sin protección.
  - Reducción de carga útil documentada ($93.65\%$–$99.45\%$) con impacto directo en cuotas serverless.
  - Bibliografía limpia, pertinente y 100% verificada.
- **Puntos Débiles / Falencias:**
  - La Tabla I desborda el ancho de columna en ambos PDFs (`18.43 pt` en inglés, `35.81 pt` en español).
  - En `es/main.tex` y `es/main.md`, el texto usa coma decimal (`50,00%`, `0,271 ms`) mientras que la Tabla I usa punto decimal (`50.00%`, `0.271`).
  - No se reporta en el texto el máximo de latencia LAN (`max_ms=28.861` en `bench_paper2.json`) ni desviación/varianza entre múltiples ejecuciones de la ablación.

### 4. Plan de Acción y Notas de Mejora para el Autor
*(Instrucciones concretas paso a paso para subsanar los bloqueos y elevar el paper al estándar IEEE)*
- [x] **Modificación 1 (Bloqueante — Maquetación Tabla I):** En `en/main.tex` y `es/main.tex`, ajustar el ancho de la Tabla I usando `\setlength{\tabcolsep}{3.5pt}` y `\footnotesize` (o `\resizebox{\linewidth}{!}{...}` con `\usepackage{graphicx}`) para eliminar por completo los `Overfull \hbox` (`18.43 pt` y `35.81 pt`) y recompilar ambos PDFs (`pdflatex -> bibtex -> pdflatex -> pdflatex`).
- [x] **Modificación 2 (Consistencia tipográfica ES):** Unificar el separador decimal en la Tabla I de `es/main.tex` y `es/main.md` para usar coma decimal consistente con el cuerpo del texto en español.
- [x] **Modificación 3 (Transparencia estadística):** Incluir el valor máximo observado de latencia LAN (`max = 28.861 ms`) presente en `evidencias/bench_paper2.json` en la Sección V-B de ambos idiomas para reflejar el comportamiento completo de cola.

---
## IEEE Peer Review Report — Revisión 2 (`paper_2_multiwindow_lan_edge_sync`)
**Fecha y Hora:** 2026-12-18 13:34:00
**Artículo evaluado:** `paper_2_multiwindow_lan_edge_sync` (`/home/william.rodriguez/Documents/pokemon-pets/papers/paper_2_multiwindow_lan_edge_sync`)
**Revisor:** IEEE Senior Member / Area Editor

### 1. Resumen Ejecutivo y Veredicto Final
- **Veredicto:** ACEPTADO
- **Nivel de Innovación:** Moderado-Alto
- **Evaluación de Generación por IA / Autenticidad:** 9/10 (Prosa técnica directa, voz activa, alta variabilidad sintáctica, cero muletillas de LLM y paridad bilingüe exacta).

**Veredicto conciso:** Todas las correcciones solicitadas en la Revisión 1 han sido implementadas y verificadas íntegramente. Tanto `en/main.log` como `es/main.log` compilan con cero advertencias y cero `Overfull \hbox`, ambos PDFs (`en/main.pdf` y `es/main.pdf`) mantienen exactamente 3 páginas en formato IEEEtran, la Tabla I en español utiliza coma decimal consistente con el texto, y la Sección V-B reporta el máximo de latencia LAN (`max = 28.861 ms`) en completa concordancia con `evidencias/bench_paper2.json`. El manuscrito queda **APROBADO** para su publicación.

### 2. Verificación de Correcciones de la Revisión 1
- **Modificación 1 (Maquetación Tabla I y Logs LaTeX):**
  - `en/main.tex` aplica `\setlength{\tabcolsep}{3.5pt}` y `\footnotesize`; `es/main.tex` aplica `\setlength{\tabcolsep}{2pt}` y `\footnotesize`.
  - Verificación en `en/main.log` y `es/main.log`: **0** `Overfull \hbox`, **0** `Warning`, **0** `Undefined`.
  - `pdfinfo`: `en/main.pdf` = **3 páginas** (`612 x 792 pts`), `es/main.pdf` = **3 páginas** (`612 x 792 pts`).
- **Modificación 2 (Consistencia tipográfica ES):**
  - `es/main.tex` y `es/main.md` (Tabla I y cuerpo del texto) emplean de forma uniforme la coma decimal (`0,00%`, `50,00%`, `76,43%`, `81,43%`, `0,271`, `0,423`, `0,992`, `28,861 ms`).
- **Modificación 3 (Transparencia estadística en Sección V-B):**
  - `en/main.tex`, `en/main.md`, `es/main.tex` y `es/main.md` incluyen explícitamente `max = 28.861 ms` / `28,861 ms` junto a $p_{50}=0.782\,\text{ms}$, $p_{95}=2.822\,\text{ms}$ y $\text{mean}=1.878\,\text{ms}$.

### 3. Revalidación por Subagentes Especializados
- **Subagente A (Originalidad y Anti-IA):** Aprobado. Sin muletillas de LLM ni duplicación mecánica; paridad estructural y numérica 100% entre EN y ES.
- **Subagente B (Bibliografía y Autoría):** Aprobado. Autoría oficial (`William Steve Rodriguez Villamizar (wisrovi rodriguez)`, `wisrovi-suit`), cero menciones a `eCaptureDtech`, 8 referencias BibTeX reales con DOIs válidos.
- **Subagente C (Rigor Técnico y Reproducibilidad):** Aprobado. Coincidencia exacta 100% de todas las cifras en tablas y prosa frente a `evidencias/bench_paper2.json`; estudio de ablación completo; figuras vectoriales de una sola columna (`\begin{figure}[htbp]`).

### 4. Plan de Acción
- Ninguno. Todos los criterios de calidad IEEE han sido satisfechos.

---
