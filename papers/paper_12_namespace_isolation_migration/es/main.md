# Aislamiento de Espacios de Nombres sin Pérdidas y Migración No Destructiva de Estado Heredado en Extensiones de IDE Paralelas

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, España  
wisrovi.rodriguez@gmail.com  

*Respaldado por wisrovi-suit ([https://github.com/wisrovi/w-cli](https://github.com/wisrovi/w-cli)).*

---

## Resumen

Cuando una extensión de IDE evoluciona a partir de un complemento comunitario existente, los identificadores de comandos compartidos, las claves de configuración y las rutas de almacenamiento provocan sobrescrituras silenciosas de estado y fallos de activación siempre que ambas extensiones están instaladas en paralelo. Presentamos la arquitectura de aislamiento de espacios de nombres sin pérdidas y migración no destructiva de estado heredado implementada en wPokemon (`legacy-migration.ts` y aislamiento del manifiesto `package.json`). Todas las $49$ propiedades de configuración, los $23$ comandos y la vista del explorador (`wpokemon`) están estrictamente acotados bajo `wpokemon.*`, logrando $0$ colisiones con el proyecto original `Anasfiguigui.pokemon-pets` mientras se eleva el límite local de entidades a $100$. Al iniciar o mediante importación explícita, `migrateLegacySaveIfNeeded()` descubre directorios hermanos de `globalStorageUri` sin distinguir mayúsculas de minúsculas y realiza una copia no destructiva solo si el estado de destino está ausente. A lo largo de $100$ ciclos de migración evaluados sobre una instantánea de producción ($12$ mascotas, $184$ decoraciones, $30$ plantas, $712{,}183$ monedas), la migración completa finaliza en $0.387\,\text{ms}$ de media ($p_{95}=0.577\,\text{ms}$) con un $100\%$ de preservación sin pérdidas e idempotencia estricta sobre archivos de destino existentes.

**Palabras clave:** Aislamiento de Espacios de Nombres, Migración de Estado, Extensiones de IDE, Almacenamiento No Destructivo, Compatibilidad, Evolución del Software.

---

## I. Introducción

Bifurcar o suceder a una extensión de IDE popular suele dejar a los usuarios en un período de transición donde tanto la extensión heredada como la nueva coexisten dentro del mismo perfil del editor [1], [2]. Si ambos paquetes registran nombres de comandos, identificadores de vista o esquemas de configuración idénticos, Visual Studio Code emite errores de registro de comandos en tiempo de ejecución y mezcla ajustes entre anfitriones de extensión no relacionados. Por el contrario, forzar un espacio de nombres limpio sin migración automatizada descarta jardines, decoraciones y progresos acumulados durante meses por el usuario.

wPokemon resuelve esta tensión mediante dos mecanismos complementarios: aislamiento estático completo del manifiesto bajo el espacio de nombres `wpokemon.*` y descubrimiento de almacenamiento heredado no destructivo e idempotente en `extension/src/legacy-migration.ts`.

## II. Motivación y Planteamiento del Problema

La coexistencia temprana entre wPokemon y la extensión original `Anasfiguigui.pokemon-pets` expuso tres modos de fallo concretos:

1. **Colisiones de Comandos y Vistas:** Las cadenas de comandos compartidas provocan errores de "comando no encontrado" o de enrutamiento del anfitrión cuando una extensión sobrescribe a la otra.
2. **Pérdida Silenciosa de Coordenadas e Inventario:** Los scripts de importación ingenuos que transfieren solo listas de compañeros omiten decoraciones del jardín, flora plantada y pares de coordenadas.
3. **Sobrescrituras Destructivas:** Copiar archivos heredados a ciegas en una carpeta de almacenamiento activa corre el riesgo de borrar el progreso más reciente creado tras actualizar.

## III. Trabajo Relacionado

Los principios de separación de privilegios y mínimo mecanismo común de Saltzer y Schroeder [3] establecen por qué los componentes de software independientes deben evitar espacios de nombres mutables compartidos. Los estudios de consistencia ante fallos en sistemas de archivos de Pillai et al. [4] destacan los peligros de las mutaciones en el lugar durante las transiciones de estado, mientras que Shapiro et al. [5] formalizan propiedades de convergencia de estado idempotente.

Dentro de la serie wPokemon, el Artículo 10 [6] aborda la persistencia atómica, el saneamiento de esquemas y la recuperación de archivos corruptos dentro de `SaveManager`. Este artículo complementa al Artículo 10 garantizando que los límites del espacio de nombres impidan interferencias entre extensiones y que la incorporación inicial de estado desde directorios heredados sea no destructiva y sin pérdidas.

## IV. Arquitectura y Diseño

La frontera de aislamiento e incorporación impone tres invariantes:

1. **Aislamiento Estricto por Prefijo:** Cada comando, propiedad de configuración y contenedor de vista en `extension/package.json` lleva el prefijo `wpokemon` (`wpokemon.*`, vista `wpokemon`).
2. **Descubrimiento de Hermanos sin Distinción de Mayúsculas:** `findLegacyStorageDir()` inspecciona el directorio padre `globalStorage` en busca de `anasfiguigui.pokemon-pets`, ignorando autorreferencias y verificando la presencia de `save.json` o `pets.json`.
3. **Semántica de Origen de Solo Lectura:** `migrateLegacySaveIfNeeded()` copia bytes desde la carpeta heredada al almacenamiento aislado de wPokemon solo cuando ni `save.json` ni `pets.json` existen localmente, dejando el directorio original completamente intacto.

## V. Detalles de Implementación

En `extension/src/legacy-migration.ts`, `migrateLegacySaveIfNeeded(currentStorageDir)` comprueba primero si el archivo de destino `save.json` o `pets.json` ya existe; de ser así, devuelve `{ migrated: false }` inmediatamente en tiempo constante sin tocar el estado en disco. En caso contrario, `findLegacyStorageDir()` enumera los directorios hermanos, empareja `LEGACY_STORAGE_FOLDER_LOWER` sin distinguir mayúsculas de minúsculas, crea el directorio de destino recursivamente si es necesario y copia `save.json` (o `pets.json` como respaldo) mediante `fs.copyFileSync`. Además, la extensión eleva el límite de capacidad de compañeros a $100$ entidades para que los jardines importados con plantillas grandes nunca se trunquen.

## VI. Configuración Experimental

Evaluamos el aislamiento de espacios de nombres y el rendimiento de migración utilizando Node.js v22.20.0 frente a una instantánea real de configuración de producción exportada que contiene $12$ mascotas, $184$ decoraciones, $30$ plantas y $712{,}183$ unidades monetarias:

- **Auditoría de aislamiento del manifiesto:** Escaneo programático de `extension/package.json` verificando todas las claves de configuración, comandos registrados e identificadores de vista frente a prefijos heredados.
- **Benchmark de migración de 100 ciclos:** Migraciones repetidas en directorios limpios cronometradas mediante `process.hrtime.bigint()`, comprobando los conteos exactos de campos y valores monetarios tras la copia.
- **Comprobación de guarda no destructiva:** Reejecución de `migrateLegacySaveIfNeeded()` cuando el archivo `save.json` de destino ya existe.

## VII. Resultados y Análisis Cuantitativo

La Tabla I y la Fig. 1 reportan los tiempos de migración y los conteos de aislamiento. A lo largo de $100$ ciclos completos de migración, la latencia media es de $0.387\,\text{ms}$ ($p_{50}=0.343\,\text{ms}$, $p_{95}=0.577\,\text{ms}$, $p_{99}=2.491\,\text{ms}$). Cada clase de entidad —$12$ mascotas, $184$ decoraciones con coordenadas, $30$ plantas y $712{,}183$ monedas— se transfiere con un $100\%$ de fidelidad. El escaneo del manifiesto confirma $49$ propiedades de configuración, $23$ comandos, $1$ vista de explorador (`wpokemon`), un límite de capacidad de $100$ y $0$ colisiones con espacios de nombres heredados.

**Tabla I: Latencia de Migración Medida (100 Ciclos) y Auditoría de Aislamiento**

| Métrica / Auditoría | Valor Medido |
| :--- | ---: |
| Latencia Media / $p_{50}$ de Migración | 0.387 ms / 0.343 ms |
| Latencia $p_{95}$ / $p_{99}$ de Migración | 0.577 ms / 2.491 ms |
| Preservación sin Pérdidas (12 masc., 184 dec., 30 pl.) | 100% |
| Propiedades de Config. / Comandos Aislados | 49 / 23 |
| Colisiones de Espacios de Nombres Heredados | 0 |
| Omisión No Destructiva sobre Estado Existente | Verificado (`true`) |

![Percentiles de duración de migración de estado heredado en 100 ciclos completos de copia ($0.387\,\text{ms}$ de media, $100\%$ sin pérdidas).](figures/p12_migration_latency_percentiles.pdf)
*Fig. 1: Percentiles de duración de migración de estado heredado en 100 ciclos completos de copia ($0.387\,\text{ms}$ de media, $100\%$ sin pérdidas).*

## VIII. Estudio de Ablación

La Fig. 2 resume la superficie estructural de aislamiento. Eliminar la comprobación previa de existencia en `migrateLegacySaveIfNeeded()` sobrescribiría los guardados activos de wPokemon cada vez que una carpeta hermana heredada permaneciera presente en disco; mantener la guarda garantiza idempotencia estricta (`non_destructive_skip_on_existing = true`). De manera similar, dejar nombres de comandos heredados sin prefijo en `package.json` reintroduce colisiones paralelas en el anfitrión, mientras que prefijar los $23$ comandos y $49$ ajustes reduce las colisiones a $0$.

![Superficie de aislamiento de espacios de nombres (49 propiedades de configuración, 23 comandos, 0 colisiones) y conteos de entidades migradas sin pérdidas.](figures/p12_namespace_isolation_matrix.pdf)
*Fig. 2: Superficie de aislamiento de espacios de nombres (49 propiedades de configuración, 23 comandos, 0 colisiones) y conteos de entidades migradas sin pérdidas.*

## IX. Caso de Estudio: Recorrido de Coexistencia Paralela

Un desarrollador que ejecuta tanto `Anasfiguigui.pokemon-pets` como wPokemon en paralelo activa wPokemon por primera vez. Al activarse, `migrateLegacySaveIfNeeded()` localiza el archivo hermano `anasfiguigui.pokemon-pets/save.json`, copia la carga JSON completa al `globalStorageUri` de wPokemon en menos de $0.6\,\text{ms}$ en $p_{95}$ y entrega la carga restaurada a `SaveManager` [6]. Los reinicios posteriores omiten la migración inmediatamente y ambas extensiones se ejecutan simultáneamente con cero interferencia de comandos o ajustes.

## X. Amenazas a la Validez

**Validez interna:** Los tiempos del benchmark reflejan copias en SSD local de una única instantánea real de usuario ($184$ decoraciones, $12$ mascotas); los directorios personales montados en red podrían exhibir mayor latencia de E/S en $p_{99}$, aunque la copia ocurre como máximo una vez por instalación.

**Validez externa:** La coincidencia de directorios hermanos sin distinción de mayúsculas asume la disposición estándar `globalStorage` de VS Code donde las extensiones comparten un directorio padre; los indicadores portátiles personalizados `--user-data-dir` aíslan perfiles separados por diseño.

## XI. Impacto Social y Consideraciones Éticas

La migración no destructiva protege la confianza del desarrollador durante las actualizaciones de software al garantizar que los usuarios puedan probar una extensión sucesora sin arriesgar la pérdida irreversible o mutación de los datos de su extensión original.

## XII. Limitaciones y Trabajo Futuro

Debido a que la migración se ejecuta solo cuando los archivos de destino `save.json` y `pets.json` están ausentes, los usuarios que prueben wPokemon antes de querer importar datos heredados deben activar una acción de importación explícita mediante el panel de ajustes. Añadir soporte de fusión diferencial entre dos guardados activos queda como trabajo futuro.

## XIII. Conclusión

El prefijado estricto del manifiesto ($49$ ajustes, $23$ comandos, $0$ colisiones) combinado con el descubrimiento no destructivo de almacenamiento hermano (`migrateLegacySaveIfNeeded`) permite una coexistencia paralela fluida y una incorporación de estado $100\%$ sin pérdidas con una latencia media de $0.387\,\text{ms}$.

## Referencias

1. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, pp. 19–29, 2014, doi: 10.1145/2635868.2635892.
2. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.
3. J. H. Saltzer and M. D. Schroeder, "The Protection of Information in Computer Systems," *Proceedings of the IEEE*, vol. 63, no. 9, pp. 1278–1308, 1975, doi: 10.1109/PROC.1975.9939.
4. T. S. Pillai, V. Chidambaram, R. Alagappan, S. Al-Kiswany, A. C. Arpaci-Dusseau, and R. H. Arpaci-Dusseau, "All File Systems Are Not Created Equal: On the Complexity of Crafting Crash-Consistent Applications," *Proceedings of the 11th USENIX Symposium on Operating Systems Design and Implementation (OSDI)*, pp. 433–448, 2014, doi: 10.5555/2685048.2685082.
5. M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-Free Replicated Data Types," *Symposium on Self-Stabilizing Systems (SSS)*, pp. 386–400, 2011, doi: 10.1007/978-3-642-24550-3_29.
6. W. S. Rodriguez Villamizar, "wPokemon Paper 10: Corrupt-State Recovery and Deterministic Schema Sanitization in Local IDE Storage," Preprint, wisrovi/pokemon-pets, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_10_corrupt_state_recovery
