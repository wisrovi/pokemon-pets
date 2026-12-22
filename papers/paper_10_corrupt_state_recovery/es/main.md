# Recuperación ante Estados Corruptos y Saneamiento Determinista de Esquemas en Almacenamiento Local de IDE: Persistencia Segura ante Fallos en wPokemon

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
**Afiliación:** Líder de IA y Arquitecto de Soluciones, wisrovi-suit, Badajoz, Extremadura, España  
**Correo electrónico:** wisrovi.rodriguez@gmail.com  
**Nota de agradecimiento:** Con el apoyo de wisrovi-suit (<https://github.com/wisrovi/w-cli>).

---

## Resumen

Los cierres abruptos del IDE, las ventanas concurrentes del editor y la deriva de esquemas corrompen con frecuencia los archivos de estado JSON locales, provocando pérdida silenciosa de progreso o bucles de fallos al iniciar. Presentamos el motor de persistencia segura ante fallos y saneamiento determinista de esquemas de wPokemon (`SaveManager`), que combina escrituras atómicas exclusivas en archivos temporales (`wx` + `renameSync`), una cadena de respaldo de tres niveles (`.bak` $\rightarrow$ `.session.bak` $\rightarrow$ `.tmp`), archivado forense de archivos dañados, guardas de versión antidegradación y 14 validadores de esquema con seguridad de tipos. A lo largo de $N=200$ ciclos reales de persistencia en disco sobre Node.js v22.20.0, `saveGame()` atómico se completa en $0{,}339\,\text{ms}$ de media ($p_{95}=0{,}490\,\text{ms}$) y `loadGame()` con validación completa de esquema se completa en $0{,}053\,\text{ms}$ de media ($p_{95}=0{,}115\,\text{ms}$). En una matriz de pruebas de corrupción y concurrencia de 7 escenarios, `SaveManager` logra un $100\%$ de recuperación y protección frente a conflictos, mientras que la coalescencia con *debounce* de 500 ms reduce 100 mutaciones rápidas a 1 escritura en disco ($99{,}0\%$ de reducción de E/S).

**Palabras clave:** Consistencia ante fallos, persistencia atómica de archivos, saneamiento de esquemas, recuperación de estado JSON, extensiones de IDE, tolerancia a fallos.

---

## I. Introducción

Las extensiones de IDE de larga duración persisten el estado del usuario localmente en archivos JSON. En la práctica, tres modos de fallo amenazan dicho estado: (1) terminación del proceso a mitad de escritura que deja un archivo JSON truncado; (2) ventanas concurrentes del editor que sobrescriben un estado más reciente en disco; y (3) deriva de esquemas, erratas heredadas o valores fuera de rango que rompen las invariantes de arranque.

Escribir directamente mediante `fs.writeFileSync` trunca el archivo destino antes de vaciar los nuevos bytes, garantizando pérdida de datos si el anfitrión falla a mitad de escritura [1]. De forma similar, recurrir a un estado vacío cada vez que `JSON.parse` lanza una excepción borra silenciosamente meses de telemetría acumulada del desarrollador [2], [3]. `SaveManager` elimina la pérdida silenciosa de datos mediante cuatro invariantes:

1. **Escrituras atómicas exclusivas:** Escribe en un archivo temporal con sufijo UUID usando `flag: 'wx', flush: true` seguido de `fs.renameSync` POSIX.
2. **Recuperación en tres niveles + archivado forense:** Ante corrupción primaria, recurre en cascada a `.bak`, `.session.bak` y `.tmp`, archivando el archivo primario dañado como `save.before-repair.<ts>.<uuid>.json`.
3. **Guardas de modificación externa y antidegradación:** Compara `diskSnapshot` antes de escribir y lanza `SaveVersionError` al encontrar archivos con `SAVE_VERSION` más reciente.
4. **14 validadores deterministas:** Acota límites económicos, elimina identificadores retirados desconocidos y migra erratas heredadas de preajustes antes de persistir.

---

## II. Trabajo relacionado

Pillai et al. demostraron que la consistencia ante fallos a nivel de aplicación requiere ordenación explícita de escrituras, semántica de renombrado atómico y rutas de recuperación cuidadosas entre sistemas de archivos [1]. Los principios de ordenación de Lamport destacan por qué los escritores concurrentes deben detectar estados obsoletos antes de mutar el almacenamiento compartido [4]. Dentro de las herramientas de ingeniería de software [5], [2], los motores de persistencia local rara vez documentan garantías de saneamiento determinista; `SaveManager` empareja el reemplazo seguro de archivos ante fallos con una reparación estricta de esquemas y se apoya en nuestra arquitectura de bloqueo multiventana [6].

---

## III. Arquitectura propuesta y metodología

La Fig. 1 describe la tubería de carga, recuperación, validación y escritura atómica.

![Tubería de persistencia segura ante fallos: los archivos primarios corruptos activan la recuperación de respaldo y el archivado forense, seguidos de 14 validadores deterministas de esquema y renameSync atómico.](figures/fig1_recovery_pipeline.pdf)
*Fig. 1. Tubería de persistencia segura ante fallos: los archivos primarios corruptos activan la recuperación de respaldo y el archivado forense, seguidos de 14 validadores deterministas de esquema y `renameSync` atómico.*

### A. Reemplazo atómico y rotación de respaldos

`atomicWrite(file, json)` crea `${file}.${UUID}.tmp` usando `flag: 'wx'` para que los escritores concurrentes no puedan colisionar en la misma ruta temporal, vacía los búferes e intercambia atómicamente mediante `fs.renameSync`. Antes de sobrescribir un `save.json` válido, `writeToDisk()` rota una copia inicial de sesión (`.session.bak`) una vez por sesión y actualiza `.bak` en cada cambio válido, asegurando que un archivo primario corrupto nunca sobrescriba respaldos sanos.

### B. Rechazo de escrituras obsoletas y reparación de esquemas

Antes de escribir, `writeToDisk()` adquiere `SaveLock` sobre `.guard` y verifica que el archivo en disco siga siendo igual a `this.diskSnapshot`. Cualquier modificación externa establece `writeBlocked = true` y aborta sin sobrescribir. Durante `loadGame()`, 14 validadores acotan `money` a $[0, 999\,999\,999]$, limitan los niveles de casa a $[1, 3]$, reparan erratas heredadas de `OBJECCT_12` y eliminan claves desconocidas de logros o formas.

---

## IV. Configuración experimental e implementación

Evaluamos el módulo compilado `SaveManager` (`extension/out/save-manager.js`) en Node.js v22.20.0 contra directorios temporales reales en disco. En primer lugar, ejecutamos $200$ ciclos consecutivos de `saveGame()` seguidos de $200$ ciclos de `loadGame()` sobre un estado rico con $6$ mascotas, casas, gimnasios, decoraciones y objetos de inventario. En segundo lugar, construimos una matriz de inyección de fallos de 7 escenarios que cubre archivos primarios truncados, respaldos en cascada, antidegradación de versiones futuras, conflictos por modificación externa, saneamiento de esquemas y coalescencia con *debounce* de 500 ms a través de $100$ mutaciones.

---

## V. Resultados y discusión

### A. Latencia de persistencia en disco y ablación de debounce

La Tabla I y la Fig. 2 muestran las mediciones reales de E/S en disco. `saveGame()` atómico (incluyendo rotación de respaldos, adquisición de bloqueo, vaciado y `renameSync`) promedia $0{,}339\,\text{ms}$ ($p_{50}=0{,}318\,\text{ms}$, $p_{95}=0{,}490\,\text{ms}$). `loadGame()` completo con validación de esquema de 14 pasadas promedia $0{,}053\,\text{ms}$ ($p_{95}=0{,}115\,\text{ms}$). En la ablación de *debounce*, la coalescencia de $100$ mutaciones rápidas de `updateMoney` mediante `scheduleSave()` (ventana de $500\,\text{ms}$) produce exactamente $1$ escritura atómica en disco ($99{,}0\%$ de reducción de E/S).

**Tabla I: Latencia real de persistencia en disco ($N = 200$ ciclos, Node.js v22.20.0)**

| Operación | Media (ms) | $p_{50}$ (ms) | $p_{95}$ (ms) | $p_{99}$ (ms) |
| :--- | :---: | :---: | :---: | :---: |
| `atomicSaveGame` | 0,339 | 0,318 | 0,490 | 0,804 |
| `loadAndValidate` | 0,053 | 0,041 | 0,115 | 0,261 |

![Evaluación de persistencia: (a) guardado atómico y validación de carga por debajo del milisegundo; (b) la coalescencia con debounce de 500 ms reduce 100 mutaciones a 1 escritura en disco (99,0%).](figures/fig2_ablation_recovery.pdf)
*Fig. 2. Evaluación de persistencia: (a) guardado atómico y validación de carga por debajo del milisegundo; (b) la coalescencia con *debounce* de 500 ms reduce 100 mutaciones a 1 escritura en disco ($99{,}0\%$).

### B. Matriz de inyección de fallos

En los siete escenarios de inyección de fallos (`S1`–`S7`), `SaveManager` superó el $100\%$ de las aserciones: los archivos primarios truncados se recuperaron limpiamente desde `.bak` archivando $1$ copia forense (`S1`); la corrupción en cascada recurrió a `.session.bak` (`S2`) y `.tmp` (`S3`); los archivos con `SAVE_VERSION` futura bloquearon la degradación (`S4`); las ediciones externas en disco activaron el rechazo de escritura (`S5`); y el dinero fuera de rango, casas inválidas, erratas `OBJECCT_12` y claves de logros falsificadas fueron saneados de forma determinista (`S6`).

### C. Amenazas a la validez

Nuestros *benchmarks* se ejecutaron en un sistema de archivos local Linux donde `fs.renameSync` proporciona reemplazo atómico dentro del mismo directorio. En sistemas de archivos montados en red (p. ej., SMB/NFS) que carecen de atomicidad estricta de renombrado POSIX o coherencia de bloqueos consultivos, las escrituras concurrentes desde múltiples anfitriones aún podrían experimentar ventanas de carrera si la creación de `.guard` no es atómica en el servidor.

---

## VI. Disponibilidad de datos y código

El motor de persistencia (`extension/src/save-manager.ts`), la suite de pruebas de recuperación (`extension/src/test/save-recovery.test.ts`) y el script de *benchmark* (`evidencias/bench_paper10.js`) están disponibles en <https://github.com/wisrovi/pokemon-pets> bajo Licencia Dual (PolyForm Noncommercial / AGPLv3).

---

## VII. Impacto más amplio y ética

El archivado forense (`save.before-repair.*`) y el rechazo no destructivo de escrituras obsoletas protegen a los usuarios frente a la pérdida irreversible de estado causada por fallos del IDE o conflictos de sincronización en la nube.

---

## VIII. Conclusión y trabajo futuro

La combinación de reemplazo atómico con archivos temporales `wx`, respaldo de tres niveles, detección de ediciones externas y 14 validadores deterministas de esquema ofrece persistencia por debajo del milisegundo ($0{,}339\,\text{ms}$ en guardado, $0{,}053\,\text{ms}$ en carga) con un $100\%$ de recuperación en todos los modos de corrupción evaluados. El trabajo futuro integrará cabeceras de suma de verificación CRC32 para comprobaciones de integridad previas al análisis más rápidas.

---

## Agradecimientos

El autor agradece a los colaboradores de código abierto del ecosistema `wisrovi-suit`.

---

## Referencias

1. T. S. Pillai, V. Chidambaram, R. Alagappan, S. Al-Kiswany, A. C. Arpaci-Dusseau, and R. H. Arpaci-Dusseau, "All File Systems Are Not Created Equal: On the Complexity of Crafting Crash-Consistent Applications," in *11th USENIX Symposium on Operating Systems Design and Implementation (OSDI 14)*, 2014, pp. 433–448.
2. A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.
3. C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011.
4. L. Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978.
5. Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.
6. W. S. Rodriguez Villamizar, "Deterministic leader-follower state locking and hybrid LAN-edge synchronization for multi-instance IDE extensions," wPokemon Technical Series, Paper 2, 2026. [Online]. Available: <https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_2_multiwindow_lan_edge_sync>
