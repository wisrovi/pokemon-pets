# Caché Perezoso de Activos Direccionado por Contenido y Aislamiento CSP en Webviews para Extensiones de IDE con Catálogo Extendido

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, España  
wisrovi.rodriguez@gmail.com  

*Respaldado por wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).*

---

## Resumen

Empaquetar cientos de activos de *sprites* animados directamente en el instalador de una extensión de IDE infla el tamaño de distribución VSIX, incrementa la sobrecarga de activación y ralentiza las actualizaciones en el mercado de extensiones. Por el contrario, descargar *sprites* remotos directamente desde un *webview* sin aislamiento expone a los usuarios a inyecciones de origen cruzado y a tormentas de red redundantes. Presentamos la arquitectura de caché perezoso de *sprites* direccionado por contenido y aislamiento mediante Política de Seguridad de Contenido (CSP) de wPokemon (`SpriteCache` y `WebViewProvider`), que mantiene el archivo VSIX empaquetado en $3{,}508{,}532\,\text{bytes}$ ($3.35\,\text{MiB}$) mientras indexa $480$ especies del catálogo extendido bajo demanda. En Node.js v22.20.0, la deduplicación de promesas en vuelo colapsa $20$ solicitudes concurrentes para un mismo *sprite* no almacenado en caché en $1$ descarga remota, el desalojo LRU acotado retiene estrictamente $80$ *sprites* tras $100$ inserciones y los aciertos en caché caliente se completan en $7.99\,\mu\text{s}$ de media ($p_{95}=12.11\,\mu\text{s}$) frente a $353.85\,\mu\text{s}$ de media ($p_{95}=599.35\,\mu\text{s}$) en escrituras en disco en frío (aceleración de $44.3\times$). La sanitización de nombres de archivo confina cargas de recorrido de rutas como `../../etc/passwd` a `etcpasswd.png` dentro de `globalStorageUri/sprites`.

**Palabras clave:** Política de Seguridad de Contenido, Caché LRU, Deduplicación en Vuelo, Aislamiento de Webview, Extensiones de IDE, Transmisión de Activos.

---

## I. Introducción

Las extensiones visuales para IDE enfrentan un compromiso de ingeniería entre la riqueza del catálogo y la huella de distribución [1], [2]. Incluir cada fotograma de *sprite* para $480$ especies extendidas dentro del paquete de la extensión genera archivos VSIX de varios megabytes que ralentizan la instalación y desperdician espacio en disco local para especies que el desarrollador nunca desbloquea.

Trasladar la descarga de *sprites* al *webview* de la extensión resuelve el crecimiento del paquete, pero introduce dos riesgos graves: las descargas remotas sin mediación debilitan el aislamiento del *webview* [3], y el renderizado descoordinado de múltiples entidades provoca descargas duplicadas junto con un crecimiento ilimitado en disco [4]. wPokemon resuelve ambas restricciones delegando toda la recuperación de activos remotos al proceso anfitrión Node.js de la extensión mediante `SpriteCache`, aplicando raíces de recursos locales estrictas en `WebViewProvider` y proyectando los archivos en caché hacia el *webview* únicamente mediante manejadores `asWebviewUri` emitidos por el anfitrión.

## II. Motivación y Planteamiento del Problema

Cuando la barra lateral de un IDE renderiza el jardín de un desarrollador, múltiples entidades animadas pueden solicitar el mismo *sprite* simultáneamente durante la inicialización o importación de la escena. Sin coalescencia de solicitudes, $k$ entidades desencadenan $k$ escrituras redundantes en disco. Sin reemplazo acotado, las extensiones de larga duración acumulan archivos PNG huérfanos indefinidamente en el almacenamiento del usuario. Por último, aceptar claves de especies o identificadores de *sprites* sin una normalización estricta de rutas vulnera el principio de mínimo privilegio y conlleva el riesgo de escribir fuera del directorio de caché [5].

## III. Trabajo Relacionado

La Política de Seguridad de Contenido (CSP) aplicada por el navegador fue formalizada por Stamm et al. [3] para restringir los orígenes de scripts, estilos y recursos frente a ataques de inyección. Los principios clásicos de protección de Saltzer y Schroeder [5] motivan la mediación completa y el confinamiento de rutas cuando identificadores no confiables cruzan fronteras de confianza. Las políticas de reemplazo de caché web analizadas por Podlipnig y Böszörményi [4] establecen el desalojo menos usado recientemente (LRU) como línea base de baja sobrecarga cuando los tamaños de objeto son uniformes y la recencia refleja el conjunto de trabajo activo.

Dentro de la serie de investigación wPokemon, el Artículo 1 [6] establece el bucle pasivo de recompensas por programación que desbloquea nuevas especies con el tiempo, y el Artículo 3 [7] modela el motor Canvas 2D que consume las URI de *sprites* en caché. Este trabajo aísla el almacenamiento en caché del lado del anfitrión, la deduplicación y la frontera CSP que mantienen compacto el paquete de la extensión mientras sirven dichos *sprites* en tiempo de ejecución de forma segura.

## IV. Arquitectura y Diseño

La tubería de activos divide las responsabilidades entre dos dominios de confianza:

1. **Anfitrión de la Extensión (`SpriteCache`):** Gestiona la recuperación HTTPS/archivo, la sanitización de nombres de archivo, la coalescencia de promesas en vuelo (`Map<string, Promise<string | null>>`) y el desalojo LRU en disco dentro de `globalStorageUri/sprites`.
2. **Entorno Aislado del Webview (`WebViewProvider`):** Configura `localResourceRoots` estrictamente a `media/` y `globalStorageUri/sprites`, aplica cabeceras CSP con *nonces* por renderizado y resuelve las rutas de *sprites* mediante `webview.asWebviewUri(...)`.

El *webview* nunca construye rutas arbitrarias del sistema de archivos y nunca escribe en `globalStorageUri`. En su lugar, los *sprites* de especies ausentes activan una búsqueda asíncrona en el anfitrión que devuelve una URI segura para *webview* una vez persistida localmente.

## V. Detalles de Implementación

### A. Sanitización de Rutas y LRU Acotado

En `extension/src/sprite-cache.ts`, `SpriteCache` elimina todos los caracteres no alfanuméricos fuera de `[a-zA-Z0-9_-]` antes de añadir `.png`, garantizando que las cadenas de recorrido de rutas colapsen en nombres planos (por ejemplo, `../../etc/passwd` se mapea de forma determinista a `etcpasswd.png`).

Cuando se completa un fallo de caché y se escriben los bytes de forma atómica en disco, `evictOldestIfNeeded()` inspecciona todas las entradas `.png` en la carpeta de caché, las ordena por marca de tiempo de modificación (`mtimeMs`) y elimina las entradas más antiguas siempre que el recuento supere `maxCachedSprites` ($80$). En los aciertos de caché, `utimesSync` refresca las marcas de tiempo de acceso para mantener calientes las especies activas del jardín.

### B. Coalescencia de Solicitudes en Vuelo

Si $N$ llamadores solicitan un *sprite* concurrentemente antes de que finalice la primera escritura en disco, `ensureSpriteCached()` consulta un mapa en memoria `inFlight` indexado por el nombre sanitizado del *sprite*. Los llamadores posteriores esperan la misma promesa, garantizando como máximo una descarga remota por especie no almacenada en caché, seguida de una limpieza en el bloque `finally` independientemente del resultado de la descarga.

## VI. Configuración Experimental

Todas las mediciones se ejecutaron directamente en Node.js v22.20.0 sobre la implementación compilada real de `SpriteCache` y los artefactos empaquetados en Linux:

- **Deduplicación en vuelo:** $20$ llamadas concurrentes con `Promise.all` para una clave de especie no almacenada frente a un contador instrumentado de descargas.
- **Ablación LRU:** Inserción secuencial de $100$ *sprites* distintos bajo `maxCachedSprites = 80`.
- **Distribución de latencia:** $100$ escrituras en disco por fallo en frío frente a $100$ búsquedas con acierto en caliente medidas con `process.hrtime.bigint()`.
- **Auditoría de seguridad y empaquetado:** Comprobación de sanitización frente a recorrido de rutas sobre `../../etc/passwd`, inspección del tamaño del archivo VSIX (`wpokemon-1.9.8.vsix`) y conteo de entradas del catálogo en `extended-pokedex.json`.

## VII. Resultados y Análisis Cuantitativo

La Tabla I y la Fig. 1 resumen los resultados medidos de latencia y deduplicación. Los aciertos en caché caliente promedian $7.99\,\mu\text{s}$ ($p_{50}=5.84\,\mu\text{s}$, $p_{95}=12.11\,\mu\text{s}$, $p_{99}=134.73\,\mu\text{s}$), ofreciendo una aceleración media de $44.3\times$ respecto a las escrituras por fallo en frío ($353.85\,\mu\text{s}$ de media, $p_{50}=297.97\,\mu\text{s}$, $p_{95}=599.35\,\mu\text{s}$, $p_{99}=3{,}961.95\,\mu\text{s}$). En $20$ solicitudes simultáneas, las descargas remotas disminuyeron un $95.0\%$ ($20 \rightarrow 1$), resolviendo todos los llamadores a la misma ruta local. El paquete distribuido `wpokemon-1.9.8.vsix` ocupa $3{,}508{,}532\,\text{bytes}$ ($3.35\,\text{MiB}$) mientras da soporte a $480$ especies del catálogo extendido.

**Tabla I: Métricas Medidas de Rendimiento y Empaquetado de `SpriteCache` (Node.js v22.20.0)**

| Operación / Métrica | Media | $p_{50}$ | $p_{95}$ | $p_{99}$ |
| --- | ---: | ---: | ---: | ---: |
| Escritura Fallo en Frío ($\mu\text{s}$) | 353.85 | 297.97 | 599.35 | 3961.95 |
| Acierto Caché Caliente ($\mu\text{s}$) | 7.99 | 5.84 | 12.11 | 134.73 |

![Latencia de escritura por fallo en frío frente a latencia de acierto en caché caliente (aceleración de $44.3\times$) y deduplicación de descargas concurrentes.](figures/p11_cache_latency_comparison.pdf)  
*Fig. 1. Latencia de escritura por fallo en frío frente a latencia de acierto en caché caliente (aceleración de $44.3\times$) y deduplicación de descargas concurrentes.*

## VIII. Estudio de Ablación

Evaluamos de forma independiente el acotamiento de caché y la coalescencia de concurrencia (Fig. 2):

1. **Sin límite LRU:** Insertar $100$ *sprites* extendidos retiene los $100$ archivos indefinidamente; con `maxCachedSprites = 80`, exactamente las $20$ entradas más antiguas se desalojan y $80$ permanecen en disco.
2. **Sin deduplicación en vuelo:** $20$ búsquedas concurrentes emiten $20$ transferencias remotas; habilitar el mapa `inFlight` impone $1$ transferencia.
3. **Sin lista blanca de caracteres:** Las rutas relativas podrían escapar del subdirectorio de caché; eliminar los caracteres no permitidos confina `../../etc/passwd` a `etcpasswd.png`.

![Desalojo LRU a lo largo de 100 sprites insertados (límite = 80) y coalescencia de solicitudes concurrentes (20 solicitudes $\rightarrow$ 1 descarga).](figures/p11_lru_eviction_profile.pdf)  
*Fig. 2. Desalojo LRU a lo largo de 100 sprites insertados (límite = 80) y coalescencia de solicitudes concurrentes (20 solicitudes $\rightarrow$ 1 descarga).*

## IX. Caso de Estudio: Hidratación de Extremo a Extremo de Especies Extendidas

Cuando un desarrollador desbloquea una especie del catálogo extendido mediante recompensas pasivas por programación [6], el *webview* solicita el *sprite* por clave. `WebViewProvider` reenvía la solicitud a `SpriteCache.ensureSpriteCached()`, que comprueba la presencia en disco, deduplica las llamadas concurrentes, almacena el PNG dentro de `globalStorageUri/sprites`, actualiza las marcas de tiempo LRU y devuelve una cadena `asWebviewUri` compatible con CSP para que el motor Canvas [7] renderice el *sprite* sin relajar las reglas CSP del *webview*.

## X. Amenazas a la Validez

**Validez interna:** Las mediciones de referencia se ejecutan frente a un descargador simulado en proceso para aislar la sobrecarga del sistema de archivos, la ordenación LRU y el mapa de promesas sin fluctuaciones de internet. La latencia WAN real dominará los fallos iniciales en frío, haciendo que el almacenamiento en caché caliente y la deduplicación sean aún más valiosos en la práctica.  
**Validez externa:** La granularidad de `mtimeMs` en disco depende de la resolución del sistema de archivos anfitrión; ráfagas rápidas de inserciones dentro del mismo milisegundo pueden romper el orden estricto de empates LRU, aunque el recuento total de archivos permanece acotado en $80$.

## XI. Impacto General y Consideraciones Éticas

Separar el almacenamiento en caché de activos hacia el proceso anfitrión de la extensión evita que compromisos de scripts en el *webview* escalen hacia lecturas arbitrarias del sistema de archivos local o exfiltraciones de red no aprobadas. Mantener los paquetes VSIX compactos ($3.35\,\text{MiB}$) también reduce el desperdicio de ancho de banda en ejecutores CI/CD y entornos de contenedores remotos como `code-server`.

## XII. Limitaciones y Trabajo Futuro

Los disparadores de desalojo actuales escanean las entradas del directorio de forma síncrona mediante `readdirSync` y ordenan por `mtimeMs`, lo cual es rápido para $N=80$ pero se beneficiaría de una lista doblemente enlazada en memoria si `maxCachedSprites` creciera en órdenes de magnitud. Añadir resúmenes de contenido SHA-256 permitiría además validar la caché entre versiones cuando se actualicen las hojas de *sprites* remotas.

## XIII. Conclusión

wPokemon demuestra que las extensiones de IDE pueden indexar $480$ activos de catálogo extendido con un presupuesto VSIX de $3.35\,\text{MiB}$ sin debilitar el aislamiento CSP del *webview*. `SpriteCache` en el lado del anfitrión combina sanitización estricta de rutas, deduplicación en vuelo ($20 \rightarrow 1$), desalojo LRU acotado ($80$ archivos) y aciertos en caliente de $7.99\,\mu\text{s}$ ($44.3\times$ más rápidos que las escrituras en frío) para ofrecer un renderizado visual ágil y aislado.

## Referencias

1. A. N. Meyer, T. Fritz, G. C. Murphy, y T. Zimmermann, "Software Developers' Perceptions of Productivity," *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, pp. 19–29, 2014. DOI: `10.1145/2635868.2635892`.
2. C. Parnin y S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011. DOI: `10.1007/s11219-010-9104-9`.
3. S. Stamm, B. Sterne, y G. Markham, "Reining in the Web with Content Security Policy," *Proceedings of the 19th International Conference on World Wide Web (WWW)*, pp. 921–930, ACM, 2010. DOI: `10.1145/1772690.1772784`.
4. S. Podlipnig y L. Böszörményi, "A Survey of Web Cache Replacement Strategies," *ACM Computing Surveys*, vol. 35, no. 4, pp. 374–398, ACM, 2003. DOI: `10.1145/954339.954341`.
5. J. H. Saltzer y M. D. Schroeder, "The Protection of Information in Computer Systems," *Proceedings of the IEEE*, vol. 63, no. 9, pp. 1278–1308, 1975. DOI: `10.1109/PROC.1975.9939`.
6. W. S. Rodriguez Villamizar, "wPokemon Paper 1: Passive Coding-Activity Telemetry and Gamified Developer Productivity in IDE Extensions," Preprint, wisrovi/pokemon-pets, 2026. URL: [https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_1_passive_productivity](https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_1_passive_productivity).
7. W. S. Rodriguez Villamizar, "wPokemon Paper 3: Deterministic Multi-Entity Sprite Simulation and A* Garden Engine for IDE Sidebars," Preprint, wisrovi/pokemon-pets, 2026. URL: [https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_3_canvas_engine_ai](https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_3_canvas_engine_ai).
