# PROJECT_STATE — ONIRIA v0.5.3 (Independence Revolution)

- **Versión actual**: `0.5.3`
- **Estado general**: ONIRIA ya no usa ningún servicio de IA externo. El procesamiento de sueños corre con **ONIRIA Local Intelligence** (reglas y diccionarios) y las voces con el **FER Neural Voice Engine** (inferencia neuronal real Piper/VITS en el navegador). Verificado con **104/104 pruebas** (`npm test`), `tsc --noEmit` sin errores, `vite build` correcto y una prueba E2E en Chromium que sintetiza **sin conexión** y registra 0 solicitudes externas.

## Estado honesto por subsistema

| Subsistema | Estado | Notas |
| --- | --- | --- |
| Eliminación de IA externa | Hecho y verificado | Sin `@google/genai`, `GEMINI_API_KEY`, `aiClient.ts` ni endpoints `/api/ai/*`. Servidor: `/api/health`, `/voices/index.json`, `/voices/*`. Fuentes empaquetadas (sin Google Fonts). Textos de la interfaz sin menciones a Gemini. |
| ONIRIA Local Intelligence | Hecho y probado (24 pruebas) | Corrección conservadora (acentos seguros, interrogativos, lugares conocidos, verbos de diálogo), diálogos con raya/comillas/guion y hablante del inciso, nombres y lugares, emociones solo explícitas, títulos sin palabras colgando, conexiones, búsqueda, comparación, narración, fusión ficticia y 2D/3D validados. Prueba que bloquea `fetch`, `XMLHttpRequest`, `WebSocket` y `EventSource`: 0 llamadas. |
| Importación de JSON preparado | Hecho | Sueño (captura + plantilla), 2D (Estudio 2D) y 3D (Explorador, ya existía). Validación por listas cerradas. |
| FER Neural Voice Engine | Hecho y probado | Inferencia real con onnxruntime-web 1.31.1 (WASM, un hilo) en Web Worker; G2P propio con 99,16 % de palabras exactas frente a eSpeak-NG; cola exclusiva, cancelación, un modelo en memoria, descarga por inactividad (4 min), caché de audio con tope de 120 MB. |
| Identidades vocales | 3 de 8 disponibles | MATEO (es_MX ald medium), ELENA (es_MX claude high), VALENTINA (es_AR daniela high, lenta: RTF ≈ 2,1 en CPU de servidor). Pendientes y marcadas como tales: ONIRIA, SANTIAGO, VICENTE, LUCÍA, EFRAÍN. |
| Paquetes `.ferVoice` | Hecho y probado | Formato binario con manifiesto, licencia, procedencia y SHA-256 por archivo; rechazo de paquetes alterados y rutas peligrosas. 3 paquetes construidos. |
| FER Voice Studio | Hecho | Instalar/desinstalar, tamaños, licencias, prueba y comparación A/B, inferencia vs efectos, WAV, perfiles, asignación a personajes, pronunciaciones, dataset de voz propia con consentimiento. |
| Narrador Nocturno | Hecho | Capítulos, preparación anticipada, marcadores, reanudación, temporizador con desvanecido, velocidad, volumen de voz (aviso en iOS), WAV completo, Media Session. |
| 2D Cartoon y 3D Living Dreams | Hecho | Audio generado antes de fijar tiempos; visemas solo para el hablante; sustituciones de identidad visibles. 2D con estilo «Toon 2.5D» (sin publicar): caricatura para adultos, profundidad, personajes a 12 fps; rendimiento en iPhone 11 sin medir. |
| Notas de voz y transcripción | Parcial (honesto) | Grabar/adjuntar y conservar: hecho. Transcripción automática local: **no incluida**; transcripción manual. El dictado del navegador muestra un aviso porque puede usar servidores de Apple/Google. |
| Persistencia y respaldos | Hecho y probado | IndexedDB del diario sin cambios destructivos (v3); voces en base separada `fer-neural-voice` v1; respaldo `0.5.3` con perfiles de voz y pronunciaciones (restauración aditiva). |
| Sin conexión (PWA) | Verificado en Chromium | Precaché de la app, runtime WASM en Cache Storage, voces en IndexedDB. E2E: síntesis tras recargar sin red, Narrador y 2D sin red, 0 solicitudes externas de 124. |

## Limitaciones conocidas y pendientes

1. **iPhone 11 físico**: no se ha probado en el dispositivo. Rendimiento de inferencia, memoria, audio con pantalla bloqueada y dictado en Safari iOS real quedan pendientes. No se afirma compatibilidad completa con iPhone.
2. **VALENTINA** es un modelo pesado (114 MB, ~8 veces más lento que MATEO): experimental en iPhone.
3. **Estilos emocionales**: los modelos no tienen control emocional entrenado; cada estilo es una aproximación declarada (parámetros reales + efectos posteriores).
4. **5 identidades pendientes** hasta que exista un modelo real con licencia y, en su caso, consentimiento.
5. **Transcripción automática local** no incluida.
6. **Local Intelligence** es por reglas: puede omitir matices o clasificar mal nombres poco comunes; las entidades ambiguas piden confirmación.
7. **Exportación de video final** (MP4/WebM) sigue pendiente desde v0.5.
8. Los paquetes `.ferVoice` no entran en el respaldo JSON (por tamaño): hay que conservarlos aparte.
