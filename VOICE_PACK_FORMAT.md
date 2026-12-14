# VOICE_PACK_FORMAT — `.ferVoice` v1

Formato portátil de voces del **FER Neural Voice Engine**. Un archivo `.ferVoice` contiene un modelo neuronal Piper/VITS en ONNX, su configuración, un manifiesto con licencia y procedencia, y sumas SHA-256 de cada archivo.

Implementación de referencia: `src/engineVoice/models/ferVoicePack.ts` (lectura, validación y construcción) · Constructor CLI: `tools/build-fervoice-pack.mts`.

## 1. Estructura binaria (little-endian)

| Desplazamiento | Tamaño | Contenido |
| --- | --- | --- |
| 0 | 8 bytes | Firma ASCII `FERVOICE` |
| 8 | uint32 | Versión de formato (`1`) |
| 12 | uint32 | Longitud del manifiesto en bytes (M, máximo 256 KB) |
| 16 | M bytes | Manifiesto JSON en UTF-8 |
| 16 + M | … | Archivos concatenados en el orden de `manifest.files`, cada uno de exactamente `size` bytes |

El tamaño total del archivo debe ser exactamente `16 + M + Σ size`. Cualquier diferencia invalida el paquete.

## 2. Manifiesto

```json
{
  "format": "fer-voice-pack",
  "formatVersion": 1,
  "id": "fer.es-mx.ald.medium",
  "version": "1.0.0",
  "name": "MATEO · es_MX ald (medium)",
  "description": "Voz neuronal masculina en español mexicano…",
  "language": "es",
  "dialect": "es_MX",
  "accentLabel": "Español mexicano",
  "gender": "masculine",
  "architecture": "piper-vits",
  "phonemizer": "fer-es-g2p-1",
  "sampleRate": 22050,
  "quality": "medium",
  "defaults": { "lengthScale": 1, "noiseScale": 0.667, "noiseW": 0.8 },
  "supportedControls": ["speed", "expressiveness", "rhythmVariation", "sentenceSilence"],
  "license": {
    "model": "MIT (repositorio rhasspy/piper-voices)",
    "dataset": "Unlicense (dominio público) — Ald Mexican Spanish speech dataset",
    "attribution": "…",
    "urls": ["https://huggingface.co/rhasspy/piper-voices"],
    "notes": "…"
  },
  "provenance": {
    "sourceModel": "Piper es_MX-ald-medium",
    "trainedBy": "Comunidad Piper (rmcpantoja)",
    "finetunedFrom": "Piper es_ES-davefx-medium",
    "obtainedFrom": "…",
    "packagedBy": "FER STUDIOS · FER Neural Voice Engine",
    "packagedAt": "2026-12-13"
  },
  "files": [
    { "path": "model.onnx", "role": "model", "size": 63149200, "sha256": "…64 hex…" },
    { "path": "config.json", "role": "config", "size": 4878, "sha256": "…" },
    { "path": "MODEL_CARD.md", "role": "card", "size": 320, "sha256": "…" }
  ]
}
```

### Reglas de validación

| Campo | Regla |
| --- | --- |
| `format` / `formatVersion` | `fer-voice-pack` / `1` exactos |
| `id` | `^[a-z0-9][a-z0-9._-]{2,79}$` |
| `architecture` | `piper-vits` |
| `phonemizer` | `fer-es-g2p-1` (el G2P propio de ONIRIA; el paquete no trae fonemizador) |
| `language` | `es` |
| `dialect` | `es_MX`, `es_MX_michoacan`, `es_AR`, `es_CO`, `es_419` |
| `gender` | `masculine`, `feminine`, `neutral` |
| `quality` | `x_low`, `low`, `medium`, `high` |
| `sampleRate` | 8000–48000 |
| `defaults` | `lengthScale` 0,3–3 · `noiseScale` 0–2 · `noiseW` 0–2 |
| `files` | 2 a 8 entradas; **exactamente un** `model` y **una** `config` |
| `files[].path` | `^[A-Za-z0-9._-]+$` (sin carpetas, sin `..`, sin rutas absolutas), sin duplicados |
| `files[].role` → extensión | `model` → `.onnx` (≤ 400 MB) · `config` → `.json` · `lexicon` → `.json` · `card` → `.md`/`.txt` (≤ 8 MB) |
| `files[].sha256` | 64 caracteres hexadecimales; se recalcula y debe coincidir |
| `license`, `provenance` | Obligatorios: modelo, dataset, atribución, origen, quién lo entrenó y quién lo empaquetó |

`config.json` debe ser la configuración Piper (`phoneme_id_map`, `audio.sample_rate`, `inference`). El backend la vuelve a validar al cargar.

## 3. Seguridad: solo datos

- **Nada dentro de un paquete se ejecuta.** No hay scripts, ni WebAssembly, ni HTML, ni código JavaScript permitido: los roles y extensiones son una lista cerrada.
- El manifiesto se decodifica con `TextDecoder` estricto y `JSON.parse`; no se usa `eval` ni `Function`.
- Los bytes del modelo solo se entregan al analizador de ONNX Runtime dentro de un Web Worker.
- Todas las sumas SHA-256 se verifican **antes** de instalar; un byte alterado rechaza el paquete completo (cubierto por pruebas).
- Al instalar desde archivo, FER Voice Studio lee solo el encabezado, muestra licencia y procedencia, y pide confirmación («Verificar e instalar») antes de guardar.

## 4. Crear un paquete

```bash
npm run voices:build -- voice-packs/specs/mateo-es_MX-ald-medium.json voice-packs/fer.es-mx.ald.medium.ferVoice
```

`spec.json` = `{ "model": "…onnx", "config": "…onnx.json", "card": "MODEL_CARD", "manifest": { …sin files… } }`. El constructor calcula tamaños y SHA-256 y valida el resultado con el mismo validador que la app.

## 5. Distribuir e instalar

- **Mismo servidor**: coloca los `.ferVoice` en `voice-packs/`. `server.ts` los lista en `GET /voices/index.json` y los sirve en `/voices/<archivo>`; FER Voice Studio los instala con barra de progreso.
- **Archivo**: FER Voice Studio → Voces → «Instalar desde archivo». En iPhone, desde la app Archivos.
- Los paquetes **no** se incluyen en el respaldo JSON de ONIRIA (pesan decenas de MB). Conserva tus `.ferVoice` aparte.
