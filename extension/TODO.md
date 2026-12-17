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

## Fase F — Arena Nativa Desacoplada (Binario Linux / Windows)
- [ ] **Investigar binario nativo de Arena (Linux / Windows)**: instalar un binario ligero independiente en el SO (overlay/ventana transparente sobre el escritorio o barra inferior) que actúe como la Arena externa fuera de VS Code; permanecer oculto/inactivo en reposo, activar únicamente a los personajes cuando inicie un duelo, ejecutar la pelea animada y ocultar su parte visual al terminar para que los Pokémon regresen a su granja en VS Code.
