# OFFLINE_ARCHITECTURE — ONIRIA v0.5.3

ONIRIA v0.5.3 funciona **sin internet** una vez cargada por primera vez e instalada al menos una voz. No existe ningún servicio de IA externo: ni Gemini, ni OpenAI, ni Anthropic, ni ElevenLabs, ni servicios de transcripción o almacenamiento en la nube.

## 1. Qué vive dónde

| Dato / recurso | Dónde | Notas |
| --- | --- | --- |
| Interfaz (HTML, JS, CSS, íconos, fuentes) | Precaché del Service Worker (Workbox, `vite-plugin-pwa`) | ~65 archivos, ~4 MB. Fuentes empaquetadas con `@fontsource` (ya no se piden a Google Fonts). |
| Runtime de inferencia `ort-wasm-simd-threaded.wasm` (~15 MB) | Cache Storage `fer-neural-runtime` | Fuera del precaché para no inflar la instalación. El worker lo guarda **explícitamente** al instalar la primera voz, porque en la primera visita la página aún no está controlada por el Service Worker. |
| Sueños, recuerdos, notas de voz, fotos, producciones, narraciones | IndexedDB `oniria_dream_archive_v01` (versión 3, sin cambios destructivos) | Las notas de voz se guardan como data URL dentro del sueño. |
| Voces `.ferVoice`, audio generado, perfiles de voz, pronunciaciones, dataset de voz propia | IndexedDB `fer-neural-voice` (versión 1) | Base separada: borrar voces nunca toca el diario. Se pide almacenamiento persistente al instalar una voz. |
| Caché de audio generado | `fer-neural-voice/audio` | Tope de 120 MB; se borran primero los clips más antiguos. |

## 2. Procesamiento local

- **ONIRIA Local Intelligence** (`src/localIntelligence/`, servicio `src/services/localIntelligence.ts`): corrección ortográfica conservadora, diálogos (comillas, raya `—`, guion, estilo indirecto), nombres propios, lugares (Pátzcuaro, Morelia…), personas por rol, animales, objetos, fenómenos, emociones **solo explícitas**, categorías, conexiones por similitud de texto, búsqueda con sinónimos, comparación, narración, fusión ficticia y producción 2D/3D validada. Basado en reglas y diccionarios: **no es un modelo generativo** y lo dice en cada resultado.
- **JSON preparado por el usuario**: si alguien quiere usar otra herramienta por su cuenta, puede importar el resultado (sueño procesado, mundo/experiencia 3D, producción 2D). ONIRIA nunca envía nada a esas herramientas; solo valida el archivo con listas cerradas. En la captura de sueños hay una «Plantilla JSON» con el análisis local del relato como punto de partida.
- **FER Neural Voice Engine**: inferencia ONNX en un Web Worker (ver `FER_NEURAL_VOICE_ENGINE.md`).

## 3. Excepciones de red declaradas

| Función | Qué ocurre | Cómo se informa |
| --- | --- | --- |
| Dictado en vivo (Web Speech recognition) | Lo provee el navegador o el sistema (Safari/Apple, Chrome/Google) y **puede** procesar el audio en sus servidores. | Aviso obligatorio antes del primer uso (captura y diario). Alternativa 100 % local: nota de voz + transcripción manual. |
| Instalar voces desde `/voices/` | Descarga del **mismo servidor** que sirve la app. | Barra de progreso; sin conexión se instala desde archivo. |

**Transcripción automática local**: todavía no está incluida (un modelo de reconocimiento de voz en el navegador pesaría cientos de MB para un iPhone 11). La grabación **siempre se conserva** con el sueño para escucharla y transcribirla a mano; el mensaje de la app lo explica.

## 4. Verificación sin conexión (E2E)

`tools/e2e-offline-voice.cjs` (Playwright + Chromium, servidor de producción):

1. Registra **todas** las solicitudes de red de la página y de los workers.
2. Instala MATEO desde `/voices/` y sintetiza en línea (WAV RIFF 22 050 Hz).
3. Activa el modo sin conexión (`context.setOffline(true)`), **recarga** y sintetiza texto nuevo.
4. Prepara el Narrador Nocturno (2 capítulos) y las voces de una producción 2D sin conexión.
5. Comprueba que IndexedDB y la voz instalada persisten tras recargar.
6. Falla si aparece cualquier solicitud a un origen distinto del de la app.

Resultado de la última ejecución: síntesis en línea (RTF 0,23) y sin conexión tras recargar (RTF 0,35), Narrador y 2D listos, persistencia correcta y **0 solicitudes externas** de 124 registradas. Los únicos fallos registrados fueron `/voices/index.json` estando sin conexión (esperado y manejado) y un blob cancelado.

```bash
npx vite build
NODE_ENV=production PORT=3123 npx tsx server.ts &
OUT=/tmp/e2e BASE=http://localhost:3123 node tools/e2e-offline-voice.cjs
```

## 5. iPhone 11 / Safari (PWA)

- Carga diferida de vistas pesadas (Voice Studio, 3D, 2D) y del worker de voz.
- **Un solo modelo en memoria**; se libera tras 4 minutos sin uso o con «Liberar memoria» en FER Voice Studio. Los tamaños de cada voz se muestran antes de instalar.
- WASM de un hilo (no depende de `SharedArrayBuffer` ni de cabeceras COOP/COEP).
- Un solo `HTMLAudioElement` reutilizado para el Narrador y Media Session para controles en pantalla bloqueada **donde iOS lo permite**.
- En iOS el volumen de medios lo controla el sistema: la app lo avisa en lugar de mostrar un control que no funciona.

- **HTTPS obligatorio en el iPhone**: el Service Worker y `crypto.subtle` (verificación SHA-256 de las voces) solo existen en contextos seguros. Desde el iPhone, una dirección `http://` de la red local no sirve; hace falta un hosting con HTTPS (en la computadora, `http://localhost` sí cuenta como seguro). La opción incluida es **GitHub Pages** (ver README, «Publicar en GitHub Pages»).
- **Datos aparte de Safari**: en iOS la app agregada a la pantalla de inicio guarda IndexedDB y caché por separado de Safari; las voces y los sueños se instalan y escriben desde el ícono.

**Pendiente de verificación**: nada de lo anterior se ha probado todavía en un iPhone 11 físico. Las pruebas se hicieron en Chromium sin interfaz. No se afirma compatibilidad completa con iPhone hasta probarlo en el dispositivo.
