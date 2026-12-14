# FER NEURAL VOICE ENGINE

**ONIRIA v0.5.3 · FER STUDIOS**
Motor de voz neuronal propio de ONIRIA. Funciona **dentro del navegador**, sin servidores de voz, sin claves y sin internet una vez instalada la voz.

> Regla de honestidad: una voz se llama «neuronal» **solo** cuando su audio sale de una inferencia real de un modelo neuronal (Piper/VITS en ONNX). La voz del sistema (Web Speech API) se etiqueta siempre como «voz del sistema» y nunca se presenta como neuronal propia.

---

## 1. Qué hace y qué no hace

| Hace | No hace |
| --- | --- |
| Sintetiza español con modelos **Piper/VITS** (ONNX) ejecutados con **onnxruntime-web (WASM)** en un Web Worker. | No usa SpeechSynthesis como si fuera el motor neuronal. |
| Normaliza el texto (números, fechas, horas, dinero, abreviaturas, risas, emojis) para MX, Michoacán, AR, CO y neutro 419. | No censura groserías ni modismos del relato. |
| Convierte a fonemas con un **G2P español propio** (sin código GPL). | No clona voces de personas reales. |
| Ajusta parámetros reales del modelo: velocidad (`length_scale`), expresividad (`noise_scale`) y variación del ritmo (`noise_w`). | No tiene control emocional entrenado: los estilos son aproximaciones declaradas. |
| Aplica efectos **posteriores** declarados (tono ±6 semitonos, ganancia, susurro). | No simula identidades distintas cambiando solo el tono. |
| Genera **visemas** sincronizados para mover solo la boca de quien habla (2D y 3D). | No ofrece identidades cuyo modelo no existe: quedan «pendientes». |
| Guarda voces, perfiles, pronunciaciones y audios en el dispositivo (IndexedDB). | No envía texto ni audio a ningún servicio. |

## 2. Arquitectura

```
Texto del usuario
  │
  ├─ normalization/spanishNormalizer.ts   números, fechas, horas, $, abreviaturas, risas, emojis,
  │                                       nombres purépechas/nahuas (Pátzcuaro, Janitzio, Tzintzuntzan)
  ├─ normalization/spanishNumbers.ts      cardinales, decimales, ordinales (es)
  ├─ phonetics/spanishG2P.ts              G2P español → IPA estilo eSpeak es-419 (seseo, yeísmo,
  │                                       variante rioplatense ʃ/ʒ, acento léxico, sinalefa)
  ├─ phonetics/phonemeIds.ts              IPA → ids del modelo (convención piper-phonemize: ^ … $, pad 0)
  │
  ├─ core/ferNeuralVoiceEngine.ts (hilo principal)
  │     · cola exclusiva (mutex) carga+síntesis, cancelación con AbortSignal
  │     · un solo modelo en memoria; descarga a los 4 min sin uso o con «Liberar memoria»
  │     · caché de audio en IndexedDB con tope de 120 MB (se borran primero los más antiguos)
  │
  ├─ workers/neuralVoice.worker.ts (Web Worker)
  │     · onnxruntime-web/wasm, numThreads = 1 (Safari iOS no garantiza SharedArrayBuffer)
  │     · cola serial de trabajos; los mensajes de cancelación se atienden al instante
  │     · guarda el runtime .wasm en Cache Storage para uso sin conexión desde la 1.ª visita
  │
  ├─ inference/piperVitsBackend.ts        entradas: input int64[1,N], input_lengths, scales[3]
  ├─ core/synthesizer.ts                  frase por frase, silencios naturales entre frases
  ├─ audio/postEffects.ts                 tono, ganancia, susurro (después de la inferencia)
  ├─ audio/wav.ts                         WAV PCM 16-bit mono
  └─ synchronization/visemeSync.ts        envolvente de amplitud + fonemas → visemas (VisemeMark)
```

Almacenamiento: base IndexedDB **separada** `fer-neural-voice` (versión 1) con almacenes `packs`, `audio`, `profiles` y `kv`. No toca la base del diario (`oniria_dream_archive_v01`).

## 3. Identidades vocales

| Identidad | Estado | Modelo base | Variante |
| --- | --- | --- | --- |
| **MATEO** | Disponible | Piper `es_MX-ald-medium` (63 MB) | Español mexicano, masculina |
| **ELENA** | Disponible | Piper `es_MX-claude-high` (63 MB) | Español mexicano, femenina (género estimado por tono) |
| **VALENTINA** | Disponible · experimental en iPhone | Piper `es_AR-daniela-high` (114 MB) | Rioplatense, femenina |
| **ONIRIA** | Pendiente | — | Necesita un modelo propio de narrador (no hay uno abierto con licencia adecuada) |
| **SANTIAGO** | Pendiente | — | No existe un modelo abierto masculino argentino con licencia compatible |
| **VICENTE** | Pendiente | — | Acento michoacano: requiere entrenar con grabaciones autorizadas |
| **LUCÍA** | Pendiente | — | Acento michoacano: requiere entrenar con grabaciones autorizadas |
| **EFRAÍN** | Pendiente | — | Voz mayor: requiere un modelo propio |

Si un personaje pide una identidad no instalada, ONIRIA usa una voz instalada del **mismo género** y lo indica como «(sustituta)» en pantalla. Nunca lo oculta.

## 4. Estilos de interpretación (10)

`narracion_tranquila`, `conversacion`, `susurro`, `alegria`, `tristeza`, `miedo`, `enojo`, `sorpresa`, `cansancio`, `nostalgia`.

Cada estilo combina **parámetros reales del modelo** (velocidad, expresividad, variación del ritmo, silencios) con **efectos posteriores declarados**. Los modelos Piper no tienen control emocional entrenado, así que cada estilo muestra en FER Voice Studio su texto de limitación (por ejemplo: «Susurro: el modelo no tiene modo susurro; se usa ritmo suave + filtro aplicado después de la inferencia»).

## 5. Rendimiento medido (honesto)

Medido en este entorno de desarrollo (CPU de servidor, onnxruntime-web WASM de un hilo, frase de 6 s):

| Voz | Carga | RTF (tiempo de cálculo / duración del audio) |
| --- | --- | --- |
| MATEO (ald medium) | 1,4 s | 0,28 |
| ELENA (claude high) | 1,5 s | 0,24 |
| VALENTINA (daniela high) | 1,7 s | 2,1 (≈ 8 veces más lenta) |

En Chromium (prueba E2E) MATEO dio RTF 0,23 en línea y 0,24–0,35 sin conexión según la corrida. **No se midió en un iPhone 11 físico**: un A13 será más lento que esta CPU; por eso la generación es por frases, el Narrador prepara el capítulo siguiente mientras suena el actual, y VALENTINA se marca como experimental en iPhone.

## 6. Integración

- **Narrador Nocturno**: capítulos, preparación anticipada, reproducción continua, marcadores, reanudación, temporizador de sueño con desvanecido de 30 s, velocidad, volumen de voz independiente (en iOS el volumen de medios es fijo: se avisa), exportación WAV completa, Media Session (controles de pantalla bloqueada donde el sistema lo permite).
- **Estudio 2D**: genera **todas** las líneas primero; luego ajusta la línea de tiempo a la duración real del audio (`retimeEventsForAudio`) y solo mueve la boca del hablante con visemas.
- **Explorador 3D**: botón «Preparar voces neuronales» en el panel de audio: pre-genera los diálogos, ajusta tiempos y usa `visemeAt` sobre `audio.currentTime` para la boca del hablante.
- **Biblioteca de Recuerdos**: cada persona puede tener identidad, estilo, variante de español, pronunciaciones y parámetros finos (`ferInference`).
- **FER Voice Studio** (`src/components/FerVoiceStudioView.tsx`): instalar/desinstalar voces (desde `/voices/` del mismo servidor o desde archivo), ver tamaño y licencia, probar y comparar A/B, parámetros de inferencia separados de efectos, exportar WAV, perfiles, asignar a personajes, diccionario de pronunciación y herramientas de voz propia.

## 7. Seguridad

- Los paquetes `.ferVoice` son **solo datos**: el manifiesto se lee con `JSON.parse` y se valida campo por campo, cada archivo se verifica con SHA-256 y el modelo solo lo interpreta ONNX Runtime. Nada dentro de un paquete se ejecuta (ver `VOICE_PACK_FORMAT.md`).
- El worker solo pide al **mismo origen** el runtime `.wasm`. La prueba E2E registra todas las solicitudes de red: 0 externas.

## 8. Pruebas

`npm test` incluye pruebas de números, normalización, G2P (corpus de referencia: **99,16 % de palabras exactas** sobre 2 844 palabras frente a eSpeak-NG es-419), ids de fonemas, WAV, paquetes `.ferVoice` (incluye paquetes alterados y rutas maliciosas), visemas, límites de caché y **síntesis neuronal real** con el modelo instalado. `tools/e2e-offline-voice.cjs` comprueba en Chromium: instalación, síntesis en línea, síntesis **sin conexión** tras recargar, Narrador, 2D, persistencia y registro de red.

## 9. Herramientas

- `npm run voices:build -- voice-packs/specs/<voz>.json voice-packs/<id>.ferVoice` — empaqueta un modelo Piper con su manifiesto.
- `npx tsx tools/voice-smoke.mts <model.onnx> <config.json> <salida.wav> [texto]` — síntesis real en Node (misma ruta de código que el worker).
- `npx tsx tools/g2p-compare.ts tools/g2p-reference-corpus.json` — precisión del G2P.
