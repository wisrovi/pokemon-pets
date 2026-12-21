# Divulgación Progresiva Sigilosa en Superposiciones de Escritorio Transparentes: Equilibrio entre Retroalimentación Ambiental y Discreción Laboral

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, España  
wisrovi.rodriguez@gmail.com  

*Con el apoyo de wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Resumen

Los compañeros ambientales de escritorio suelen fracasar en entornos corporativos de ingeniería porque se inician por defecto con elementos visuales de alto contraste y opacidad total que interrumpen videollamadas, programación en pareja y compartición de pantalla. Invertimos este paradigma con un modelo de divulgación progresiva sigilosa (*stealth-first*) implementado en la superposición transparente en Go/Ebitengine de wPokemon (`arena-native`) y su puente en TypeScript (`arena-bridge.ts`). Por defecto, los duelos se inicializan con una opacidad de ventana de $0,15$, una escala de *sprites* de $0,50$ y una transparencia alfa del HUD de $0,20$. Los usuarios que desean mayor riqueza visual avanzan progresivamente a lo largo de cinco clics hasta alcanzar la intensidad completa ($1,00$), mientras que un sexto clic retorna de forma determinista al modo sigiloso ($0,15$), y una carga explícita `Opacity = 1.0` anula el modo sigiloso para ofrecer visibilidad completa inmediata cuando así se configura. En pruebas de rendimiento en bucle local (*loopback*) y pruebas de *endpoints* en Go, `hideNativeArena` oculta la superposición en una mediana de $0,364\text{ ms}$ ($p_{95}=1,172\text{ ms}$), `routeDuel` despacha cargas sigilosas en una mediana de $0,663\text{ ms}$ ($40/40$ enrutadas de forma nativa), las anulaciones de opacidad completa se despachan en una mediana de $0,654\text{ ms}$ y el respaldo sin conexión (*offline fallback*) se ejecuta en $0,401\text{ ms}$.

**Palabras clave:** Pantallas Ambientales, Divulgación Progresiva, Interfaces Sigilosas, Superposiciones Transparentes, Discreción Laboral, HCI.

---

## 1. Introducción

Los desarrolladores de software pasan horas diariamente en sesiones en vivo de compartición de pantalla, revisiones de código y reuniones diarias. Los *widgets* de escritorio estándar y las superposiciones de gamificación para IDE asumen pantallas privadas de un solo usuario y se lanzan a brillo y escala completos [1], [2]. Cuando una batalla animada aparece inesperadamente al $100\%$ de opacidad durante una demostración ante un cliente, el desarrollador sufre fricción social inmediata y pierde la concentración [3], [4].

En lugar de obligar a los usuarios a buscar una casilla de «modo sigiloso» después de que ocurra una interrupción, wPokemon v1.9.3 invierte el estado por defecto: *sigilo primero, revelación bajo demanda*. Cada duelo en superposición comienza de forma ultradiscreta a menos que se revele explícitamente o se anule mediante configuración, alineándose con las heurísticas de pantallas ambientales para ofrecer conciencia periférica sin intrusión visual [5].

Nuestras contribuciones son:
1. Una máquina de estados cerrada de divulgación progresiva en 6 clics (`advanceRevealStep`) que acopla la opacidad de ventana, la escala de *sprites* y el canal alfa del HUD.
2. Una anulación explícita no sigilosa (`Opacity >= 0.99`) y un ocultamiento de pánico de una sola llamada (`hideNativeArena`) verificados mediante pruebas en Go y Node.js.
3. Perfilado de latencia de extremo a extremo del enrutamiento de cargas sigilosas y respaldo determinista sin conexión a lo largo de $101$ despachos medidos.

---

## 2. Trabajos Relacionados

Mankoff et al. establecieron directrices heurísticas para pantallas ambientales, enfatizando transiciones discretas y baja distracción periférica [5]. Tanto el modelo de flujo de Csikszentmihalyi [6] como el estudio de productividad de desarrolladores de Meyer et al. [7] subrayan que las herramientas deben preservar la atención ininterrumpida. Aunque investigaciones previas sobre gamificación evalúan puntos de compromiso [1], [8], la discreción laboral para superposiciones transparentes de escritorio ha recibido escasa formalización.

---

## 3. Arquitectura Propuesta y Metodología

La Figura 1 resume las transiciones de estado entre la inicialización sigilosa, los clics progresivos, el ocultamiento de pánico y el reinicio cíclico.

![Máquina de estados de divulgación progresiva sigilosa en arena-native: inicia con opacidad 0,15, revela durante los clics 1–5, reinicia en el clic 6 y se oculta en 0,364 ms mediante POST /hide.](figures/fig1_stealth_state.pdf)  
*Figura 1: Máquina de estados de divulgación progresiva sigilosa en `arena-native`: inicia con opacidad $0,15$, revela durante los clics $1\text{--}5$, reinicia en el clic $6$ y se oculta en $0,364\text{ ms}$ mediante `POST /hide`.*

### 3.1 Interpolación Lineal y Reinicio Cíclico (`advanceRevealStep`)

Dado un conteo de clics $c \in \{0,1,2,3,4,5\}$ (con $c > 5$ retornando de forma determinista a $c = 0$) y una escala objetivo acotada $s_{\text{target}} \in [0,75;\, 2,20]$, el factor de revelación normalizado $t = c / 5,0$ controla simultáneamente tres parámetros visuales acoplados:

$$\text{scale}(t) = 0,50 + t \cdot (s_{\text{target}} - 0,50) \quad (1)$$

$$\text{opacity}(t) = 0,15 + t \cdot (1,00 - 0,15) \quad (2)$$

$$\alpha_{\text{HUD}}(t) = 0,20 + t \cdot 0,80 \quad (3)$$

Cuando un usuario configura `nativeArenaStealth = false` (`duel.Opacity >= 0.99`), el inicializador establece $c = 5$ de inmediato, de modo que la visibilidad completa requiere cero clics.

---

## 4. Configuración Experimental e Implementación

Evaluamos la máquina de estados y el plano de control HTTP utilizando `papers/paper_7_stealth_progressive_disclosure/evidencias/bench_paper7.js` junto con la suite en Go `TestNativeArenaEndpoints` en `arena-native`. En primer lugar, verificamos las salidas exactas de `advanceRevealStep` a lo largo de los clics $0\text{--}6$ ($s_{\text{target}}=1,0$). En segundo lugar, medimos la latencia de `hideNativeArena` ($N=60$ llamadas) y el despacho de cargas sigilosas de `routeDuel` ($N=40$ llamadas en línea más respaldo sin conexión) sobre HTTP en bucle local en Node.js v22.20.0.

---

## 5. Resultados y Discusión

### 5.1 Curva de Divulgación Progresiva

La Tabla I y la Figura 2 documentan cada paso discreto del ciclo de 6 clics. En $c=0$, los *sprites* se renderizan a mitad de escala ($0,50$) y $15\%$ de opacidad, manteniendo el texto y los efectos de batalla apenas perceptibles en pantallas compartidas. Cada clic incrementa la opacidad en $+0,17$, alcanzando claridad total ($1,00$) en $c=5$, antes de que el clic $6$ regrese instantáneamente al modo sigiloso ($c=0$).

**Tabla I: Planificación de Revelación Progresiva Sigilosa ($s_{\text{target}} = 1,0$)**

| Clic Entrada | Paso $c$ | Escala *Sprite* | Opacidad | Alfa HUD |
| :---: | :---: | :---: | :---: | :---: |
| 0 (Por defecto) | 0 | 0,50 | 0,15 | 0,20 |
| 1 | 1 | 0,60 | 0,32 | 0,36 |
| 2 | 2 | 0,70 | 0,49 | 0,52 |
| 3 | 3 | 0,80 | 0,66 | 0,68 |
| 4 | 4 | 0,90 | 0,83 | 0,84 |
| 5 (Completo) | 5 | 1,00 | 1,00 | 1,00 |
| 6 (Reinicio) | 0 | 0,50 | 0,15 | 0,20 |

![Progresión acoplada de la opacidad de ventana, escala de sprites y alfa del HUD a lo largo de los clics 0–6 con reinicio cíclico determinista.](figures/fig2_reveal_curve.pdf)  
*Figura 2: Progresión acoplada de la opacidad de ventana, escala de *sprites* y alfa del HUD a lo largo de los clics $0\text{--}6$ con reinicio cíclico determinista.*

### 5.2 Estudio de Ablación: Sigilo Primero vs. Anulación de Opacidad Completa

La Tabla II compara la inicialización sigilosa por defecto frente a la anulación explícita `Opacity = 1.0` y el respaldo sin conexión. Ambos modos en línea enrutan $40/40$ duelos de forma nativa con una latencia mediana submilisegundo ($0,663\text{ ms}$ en modo sigiloso frente a $0,654\text{ ms}$ con opacidad completa), confirmando que la discreción laboral impone una penalización de enrutamiento nula mientras reduce la huella visual inicial al $15\%$ de opacidad y una escala de *sprites* de $0,50$.

**Tabla II: Ablación de Modos de Inicialización ($N = 40$ En Línea, $1$ Sin Conexión)**

| Modo | Opacidad Inic. | Escala | Clics Comp. | Ruta $p_{50}$ / $p_{95}$ |
| :--- | :---: | :---: | :---: | :---: |
| Sigilo por Defecto | 0,15 | 0,50 | 5 | $0,663$ / $1,224\text{ ms}$ |
| Anulación No Sigilosa | 1,00 | 1,00 | 0 | $0,654$ / $0,818\text{ ms}$ |
| Respaldo Sin Conexión | -- | -- | -- | $0,401\text{ ms}$ (1/1) |

### 5.3 Latencia del Plano de Control y Respaldo

Las pruebas de *endpoints* en Go (`TestNativeArenaEndpoints`) pasaron sin caché en $0,002\text{ s}$ (`bench_paper7.json`). Sobre HTTP en bucle local, `hideNativeArena` ocultó las superposiciones activas en $p_{50}=0,364\text{ ms}$ ($\text{media}=0,593\text{ ms}$, $p_{95}=1,172\text{ ms}$, $p_{99}=9,557\text{ ms}$). Por su parte, `routeDuel` despachó $40/40$ cargas sigilosas en $p_{50}=0,663\text{ ms}$ ($\text{media}=0,703\text{ ms}$, $p_{95}=1,224\text{ ms}$, $p_{99}=1,501\text{ ms}$), $40/40$ cargas no sigilosas en $p_{50}=0,654\text{ ms}$ ($\text{media}=0,632\text{ ms}$, $p_{95}=0,818\text{ ms}$, $p_{99}=0,942\text{ ms}$), y recurrió al ejecutor dentro del jardín en $0,401\text{ ms}$ cuando estaba desconectado ($1/1$ invocado).

### 5.4 Amenazas a la Validez

Los tiempos sobre HTTP en bucle local aíslan el despacho en el plano de control en lugar de la latencia de repintado del compositor X11/Win32, y la discreción laboral percibida durante videollamadas en vivo queda pendiente de cuantificarse en el estudio longitudinal de cohorte.

---

## 6. Declaración de Disponibilidad de Datos y Código

Todo el código fuente, las pruebas en Go y `bench_paper7.js` están alojados en https://github.com/wisrovi/pokemon-pets bajo Licencia Dual (PolyForm Noncommercial / AGPLv3).

---

## 7. Declaración de Impacto Social y Ética

Establecer por defecto las superposiciones ambientales a una opacidad de $0,15$ protege la privacidad del desarrollador durante comparticiones de pantalla imprevistas, al tiempo que otorga a los usuarios un control explícito y reversible sobre la prominencia visual.

---

## 8. Conclusión y Trabajo Futuro

La divulgación progresiva sigilosa combina seguridad laboral a opacidad de $0,15$ con un ciclo de revelación de 6 clics y un ocultamiento de pánico submilisegundo ($0,364\text{ ms}$). El trabajo futuro integrará detección automática de aplicaciones de reunión del sistema operativo (p. ej., bloqueos activos de micrófono o captura de pantalla) para fijar automáticamente la opacidad en $0,15$.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por el apoyo en las pruebas de superposición multiplataforma.

---

## Referencias

1. Ó. Pedreira, F. García, N. R. Brisaboa, y M. Piattini, «Gamification in Software Engineering -- A Systematic Mapping», *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.
2. S. Deterding, D. Dixon, R. Khaled, y L. Nacke, «From Game Design Elements to Gamefulness: Defining Gamification», en *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15, doi: 10.1145/2181037.2181040.
3. G. Mark, D. Gudith, y U. Klocke, «The Cost of Interrupted Work: More Speed and Stress», en *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.
4. C. Parnin y S. Rugaber, «Resumption Strategies for Interrupted Programming Tasks», *Software Quality Journal*, vol. 19, n.º 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.
5. J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, y M. G. Ames, «Heuristic Evaluation of Ambient Displays», en *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176, doi: 10.1145/642611.642642.
6. M. Csikszentmihalyi, *Flow: The Psychology of Optimal Experience*. Harper & Row, 1990, isbn: 978-0060920432.
7. A. N. Meyer, T. Fritz, G. C. Murphy, y T. Zimmermann, «Software Developers' Perceptions of Productivity», en *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.
8. J. Hamari, J. Koivisto, y H. Sarsa, «Does Gamification Work? -- A Literature Review of Empirical Studies on Gamification», en *Proceedings of the 47th Hawaii International Conference on System Sciences (HICSS)*, 2014, pp. 3025–3034, doi: 10.1109/HICSS.2014.377.
