# Gamificación pasiva ponderada por calidad y salvaguardas anti-burnout en IDEs: integración de puertas de calidad de terminal en la telemetría del desarrollador

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, España  
wisrovi.rodriguez@gmail.com  

*Con el respaldo de wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Resumen

Recompensar el recuento bruto de *commits* o pulsaciones de teclado dentro de un Entorno de Desarrollo Integrado (IDE) desencadena la Ley de Goodhart: los desarrolladores pueden manipular las métricas con *commits* triviales o trabajar en exceso sin tomar descansos reparadores. Presentamos una arquitectura de telemetría pasiva ponderada por calidad en wPokemon v1.9.3 que acopla el análisis no intrusivo de flujos de terminal (`QualityGatesObserver`), la carga de duelos acotada por enfriamiento (`ArenaChargeTracker`) y un detector de descanso anti-burnout (`AntiBurnoutRestTracker`). A través de $N=10\,000$ evaluaciones de puertas estáticas y de terminal en Node.js v22, el análisis de resultados de comandos se ejecuta en $0{,}427\,\mu\text{s}$ de media ($p_{95}=0{,}485\,\mu\text{s}$), el escaneo de omisiones prohibidas en $1{,}140\,\mu\text{s}$ y la verificación de dependencias flotantes en $1{,}217\,\mu\text{s}$. En una ablación de *spam* de 120 *commits* durante 60 minutos, las salvaguardas de enfriamiento suprimen el $90{,}00\%$ de la carga inflada ($240$ frente a $2\,400$) y reducen los duelos espurios de $24$ a $2$, mientras que una sesión de 71 minutos regulada por calidad con una pausa de 6 minutos acumula $594$ de carga ($5$ duelos) y desbloquea la mejora pasiva de defensor `rested`.

**Palabras clave:** Puertas de Calidad de Software, Ley de Goodhart, Gamificación Pasiva, Anti-Burnout, Telemetría de Terminal, Visual Studio Code.

---

## 1. Introducción

Cuando las herramientas de productividad miden únicamente el volumen, las métricas dejan rápidamente de reflejar la calidad de la ingeniería, una manifestación clásica de la Ley de Goodhart [1]. Contar guardados de archivos o *commits* de Git en bruto fomenta *micro-commits* fragmentados, ignora fallos de *linters* o pruebas y recompensa silenciosamente las sesiones maratonianas de programación sin pausas.

Simultáneamente, imponer reglas de calidad mediante ventanas emergentes bloqueantes en el IDE destruye el flujo del desarrollador [2], [3]. Los ingenieros perciben la productividad como un progreso ininterrumpido acompañado de retroalimentación significativa [4].

Para alinear la telemetría motivacional con la higiene real del código y un ritmo sostenible, wPokemon v1.9.3 introduce tres mecanismos pasivos:

1. **Puertas de Calidad de Terminal (`QualityGatesObserver`):** Lee de forma asíncrona los flujos de salida de ejecución de *shell* en VS Code para detectar pruebas superadas, cobertura $\ge 80\%$ y puntuaciones de Pylint $\ge 9{,}3/10$, penalizando a la vez las omisiones en línea de *lint*/seguridad y las dependencias sin fijar.
2. **Carga Ponderada por Calidad (`ArenaChargeTracker`):** Sustituye los contadores planos de eventos por tiempos de enfriamiento por evento y mayores pesos para puertas verificadas de *lint* ($+30$), cobertura ($+40$) y refactorización limpia ($+35$), limitados por un enfriamiento global de duelo de 15 minutos.
3. **Salvaguarda Anti-Burnout (`AntiBurnoutRestTracker`):** Exige una pausa genuina de $5\text{--}10$ minutos tras $\ge 60$ minutos de flujo continuo antes de otorgar una mejora pasiva de defensor `rested`.

---

## 2. Trabajo Relacionado

Deterding et al. definieron la gamificación como la aplicación de elementos de juego en contextos no lúdicos [5], mientras que Hamari et al. demostraron que los resultados dependen de la alineación con el dominio [6]. Pedreira et al. cartografiaron la gamificación en ingeniería de software y observaron un fuerte sesgo hacia puntos de actividad bruta en lugar de calidad de análisis estático [7]. La teoría del flujo [8] destaca la retroalimentación oportuna sin intrusión cognitiva. A diferencia de complementos previos de IDE que cuentan *commits* a ciegas, wPokemon pondera la telemetría mediante puertas de calidad automatizadas y recompensa explícitamente los intervalos de descanso.

---

## 3. Arquitectura Propuesta y Metodología

La Fig. 1 ilustra el flujo de telemetría ponderada por calidad desde la captura del flujo de terminal hasta la persistencia en Cloudflare D1.

![Flujo de telemetría ponderada por calidad: QualityGatesObserver analiza los flujos de terminal y alimenta a ArenaChargeTracker y AntiBurnoutRestTracker, acotados por enfriamiento.](figures/fig1_quality_arch.pdf)
*Fig. 1. Flujo de telemetría ponderada por calidad: `QualityGatesObserver` analiza los flujos de terminal y alimenta a `ArenaChargeTracker` y `AntiBurnoutRestTracker`, acotados por enfriamiento.*

### 3.1 Puertas de Calidad Estáticas y de Terminal

`QualityGatesObserver` evalúa dos señales pasivas. Primero, al guardar archivos, `countForbiddenBypasses` escanea los búferes de código fuente frente a nueve expresiones regulares de supresión (p. ej., `# pylint: disable`, `# nosec`, `# noqa`, `# type: ignore`), mientras que `countFloatingRequirements` marca las entradas sin fijar en `requirements.txt`. Segundo, `parseCommandOutcome` inspecciona los flujos de salida del *shell* de terminal en busca de conjuntos de pruebas superados, porcentajes de cobertura ($\ge 80\%$) y puntuaciones de Pylint ($\ge 9{,}3$). Los archivos que superan las $200$ líneas de Python o contienen omisiones pierden las bonificaciones de refactorización limpia.

### 3.2 Carga Acotada por Enfriamiento y Anti-Burnout

Cada evento de calidad $e$ actualiza la carga de arena acotada $Q \in [0, 200]$ solo si $t - t_{\text{last}}(e) \ge \Delta_e$:

$$Q_t = \min\Big(200,\; Q_{t-1} + \text{round}\big(a_e \cdot \text{clip}(m, 0, 2)\big)\Big) \tag{1}$$

donde $a_{\text{commit}} = 20$ ($\Delta = 5\,\text{min}$) frente a $a_{\text{coverage}} = 40$ y $a_{\text{lint}} = 30$. Los duelos no pueden activarse más rápido que $\Delta_{\text{global}} = 15\,\text{min}$. De forma independiente, `AntiBurnoutRestTracker` registra la duración continua de flujo ($T_{\text{flow}} \ge 60\,\text{min}$) y desbloquea la mejora `rested` únicamente cuando el tiempo de pausa inactiva alcanza $T_{\text{break}} \ge 5\,\text{min}$.

---

## 4. Configuración Experimental e Implementación

Todas las pruebas de rendimiento se ejecutaron en Node.js v22.20.0 sobre los módulos compilados en `extension/out/quality-gates.js` y `extension/out/arena-charge.js`. Medimos $N = 10\,000$ iteraciones de `parseCommandOutcome`, `countForbiddenBypasses` y `countFloatingRequirements`. Para la ablación de *spam* de Goodhart, simulamos $120$ *commits* rápidos durante $60$ minutos ($1$ cada $30\,\text{s}$) comparando un contador ingenuo no ponderado ($+20$ por *commit*) frente a `ArenaChargeTracker`. Finalmente, simulamos una sesión de programación sostenible de $71$ minutos ($65\,\text{min}$ de flujo con pasadas periódicas de *lint*, cobertura y refactorización limpia) seguida de un descanso de $6$ minutos o una pausa de $1$ minuto.

---

## 5. Resultados y Discusión

### 5.1 Sobrecarga del Analizador de Puertas

La Tabla I presenta la latencia de ejecución por llamada a lo largo de $10\,000$ evaluaciones. Los tres analizadores de calidad se completan en aproximadamente un microsegundo o menos en $p_{95}$, garantizando cero retraso perceptible al guardar archivos o procesar fragmentos del flujo de terminal.

**Tabla I: Latencia de Evaluación de Puertas de Calidad ($N = 10\,000$)**

| Función de Puerta | Media ($\mu$s) | $p_{50}$ ($\mu$s) | $p_{95}$ ($\mu$s) | $p_{99}$ ($\mu$s) |
| :--- | :---: | :---: | :---: | :---: |
| `parseCommandOutcome` | 0,427 | 0,250 | 0,485 | 1,316 |
| `countForbiddenBypasses` | 1,140 | 0,902 | 1,487 | 2,555 |
| `countFloatingRequirements` | 1,217 | 0,891 | 1,789 | 3,421 |

### 5.2 Estudio de Ablación: Spam de Goodhart frente a Flujo Ponderado por Calidad

La Fig. 2 contrasta la explotación por *spam* de *commits* frente al ritmo regulado por calidad. Sin enfriamientos, $120$ *commits* rápidos inflan la carga a $2\,400$ y disparan $24$ duelos en una hora. Con `ArenaChargeTracker` activado, la carga acumulada por *spam* desciende a $240$ ($90{,}00\%$ de supresión) y los duelos se reducen a $2$. Por el contrario, una sesión sostenible de $71$ minutos que combina pulsos de flujo con pasadas de *lint*, cobertura y refactorización limpia obtiene legítimamente $594$ de carga ($5$ duelos). Bajo `AntiBurnoutRestTracker`, tomar un descanso de $6$ minutos tras $65$ minutos de flujo activa `rested = true`, mientras que una pausa de $1$ minuto mantiene `rested = false`.

![(a) Carga de arena bajo spam de 120 commits (Ingenuo frente a Protegido por Enfriamiento) y una sesión de 71 min regulada por calidad. (b) Latencia del analizador en microsegundos.](figures/fig2_ablation_quality.pdf)
*Fig. 2. (a) Carga de arena bajo spam de 120 commits (Ingenuo frente a Protegido por Enfriamiento) y una sesión de 71 min regulada por calidad. (b) Latencia del analizador en microsegundos.*

### 5.3 Amenazas a la Validez

Nuestro analizador de terminal se basa en concordancia mediante expresiones regulares sobre salidas estándar de herramientas (`pytest`, `pylint`, `coverage`); los envoltorios personalizados de CI que suprimen líneas de resumen requieren patrones adaptadores. Además, la ablación de *spam* modela intervalos sintéticos de *commits* en lugar de registros de desarrolladores de varios meses.

---

## 6. Declaración de Disponibilidad de Datos y Código

El código fuente, las pruebas unitarias y `bench_paper5.js` están alojados en https://github.com/wisrovi/pokemon-pets bajo Licencia Dual (PolyForm Noncommercial / AGPLv3). Reproducir la Tabla I requiere ejecutar `node` sobre `papers/paper_5_quality_gates_antiburnout/evidencias/bench_paper5.js`.

---

## 7. Impacto Social y Declaración Ética

Recompensar pausas verificadas mediante `AntiBurnoutRestTracker` desalienta activamente patrones insalubres de sobrecarga laboral (*crunch*), mientras que el análisis local de terminal mantiene los registros de compilación propietarios en la estación de trabajo del desarrollador.

---

## 8. Conclusión y Trabajo Futuro

Integrar puertas de calidad de terminal y enfriamientos anti-burnout en la telemetría pasiva del IDE suprime el $90{,}00\%$ de la manipulación por *spam* de *commits* con un coste de análisis inferior al microsegundo. El trabajo futuro evaluará multiplicadores de jefe a nivel de equipo persistidos en Cloudflare D1 a lo largo de cohortes de 4 semanas.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por las especificaciones de las puertas de QA y la infraestructura de pruebas.

---

## Referencias

[1] M. Strathern, "'Improving ratings': Audit in the British university system," *European Review*, vol. 5, no. 3, pp. 305–321, 1997.

[2] G. Mark, D. Gudith, and U. Klocke, "The cost of interrupted work: More speed and stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110.

[3] C. Parnin and S. Rugaber, "Resumption strategies for interrupted programming tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011.

[4] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software developers' perceptions of productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.

[5] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From game design elements to gamefulness: Defining gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15.

[6] J. Hamari, J. Koivisto, and H. Sarsa, "Does gamification work? -- a literature review of empirical studies on gamification," in *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034.

[7] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in software engineering -- a systematic mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.

[8] M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990.
