# Indexación de Obstáculos Multicapa en Caché por Fotograma y Búsqueda de Rutas A* Acotada para Lienzos IDE Multientidad

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Afiliación:** AI Leader & Solutions Architect, wisrovi-suit, Badajoz, Extremadura, España  
**Correo:** wisrovi.rodriguez@gmail.com  
**Agradecimiento:** Respaldado por wisrovi-suit (`https://github.com/wisrovi/w-cli`).

---

## Resumen

Los lienzos en barras laterales de IDE en tiempo real alojan decenas de entidades animadas autónomas que comparten disposiciones densas de decoración dentro de un webview de navegador. Recalcular las cajas delimitadoras de obstáculos por cada entidad en cada ciclo de animación genera un trabajo geométrico redundante de orden $O(N \cdot D)$ que compite con el hilo del editor del desarrollador. Presentamos el subsistema de indexación de obstáculos multicapa en caché por fotograma y búsqueda de rutas A* acotada de wPokemon (`Navigation` en `navigation.js` y `runtime.js`), que separa la extracción de obstáculos en tres capas de locomoción—Tierra ($144$ rectángulos), Agua ($61$) y Vuelo ($19$) a través de $180$ decoraciones de escena—con exenciones de transitabilidad sobre puentes. A lo largo de $100$ fotogramas medidos con $12$ entidades activas en Node.js v22.20.0, el almacenamiento en caché de obstáculos por fotograma reduce las invocaciones a `getObstacleRects` en un $75\%$ ($1{,}200 \rightarrow 300$ llamadas) y disminuye el coste de extracción de obstáculos por fotograma de $577.21\,\mu\text{s}$ de media ($p_{95}=1{,}224.25\,\mu\text{s}$) a $118.33\,\mu\text{s}$ de media ($p_{95}=204.54\,\mu\text{s}$), logrando una aceleración de $4.88\times$. A lo largo de $200$ consultas en cuadrícula, A* acotado resuelve el $100\%$ de las rutas en $3{,}813.68\,\mu\text{s}$ de media ($p_{95}=4{,}842.42\,\mu\text{s}$).

**Palabras clave:** Búsqueda de Rutas A*, Indexación Espacial, Caché por Fotograma, Simulación Canvas 2D, Evitación de Obstáculos, Extensiones de IDE.

---

## I. Introducción

Los entornos de desarrollo interactivos deben preservar una respuesta fluida del editor mientras ejecutan extensiones visuales secundarias [1], [2]. En wPokemon, entidades autónomas recorren un jardín decorado poblado con muros, estanques, puentes, árboles y edificios. Dado que las especies terrestres, acuáticas y voladoras obedecen reglas de desplazamiento distintas—por ejemplo, las especies acuáticas nadan sobre casillas de agua mientras que las especies terrestres tratan el agua como infranqueable salvo que un puente se superponga—los mapas de colisión compartidos ingenuos bloquean movimientos válidos u obligan a cada entidad a reconstruir filtros geométricos de forma independiente en cada fotograma.

## II. Motivación y Planteamiento del Problema

Considérese una escena con $D=180$ decoraciones colocadas y $N=12$ entidades activas renderizadas por ciclo. Evaluar las cajas de apoyo de los obstáculos y las exenciones por especie dentro del paso de actualización de cada entidad ejecuta $N \times D$ comprobaciones geométricas por fotograma ($1{,}200$ llamadas a `getObstacleRects` en $100$ fotogramas). Eliminar este trabajo redundante requiere almacenar en caché las proyecciones de obstáculos por clase de locomoción una vez por fotograma, manteniendo la planificación de rutas A* acotada en tamaño de cuadrícula para que la búsqueda de caminos nunca bloquee el renderizado [3].

## III. Trabajo Relacionado

Hart, Nilsson y Raphael [4] establecieron el algoritmo de búsqueda en grafos A*, demostrando su admisibilidad y expansión óptima de nodos bajo heurísticas consistentes. Podlipnig y Böszörményi [5] revisan principios de reemplazo en caché basados en recencia aplicables cuando el conjunto de trabajo geométrico permanece estable durante ventanas temporales cortas.

Dentro de la literatura de wPokemon, el Artículo 3 [6] introduce el bucle general de simulación en Canvas 2D y las máquinas de estados de comportamiento. Este artículo proporciona una formalización enfocada y una ablación cuantitativa de la indexación espacial por capas (`land`, `water`, `flying`) y la búsqueda de rutas A* acotada en cuadrícula implementadas en `extension/media/core/navigation.js`.

## IV. Arquitectura y Diseño

La tubería de navegación desacopla la extracción geométrica de la búsqueda de rutas:

1. **Particionado por Capas de Locomoción:** Cada entidad se asigna de forma determinista a uno de tres perfiles de obstáculos (`land`, `water`, `flying`) mediante los conjuntos de consulta `WATER_SPECIES` y `FLYING_SPECIES`.
2. **Proyección de Caja de Apoyo (`getFootBox`):** Las decoraciones exponen cajas de colisión compactas en contacto con el suelo en lugar de rectángulos completos del sprite, permitiendo que los compañeros caminen detrás de tejados altos o copas de árboles de forma natural.
3. **Exenciones de Transitabilidad en Puentes:** Los rectángulos de agua superpuestos por elementos de puente quedan exentos para el movimiento terrestre, creando cruces válidos sin dividir manualmente las casillas de agua.
4. **Caché a Nivel de Fotograma:** `runtime.js` calcula como máximo tres listas de obstáculos por fotograma (una por cada capa de locomoción activa) y las reutiliza entre todas las $N$ entidades.

## V. Detalles de Implementación

En `extension/media/core/navigation.js`, `getObstacleRects(speciesKey, placedDecorations)` recorre los elementos colocados, calcula la caja de apoyo de cada elemento mediante `getFootBox()`, aplica las reglas de agua/puente según la clase de locomoción y devuelve rectángulos de obstáculos alineados a los ejes. Cuando una entidad solicita un punto de paso lejano, A* acotado cuantiza el jardín en celdas discretas de cuadrícula de $16\,\text{px}$, marca como infranqueables las celdas que intersecan obstáculos y expande vecinos usando distancia Manhattan $h(n) = |x_n - x_g| + |y_n - y_g|$ [4].

## VI. Configuración Experimental

Todas las mediciones se ejecutaron directamente en Node.js v22.20.0 importando el módulo real `extension/media/core/navigation.js` sobre un jardín denso de $180$ decoraciones ($144$ obstáculos de tierra, $61$ de agua y $19$ de vuelo) y $12$ entidades de locomoción mixta:

- **Ablación de extracción de obstáculos ($100$ fotogramas):** Comparación directa entre llamadas a `getObstacleRects` por entidad ($1{,}200$ llamadas totales) y caché por capa por fotograma ($300$ llamadas totales).
- **Banco de pruebas A* acotado ($200$ consultas):** $200$ consultas de búsqueda de rutas sobre la cuadrícula densa de $180$ decoraciones midiendo percentiles de latencia mediante `process.hrtime.bigint()` y tasa de finalización de rutas.

## VII. Resultados y Análisis Cuantitativo

La Tabla I y la Fig. 1 resumen la ablación de extracción por fotograma y los tiempos de A*. El almacenamiento en caché por fotograma reduce el coste medio de extracción de obstáculos por fotograma de $577.21\,\mu\text{s}$ ($p_{50}=464.89\,\mu\text{s}$, $p_{95}=1{,}224.25\,\mu\text{s}$, $p_{99}=1{,}751.25\,\mu\text{s}$) a $118.33\,\mu\text{s}$ ($p_{50}=111.21\,\mu\text{s}$, $p_{95}=204.54\,\mu\text{s}$, $p_{99}=219.43\,\mu\text{s}$), logrando una aceleración de $4.88\times$ y una reducción de llamadas del $75\%$. A lo largo de $200$ consultas A* en la escena de $180$ decoraciones, el $100\%$ de las rutas se resolvió con éxito en $3{,}813.68\,\mu\text{s}$ de media ($p_{50}=3{,}724.31\,\mu\text{s}$, $p_{95}=4{,}842.42\,\mu\text{s}$, $p_{99}=6{,}571.43\,\mu\text{s}$).

**Tabla I: Ablación de Caché de Obstáculos (100 Fotogramas) y Latencia A* Acotada (Node.js v22.20.0)**

| Carga de Trabajo | Media ($\mu\text{s}$) | $p_{50}$ ($\mu\text{s}$) | $p_{95}$ ($\mu\text{s}$) | $p_{99}$ ($\mu\text{s}$) |
| :--- | ---: | ---: | ---: | ---: |
| Sin Caché (1,200 llamadas) | 577.21 | 464.89 | 1224.25 | 1751.25 |
| Caché Fotograma (300 llamadas) | 118.33 | 111.21 | 204.54 | 219.43 |
| Consulta Cuadrícula A* ($n=200$) | 3813.68 | 3724.31 | 4842.42 | 6571.43 |

![Ablación de indexación de obstáculos por fotograma: el almacenamiento en caché por capa logra una aceleración de 4.88x y un 75% menos de llamadas.](figures/p13_obstacle_cache_ablation.pdf)  
*Fig. 1. Ablación de indexación de obstáculos por fotograma: el almacenamiento en caché por capa logra una aceleración de $4.88\times$ y un $75\%$ menos de llamadas.*

## VIII. Estudio de Ablación

La Fig. 2 ilustra la cardinalidad de obstáculos multicapa en la disposición de $180$ decoraciones ($144$ tierra, $61$ agua, $19$ vuelo) junto con la latencia de consulta A*. Dado que las entidades voladoras ignoran los elementos de tierra y agua mientras que las acuáticas atraviesan estanques, particionar en $3$ capas en caché reduce el trabajo por fotograma de $O(N \cdot D)$ a $O(3 \cdot D)$ con independencia del número de entidades $N$. Al escalar el número de entidades por encima de $12$, la aceleración crece proporcionalmente a $N / 3$.

![Cardinalidades de obstáculos por capa de locomoción (144 tierra, 61 agua, 19 vuelo) y latencia de consulta A* acotada (n=200, 100% de éxito).](figures/p13_astar_layer_and_latency.pdf)  
*Fig. 2. Cardinalidades de obstáculos por capa de locomoción ($144$ tierra, $61$ agua, $19$ vuelo) y latencia de consulta A* acotada ($n=200$, $100\%$ de éxito).*

## IX. Caso de Estudio: Navegación en Jardín de Terreno Mixto

Durante una sesión de programación activa, un compañero terrestre busca una casa de descanso separada por un estanque y un puente de madera. Usando la lista de obstáculos `land` almacenada en caché por fotograma ($144$ rectángulos), `Navigation` excluye las casillas de agua superpuestas por el elemento del puente, permitiendo a A* trazar la ruta a través del puente en menos de $4.9\,\text{ms}$ en $p_{95}$, mientras que un compañero volador en el mismo fotograma utiliza la capa `flying` de $19$ rectángulos para desplazarse directamente por encima.

## X. Amenazas a la Validez

**Validez interna:** Las consultas de referencia se ejecutaron en Node.js v22.20.0 sin sobrecarga de pintado de Canvas del navegador, aislando el tiempo puro de búsqueda de rutas y extracción geométrica.  
**Validez externa:** La resolución de la cuadrícula A* (celdas de $16\,\text{px}$) intercambia precisión sub-casilla por una latencia $p_{95}$ predecible inferior a $5\,\text{ms}$; los huecos muy estrechos menores a $16\,\text{px}$ entre decoraciones colocadas por el usuario se tratan como pasos cerrados.

## XI. Impacto Amplio y Consideraciones Éticas

Desacoplar el coste de búsqueda de rutas espaciales respecto a la población de entidades mantiene las animaciones secundarias de la barra lateral dentro de una fracción mínima de un presupuesto de fotograma de $16.6\,\text{ms}$, evitando retardos en el editor y consumo excesivo de batería en portátiles de desarrolladores.

## XII. Limitaciones y Trabajo Futuro

Incluso con caché a nivel de fotograma, reconstruir las $3$ listas de capas en cada ciclo puede omitirse siempre que las decoraciones colocadas no hayan mutado desde el fotograma anterior, introduciendo invalidación por bandera de modificación ante eventos de edición de decoraciones para llevar el coste de extracción en estado estacionario cerca de cero.

## XIII. Conclusión

La indexación de obstáculos multicapa en caché por fotograma en wPokemon reduce las llamadas geométricas por fotograma en un $75\%$ ($1{,}200 \rightarrow 300$) y alcanza una aceleración de $4.88\times$ ($577.21\,\mu\text{s} \rightarrow 118.33\,\mu\text{s}$) con $12$ entidades y $180$ decoraciones, mientras que A* acotado de $16\,\text{px}$ resuelve el $100\%$ de las consultas en $3.81\,\text{ms}$ de media.

## Referencias

[1] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, pp. 19–29, 2014. DOI: `10.1145/2635868.2635892`  
[2] G. Mark, D. Gudith, and U. Klocke, "The Cost of Interrupted Work: More Speed and Stress," *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, pp. 107–110, 2008. DOI: `10.1145/1357054.1357072`  
[3] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011. DOI: `10.1007/s11219-010-9104-9`  
[4] P. E. Hart, N. J. Nilsson, and B. Raphael, "A Formal Basis for the Heuristic Determination of Minimum Cost Paths," *IEEE Transactions on Systems Science and Cybernetics*, vol. 4, no. 2, pp. 100–107, 1968. DOI: `10.1109/TSSC.1968.300136`  
[5] S. Podlipnig and L. Böszörményi, "A Survey of Web Cache Replacement Strategies," *ACM Computing Surveys*, vol. 35, no. 4, pp. 374–398, 2003. DOI: `10.1145/954339.954341`  
[6] W. S. Rodriguez Villamizar, "wPokemon Paper 3: Deterministic Multi-Entity Sprite Simulation and A* Garden Engine for IDE Sidebars," Preprint, wisrovi/pokemon-pets, 2026. URL: `https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_3_canvas_engine_ai`
