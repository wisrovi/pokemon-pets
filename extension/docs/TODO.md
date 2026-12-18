# TODO — Roadmap por Fases

## Fase A — Controles de Tiempo, Clima y Gestión Rápida
- [x] **Hora de anochecer configurable a voluntad**: ajustar inicio y fin del ciclo nocturno (`nightStartHour` / `nightEndHour`) en configuración y desde el menú `Actions`.
- [x] **Selector directo de clima a voluntad**: elegir directamente `Clear`, `Rain`, `Snow`, `Blossoms` o `Auto` sin depender de rotación automática.
- [x] **Multiplicador de velocidad de tiempo (`1x`, `2x`, `4x`)**: acelerar el movimiento, animaciones, timers y crecimiento de plantas.
- [x] **Mover Poké Balls capturadas en el suelo**: arrastrar y reubicar las `CapturedPokeball` en el jardín guardando sus coordenadas.

## Fase B — Construcción Avanzada y Navegación de Mapa Grande
- [x] **Colocación en cadena / arrastre (estilo *Age of Empires*)**: arrastrar para colocar automáticamente líneas de vallas, árboles, caminos y estanques con previsualización y cálculo de coste total.
- [x] **Mapa desplazable (Panning / Cámara)**: mundo más grande que el viewport visible con desplazamiento mediante ratón o teclado.

## Fase C — Vida Social, Agua, Minijuegos e Interacción Conversacional
- [x] **Interacción con agua cercana**: que todos los Pokémon se acerquen a la orilla de los estanques para beber agua o bañarse (`splash` + Stamina), y los acuáticos naden dentro.
- [x] **Interacciones grupales y minijuegos autónomos entre Pokémon**: pasarse la pelota entre varios Pokémon o hacer carreras amistosas en el jardín.
- [x] **Chat / diálogo interactivo con los Pokémon**: hablar con un Pokémon desde el HUD y que responda con burbuja de diálogo según su especie, estado de ánimo, amistad, naturaleza, clima y hora.

## Fase D — Gimnasio Pokémon Local (Estilo *Pokémon GO*)
- [x] **Gimnasio Pokémon en el jardín**: estructura colocable para asignar Pokémon a entrenar (XP/stats pasivos) y defender frente a retadores NPC, generando oro, XP y medallas.

## Fase E — Multijugador Automático para Equipos (Cloudflare Workers + D1)
- [x] **Código y esquema D1 del Cloudflare Worker (`worker/`)**: subproyecto `worker/` con esquema SQL de D1 (`worker/schema.sql`), endpoints REST (`worker/src/index.ts`), autenticación por `Trainer ID` + `Team Code` + token de usuario en `SecretStorage` (sin secretos en la extensión) y guía de despliegue (`worker/README.md`).
- [x] **Protección estricta de cuota (Workers + D1)**:
  - Polling conservador (solo ventana enfocada, >=60s) con caché `ETag` / `If-None-Match` (`304 Not Modified` sin consultar D1).
  - Agrupación (*batching*) de eventos de productividad + *cooldown* estricto de 15 min entre Raiders + *rate limiting* diario en D1.
- [x] **Cloud Save automático multi-entorno**: endpoints `POST/GET /api/save/sync` y subida desde el modal de Team Sync.
- [x] **Pokémon Raider automático (`⚔ Raider`) entre jardines del equipo**: etiqueta `⚔ Raider` en el HUD del Pokémon, envío automático tras actividad de código, aparición física con etiqueta `⚔ De: <autor>`, intercambio de proyectiles y medallas/estrellas.
- [x] **Incursiones Cooperativas (Auto-Raid Boss), Misiones, Ranking y Torneos Automáticos**: jefe semanal, metas de commits, leaderboard y torneo automático en Worker + modal Team Sync.
- [x] **Despliegue remoto en Cloudflare (`wpokemon-team-worker.wisrovi-rodriguez.workers.dev`)**: D1 `wpokemon_team_db` creada (`bacdf962-9926-4d76-bcd6-9a673ff58133`), `schema.sql` aplicado y Worker desplegado y verificado en `/health`.
- [x] **Publicación pública en Marketplace (`wPokemon` / `wpipe.wpokemon`) y `git push`**: subida y publicada (`Public`, `1.5.0`) en Visual Studio Marketplace bajo el publisher `wpipe` (`https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon`) y pusheado a `wisrovi/pokemon-pets` (`main`).

## Fase F — Arena Nativa Desacoplada y Cero Invasión al Terminal
- [x] **Eliminar la Arena del panel inferior (`pokemon-pets.panelView`)**: suprimir `revealArenaPanel()` y el webview del panel inferior para que los duelos jamás roben el foco ni cambien de pestaña mientras se trabaja en el Terminal.
- [x] **Routing inteligente (`arena-bridge.ts`: Binario activo → Fallback en la misma granja)**: consultar `GET http://127.0.0.1:47840/health`; si el binario nativo está activo, el Pokémon sale dejando su bandera (`RaidFlagObject`) y pelea en el overlay nativo (`POST /duel/start`); si no está activo, el duelo ocurre directamente dentro de la misma granja lateral sin abrir paneles adicionales.
- [x] **Binario nativo multiplataforma (`arena-native/`, Linux & Windows)**: ejecutable ligero (`Go`/`Rust`) oculto en reposo (~0% CPU) que muestra una franja transparente, sin bordes, *always-on-top* y *click-through* en el borde inferior de la pantalla únicamente durante el duelo, ocultándose de nuevo al terminar.
- [x] **Alojamiento en Cloudflare R2/Pages e instalador con SHA-256**: alojar los binarios compilados en Cloudflare R2/Pages (sin consumir cuota D1) y añadir en la extensión instalación automática con verificación SHA-256 en Desktop + comando listo para copiar si falla o si se usa `code-server`.
- [x] **Validación QA de 100 batallas consecutivas (protocolo `wpokemon-100-battles-qa`)**: ejecutar las 100 batallas consecutivas entre los 3 `code-server` (con 5 segundos de espera tras cada batalla) tanto en modo binario nativo como en fallback en la misma granja, verificando `pets = 1`, bandera limpia, cero duplicados, cero robo de foco al Terminal y `0` errores JS.

## Fase G — AI Focus Buff y Coreografía Táctica 1:1 (Inspirado en Tokendex)
- [x] **AI Focus Buff diario por tokens locales (sin XP infinita)**: leer localmente los logs de CLIs de IA (`Claude Code`, `Codex`, `Gemini`, etc.) para cargar una barra diaria (`0% → 100%`) con tope de 1 recompensa fija al día (`+10% HP` pasivo en Arena y/o `+150$` diarios), sin otorgar XP ni inflar el nivel de los Pokémon.
- [x] **Transparencia táctica y coreografía 1:1 en Arena**: mostrar un banner táctico inicial con ventaja elemental, clima y probabilidades reales (`elemental.ts`), y sincronizar cada turno en `main.js` con `round.attackerHpPct` / `round.defenderHpPct`, salto evasivo en `isDodged`, sacudida en `isCrit` y destello en `isUltimate`.

## Fase H — Tabla Oficial de 18 Tipos y Movimientos por Especie (Inspirado en PokéAPI Type Chart)
- [x] **Tabla completa de 18 tipos con doble tipo en `elemental.ts`**: incorporar los 18 tipos oficiales (`steel`, `fairy`, `rock`, `ground`, `poison`, `bug`, `ghost`, etc.) con cálculo real de doble tipo (`eff1 * eff2`, escalando inmunidades `0x` a `0.35x` para garantizar duelos fluidos) y mostrar el multiplicador exacto del cruce en el banner táctico de la Arena.
- [x] **Movimientos característicos por especie (build-time)**: enriquecer el catálogo estático con ataques reales por especie (ej. *Charizard* → *Blast Burn*, *Gengar* → *Shadow Ball*, *Pikachu* → *Volt Tackle*) sin depender de red ni servidores MCP en tiempo de ejecución.

## Fase I — Pulido Visual de Evolución y Escalado por Nivel (Inspirado en My Codachi)
- [x] **Escalado visual progresivo por nivel**: aumentar sutilmente el tamaño de renderizado del Pokémon en el jardín y la Arena conforme sube de nivel (ej. con tope máximo controlado) para que la diferencia entre niveles bajos y altos sea visible al instante.
- [x] **Transición visual al evolucionar**: emitir una nube de partículas/destello (~1s) justo antes de cambiar al nuevo sprite cuando un Pokémon evoluciona en la granja.

## Fase J — Interacción Minimalista de Pokémon y Casa Elemental
- [x] **Hover rápido (`1s`) sin clics accidentales**: al pasar el ratón sobre un Pokémon o su Casa, mostrar la mini-tarjeta informativa (`Nombre · Lv · Elemento · XP/Estado`) y ocultarla automáticamente tras `1000 ms`.
- [x] **Clic izquierdo = Corazones + Emoción dinámica**: acariciar al instante sacando corazones y mostrando una emoción acorde a su estado real (feliz `♥`/`♪`/`✨`, triste `💧`, enojado `💢`, cansado `💤` o curioso `!`/`?`), sin abrir menús.
- [x] **Menú contextual en clic derecho (solo iconos + tooltips)**: barra compacta de iconos con tooltip al hacer hover (`🏠` House, `★` Leader unificado con Raider, `⚔` Visit Farm, `⚾` Poké Ball). Ocultar por defecto `💬 Talk`, `✎ Rename` y `⚔ Spar`, activables desde Settings (`enablePetChat`, `enablePetRename`, `enableLocalSpar`).
- [x] **Casa Elemental con estancia real Día/Noche**: tejado coloreado automáticamente según el tipo del Pokémon residente, ventana con luz cálida + humo cuando está ocupada, caminata física A* hasta entrar (`1 min` de día con salida automática + *Well-Rested*; toda la noche si es de noche), y menú de 3 iconos con tooltip (`🚪` Sacar/Llamar, `⬆` Mejorar, `✋` Mover).
