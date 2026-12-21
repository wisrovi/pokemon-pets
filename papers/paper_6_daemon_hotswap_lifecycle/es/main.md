# Intercambio en Caliente sin Tiempo de Inactividad y Validación de Integridad Binaria para Demonios Complementarios Multiplataforma en IDE

**Autor:** William Steve Rodriguez Villamizar (wisrovi rodriguez)  
*Líder de IA y Arquitecto de Soluciones, wisrovi-suit*  
Badajoz, Extremadura, España  
`wisrovi.rodriguez@gmail.com`  
*Respaldado por wisrovi-suit (`https://github.com/wisrovi/w-cli`).*

---

## Resumen

Distribuir binarios complementarios nativos independientes junto con extensiones de Visual Studio Code introduce modos de fallo operativos: descargas HTTP truncadas, páginas de error HTML guardadas como ejecutables, cachés de sprites sin límite y terminación forzosa de procesos durante sesiones activas. Presentamos el motor de ciclo de vida y almacenamiento del demonio multiplataforma implementado en wPokemon v1.9.3 (`arena-bridge.ts`, `sprite-cache.ts` y `arena-native`). La arquitectura combina descargas atómicas en archivos temporales, verificación de bytes mágicos `ELF`/`PE` (`isValidExecutablePayload`), intercambio en caliente negociado por versión protegido por `HTTP 409 Conflict` durante duelos activos y una caché LRU acotada a 80 archivos de sprites. A lo largo de 25 000 comprobaciones de carga útil binaria, la validación de cabecera mágica alcanza un 100 % de exactitud (0 falsos positivos, 0 falsos negativos) con una latencia media de 0,086 $\mu\text{s}$ ($p_{95}=0,090\,\mu\text{s}$). Bajo 50 intentos de actualización con duelo activo, la guarda `409` bloquea 50/50 reinicios inseguros (0 % de duelos interrumpidos frente al 100 % con terminaciones sin protección), mientras completa limpiamente 50/50 apagados en reposo ($p_{50}=345,66\,\mu\text{s}$). Por su parte, la expulsión LRU de `SpriteCache` reduce los archivos retenidos en 300 solicitudes en un 73,33 % (80 frente a 300).

**Palabras clave:** Ciclo de Vida de Demonios, Intercambio en Caliente, Validación Binaria, ELF, PE, Caché LRU, Extensiones de IDE.

---

## 1. Introducción

Descargar el renderizado pesado desde las vistas web de Electron hacia un demonio nativo en Go/Ebitengine (`wpokemon-arena`) mantiene intactos los presupuestos de fotogramas del IDE [4], [5], pero incluir binarios nativos dentro de una extensión JavaScript genera bordes de despliegue frágiles. Empaquetar ejecutables tanto de Linux como de Windows en un único VSIX infla las descargas de la extensión, mientras que obtener binarios en tiempo de ejecución conlleva el riesgo de guardar páginas HTML 404 cautivas o búferes parciales a través de proxies corporativos inestables.

Un segundo riesgo surge durante las actualizaciones de la extensión. Cuando un usuario actualiza la extensión a la v1.9.3 mientras un demonio anterior v1.9.2 ya se encuentra ejecutando en el puerto `47840`, emitir ciegamente `SIGKILL` aborta las batallas activas y deja estado obsoleto, mientras que omitir la actualización provoca desfase de versiones [1], [6].

Resolvemos ambos problemas mediante un ciclo de vida de cuatro etapas:

1. **Protección de Plataforma y URL:** `getNativeArenaPlatformSupport` y `parseLocalhostArenaUrl` restringen el inicio automático a sesiones de escritorio locales x64/ia32 y hosts de bucle local (*loopback*).
2. **Integridad Binaria Atómica:** Las descargas se preparan en archivos temporales con alcance de PID y deben superar un umbral mínimo de 1 MB junto con la validación de cabecera `ELF` (`0x7F ELF`) o `PE` (`MZ`) antes del renombrado atómico.
3. **Intercambio en Caliente Protegido por Conflictos:** `ensureNativeArenaRunning` compara `/health` `version` frente a `NATIVE_ARENA_EXPECTED_VERSION` y envía `POST /shutdown`, que devuelve `409 Conflict` siempre que haya un duelo activo en curso.
4. **SpriteCache LRU Acotada:** `SpriteCache` deduplica las peticiones concurrentes y expulsa los archivos `.png` más antiguos por encima de un límite de 80 sprites.

---

## 2. Trabajos Relacionados

La consistencia de estado distribuido y los protocolos de transición segura sustentan los servicios en segundo plano fiables [1]–[3]. En el plano gráfico, los lienzos aislados en navegador sufren límites de escalado bajo altos recuentos de entidades [4], [5], lo que motiva procesos complementarios nativos. En herramientas de desarrollo, las interrupciones no planificadas y las cadenas de herramientas rotas imponen elevados costes de reanudación [7], [8]. A diferencia de los scripts de lanzamiento improvisados, wPokemon trata al demonio complementario como un servicio versionado, consciente de conflictos y con verificación binaria determinista.

---

## 3. Arquitectura Propuesta y Metodología

La Figura 1 describe la tubería multiplataforma de actualización y gestión de caché compartida por `arena-bridge.ts` y `arena-native`.

![Ciclo de vida multiplataforma del demonio: verificación atómica ELF/PE, intercambio en caliente POST /shutdown protegido por 409 y expulsión LRU de sprites a 80 archivos.](figures/fig1_hotswap_arch.pdf)
*Figura 1: Ciclo de vida multiplataforma del demonio: verificación atómica `ELF`/`PE`, intercambio en caliente `POST /shutdown` protegido por `409` y expulsión LRU de sprites a 80 archivos.*

### 3.1 Preparación Atómica y Verificación de Cabecera Mágica

Antes de reemplazar un binario desactualizado, la extensión verifica tanto el tamaño de la carga útil ($\ge 1\,000\,000$ bytes) como los bytes mágicos de la plataforma: `0x7F 0x45 0x4C 0x46` en Linux (`ELF`) o `0x4D 0x5A` (`MZ`) en Windows (`PE`). Las cargas útiles que fallan cualquiera de las dos comprobaciones se desenlazan inmediatamente del área temporal sin tocar el ejecutable activo.

### 3.2 Intercambio en Caliente Negociado por Versión (`409 Conflict`)

Cuando `checkNativeArenaHealthInfo` detecta un demonio en ejecución cuya versión semántica difiere de `1.9.3`, el anfitrión invoca `requestNativeArenaShutdown`. Dentro de `arena-native`, un contador de duelos protegido por mutex rechaza las solicitudes de apagado con `HTTP 409` mientras una batalla está en vivo, aplazando el intercambio hasta que la arena vuelve al estado de reposo.

---

## 4. Configuración Experimental e Implementación

Todos los benchmarks se ejecutaron en Node.js v22.20.0 sobre `extension/out/arena-bridge.js` y `extension/out/sprite-cache.js`. En primer lugar, evaluamos `isValidExecutablePayload` a lo largo de $N=5\,000$ lotes (25 000 comprobaciones totales) abarcando cargas útiles válidas ELF/PE de 1 MiB, páginas HTML 404, cabeceras truncadas de 4 bytes y archivos ZIP. En segundo lugar, probamos `SpriteCache` a lo largo de 300 descargas secuenciales de sprites comparando un límite LRU de 80 archivos frente a una configuración sin acotar de 500 archivos. En tercer lugar, ejecutamos 100 sondas de actualización (50 durante duelos activos, 50 en reposo) contra un servidor HTTP que implementa `/health` y `POST /shutdown` (`409` frente a `200`).

---

## 5. Resultados y Discusión

### 5.1 Exactitud y Latencia de Validación Binaria

La Tabla I resume los resultados de integridad binaria. A lo largo de 25 000 comprobaciones, `isValidExecutablePayload` alcanzó un 100 % de exactitud (10 000 verdaderos positivos, 15 000 verdaderos negativos, 0 falsos positivos/negativos) con una latencia mediana de $0,022\,\mu\text{s}$ ($\text{media}=0,086\,\mu\text{s}$, $p_{95}=0,090\,\mu\text{s}$, $p_{99}=0,248\,\mu\text{s}$).

**Tabla I: Resumen de Benchmarks de Ciclo de Vida, Integridad e Intercambio en Caliente**

| Métrica del Subsistema | Resultado Medido | Latencia ($p_{50}$ / $p_{95}$) |
| :--- | :---: | :---: |
| Guarda ELF/PE (25k comp.) | 100 % exactitud | 0,022 / 0,090 $\mu\text{s}$ |
| Guarda `409` (Duelos, $n=50$) | 0/50 interrump. | 345,66 / 1041,49 $\mu\text{s}$ |
| Apagado Limpio ($n=50$) | 50/50 exitosos | -- |
| `SpriteCache` LRU (lím.=80) | 80/300 retenidos | 86,74 ms total |

### 5.2 Estudio de Ablación: Guarda de Intercambio y Expulsión LRU

La Figura 2 presenta ambos experimentos de ablación. Sin la guarda `409 Conflict`, emitir reinicios forzosos en 50 intentos de actualización con duelo activo interrumpe 50/50 duelos (100 % de disrupción). Con la guarda `409`, 50/50 actualizaciones activas se aplazan de forma segura (0 % de disrupción), mientras que 50/50 apagados en reposo se completan limpiamente. En almacenamiento, la expulsión LRU de `SpriteCache` limita los archivos retenidos a 80 tras 300 solicitudes de sprites (73,33 % de reducción de archivos en disco) y finaliza en 86,74 ms frente a 127,50 ms sin límite.

![(a) Tasa de interrupción en duelo activo (SIGKILL sin guarda frente a /shutdown protegido por 409). (b) Archivos de sprites retenidos tras 300 solicitudes.](figures/fig2_ablation_lifecycle.pdf)
*Figura 2: (a) Tasa de interrupción en duelo activo (SIGKILL sin guarda frente a `/shutdown` protegido por 409). (b) Archivos de sprites retenidos tras 300 solicitudes.*

### 5.3 Amenazas a la Validez

Las comprobaciones de bytes mágicos y tamaño detectan descargas truncadas y respuestas de error HTML en lugar de manipulaciones criptográficas adversarias; futuras versiones pueden incorporar firmas de manifiesto SHA-256 sobre el mismo paso de preparación atómica.

---

## 6. Declaración de Disponibilidad de Datos y Código

Todo el código fuente, las pruebas unitarias y `bench_paper6.js` están disponibles en `https://github.com/wisrovi/pokemon-pets` bajo Licencia Dual (PolyForm Noncommercial / AGPLv3). Reproducir la Tabla I requiere ejecutar `node` sobre `papers/paper_6_daemon_hotswap_lifecycle/evidencias/bench_paper6.js`.

---

## 7. Impacto Social y Declaración Ética

Restringir la comunicación del demonio a direcciones de bucle local (`127.0.0.1`/`localhost`) evita la exposición remota en red, mientras que el almacenamiento en caché LRU acotado previene el crecimiento ilimitado en disco en los portátiles de los desarrolladores.

---

## 8. Conclusión y Trabajo Futuro

Combinar la validación atómica de cabeceras `ELF`/`PE`, el intercambio en caliente `/shutdown` protegido por `409` y la expulsión LRU de sprites a 80 archivos elimina la interrupción de duelos activos durante actualizaciones y reduce la huella de caché en un 73,33 %. El trabajo futuro integrará sumas de verificación SHA-256 firmadas en `/health` y en los manifiestos de descarga.

---

## Agradecimientos

El autor agradece al proyecto `wisrovi-suit` por la infraestructura multiplataforma de compilación y pruebas.

---

## Referencias

1. L. Lamport, «Time, Clocks, and the Ordering of Events in a Distributed System», *Communications of the ACM*, vol. 21, n.º 7, pp. 558–565, 1978, doi: 10.1145/359545.359563.
2. M. Shapiro, N. Preguiça, C. Baquero y M. Zawirski, «Conflict-Free Replicated Data Types», en *Stabilization, Safety, and Security of Distributed Systems (SSS)*, Springer, 2011, pp. 386–400, doi: 10.1007/978-3-642-24550-3_29.
3. P. S. Almeida, A. Shoker y C. Baquero, «Delta State Replicated Data Types», *Journal of Parallel and Distributed Computing*, vol. 111, pp. 162–173, 2018, doi: 10.1016/j.jpdc.2017.08.003.
4. T. Horak, U. Kister y R. Dachselt, «Comparing Rendering Performance of Common Web Technologies for Large Graphs», *IEEE Transactions on Visualization and Computer Graphics*, 2018, doi: 10.1109/TVCG.2018.2865235.
5. M. M. Mobeen y L. Feng, «High-Performance Volume Rendering on the Ubiquitous WebGL Platform», en *IEEE 14th International Conference on High Performance Computing and Communication (HPCC)*, 2012, pp. 381–388, doi: 10.1109/HPCC.2012.58.
6. A. N. Meyer, T. Fritz, G. C. Murphy y T. Zimmermann, «Software Developers' Perceptions of Productivity», en *Proceedings of the 22nd ACM SIGSOFT International Symposium on Foundations of Software Engineering (FSE)*, 2014, pp. 19–29, doi: 10.1145/2635868.2635892.
7. C. Parnin y S. Rugaber, «Resumption Strategies for Interrupted Programming Tasks», *Software Quality Journal*, vol. 19, n.º 1, pp. 5–34, 2011, doi: 10.1007/s11219-010-9104-9.
8. G. Mark, D. Gudith y U. Klocke, «The Cost of Interrupted Work: More Speed and Stress», en *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI)*, 2008, pp. 107–110, doi: 10.1145/1357054.1357072.
