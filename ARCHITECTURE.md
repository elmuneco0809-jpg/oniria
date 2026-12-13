# ARCHITECTURE — ONIRIA v0.4 (Living Dreams)

## 1. Arquitectura Dual, Viewport 3D Despejado y Pantalla Completa sin desmontaje

El contenedor raíz `src/App.tsx` mantiene un **único host de vista (`<main>`)** compartido entre:
- **Dream Journal** (vertical): encabezado compacto + barra inferior de 5 accesos con áreas seguras iOS.
- **Dream Studio** (horizontal): barra lateral plegable hacia los módulos de estudio y el archivo.
- **Explorador 3D (`DreamExplorer3DView.tsx`)**: en vista normal, el escenario WebGL ocupa un viewport despejado, seguido por `EventTimelineBar` y `ExplorerDock` apilados debajo sin superponerse a subtítulos ni controles táctiles. En **Pantalla Completa (`explorerFullscreen`)**, se oculta la navegación y el dock sin desmontar WebGL, conservando estado y posición con Fullscreen API o modo inmersivo CSS (`useImmersiveFullscreen.ts`). Durante reproducción `cinematografico` a pantalla completa, los controles de exploración se ocultan automáticamente manteniendo el botón rápido de salida siempre accesible.

## 2. Motores de Personajes, Animales y Simulación Determinista (`src/engine3d/`)

- `src/engine3d/humanCharacterEngine.ts`: construye rigs humanos articulados a partir de `HumanCharacterProfile` (15 parámetros), con `detailGroup` para LOD por distancia, parpadeo periódico, `lookAt` hacia otro actor, cinemática inversa analítica al sentarse sobre sillas y sincronización labial controlada exclusivamente para el hablante activo.
- `src/engine3d/animalEngine.ts`: construye rigs diferenciados para 7 especies (`gato`, `perro`, `gallina`, `loro`, `caballo`, `vaca`, `ave_pequena`) con proporciones y ciclos motores propios para 8 comportamientos.
- `src/engine3d/livingDreamEngine.ts`: motor determinista `evaluateLivingDreamAtTime(scene, t, ctx)` que reconstruye poses, posiciones, diálogos, clima/iluminación dinámica y fenómenos oníricos tanto hacia adelante como al retroceder la barra de tiempo; validador estricto por lista blanca `validateAndSanitizeDreamExperience` (nunca ejecuta código generado por IA); y generador del **Escenario Independiente de Pruebas (`isTestScenario: true`)**.
- `src/engine3d/dreamWorldValidator.ts` y `src/engine3d/worldMath.ts`: preservan compatibilidad con escenas `v0.1`–`v0.3`, colisiones sólidas, puertas abatibles, escaleras transitables, física vertical y recorridos de cámara.
- **Optimización en tiempo real**: frustum culling para suspender actualizaciones de animación fuera de cámara, límite `maxActiveActors`, LOD por distancia y recuperación controlada ante `webglcontextlost`.

## 3. Dream to Experience, Voz Ética y Audio Espacial

- `server.ts` + `src/services/aiClient.ts`:
  - `POST /api/ai/dream-to-experience`: envía el relato autorizado a Gemini (`gemini-4-hydrogen`) con `responseSchema` dual (`world` + `events`) validado en servidor y cliente.
  - `GET /api/voice/status` y `POST /api/voice/synthesize`: reportan de forma transparente el estado real de síntesis local (Web Speech API) frente a conectores externos opcionales no configurados (`503`).
- `src/utils/voiceEngine.ts`: gestiona perfiles reutilizables `VoiceIdentityProfile` sobre Web Speech API, asegura un único hablante simultáneo (`getMouthOpenLevel`) y muestra siempre la etiqueta de transparencia (*Recreación vocal sintética*).
- `src/utils/audioEngine.ts`: audio espacial 3D con `StereoPannerNode`, atenuación por distancia respecto al jugador/cámara, reverberación procedural (`ConvolverNode`), mezclador de 5 canales (`voices`, `ambient`, `music`, `sfx`, `reverb`) y síntesis procedural de sonidos animales para las 7 especies.

## 4. Persistencia Local y Aislamiento del Escenario de Pruebas

- `src/storage/db.ts`: preserva la base IndexedDB `oniria_dream_archive_v01` (`DB_VERSION = 1`) sin migraciones destructivas; almacena `characterProfile`, `animalProfile` y `voiceIdentity` opcionales dentro de `MemoryItem` y respaldos JSON compatibles con `schemaVersion` `'0.1' | '0.2' | '0.3' | '0.4'`.
- **Aislamiento estricto**: `isTestScenario === true` bloquea tanto el autoguardado como el guardado manual para impedir que el Escenario de Pruebas contamine el diario personal o `scenes3d`.
