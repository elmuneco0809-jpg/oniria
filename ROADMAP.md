# ROADMAP — ONIRIA

## v0.1 — The Dream Archive (Completado)
- Archivo local-first en IndexedDB con inicio vacío, 10 módulos base, integración segura con Gemini y Explorador 3D inicial.

## v0.2 — Dual Experience (Completado)
- Interfaz dual adaptativa (Vertical Dream Journal + Horizontal Dream Studio), continuidad sin desmontaje entre orientaciones, PWA optimizada para iPhone/Safari y perfiles gráficos móviles.

## v0.3 — Dream Walker (Completado)
- Pantalla completa inmersiva con modo alternativo para iPhone/Safari y menú de pausa flotante.
- Dream to World («Reconstruir en 3D») con Gemini y JSON estrictamente validado diferenciando recuerdos reales vs completados.
- Motor procedural de 33 recursos, editor 3D completo (Undo/Redo, cuadrícula, materiales, clima, terreno, JSON), física onírica, puertas funcionales, escaleras transitables, pasos por superficie y puente cinematográfico.

## v0.4 — Living Dreams (Completado)
- Motor procedural de personajes humanos (15 parámetros) y 17 animaciones modulares con IK de silla, zancada real sin deslizamiento, parpadeo, mirada y sincronización labial exclusiva del hablante activo.
- Motor procedural de 7 especies animales con 8 comportamientos diferenciados y sonidos procedurales.
- Dream to Experience (mundo + secuencia cronológica validada), Director de Eventos determinista, 3 modos de experiencia y Escenario Independiente de Pruebas aislado del archivo personal.
- Sistema vocal ético (Web Speech API local + perfiles reutilizables + divulgación transparente + rutas honestas en servidor), audio espacial 3D con reverberación y mezclador de 5 canales.
- Optimización por LOD, `maxActiveActors`, frustum culling y recuperación de contexto WebGL.

## v0.5.0 — Dream Cartoon (Completado)
- Motor independiente de animación cinematográfica 2D (*ONIRIA Cartoon Style*) con 4 perspectivas anatómicas reales, 12 peinados, 12 animaciones con IK, 10 expresiones, 9 visemas, 8 escenarios multicapa y 6 atmósferas.
- Dream Cartoon Studio (`16:9` y `9:16`, pantalla completa inmersiva, línea temporal determinista y Modo de Inspección Artística con 3 personajes originales de referencia).
- Editor de Personajes 2D integrado en Estudio y Biblioteca de Recuerdos, Dream to Cartoon con Gemini validado por lista blanca, adaptador vocal modular listo para ANIMA y respaldos compatibles `v0.1`–`v0.5`.

## v0.5.1 — Dream Intelligence (Completado)
- Protocolo permanente `DREAM_PROCESSING_PROTOCOL.md` cargado dinámicamente por el servidor y endpoints seguros de procesamiento multimodal, transcripción de audio, búsqueda semántica y Dream Fusion.
- Recepción Inteligente de sueños, página individual de 6 pestañas con relato original inmutable y ampliaciones fechadas, 7 vistas de archivo, importación masiva multiformato y estadísticas reales diferenciando *Días sin recuerdo* vs *Días sin registro*.
- Memoria permanente con variaciones y fusión autorizada de duplicados, aristas confirmadas vs sugeridas en el Atlas, estudio Dream Fusion ficticio trazable, panel de automatización, IndexedDB v3 y respaldos compatibles `v0.1`–`v0.5.1` + exportación `.md`.

## v0.5.2 — Gemini Neural Voices (Reemplazado)
- Voces Gemini TTS en el servidor. Retirado por completo en v0.5.3.

## v0.5.3 — Independence Revolution (Completado)
- Fase A: eliminación de toda IA externa; servidor reducido a archivos estáticos y voces del mismo origen.
- Fase B: ONIRIA Local Intelligence + importación de JSON preparado.
- Fase C: FER Neural Voice Engine (normalizador, G2P propio, inferencia Piper/VITS en WASM, `.ferVoice`, caché, visemas).
- Fase D: FER Voice Studio (voces, pruebas A/B, perfiles, pronunciaciones, dataset de voz propia).
- Fase E: integración con Narrador Nocturno (capítulos, marcadores, temporizador), 2D y 3D (audio primero, visemas).
- Fase F: verificación sin conexión con registro de red, documentación y licencias.

## v0.6 — Próximas evoluciones propuestas
- **Prueba en iPhone 11 físico** (Safari y PWA instalada): RTF real, memoria, pantalla bloqueada, dictado.
- Modelos propios para las identidades pendientes (ONIRIA, VICENTE, LUCÍA, EFRAÍN, SANTIAGO), entrenados con grabaciones autorizadas (ver `VOICE_TRAINING_GUIDE.md`).
- Transcripción automática local ligera (si un modelo cabe en la memoria de un iPhone 11).
- Variantes cuantizadas (int8) de las voces para acelerar la inferencia en móviles.
- Motor musical propio sincronizado a la línea temporal.
- Exportación de producciones 2D/3D a video final (`16:9` y `9:16`) con subtítulos integrados.
- Ampliación de props, prendas, animales 2D y sincronización cifrada opcional entre dispositivos.
