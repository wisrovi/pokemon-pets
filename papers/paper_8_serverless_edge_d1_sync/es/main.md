# Sincronización Serverless en el Borde y Caché Condicional ETag 304 sobre Cloudflare D1: Replicación de Estado Segura por Cuota para Equipos de IDE

**William Steve Rodriguez Villamizar (wisrovi rodriguez)**  
*AI Leader & Solutions Architect*  
*wisrovi-suit*  
Badajoz, Extremadura, España  
wisrovi.rodriguez@gmail.com  

*Financiado por wisrovi-suit (https://github.com/wisrovi/w-cli).*

---

## Resumen

Las bases de datos serverless de nivel gratuito imponen cuotas diarias estrictas de lectura y escritura de filas que los bucles de sondeo ingenuos agotan en cuestión de horas. Presentamos la arquitectura de sincronización en el borde de wPokemon (`worker/src/index.ts` y `CloudSyncService`), que combina verificación portadora SHA-256 sin contraseña, una caché ETag `teamVersions` dentro del isolate que responde HTTP `304 Not Modified` sin consultas a base de datos, cargas de guardado en la nube con parches delta y límites diarios por entrenador sobre Cloudflare D1. En una prueba de 100 sondeos con 4 mutaciones de estado intermedias en Node.js v22.20.0, el almacenamiento en caché condicional `If-None-Match` sirve 99 respuestas como HTTP `304`, reduciendo las lecturas en D1 de 716 a 124 (82,68% de reducción) y el volumen de carga HTTP de 65.440 bytes a 653 bytes (99,00% de reducción). Los parches delta de guardado en la nube reducen la carga de subida de 2.255 bytes a 80 bytes (96,45% de reducción), mientras que la limitación de tasa en el servidor aplica `MAX_EVENTS_PER_DAY = 120` rechazando ráfagas excedentes con HTTP `429`.

**Palabras clave—** Computación Serverless en el Borde, Cloudflare D1, Caché HTTP ETag, Sincronización Delta, Limitación de Tasa, Extensiones de IDE.

---

## I. Introducción

Las herramientas de desarrollo distribuidas que sincronizan clasificaciones de equipo, hitos compartidos y copias de seguridad en la nube entre instancias de editores enfrentan un problema de costo asimétrico. Los sondeos de lectura ocurren con mucha mayor frecuencia que las mutaciones reales de estado. Cuando una extensión de IDE sondea un backend SQL serverless cada 15 segundos entre decenas de desarrolladores, las consultas `SELECT` incondicionales agotan rápidamente las cuotas gratuitas de lectura incluso cuando ningún compañero ha realizado confirmaciones de código.

El consenso distribuido pesado o los brókeres WebSocket persistentes introducen una complejidad operativa que los desarrolladores individuales y los equipos pequeños rara vez desean mantener [1], [2]. En su lugar, el almacenamiento en caché condicional HTTP estándar [3] combinado con cargas útiles de estado delta [4] puede eliminar lecturas redundantes de base de datos manteniendo el backend sin estado y económico.

Para hacer sostenible la sincronización de equipos sobre infraestructura serverless de costo cero, wPokemon implementa cuatro mecanismos:

1. **Ruta Rápida ETag en Isolate:** El Worker de Cloudflare mantiene una etiqueta de versión por equipo en `teamVersions`. Las cabeceras `If-None-Match` coincidentes devuelven HTTP `304` de inmediato sin consultar D1.
2. **Identidad SHA-256 sin Contraseña:** Los entrenadores se autentican mediante `SHA-256(trainerId:token)` calculado con Web Crypto (`crypto.subtle.digest`) y derivado automáticamente del usuario y nombre de host del sistema operativo.
3. **Fusión Delta de Guardado en la Nube:** `POST /api/save/sync` acepta objetos parciales `{ patch }` acotados a 256 KB (`262 144` bytes) y los fusiona en el servidor dentro de `cloud_save_json`.
4. **Limitación de Tasa Segura por Cuota:** `rate_limits` registra lotes diarios de eventos por entrenador (`MAX_EVENTS_PER_DAY = 120`) y aplica enfriamientos de incursión (`900` s).

---

## II. Trabajo Relacionado

Fielding et al. estandarizaron las etiquetas de entidad fuertes y débiles (`ETag`) y la semántica de `If-None-Match` en el RFC 9110 para evitar transferir representaciones sin cambios [3]. Almeida et al. formalizaron la replicación de estado delta, demostrando que enviar solo fragmentos de estado mutados reduce la sobrecarga de red frente a transferencias de estado completo [4]. Los tipos de datos replicados libres de conflictos [2] abordan la divergencia multimaestro, mientras que nuestra carga de trabajo se centra en la agregación por equipo con persistencia autoritativa SQLite en D1, complementando la sincronización híbrida LAN-borde previa en wPokemon [5]. En la gamificación de la ingeniería de software [6], [7], los backends ligeros de telemetría deben evitar añadir latencia o carga de alojamiento al flujo de trabajo del desarrollador.

---

## III. Arquitectura Propuesta y Metodología

La Figura 1 ilustra el flujo de peticiones entre `CloudSyncService` en el host de la extensión del IDE y `handleWorkerRequest` en el borde de Cloudflare.

![Canalización de sincronización en el borde: las cabeceras If-None-Match coincidentes cortocircuitan en el isolate del Worker (304 Not Modified) con cero lecturas en D1.](figures/fig1_edge_sync_arch.pdf)  
*Fig. 1. Canalización de sincronización en el borde: las cabeceras `If-None-Match` coincidentes cortocircuitan en el isolate del Worker (`304 Not Modified`) con cero lecturas en D1.*

### A. Invalidación Condicional por ETag

En `GET /api/team/sync`, el Worker consulta `getTeamVersion(teamCode)` en el mapa `teamVersions` del isolate. Si la cabecera `If-None-Match` del cliente coincide, el manejador devuelve inmediatamente `304 Not Modified` con cuerpo vacío. Solo un fallo de caché dispara las seis consultas D1 sobre `team_bosses`, `team_missions`, `raids` pendientes y resueltos, la clasificación top-10 de `trainers` y los `tournaments` diarios. Cualquier punto de entrada mutante (`/api/auth/register`, `/api/teams/create`, `/api/teams/join` o lotes de eventos) invoca `bumpTeamVersion`, invalidando etiquetas obsoletas.

### B. Control en Cliente, Guardados Delta y Cuotas

En el cliente, `CloudSyncService.pollTeamSync` aplica dos guardas previas antes de emitir cualquier llamada de red: la ventana debe estar enfocada o el webview visible, y el tiempo transcurrido desde `lastPollAt` debe superar `POLL_MIN_INTERVAL_MS` (15 s). Para la persistencia en la nube, `POST /api/save/sync` rechaza cargas superiores a 262.144 bytes con HTTP `413` y fusiona diccionarios parciales `patch` en el objeto JSON almacenado. Finalmente, `POST /api/events/batch` consulta `rate_limits` para `(trainer_id, day_key)` y devuelve HTTP `429` cuando `event_count >= 120`.

---

## IV. Configuración Experimental e Implementación

Evaluamos el manejador exacto del Worker (`worker/src/index.ts`, empaquetado mediante `esbuild` para Node.js v22.20.0) acoplado al módulo compilado `CloudSyncService` (`extension/out/cloud-sync.js`). Un adaptador instrumentado en memoria `D1DatabaseLike` registró cada llamada `first()`, `all()` y `run()`. Evaluamos tres cargas de trabajo: (1) una ablación de sincronización de 100 sondeos con 4 mutaciones de actividad comparando el sondeo condicional con ETag frente al sondeo incondicional `200 OK`; (2) cargas de guardado en la nube de instantánea completa frente a parche delta más una prueba de desbordamiento de 270.000 bytes; y (3) una ráfaga de 125 peticiones frente a `MAX_EVENTS_PER_DAY = 120`.

---

## V. Resultados y Discusión

### A. Estudio de Ablación: ETag 304 Condicional vs. Sondeo Incondicional

La Tabla I y la Figura 2 resumen la ablación de 100 sondeos. El sondeo incondicional ejecuta 716 consultas de lectura en D1 y transfiere 65.440 bytes de JSON. Habilitar `If-None-Match` en `CloudSyncService` sirve 99 de 100 sondeos como HTTP `304`, reduciendo las lecturas en D1 a 124 (82,68% de reducción) y los bytes de carga HTTP a 653 (99,00% de reducción). La latencia media del manejador en proceso se mantiene por debajo del milisegundo en ambos modos (218,05 µs frente a 194,58 µs).

*TABLA I: Ablación de Sincronización de 100 Sondeos con 4 Mutaciones (Node.js v22.20.0)*

| Modo de Sondeo | Aciertos 304 | 200 OK | Lecturas D1 | Carga (B) | Media (µs) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Incondicional (`200`) | 0 | 100 | 716 | 65 440 | 194,58 |
| Condicional (ETag) | 99 | 1 | 124 | 653 | 218,05 |
| **Reducción** | -- | -- | **82,68%** | **99,00%** | -- |

![Resultados de ablación: (a) ETag 304 reduce las consultas de lectura D1 en 82,68%; (b) el parcheo delta reduce las cargas de guardado en la nube en 96,45%.](figures/fig2_ablation_d1_etag.pdf)  
*Fig. 2. Resultados de ablación: (a) ETag `304` reduce las consultas de lectura D1 en 82,68%; (b) el parcheo delta reduce las cargas de guardado en la nube en 96,45%.*

### B. Guardado Delta en la Nube y Límites de Cuota Diaria

Subir un guardado completo de 6 mascotas y 24 decoraciones requiere 2.255 bytes, mientras que un `patch` delta que actualiza dinero e inventario ocupa 80 bytes, una reducción de carga del 96,45% devolviendo HTTP `200`. Enviar un bloque de 270.000 bytes dispara HTTP `413` antes de que ocurra cualquier escritura en D1. Bajo la prueba de ráfaga de 125 peticiones, exactamente 120 peticiones tienen éxito (`200 OK`) y las 5 restantes son rechazadas (`429`).

### C. Amenazas a la Validez

En despliegues multirregión en el borde, los isolates de Cloudflare Worker no comparten una única instancia global de `Map`; por tanto, `teamVersions` actúa como una caché blanda por isolate. En arranques en frío o enrutamiento entre POP, un cliente retrocede limpiamente a una única lectura D1 `200 OK` y restablece su ETag. Nuestro adaptador D1 instrumentado mide conteos exactos de sentencias SQL y tiempo de CPU del manejador en lugar de la latencia de ida y vuelta WAN.

---

## VI. Disponibilidad de Datos y Código

El código fuente del Worker (`worker/src/index.ts`), el esquema SQLite D1 (`worker/schema.sql`), el módulo de sincronización en cliente (`extension/src/cloud-sync.ts`) y el script de benchmark (`evidencias/bench_paper8.js`) están disponibles públicamente en https://github.com/wisrovi/pokemon-pets bajo Doble Licencia (PolyForm Noncommercial / AGPLv3).

---

## VII. Impacto Amplio y Ética

La autenticación sin contraseña derivada del sistema operativo elimina la fricción de almacenar credenciales, pero conlleva riesgo de colisión si dos compañeros comparten nombres de usuario cortos y nombres de host idénticos; los usuarios pueden sobrescribir `trainerId` en la configuración. Los topes diarios estrictos y los límites de carga de 256 KB previenen tanto bucles accidentales del IDE como el agotamiento malicioso de cuotas en niveles serverless compartidos.

---

## VIII. Conclusión y Trabajo Futuro

Combinar una ruta rápida HTTP `304` dentro del isolate con guardados delta en la nube y límites diarios de tasa en D1 hace viable la sincronización multidesarrollador en IDE sobre infraestructura de borde gratuita, reduciendo las lecturas en D1 en 82,68% y el ancho de banda de sondeo en 99,00%. El trabajo futuro evaluará Durable Objects para la consistencia de invalidación ETag entre POP.

---

## Agradecimientos

El autor agradece a los contribuyentes de código abierto del ecosistema `wisrovi-suit`.

---

## Referencias

[1] L. Lamport, "Time, clocks, and the ordering of events in a distributed system," *Communications of the ACM*, vol. 21, no. 7, pp. 558–565, 1978.

[2] M. Shapiro, N. Preguiça, C. Baquero, and M. Zawirski, "Conflict-free replicated data types," in *Stabilization, Safety, and Security of Distributed Systems (SSS)*. Springer, 2011, pp. 386–400.

[3] R. T. Fielding, M. Nottingham, and J. Reschke, "HTTP semantics," IETF, RFC 9110, 2022.

[4] P. S. Almeida, A. Shoker, and C. Baquero, "Delta state replicated data types," *Journal of Parallel and Distributed Computing*, vol. 111, pp. 162–173, 2018.

[5] W. S. Rodriguez Villamizar, "Deterministic leader-follower state locking and hybrid LAN-edge synchronization for multi-instance IDE extensions," wPokemon Technical Series, Paper 2, 2026. [Online]. Available: https://github.com/wisrovi/pokemon-pets/tree/main/papers/paper_2_multiwindow_lan_edge_sync

[6] Ó. Pedreira, F. García, N. R. Brisaboa, and M. Piattini, "Gamification in software engineering -- a systematic mapping," *Information and Software Technology*, vol. 57, pp. 157–168, 2015.

[7] A. N. Meyer, T. Fritz, G. C. Murphy, and T. Zimmermann, "Software developers' perceptions of productivity," in *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29.
