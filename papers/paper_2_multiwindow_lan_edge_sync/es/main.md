# Bloqueo Determinista de Estado Líder-Seguidor y Sincronización Híbrida LAN-Borde para Extensiones IDE Multi-Instancia

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
*AI Leader & Solutions Architect, wisrovi-suit*  
Badajoz, Extremadura, España  
`wisrovi.rodriguez@gmail.com`

*Con el apoyo de wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Resumen

Los desarrolladores abren habitualmente múltiples ventanas de Visual Studio Code o contenedores remotos de `code-server` contra un almacenamiento de usuario compartido. Sin coordinación entre procesos, los hosts de extensión concurrentes sobrescriben los guardados locales en JSON, duplican las recompensas de temporizadores y agotan las cuotas de bases de datos serverless. Presentamos una arquitectura de sincronización híbrida para wPokemon que combina bloqueo atómico de directorios POSIX (`SaveLock`), arbitraje determinista de sesión Líder-Seguidor (`WindowSession`), descubrimiento de incursiones entre pares en red local sin configuración (`LanP2PService`) y persistencia en el borde codificada por deltas sobre Cloudflare Workers y D1. Bajo una prueba comparativa de escritura concurrente con 8 procesos ($280$ operaciones), el esquema lectura-modificación-escritura sin protección pierde el $81{,}43\%$ de las actualizaciones ($228/280$) y provoca $88$ errores de lectura JSON, mientras que `SaveLock` logra un $0\%$ de actualizaciones perdidas y $0$ errores de lectura con una espera media de bloqueo de $0{,}992\,\text{ms}$. Además, las cargas útiles delta reducen el ancho de banda de sincronización en el borde entre un $93{,}65\%$ y un $99{,}45\%$ ($110\,\text{B}$ frente a $20{,}030\,\text{B}$ para 150 mascotas), mientras que los latidos locales en LAN se completan en $0{,}782\,\text{ms}$ en la mediana.

**Palabras clave:** Sincronización de Estado Distribuido, Bloqueo de Directorios POSIX, Estado Delta, Red Entre Pares LAN, Computación en el Borde, Extensiones IDE.

---

## I. Introducción

Los ingenieros de software modernos rara vez trabajan dentro de una única ventana del editor. Los flujos de trabajo multi-repositorio generan de tres a seis procesos concurrentes del Extension Host de VS Code o `code-server` que comparten un único directorio de almacenamiento global. Durante el desarrollo inicial de wPokemon, los guardados concurrentes produjeron reversiones silenciosas de estado, recompensas duplicadas de temporizadores y archivos JSON truncados.

Las escrituras estándar de archivos en Node.js (`fs.writeFileSync`) no proporcionan ni exclusión mutua ni ordenamiento entre procesos. En la capa de equipo, el sondeo de estados de guardado completos contra un backend SQLite serverless (Cloudflare D1) alcanza rápidamente los límites de escritura de filas del nivel gratuito.

Resolvemos ambos cuellos de botella mediante una arquitectura de dos niveles:

1. **Integridad Local Multi-Proceso:** Un bloqueo atómico de directorios POSIX (`SaveLock`) emparejado con verificación de actividad del PID (`process.kill(pid, 0)`) y un protocolo Líder-Seguidor `WindowSession`.
2. **Sincronización Híbrida LAN-Borde:** Descubrimiento de concentradores P2P en LAN sin configuración (`LanP2PService`) para incursiones de equipo por debajo del milisegundo, acoplado con cargas útiles delta compactas para persistencia en Cloudflare D1 protegida por cuota.

---

## II. Trabajo Relacionado

El ordenamiento de mutaciones de estado concurrentes entre procesos independientes es un problema clásico de sistemas distribuidos [1]. Aunque los Tipos de Datos Replicados Libres de Conflictos (CRDT) permiten actualizaciones concurrentes optimistas sin bloqueos [2], los objetos JSON en sistemas de archivos locales requieren escrituras serializadas para evitar la corrupción parcial de archivos. Almeida et al. introdujeron los Tipos de Datos Replicados de Estado Delta ($\delta$-CRDT) para transmitir únicamente mutaciones incrementales de estado en lugar de instantáneas completas [3], inspirando directamente nuestro protocolo de guardado delta en la nube.

En herramientas IDE, Meyer et al. observaron frecuentes cambios de contexto y de ventana entre desarrolladores [4], mientras que Parnin y Rugaber demostraron que los fallos en las herramientas interrumpen la reanudación de tareas [5]. A diferencia de complementos previos de gamificación en IDE [6], [7] o pantallas ambientales [8] que asumen ejecución en una sola ventana, wPokemon impone invariantes estrictos multi-proceso.

---

## III. Arquitectura Propuesta y Metodología

La Figura 1 muestra cómo interactúan el bloqueo POSIX local, el descubrimiento P2P en LAN y la sincronización delta en el borde entre instancias concurrentes.

![Arquitectura de sincronización multi-instancia: SaveLock serializa las escrituras locales entre PIDs mientras WindowSession enruta las actualizaciones P2P en LAN y Delta en el Borde.](figures/fig1_sync_arch.pdf)  
*Fig. 1. Arquitectura de sincronización multi-instancia: `SaveLock` serializa las escrituras locales entre PIDs mientras `WindowSession` enruta las actualizaciones P2P en LAN y Delta en el Borde.*

### A. Bloqueo Atómico de Directorios POSIX (`SaveLock`)

Dado que Node.js carece de enlaces portables para `flock` consultivo entre plataformas, `SaveLock` aprovecha la atomicidad de `mkdirSync(dir)` en sistemas de archivos POSIX. Una vez que `mkdirSync` tiene éxito, el proceso crea un archivo marcador exclusivo (bandera `wx`) que codifica su PID y UUID:

$$\text{marker} = \texttt{owner-}\langle\text{pid}\rangle\texttt{-}\langle\text{uuid}\rangle \tag{1}$$

Antes de devolver la propiedad, `tryAcquire()` verifica que no exista ningún marcador ajeno dentro del directorio. Si se encuentra un directorio de bloqueo existente, `reclaimAbandoned()` comprueba si el propietario sigue activo mediante `process.kill(pid, 0)`. Únicamente un error definitivo `ESRCH` autoriza la recuperación del bloqueo; los errores de permisos (`EPERM`) preservan el bloqueo de forma conservadora.

### B. Guardado Delta en la Nube y Concentrador P2P en LAN

En lugar de subir el arreglo completo de la granja en cada hito de programación, `CloudSyncService` emite deltas JSON compactos que contienen solo los contadores modificados y metadatos. Para equipos ubicados en la misma red o en redes aisladas, `LanP2PService` elige o se conecta a un concentrador HTTP local en el puerto `47835` junto con descubrimiento multicast UDP, entregando desafíos de incursión sin recurrir a workers externos en la nube.

---

## IV. Configuración Experimental e Implementación

Todas las mediciones se ejecutaron en un host Linux con procesador Intel Core i7-9700F de 8 núcleos y Node.js v22.20.0. Para reproducir la contención real multi-ventana de VS Code, bifurcamos $C \in \{2, 4, 8\}$ procesos hijo independientes del sistema operativo (PIDs distintos), realizando cada uno $35$ incrementos de monedas mediante lectura-modificación-escritura sobre un archivo compartido `save.json`. Comparamos `SaveLock` + `renameSync` atómico frente a lectura-modificación-escritura sin protección. La reducción de carga útil delta se midió sobre granjas sintéticas de $10$, $50$ y $150$ mascotas. La latencia de latidos P2P en LAN se midió sobre $30$ solicitudes HTTP de ida y vuelta hacia un concentrador `LanP2PService` en vivo.

---

## V. Resultados y Discusión

### A. Estudio de Ablación: Integridad de Escritura Concurrente

La Tabla I y la Figura 2a cuantifican el impacto de eliminar `SaveLock`. Con $C=2$ procesos, las escrituras sin protección pierden el $50{,}00\%$ de las actualizaciones ($35/70$) y sufren $22$ errores de lectura por JSON truncado. Con $C=8$ procesos ($280$ actualizaciones esperadas), las escrituras sin protección pierden el $81{,}43\%$ ($228/280$) con $88$ errores de lectura. Habilitar `SaveLock` elimina ambos modos de fallo por completo ($0\%$ de actualizaciones perdidas, $0$ errores de lectura) con una espera media de bloqueo de $0{,}271\,\text{ms}$ ($C=2$) a $0{,}992\,\text{ms}$ ($C=8$).

**TABLA I: Ablación de Contención de Escritura Multi-Proceso**

| Procs ($C$) | `SaveLock` | Esperadas | Perdidas (%) | Err. Lectura | Espera (ms) |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 2 | On  | 70  | 0 (0,00%)    | 0  | 0,271 |
| 2 | Off | 70  | 35 (50,00%)  | 22 | --    |
| 4 | On  | 140 | 0 (0,00%)    | 0  | 0,423 |
| 4 | Off | 140 | 107 (76,43%) | 32 | --    |
| 8 | On  | 280 | 0 (0,00%)    | 0  | 0,992 |
| 8 | Off | 280 | 228 (81,43%) | 88 | --    |

![(a) Tasa de actualizaciones perdidas entre 2 y 8 procesos concurrentes con y sin SaveLock. (b) Reducción del tamaño de carga útil desde Estado Completo a Sincronización Delta.](figures/fig2_ablation_sync.pdf)  
*Fig. 2. (a) Tasa de actualizaciones perdidas entre 2 y 8 procesos concurrentes con y sin `SaveLock`. (b) Reducción del tamaño de carga útil desde Estado Completo a Sincronización Delta.*

### B. Reducción de Ancho de Banda Delta y Latencia LAN

Como se muestra en la Figura 2b, transmitir un delta de $110\,\text{B}$ en lugar de instantáneas de estado completo reduce el tamaño de la carga útil de $1{,}732\,\text{B}$ a $110\,\text{B}$ ($93{,}65\%$ de reducción) con $10$ mascotas, de $8{,}030\,\text{B}$ a $110\,\text{B}$ ($98{,}63\%$) con $50$ mascotas y de $20{,}030\,\text{B}$ a $110\,\text{B}$ ($99{,}45\%$) con $150$ mascotas. Localmente, los latidos de `LanP2PService` alcanzan $p_{50}=0{,}782\,\text{ms}$ y $p_{95}=2{,}822\,\text{ms}$ ($\text{media}=1{,}878\,\text{ms}$, $\max=28{,}861\,\text{ms}$).

---

## VI. Declaración de Disponibilidad de Datos y Código

Todo el código fuente, las suites de Vitest en Docker y el benchmark multi-proceso (`evidencias/bench_paper2.js`) están disponibles en https://github.com/wisrovi/pokemon-pets bajo Licencia Dual (PolyForm Noncommercial / AGPLv3).

---

## VII. Impacto Amplio y Declaración Ética

La sincronización codificada por deltas reduce las escrituras redundantes en bases de datos en la nube en más de un $93\%$, prolongando la longevidad de los niveles gratuitos de computación en el borde para equipos pequeños y reduciendo el consumo energético de red. El descubrimiento local P2P en LAN permite a equipos en redes aisladas colaborar sin transmitir telemetría fuera de su subred privada.

---

## VIII. Conclusión y Trabajo Futuro

La combinación de bloqueo atómico de directorios POSIX con sincronización delta en el borde y concentradores P2P en LAN elimina la corrupción de datos multi-ventana mientras reduce el tamaño de las cargas útiles en la nube hasta en un $99{,}45\%$. El trabajo futuro formalizará la resolución de conflictos basada en CRDT para inventarios de incursiones de equipo con funcionamiento sin conexión.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por el apoyo en infraestructura.

---

## Referencias

[1] L. Lamport, "Time, Clocks, and the Ordering of Events in a Distributed System," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978, doi: 10.1145/359545.359563.

[2] M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-Free Replicated Data Types," in *Stabilization, Safety, and Security of Distributed Systems (SSS)*, Springer, 2011, pp. 386–400, doi: 10.1007/978-3-642-24550-3_29.

[3] P. S. Almeida, A. Shoker, and C. Baquero, "Delta State Replicated Data Types," *Journal of Parallel and Distributed Computing*, vol. 111, pp. 162–173, 2018, doi: 10.1016/j.jpdc.2017.08.003.

[4] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software Developers' Perceptions of Productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.

[5] C. Parnin and S. Rugaber, "Resumption Strategies for Interrupted Programming Tasks," *Software Quality Journal*, vol. 19, no. 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.

[6] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in Software Engineering -- A Systematic Mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015, doi: 10.1016/j.infsof.2014.08.007.

[7] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From Game Design Elements to Gamefulness: Defining Gamification," in *Proceedings of the 15th International Academic MindTrek Conference*, 2011, pp. 9–15, doi: 10.1145/2181037.2181040.

[8] J. Mankoff, A. K. Dey, G. Hsieh, J. A. Kientz, S. Lederer, and M. G. Ames, "Heuristic Evaluation of Ambient Displays," in *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2003, pp. 169–176, doi: 10.1145/642611.642642.
