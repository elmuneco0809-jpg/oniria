# ARCHITECTURE — ONIRIA v0.5.3 (Independence Revolution)

> Las secciones 1–2 describen la base dual y 3D (v0.4) que sigue vigente. Las secciones 3–7 están actualizadas a v0.5.3: ya no existe ningún servicio de IA externo.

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

## 3. Dream to Experience local, Voz y Audio Espacial

- `src/services/localIntelligence.ts` → `src/localIntelligence/producers.ts`:
  - `generateDreamWorld` / `generateDreamExperience` construyen el mundo y la secuencia de eventos a partir de las oraciones del relato (lugares, personajes, animales, objetos, verbos → animaciones, diálogos con hablante) y los pasan por los mismos validadores estrictos `validateAndSanitizeDreamWorld` y `validateAndSanitizeDreamExperience`. Nada se ejecuta: solo datos declarativos.
- `src/utils/voiceEngine.ts`: `synthesizeNeuralClip` resuelve la identidad FER del perfil (o una sustituta del mismo género, indicada en pantalla), aplica el diccionario de pronunciación del usuario y devuelve WAV, tiempos por frase y visemas. `OniriaVoiceEngine` reproduce diálogos neuronales con `HTMLAudioElement` y calcula la apertura de boca con `visemeAt(audio.currentTime)` **solo para el hablante activo**. La voz del sistema (Web Speech) se etiqueta como tal.
- `src/utils/audioEngine.ts`: audio espacial 3D, reverberación procedural, mezclador de 5 canales y sonidos animales procedurales (sin cambios).

## 4. Persistencia Local

- `src/storage/db.ts`: base `oniria_dream_archive_v01`, `DB_VERSION = 3`, migraciones no destructivas. v0.5.3 solo añade campos opcionales (`DreamRecord.voiceNotes`, progreso y marcadores en `NarrationRecord`, campos FER en `VoiceIdentityProfile`), sin cambiar almacenes.
- `src/engineVoice/cache/voiceStore.ts`: base separada `fer-neural-voice` (v1): `packs` (voces instaladas como Blobs), `audio` (clips generados, tope 120 MB), `profiles` (perfiles de FER Voice Studio) y `kv` (pronunciaciones, dataset de voz propia).
- Respaldo JSON `schemaVersion: '0.5.3'` (`src/utils/dreamLogic.ts`, `src/utils/ferVoiceBackupSchema.ts`): incluye perfiles de voz y pronunciaciones validados; compatible con `0.1`–`0.5.3`. Las voces `.ferVoice` no se incluyen por tamaño.
- **Aislamiento estricto**: `isTestScenario === true` bloquea el guardado del Escenario de Pruebas.

## 5. ONIRIA Local Intelligence (`src/localIntelligence/`)

| Archivo | Función |
| --- | --- |
| `textTools.ts` | `correctSpanishText` (corrección conservadora con registro de cambios), `extractDialogues` (comillas, raya en línea con inciso, guion, estilo indirecto), `extractProperNames`, `isKnownPlaceName`, similitud coseno |
| `lexicon.ts` | Diccionarios de emociones, personas por rol, animales, lugares, objetos, fenómenos, acentos seguros y lugares conocidos |
| `dreamProcessor.ts` | `processDreamLocally` → mismo contrato que el protocolo (`SanitizedDreamIntelligence`), pasado por `sanitizeDreamIntelligenceResult` |
| `producers.ts` | Comparación, búsqueda, fusión ficticia, narración, reconstrucción alternativa, guion de director, mundo 3D, experiencia 3D y producción 2D |

`src/services/localIntelligence.ts` expone la misma interfaz que usaba la UI (`processDream`, `semanticSearch`, …), cede un cuadro de animación antes de trabajar y acepta `AbortSignal`. `importPreparedJson` valida JSON preparados por el usuario.

## 6. FER Neural Voice Engine (`src/engineVoice/`)

Normalización → G2P → ids de fonemas → inferencia VITS en Web Worker (onnxruntime-web WASM) → efectos posteriores → WAV + visemas → caché. Detalles en `FER_NEURAL_VOICE_ENGINE.md`; formato de paquetes en `VOICE_PACK_FORMAT.md`.

## 7. Red y modo sin conexión

- `server.ts` (Express) solo sirve la app, `GET /api/health`, `GET /voices/index.json` y `/voices/*` (paquetes del mismo origen). No hay claves ni proxies a terceros.
- `vite.config.ts`: precaché de la app (sin el `.wasm`), `.wasm` del mismo origen en caché `fer-neural-runtime`, rutas `/api/` y `/voices/` fuera del *navigate fallback*.
- Detalles y prueba E2E con registro de red en `OFFLINE_ARCHITECTURE.md`.
