# Descarga de Física de Partículas desde Webviews de IDE: Una Arquitectura Híbrida WebGL2 y Demonio Nativo con Degradación Sigilosa en Tiempo Real

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, España  
wisrovi.rodriguez@gmail.com  

*Financiado por wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Resumen

Los Webviews aislados (sandboxed) de los IDE se ejecutan dentro de procesos de renderizado Electron junto con el resaltado de sintaxis, los servidores de lenguaje y los búferes de terminal. Renderizar animaciones con alta densidad de partículas o física de combate en tiempo real dentro de un Webview Canvas 2D consume presupuesto de fotogramas e induce tirones en el editor. Presentamos una arquitectura de renderizado híbrida para wPokemon que separa el jardín ambiental WebGL2 de un demonio nativo ligero de combate (`wpokemon-arena`), al tiempo que soporta degradación visual instantánea (`Stealth Mode`) para entornos de oficina y compartición de pantalla. En benchmarks con Chromium sin cabeza ($N=120$ fotogramas por carga), WebGL2 reduce el tiempo medio por fotograma bajo carga pesada ($150$ entidades, $500$ partículas) de $0.144\,\text{ms}$ (Canvas 2D) a $0.029\,\text{ms}$ (aceleración de $4.97\times$), mientras que Stealth Mode reduce el tiempo de fotograma a $0.004\,\text{ms}$. Por su parte, el demonio nativo `wpokemon-arena` ocupa $6.08\,\text{MiB}$ de RSS y responde a sondas de salud en $0.294\,\text{ms}$ en la mediana ($p_{95}=1.227\,\text{ms}$), degradando de forma elegante a duelos dentro del jardín cuando está ausente.

**Palabras clave:** WebGL2, Canvas 2D, Descarga Nativa, Webviews de IDE, Interfaces Sigilosas, Perfilado de Tiempo de Fotograma.

---

## 1. Introducción

Las extensiones de Visual Studio Code renderizan interfaces gráficas personalizadas dentro de Webviews aislados mediante iframes. Dado que dichos Webviews comparten presupuestos de GPU y compositor con el renderizador principal de Electron, los bucles ingenuos en Canvas 2D con cientos de partículas con mezcla alfa provocan caídas de fotogramas cuando los usuarios desplazan archivos fuente o inspeccionan diferencias.

Una segunda restricción práctica surge en equipos corporativos de ingeniería: los desarrolladores cambian de contexto con frecuencia [1], sufren un retardo medible de reanudación tras las interrupciones [2] y comparten pantalla durante reuniones diarias y programación en pareja. Los efectos llamativos de combate o las etiquetas flotantes dentro de una barra lateral del IDE se convierten en una distracción visual inmediata [3], [4].

Resolvemos ambos problemas en wPokemon mediante dos mecanismos:

1. **Descarga Híbrida:** El renderizado ambiental del jardín se ejecuta sobre un pipeline de quads WebGL2, mientras que las batallas intensivas de arena se enrutan a través de `ArenaBridge` por HTTP en loopback hacia un demonio nativo (`wpokemon-arena`), con respaldo automático dentro del jardín cuando no hay ningún binario instalado.
2. **Degradación Sigilosa en Tiempo Real:** Un solo clic sobre un combatiente o un conmutador en la barra de herramientas atenúa y vuelve translúcidos los efectos visuales, reduce el tamaño de los sprites y lleva la emisión de partículas a cero.

---

## 2. Trabajos Relacionados

Horak et al. compararon SVG, HTML5 Canvas y WebGL en cargas de grafos de gran tamaño, demostrando que Canvas 2D escala deficientemente a medida que aumenta el número de primitivas, mientras que WebGL mantiene tasas de fotogramas interactivas [5]. Mobeen y Feng establecieron de forma similar a WebGL como una capa viable acelerada por hardware dentro de entornos aislados de navegador [6]. En el ámbito de la interacción persona-ordenador (HCI), Mankoff et al. enfatizaron la discreción periférica para pantallas ambientales [4]. Las extensiones previas de gamificación para IDE [7], [8] dependen exclusivamente de bucles DOM o Canvas 2D dentro del Webview; wPokemon es la primera en combinar renderizado ambiental WebGL2 con descarga opcional a un demonio nativo y degradación sigilosa en tiempo real.

---

## 3. Arquitectura Propuesta y Metodología

La Figura 1 representa la topología de enrutamiento gestionada por `ArenaBridge` (`extension/src/arena-bridge.ts`).

![Arquitectura de renderizado híbrida](figures/fig1_hybrid_arch.pdf)  
*Figura 1: Arquitectura de renderizado híbrida: `ArenaBridge` enruta las batallas hacia `wpokemon-arena` ($6.08\,\text{MiB}$ RSS) cuando está saludable, o recurre al jardín WebGL2.*

### 3.1 Jardín WebGL2 y Degradación Sigilosa

El jardín de la barra lateral agrupa sprites de entidades, uniformes de gradación de color día-noche y shaders de reflejo en el agua en búferes de vértices dinámicos (`GL_DYNAMIC_DRAW`), minimizando las llamadas de dibujo del Webview entre capas de mosaicos y compañeros animados. Cuando se activa `Stealth Mode`, los emisores de partículas se detienen ($P = 0$), las placas de nombre se vuelven translúcidas, la escala de los sprites se contrae y la intensidad visual del combate se atenúa de inmediato sin interrumpir el estado subyacente de la simulación ni los temporizadores de recompensa.

### 3.2 Enrutamiento al Demonio Nativo y Respaldo Elegante

Antes de despachar una carga de batalla, `checkNativeArenaHealth` sondea el punto final HTTP en loopback configurado (`/health`) con un tiempo de espera corto acotado. Cuando el demonio independiente en Go/Ebitengine (`wpokemon-arena`) responde saludable, `routeDuel` serializa la lista de combatientes, los modificadores de golpe crítico de la IA y las banderas de sigilo en una carga JSON y descarga la física y el renderizado fuera de Electron. Si el demonio está ausente o inaccesible—por ejemplo, dentro de contenedores `code-server` sin cabeza y sin binarios locales—el enrutador recurre de forma determinista al bucle de duelo WebGL2 dentro del jardín para que el progreso del combate nunca se detenga.

---

## 4. Configuración Experimental e Implementación

Evaluamos ambos subsistemas en un host Linux Intel Core i7-9700F de 8 núcleos. En primer lugar, medimos la latencia de comprobación de salud en loopback ($N=40$ sondas) y el tamaño de conjunto residente (`RSS`) del binario activo `wpokemon-arena` en el puerto `47840`. En segundo lugar, construimos un benchmark reproducible en Chromium sin cabeza (backend WebGL2 ANGLE SwiftShader, viewport de $960\times 540$, $N=120$ fotogramas por escenario) comparando Canvas 2D frente a WebGL2 en cuatro cargas de entidades y partículas: Stealth ($20\text{e}, 0\text{p}$), Light ($20\text{e}, 50\text{p}$), Medium ($60\text{e}, 200\text{p}$) y Heavy ($150\text{e}, 500\text{p}$).

---

## 5. Resultados y Discusión

### 5.1 Huella del Demonio Nativo y Latencia IPC

El proceso activo `wpokemon-arena` consumió únicamente $6,224\,\text{KiB}$ ($6.08\,\text{MiB}$) de memoria RSS. A lo largo de $40$ sondas de salud, `checkNativeArenaHealth` alcanzó $p_{50}=0.294\,\text{ms}$, $media=0.611\,\text{ms}$, $p_{95}=1.227\,\text{ms}$ y $p_{99}=9,666\,\text{ms}$, confirmando una sobrecarga de enrutamiento mediana inferior al milisegundo antes del despacho de la batalla.

### 5.2 Estudio de Ablación: Canvas 2D vs. WebGL2 vs. Stealth

La Tabla 1 y la Figura 2 muestran el escalado del tiempo de fotograma entre cargas de trabajo. Bajo carga pesada de partículas ($150$ entidades, $500$ partículas), el tiempo medio de fotograma en Canvas 2D asciende a $0.144\,\text{ms}$ ($p_{99}=0.600\,\text{ms}$), mientras que WebGL2 se mantiene en $0.029\,\text{ms}$ ($4.97\times$ más rápido). Activar Stealth Mode ($0$ partículas) recorta el tiempo medio de fotograma en WebGL2 a $0.004\,\text{ms}$ ($7.25\times$ por debajo de WebGL2 pesado y $36\times$ por debajo de Canvas 2D pesado).

*Tabla 1: Ablación de Tiempo de Fotograma del Webview ($N = 120$ Fotogramas)*

| Escenario | Media C2D | $p_{99}$ C2D | Media WebGL2 | $p_{99}$ WebGL2 |
| :--- | :---: | :---: | :---: | :---: |
| Stealth (20e, 0p) | 0.011 ms | 0.100 ms | 0.004 ms | 0.100 ms |
| Light (20e, 50p) | 0.031 ms | 0.100 ms | 0.016 ms | 0.200 ms |
| Medium (60e, 200p) | 0.046 ms | 0.200 ms | 0.016 ms | 0.100 ms |
| Heavy (150e, 500p) | 0.144 ms | 0.600 ms | 0.029 ms | 0.300 ms |

### 5.3 Amenazas a la Validez y Limitaciones

Nuestro microbenchmark de Webview evalúa un proxy sintético de partículas `GL_POINTS` bajo ANGLE SwiftShader en lugar de atlas completos de sprites con textura en GPUs discretas, y el temporizador `performance.now()` de Chromium redondea a una granularidad de $0.1\,\text{ms}$ (produciendo $p_{50}=0\,\text{ms}$ en fotogramas inferiores a una décima de milisegundo). En consecuencia, las razones relativas de aceleración entre Canvas 2D y WebGL2 se mantienen bajo rasterización por software, mientras que los tiempos absolutos de fotograma en GPUs por hardware pueden ser aún menores.

![Ablación de tiempo medio de fotograma](figures/fig2_render_ablation.pdf)  
*Figura 2: Tiempo medio de fotograma (ms) en cargas Stealth, Light, Medium y Heavy de entidades/partículas comparando Canvas 2D y WebGL2.*

---

## 6. Declaración de Disponibilidad de Datos y Código

Todo el código fuente, los módulos puente y el benchmark de Chromium (`evidencias/bench_paper3.js`) están publicados en https://github.com/wisrovi/pokemon-pets bajo Doble Licencia (PolyForm Noncommercial / AGPLv3).

---

## 7. Declaración de Impacto Amplio y Ética

Descargar gráficos de combate pesados y ofrecer un Modo Sigiloso instantáneo permite a los desarrolladores utilizar herramientas motivacionales en entornos laborales profesionales sin riesgo de incomodidad durante comparticiones de pantalla ni agotamiento de la batería del portátil por bucles Canvas 2D sin estrangulamiento.

---

## 8. Conclusión y Trabajo Futuro

Combinar un renderizador WebGL2 en la barra lateral con un demonio nativo de arena opcional de $6.08\,\text{MiB}$ y degradación sigilosa en tiempo real mantiene los tiempos de fotograma del IDE por debajo del milisegundo incluso bajo cargas de $500$ partículas. El trabajo futuro evaluará shaders de cómputo WebGPU para la simulación de agua del terreno.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por la infraestructura de pruebas.

---

## Referencias

[1] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software developers' perceptions of productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.

[2] C. Parnin and S. Rugaber, "Resumption strategies for interrupted programming tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011.

[3] G. Mark, D. Gudith, and U. Klocke, "The cost of interrupted work: More speed and stress," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110.

[4] J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic evaluation of ambient displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176.

[5] T. Horak, U. Kister, and R. Dachselt, "Comparing rendering performance of common web technologies for large graphs," *IEEE Transactions on Visualization and Computer Graphics*, 2018.

[6] M. M. Mobeen and L. Feng, "High-performance volume rendering on the ubiquitous webgl platform," in *IEEE 14th International Conference on High Performance Computing and Communication (HPCC)*, 2012, pp. 381–388.

[7] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in software engineering -- a systematic mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.

[8] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From game design elements to gamefulness: Defining gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15.
