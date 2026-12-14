# ONIRIA v0.5.3 — INDEPENDENCE REVOLUTION

**FER STUDIOS · The Dream Archive**
*«Un universo construido mientras duermes»*

ONIRIA es una aplicación web progresiva (PWA) local-first para preservar, organizar, reconstruir, narrar y animar sueños personales. Desde v0.5.3 **no depende de ninguna IA externa**: todo el procesamiento y las voces neuronales se ejecutan en tu dispositivo, también sin conexión.

## Novedades de v0.5.3

- **Cero APIs externas**: se eliminaron Gemini (`@google/genai`, `GEMINI_API_KEY`), sus endpoints y cualquier envío automático de relatos, audios o fotos. Verificado con una prueba que registra todas las solicitudes de red: 0 externas.
- **ONIRIA Local Intelligence**: corrección conservadora, diálogos (raya, comillas, guion), nombres, lugares, personas, animales, objetos, fenómenos, emociones solo explícitas, categorías, conexiones, búsqueda con sinónimos, comparación, narración, fusión ficticia y producciones 2D/3D validadas. Reglas y diccionarios propios: **no** es un modelo generativo y lo declara en cada resultado. Importación de **JSON preparado por ti** (sueño, 3D, 2D) con validación estricta y plantilla descargable.
- **FER Neural Voice Engine**: síntesis neuronal real (Piper/VITS en ONNX, onnxruntime-web en un Web Worker), normalización y G2P español propios (MX, Michoacán, AR, CO, 419), 10 estilos con limitaciones declaradas, visemas, caché local y paquetes `.ferVoice` verificados por SHA-256. Voces instalables: **MATEO**, **ELENA** y **VALENTINA** (experimental en iPhone). ONIRIA, SANTIAGO, VICENTE, LUCÍA y EFRAÍN quedan **pendientes** porque aún no existe su modelo.
- **FER Voice Studio**: instalar voces (con tamaño y licencia), probar y comparar A/B, parámetros de inferencia separados de los efectos, exportar WAV, perfiles, asignar voces a personajes, diccionario de pronunciación y herramientas para grabar un dataset de **tu propia voz** con consentimiento.
- **Narrador Nocturno**: capítulos, reproducción continua, marcadores, reanudación, temporizador de sueño con desvanecido, velocidad, sonido ambiente local con volumen independiente, silencios naturales, exportación WAV y controles de pantalla bloqueada donde el sistema lo permite.
- **2D y 3D con voz primero**: el audio se genera antes de fijar los tiempos; solo se mueve la boca de quien habla.
- **Notas de voz**: graba o adjunta audio al sueño; se conserva para transcribirlo a mano (la transcripción automática local aún no está incluida).
- **Respaldo v0.5.3**: incluye perfiles de voz y pronunciaciones; compatible con respaldos v0.1–v0.5.3.

## Requisitos

- Navegador moderno (Safari iOS 16.4+, Chrome, Edge, Firefox). No requiere cuentas ni claves.
- La primera carga necesita conexión; después funciona sin internet. Las voces se instalan desde el servidor de la app (`voice-packs/` en local, `voices/` en GitHub Pages) o desde un archivo `.ferVoice`.

## Comandos

```bash
npm install
npm run dev            # Express + Vite en http://localhost:3000
npm run build          # bundle de producción + Service Worker en dist/
npm run lint           # tsc --noEmit
npm test               # 104 pruebas (node:test); la de síntesis real requiere voice-packs/fer.es-mx.ald.medium.ferVoice
npm run voices:build -- voice-packs/specs/<voz>.json voice-packs/<id>.ferVoice
```

Prueba E2E sin conexión: ver `OFFLINE_ARCHITECTURE.md`.

Los paquetes de voz (60–115 MB) no van en el repositorio. Para tenerlos en local:

```bash
bash tools/fetch-voice-models.sh          # descarga MATEO y ELENA y verifica su SHA-256 (--all agrega VALENTINA)
npm run voices:build -- voice-packs/specs/mateo-es_MX-ald-medium.json voice-packs/fer.es-mx.ald.medium.ferVoice
npm run voices:build -- voice-packs/specs/elena-es_MX-claude-high.json voice-packs/fer.es-mx.claude.high.ferVoice
```

## Publicar en GitHub Pages (para usarla en el iPhone)

El iPhone necesita **HTTPS** para el Service Worker y la verificación SHA-256 de las voces; GitHub Pages lo da gratis.

1. Repositorio **público** en GitHub; en *Settings → Pages → Source* elige **GitHub Actions**.
2. Cada push a `main` corre `.github/workflows/pages.yml`: instala, descarga y verifica los modelos de MATEO y ELENA, arma los `.ferVoice`, corre `lint` y `npm test` (con síntesis neuronal real), compila con `ONIRIA_BASE=/<repo>/` y publica `dist/` con las voces en `dist/voices/`.
3. La app queda en `https://<usuario>.github.io/<repo>/`.

En el iPhone (Safari):

1. Abre la dirección y toca **Compartir → Agregar a pantalla de inicio**.
2. Abre ONIRIA **desde el ícono** y ahí instala las voces en FER Voice Studio. En iOS la app de la pantalla de inicio guarda sus datos aparte de Safari, así que instala las voces y escribe tus sueños desde el ícono.
3. VALENTINA (114 MB) no se publica en el sitio; si la quieres, instálala desde el archivo `.ferVoice`.

`ONIRIA_BASE` también sirve para cualquier hosting estático bajo una subruta; sin ella la base es `/`.

## Documentación

| Documento | Contenido |
| --- | --- |
| `PROJECT_STATE.md` | Estado honesto por subsistema y limitaciones |
| `ARCHITECTURE.md` | Arquitectura de la app |
| `FER_NEURAL_VOICE_ENGINE.md` | Motor de voz neuronal |
| `VOICE_PACK_FORMAT.md` | Formato `.ferVoice` |
| `OFFLINE_ARCHITECTURE.md` | Funcionamiento sin conexión y verificación de red |
| `VOICE_TRAINING_GUIDE.md` | Crear una voz propia con consentimiento |
| `DREAM_PROCESSING_PROTOCOL.md` | Protocolo permanente de procesamiento onírico |
| `THIRD_PARTY_LICENSES.md` | Licencias de software y voces |
| `CHANGELOG.md` / `ROADMAP.md` | Historial y próximos pasos |
