# CHANGELOG — ONIRIA

## Sin publicar — Dream Cartoon «Toon 2.5D»

### Cambiado
- **Estilo de caricatura para adultos** en todos los personajes 2D (`src/engine2d/characterRenderer.ts`, reescrito): contorno casi negro cálido, grueso y uniforme (≈ 3,4 % del alto de la cabeza, uniones redondas), rellenos planos con **una sola banda de sombra** recortada según la luz de la escena, cabezas grandes (≈ 1/3 del cuerpo), ojos grandes con **pupila de punto** y párpados que hacen la expresión, bocas con interior oscuro, dientes y lengua, extremidades tipo «fideo», manos de 4 dedos y zapatos grandes. Pequeñas asimetrías fijas por personaje (semilla por id), sin parpadeo de líneas.
- **Proporciones** (`skeleton.ts`): cabezas más grandes por edad, cuello corto, brazos largos, pies más grandes y extremidades delgadas.
- **Animación «a dos cuadros»**: los personajes, objetos y la boca se posan a 12 fps mientras la cámara, los subtítulos y la luz siguen continuos (`evaluateCartoonAtTime(…, { characterFps })`, por defecto 12; `0` = movimiento continuo). La cámara sigue a los actores continuos, así que no tiembla.
- **Actuación pose a pose**: al conversar y en reposo, el personaje entra rápido a una pose clave (con un poco de rebote) y la sostiene, en lugar de mover los brazos en onda continua. Caminata con más rebote, balanceo de brazos y cabeza con retraso.

### Añadido
- **Profundidad 2.5D**: cada escena tiene línea de horizonte y base de pared; los actores pueden estar más cerca o más lejos (`y` sobre el piso) y se escalan y desplazan con paralaje según su profundidad. Piso en perspectiva dibujado por cuadro, pared a su propio paralaje, cielo/ciudad lejano con niebla y un primer plano oscuro y desenfocado a 1,45× que se desvanece en acercamientos.
- **Desenfoque de fondo en primeros planos** sin `ctx.filter` (no existe en Safari de iPhone): la pared se funde con una copia de baja resolución.
- **Luz por ambiente** (`toonStyle.ts`): tinte de paleta, color de sombra y **contraluz** de color en ambientes nocturnos y de atardecer.
- **Modo sueño** en «Noche onírica»: línea que «hierve» sutilmente, orbes de luz entre planos y un borde violeta que respira.
- **Caché de sprites por personaje**: cada personaje se rasteriza como máximo 12 veces por segundo; la cámara a 60 fps solo mueve el mapa de bits (pensado para iPhone 11).
- El JSON importado puede indicar profundidad (`y` en estados iniciales y destinos), limitada al piso caminable.
- La demostración artística usa la profundidad: Valeria empieza en primer plano y Haneul sale desde el fondo.

### Corregido
- Un personaje sentado ya no se levanta y se vuelve a sentar cuando el siguiente tiempo de la escena repite «sentarse» o cambia de gesto en el mismo asiento.

### Verificado
- **108/108 pruebas** (`npm test`, 5 nuevas para proporciones, 12 fps, profundidad, asiento continuo y sanitizado de profundidad), `tsc --noEmit` y `vite build` sin errores.
- Estudio 2D revisado en Chromium (16:9, 9:16 e Inspección artística) sin errores de consola.
- **No verificado**: rendimiento en iPhone 11 físico.

## v0.5.3 — INDEPENDENCE REVOLUTION (2026-12-14)

### Eliminado
- **Toda dependencia de IA externa**: `@google/genai`, `GEMINI_API_KEY`, `src/services/aiClient.ts`, endpoints `/api/ai/*` y `/api/voice/*`, las voces Gemini TTS (Kore, Zephyr, Puck, Charon, Fenrir), la transcripción con Gemini, Google Fonts en tiempo de ejecución y la dependencia `dotenv`. La app ya no envía relatos, audios ni fotos a ningún servicio.

### Añadido
- **ONIRIA Local Intelligence** (`src/localIntelligence/`, `src/services/localIntelligence.ts`): reemplazo local con la misma interfaz que usaba la UI. Corrección conservadora (acentos seguros, interrogativos tras «¿», lugares como Pátzcuaro, verbos de diálogo «preguntó»), diálogos con raya `—` en línea y con inciso («—¿Dónde estás? —preguntó mi mamá»), comillas y guion; nombres propios y lugares (conocidos o tras «en/hacia/desde», con confirmación); emociones solo explícitas; títulos sin preposiciones colgando; búsqueda con sinónimos; comparación; narración solo con textos del usuario; fusión ficticia; mundos 3D, experiencias y producciones 2D validados.
- **Importación de JSON preparado** en la captura de sueños (con «Plantilla JSON» del análisis local) y en el Estudio 2D; validación por listas cerradas.
- **FER Neural Voice Engine** (`src/engineVoice/`): normalizador español (números, fechas, horas, dinero, abreviaturas, risas, emojis, nombres purépechas/nahuas) para MX, Michoacán, AR, CO y 419; G2P propio (99,16 % de palabras exactas frente a eSpeak-NG); inferencia Piper/VITS con onnxruntime-web 1.31.1 en Web Worker; 10 estilos con limitaciones declaradas; efectos posteriores (tono, ganancia, susurro); visemas; caché local (tope 120 MB); un modelo en memoria con descarga por inactividad.
- **Formato `.ferVoice` v1** con manifiesto, licencia, procedencia y SHA-256; 3 paquetes: MATEO, ELENA, VALENTINA. Identidades sin modelo (ONIRIA, SANTIAGO, VICENTE, LUCÍA, EFRAÍN) marcadas como pendientes.
- **FER Voice Studio** (`src/components/FerVoiceStudioView.tsx`): instalación con tamaño y licencia, prueba y comparación A/B, parámetros de inferencia separados de efectos, WAV, perfiles, asignación a personajes, pronunciaciones y dataset de voz propia con consentimiento (ZIP estilo LJSpeech).
- **Narrador Nocturno**: capítulos, preparación anticipada, marcadores, reanudación, temporizador de sueño con desvanecido, volumen de voz independiente, exportación WAV completa y Media Session.
- **2D y 3D con voz primero**: generación de todas las líneas antes de fijar tiempos (`retimeEventsForAudio`), boca solo del hablante; botón «Preparar voces neuronales» en el Explorador 3D.
- **Notas de voz** en los sueños (grabar o adjuntar), conservadas para transcripción manual; aviso de privacidad del dictado del navegador en captura y diario.
- **Respaldo `0.5.3`**: incluye perfiles de voz y pronunciaciones (restauración aditiva); compatible con `0.1`–`0.5.3`.
- Documentos nuevos: `FER_NEURAL_VOICE_ENGINE.md`, `VOICE_PACK_FORMAT.md`, `OFFLINE_ARCHITECTURE.md`, `VOICE_TRAINING_GUIDE.md`, `THIRD_PARTY_LICENSES.md`, `CLAUDE.md`.

### Migración (no destructiva)
- Perfiles vocales `gemini_neural` se leen como `fer_neural`; `geminiVoiceName` se traduce a una identidad FER (Kore/Zephyr → ELENA, Puck/Charon/Fenrir → MATEO) sin reescribir datos guardados.
- La base del diario sigue en `DB_VERSION = 3`; las voces usan una base separada `fer-neural-voice`.

### Verificado
- **104/104 pruebas** (`npm test`), `tsc --noEmit` y `vite build` sin errores.
- E2E en Chromium (servidor de producción): instalación de voz, síntesis en línea y **sin conexión tras recargar** (RTF 0,23–0,35), Narrador y 2D sin conexión, persistencia de IndexedDB y **0 solicitudes externas** de 124 registradas.
- **No verificado**: iPhone 11 físico.

---

### Publicación
- **Instalar voces con un toque**: en FER Voice Studio cada identidad publicada (MATEO, ELENA) trae su botón «Instalar · tamaño» con avance, hay un aviso «Para empezar, instala una voz» mientras no haya ninguna, la lista de paquetes muestra el nombre de la voz y el Narrador nocturno ofrece «Instalar una voz» cuando falta. La tarjeta de FER Voice Studio subió en Inicio («Instalar voces»).
- **GitHub Pages** (`.github/workflows/pages.yml`): HTTPS para el iPhone. La compilación acepta `ONIRIA_BASE` (subruta `/<repo>/`) en rutas, manifiesto y Service Worker; las voces MATEO y ELENA se arman en CI desde los modelos Piper abiertos, verificados por SHA-256 fijo (`tools/fetch-voice-models.sh`), y se publican en `voices/` con índice de URLs relativas (`tools/stage-pages-voices.mjs`). Las especificaciones de voces usan rutas relativas (`.voice-src/`). E2E sin conexión repetido sobre un servidor solo-estático en `/oniria/`: OK, 0 peticiones externas.

## v0.5.2 — GEMINI NEURAL VOICES (2026-12-12)

### Añadido
- **Motor Servidor de Voces Neuronales Gemini (`server.ts`, `src/utils/voiceCatalog.ts`, `src/services/aiClient.ts`)**: cliente dedicado `v1beta` conectado a **`gemini-3.8-flash-lite-tts`** (síntesis rápida de diálogos) y **`gemini-3.8-flash-tts`** (Voice Design personalizado y diálogo dual de 2 hablantes) en `POST /api/voice/synthesize` y `GET /api/voice/status`, con 5 timbres neuronales (`Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir`) y validación estricta de entrada.
- **Reproductor Neuronal con Caché y Respaldo Offline (`src/utils/voiceEngine.ts`, `src/engine2d/voiceAdapter.ts`)**: reproducción directa de audio WAV (`audio/wav`) devuelto por Gemini con caché acotada en memoria (24 clips) para proteger iPhone 11, respaldo automático a Web Speech API cuando no hay conexión y preservación de la divulgación vocal ética.
- **Narrador Nocturno Neuronal (`src/components/NightNarratorView.tsx`)**: conmutador `Voz neuronal Gemini | Voz local`, selector de timbre y estilo de interpretación (*Susurro nocturno relajante*, *Narrador cinematográfico*, *Voz cercana mexicana*, *Misterio onírico*), instrucción personalizada de Diseño de Voz, reproducción compatible con el Modo Nocturno y descarga directa del archivo `.wav`.
- **Perfiles Vocales en Biblioteca (`src/components/CharacterProfileEditor.tsx`, `MemoryLibraryView.tsx`)**: selección de motor preferido, timbre Gemini, campo de **Diseño de voz personalizado** y botón **«Probar voz neuronal»** junto a la prueba local.
- **Voces Neuronales en 2D Dream Cartoon y 3D Living Dreams (`DreamCartoonStudioView.tsx`, `DreamExplorer3DView.tsx`, `PrivacyBackupView.tsx`)**: botón **«Voces Gemini»** en la barra 2D para sintetizar los diálogos de todos los personajes usando su identidad vocal vinculada, y síntesis neuronal automática con respaldo local en los diálogos 3D cuando el consentimiento IA está activo.

### Verificado
- **54/54 pruebas unitarias** (`node:test`), pruebas en vivo de `POST /api/voice/synthesize` en ambos modelos (`gemini-3.8-flash-lite-tts` y `gemini-3.8-flash-tts`) verificando encabezados RIFF/WAVE válidos, compilación TypeScript/Vite PWA sin errores e inspección visual en Chromium (`1366×820` y `390×844`) con 0 errores de consola y 0 desbordamiento horizontal.

---

## v0.5.1 — DREAM INTELLIGENCE (2026-12-12)

### Añadido
- **Protocolo Permanente de Procesamiento Onírico (`DREAM_PROCESSING_PROTOCOL.md`)**: documento versionado (`v0.5.1`) cargado dinámicamente por `server.ts` como directiva permanente del sistema para Gemini, con endpoint de estado `GET /api/ai/protocol-status`.
- **Motor Puro de Dream Intelligence (`src/utils/dreamIntelligence.ts`)**: 4 niveles de registro (`fragmento_pequeno`, `fragmento`, `sueno_completo`, `sin_recuerdo`), 22 categorías base + categorías personalizadas, 5 niveles de procedencia, detección de duplicados y ampliaciones (`detectIncomingIntent`), parser masivo multiformato (`parseMultiDreamDocument`) que conserva fechas históricas y excluye bloques ajenos a sueños, saneamiento estricto con guardrails de pesadilla/lucidez y bloqueo de afirmaciones diagnósticas/predictivas, motor de conexiones confirmadas vs sugeridas, estadísticas reales separando *Días sin recuerdo* vs *Días sin registro*, fusión autorizada de recuerdos duplicados (`mergeDuplicateMemories`) y generador trazable `createDreamFusionProject`.
- **Endpoints Seguros de Gemini (`server.ts`, `src/services/aiClient.ts`)**: `POST /api/ai/process-dream` (`gemini-4-hydrogen`, multimodal hasta 3 imágenes), `POST /api/ai/transcribe-audio` (`gemini-3.5-transcribe`), `POST /api/ai/semantic-search` y `POST /api/ai/dream-fusion`, con soporte de cancelación (`AbortSignal`).
- **Recepción Inteligente (`src/components/SmartDreamIntake.tsx`)**: captura rápida de texto, dictado en vivo, subida de audio y fotos/dibujos (hasta 3), botón rápido «Hoy no recuerdo nada», detección en vivo de duplicados/ampliaciones, selector de 3 niveles de automatización, control Cancelar/Reintentar/Reanudar y confirmación post-procesamiento de entidades ambiguas.
- **Página Individual Compacta de 6 Pestañas (`src/components/DreamDetailTabsView.tsx`)**: `Relato` (5 versiones separadas + ampliaciones fechadas + preguntas no sugestivas), `Personajes y lugares`, `Conexiones`, `Análisis` (3 momentos emocionales + interpretación opcional respetando ajuste), `Producciones` (5 modalidades enlazadas) e `Historial`, más exportación `.txt` y `.json`.
- **Importación Masiva, Estadísticas y 7 Vistas de Archivo (`BulkDreamImportModal.tsx`, `DreamStatisticsPanel.tsx`, `DreamJournalView.tsx`)**: vistas `Lista cronológica`, `Calendario`, `Línea temporal`, `Galería`, `Colecciones`, `Favoritos` y acceso directo al `Atlas`, filtros combinables y búsqueda semántica asistida por Gemini.
- **Dream Fusion (`src/components/DreamFusionView.tsx`), Atlas y Memoria Permanente (`DreamAtlasView.tsx`, `MemoryLibraryView.tsx`, `PrivacyBackupView.tsx`)**: estudio de mezcla creativa ficticia trazable, aristas confirmadas (sólidas) vs sugeridas (discontinuas con motivos) en el Atlas, campos de memoria permanente y fusión autorizada de duplicados en Biblioteca, panel de automatización de Dream Intelligence y exportación legible `.md` en Perfil/Privacidad.
- **Persistencia IndexedDB v3 y Respaldos `0.5.1` (`src/storage/db.ts`, `src/utils/dreamLogic.ts`)**: migración no destructiva añadiendo almacenes `collections` y `fusions`, retrocompatible al 100 % con respaldos `0.1`–`0.5`.

### Verificado
- **48/48 pruebas unitarias** (`node:test`), incluidos los 10 escenarios aislados de Dream Intelligence (`src/utils/dreamIntelligence.test.ts`), compilación TypeScript/Vite PWA sin errores e inspección visual en Chromium (`1366×820` y `390×844`) con 0 errores de consola y 0 desbordamiento horizontal.

---

## v0.5.0 — DREAM CARTOON (2026-12-12)

### Añadido
- **Motor Independiente de Animación 2D (`src/engine2d/`)**: arquitectura modular Canvas 2D (`types.ts`, `skeleton.ts`, `characterRenderer.ts`, `sceneRenderer.ts`, `voiceAdapter.ts`, `timelineEngine.ts`, `demoProduction.ts`, `renderer2d.ts`) con encuadre sin distorsión `16:9` y `9:16`, pantalla completa inmersiva y perfiles adaptativos `Baja / Media / Alta`.
- **Identidad Artística ONIRIA Cartoon Style**: extremidades cónicas continuas con Bézier (cero juntas circulares mecánicas), sombreado cel shading y luz de contorno, 4 perspectivas anatómicas (`frontal`, `tres_cuartos`, `lateral`, `trasera`), proporciones diferenciadas por edad/complexión/distribución, 12 peinados con física secundaria cohesiva, 10 expresiones faciales, 9 visemas labiales y vestimenta modular con estampados y prendas exteriores.
- **12 Animaciones Core & Cinemática Inversa 2D**: `reposo`, `caminar` sin deslizamiento vinculado a distancia real, `girar`, `sentarse` con contacto exacto sobre bancos/asientos, `levantarse`, `conversar`, `senalar`, `cruzar_brazos`, `sujetar_objeto`, `entregar_objeto`, `respiracion` y `parpadeo`.
- **Dream Cartoon Studio (`DreamCartoonStudioView.tsx`) & Modo de Inspección Artística**: escenario horizontal con línea temporal determinista, cajón de Escenas/Personajes/Entorno, comparativa simultánea de personajes con congelado/animación de pose, y acceso directo desde Inicio, barra lateral Studio y Diario («Dirigir en 2D»).
- **Primera Demostración Artística (`isDemo: true`, 13.5 s)**: 3 personajes originales de referencia (**Tomás**, **Valeria** y **Haneul**) en restaurante ilustrado, entrega física del plato en manos y apoyo sólido sobre la barra, totalmente aislada del archivo personal.
- **Editor de Personajes 2D (`CartoonCharacterEditor.tsx`) & Biblioteca de Recuerdos**: selector `Perfil 2D Cartoon | Perfil 3D y Voz` en `MemoryLibraryView.tsx` conservando el 100 % de los perfiles 3D anteriores.
- **Dream to Cartoon (`POST /api/ai/dream-to-cartoon`)**: dirección 2D asistida por Gemini con saneamiento estricto por lista blanca, reporte transparente de `missingAssets` y adaptador no destructivo desde escenas 3D (`adaptLivingDreamToCartoon`).
- **Persistencia y Respaldos v0.5 (`db.ts`, `dreamLogic.ts`, `PrivacyBackupView.tsx`)**: migración no destructiva a IndexedDB `DB_VERSION = 2` (`cartoonCharacters`, `cartoonProductions`) y respaldos JSON `schemaVersion: '0.5'` compatibles hacia atrás con `0.1`–`0.4`.
- **Adaptador Vocal Modular (`voiceAdapter.ts`)**: sincronización labial estricta de un solo hablante preparada para futura integración con el motor vocal neuronal de ANIMA.

### Verificado
- 38/38 pruebas unitarias (`node:test`), compilación TypeScript/Vite PWA sin errores y auditoría visual cuadro a cuadro en Chromium (`1366×820` y `390×844`) con 0 errores de consola.

---

## v0.4.1 — EL RESTAURANTE DE SUSHI & INTERIOR LIVING ENGINE (2026-12-12)

### Añadido
- **Producción 3D en Primera Persona «El restaurante de sushi» (`src/engine3d/sushiRestaurantDream.ts`)**: reconstrucción fiel del sueño del 20 de enero de 2025 en 7 actos / 10 eventos (38 s), con acceso directo desde Inicio, Explorador 3D y `?dream=sushi`, y guardado opcional con un clic en el Diario y la Biblioteca de Recuerdos preservando el relato original íntegro.
- **Recursos 3D reutilizables de interior (`proceduralModels.ts`)**: `restaurante_interior` (paredes blancas y luminarias de techo), `mostrador`, `banco_madera` (`0.58 m`), `plato_sushi` (vidrio blanco con rollos crudos), `plato_sushi_pan` (envuelto en pan para hornear), iluminación `interior_brillante` y textura procedural de vitropiso blanco con manchas café claro (`ceramic`) + pasos cerámicos en `audioEngine.ts`.
- **Vestimenta, postura y eventos deterministas (`humanCharacterEngine.ts`, `livingDreamEngine.ts`, `DreamExplorer3DView.tsx`)**: `camiseta_lobo` (emblema procedural de lobo sobre fondo morado), `camiseta_mandil`, `mezclilla_remangado`, animación `brazos_cruzados` (sentado o de pie), fenómeno `despertar` (fundido luminoso), visibilidad de props (`objectVisibility`), puertas animadas por línea temporal (`doorStates`), props cargados (`carriedProps`), y ajuste instantáneo (`snap`) de pose y cámara al cargar escenas o recorrer la línea temporal.

### Corregido
- **Contacto en bancos y poses iniciales**: IK de asiento ajustada a la superficie superior real (`0.58 m`), brazos cruzados despejados al frente del torso sin penetraciones, aislamiento de `seatObjectId` por cercanía para no sentar co-actores de pie y sincronización inmediata de rigs al reconstruir mundo o mover el scrubber.

---

## v0.4.0 — LIVING DREAMS (2026-12-11)

### Añadido
- **Motor Procedural de Personajes Humanos (`src/engine3d/humanCharacterEngine.ts`)**: rig articulado con 15 parámetros de personalización (edad, estatura, complexión, proporciones, rasgos faciales, piel, ojos, 5 estilos de cabello, vestimenta, calzado y accesorios), parpadeo periódico, seguimiento de mirada (`lookAt`), apertura labial controlada y `detailGroup` para LOD por distancia.
- **Sistema Modular de Animación Humana (17 acciones)**: `respirar`, `parpadear`, `cabeza_natural`, `caminar`, `correr`, `sentarse` (con ajuste IK sobre silla), `levantarse`, `acostarse`, `girar`, `senalar`, `saludar`, `abrazar`, `conversar`, `llorar`, `reir`, `mirar_personaje` y `manipular_objeto`, con amortiguación suave y zancada vinculada al desplazamiento real.
- **Motor Procedural de Animales (`src/engine3d/animalEngine.ts`)**: 7 especies articuladas (`gato`, `perro`, `gallina`, `loro`, `caballo`, `vaca`, `ave_pequena`) y 8 comportamientos diferenciados (`caminar`, `correr`, `descansar`, `comer`, `observar`, `reaccionar`, `seguir`, `alejarse`).
- **Motor de Sueños Vivos y Validador Dual (`src/engine3d/livingDreamEngine.ts`)**: evaluación determinista en el tiempo `evaluateLivingDreamAtTime` (adelante y atrás), saneamiento por lista blanca `validateAndSanitizeDreamExperience` (sin ejecución de código arbitrario) y **Escenario Independiente de Pruebas (`createLivingDreamTestScenario`, `isTestScenario: true`)** estrictamente aislado del archivo personal.
- **Dream to Experience y Rutas de Voz (`server.ts`, `src/services/aiClient.ts`)**: `POST /api/ai/dream-to-experience`, `GET /api/voice/status` y `POST /api/voice/synthesize` (respuesta honesta `503` cuando no hay conector externo configurado).
- **Director de Eventos y HUD de Experiencia (`EventTimelineBar.tsx`, `ExplorerDock.tsx`, `DreamExplorer3DView.tsx`)**: línea temporal interactiva, pestañas `Eventos` y `Audio`, 3 modos (`exploracion_libre`, `recreacion_interactiva`, `cinematografico`), ocultamiento automático de controles táctiles en modo cinematográfico a pantalla completa y `ExplorerDock` apilado fuera del viewport 3D para evitar solapamientos.
- **Editor de Personajes, Animales y Voz (`CharacterProfileEditor.tsx`, `MemoryLibraryView.tsx`, `voiceEngine.ts`)**: edición visual en la Biblioteca de Recuerdos (`personas` y `animales`), perfiles vocales sintéticos locales Web Speech API con divulgación transparente permanente y autorización explícita.
- **Audio Espacial y 5 Canales (`src/utils/audioEngine.ts`)**: paneo estéreo según listener 3D, atenuación por distancia, reverberación procedural (`ConvolverNode`), mezcla independiente (`voices`, `ambient`, `music`, `sfx`, `reverb`) y síntesis procedural de sonidos para las 7 especies animales.
- **Optimización y Pruebas (`livingDreamEngine.test.ts`, `PrivacyBackupView.tsx`)**: frustum culling de animaciones fuera de cámara, límite `maxActiveActors`, recuperación de contexto WebGL y 28 pruebas unitarias (`node:test`).

### Mejorado
- Retrocompatibilidad intacta con IndexedDB (`DB_VERSION = 1`) y respaldos JSON `v0.1`, `v0.2`, `v0.3` y `v0.4`.

---

## v0.3.0 — DREAM WALKER (2026-12-11)

- Pantalla completa inmersiva con modo alternativo para Safari/iPhone y menú flotante de pausa, Dream to World («Reconstruir en 3D»), biblioteca procedural ampliada a 33 elementos, editor 3D completo (Undo/Redo, cuadrícula, materiales, clima, terreno, JSON), física onírica de 9 fenómenos, puertas abatibles, escaleras transitables, pasos procedurales por superficie y puente con el Director Cinematográfico.

---

## v0.2.0 — DUAL EXPERIENCE (2026-12-11)

- Interfaz Dual Adaptativa (Vertical Dream Journal / Horizontal Dream Studio) con continuidad entre orientaciones, PWA fortalecida, perfiles gráficos `Bajo / Medio / Alto`, carga diferida y análisis Gemini ampliado.

---

## v0.1.0 — THE DREAM ARCHIVE (2026-12-11)

- Lanzamiento inicial con Diario Onírico, Biblioteca de Recuerdos, Atlas Onírico, Director Cinematográfico, Narrador Nocturno, Reconstrucción Alternativa, Explorador 3D inicial y almacenamiento local IndexedDB.
