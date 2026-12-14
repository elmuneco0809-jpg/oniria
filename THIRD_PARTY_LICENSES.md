# THIRD_PARTY_LICENSES — ONIRIA v0.5.3

ONIRIA y el FER Neural Voice Engine son obra de FER STUDIOS. Este documento lista el software y los modelos de terceros que se distribuyen con la app o que la app puede instalar.

## 1. Software incluido en la app

| Componente | Versión | Licencia | Uso |
| --- | --- | --- | --- |
| onnxruntime-web (Microsoft) | 1.31.1 | MIT | Inferencia neuronal ONNX en WebAssembly (`ort-wasm-simd-threaded.wasm`) |
| React / React DOM | 19 | MIT | Interfaz |
| three.js | 0.187 | MIT | Explorador 3D |
| motion | 12 | MIT | Animaciones de interfaz |
| lucide-react | 0.546 | ISC | Íconos |
| Workbox (vía vite-plugin-pwa) | 7 | MIT | Service Worker y caché sin conexión |
| Express | 4 | MIT | Servidor local opcional (sirve la app y `/voices/`) |
| @fontsource/cormorant-garamond | 5.3 | SIL OFL 1.1 | Fuente Cormorant Garamond empaquetada |
| @fontsource/plus-jakarta-sans | 5.3 | SIL OFL 1.1 | Fuente Plus Jakarta Sans empaquetada |
| @fontsource/jetbrains-mono | 5.3 | SIL OFL 1.1 | Fuente JetBrains Mono empaquetada |

Herramientas de desarrollo (no se distribuyen dentro de la app): Vite, TypeScript, Tailwind CSS, tsx, esbuild, autoprefixer — MIT / Apache-2.0.

### Código propio sin dependencias GPL

- El **normalizador** y el **G2P español** (`src/engineVoice/normalization`, `src/engineVoice/phonetics`) son implementaciones originales basadas en reglas de la fonología del español. **No** incluyen ni enlazan eSpeak-NG ni piper-phonemize (GPL-3.0).
- `tools/g2p-reference-corpus.json` contiene transcripciones de referencia **generadas** con eSpeak-NG solo para medir la precisión del G2P en desarrollo; no se incluye en la app.
- La convención de ids de fonemas (BOS `^`, EOS `$`, relleno `_`) sigue el formato público de configuración de Piper (MIT).

## 2. Modelos de voz (paquetes `.ferVoice`, se distribuyen aparte)

Cada paquete incluye su propia licencia, atribución y procedencia en el manifiesto, visibles en FER Voice Studio antes de instalar.

| Identidad | Modelo | Licencia del modelo | Dataset | Atribución |
| --- | --- | --- | --- | --- |
| MATEO | Piper `es_MX-ald-medium` | MIT (rhasspy/piper-voices) | Ald Mexican Spanish speech dataset — Unlicense (dominio público) | Voz «ald» de Piper, dataset de rmcpantoja, afinada desde `es_ES-davefx-medium`. |
| ELENA | Piper `es_MX-claude-high` | Apache-2.0 (según la tarjeta del modelo) | HirCoir Piper-TTS-Spanish — Apache-2.0 | Voz «claude» para Piper entrenada por HirCoir. El género se estimó por análisis de tono. |
| VALENTINA | Piper `es_AR-daniela-high` | CC BY-SA 4.0 (heredada del dataset) | OpenSLR 61, Crowdsourced Argentinian Spanish (Google) — CC BY-SA 4.0 | Voz «daniela» entrenada por larcanio con OpenSLR 61 (Guevara-Rukoz et al., 2020). |

Avisos:
- **CC BY-SA 4.0 (VALENTINA)**: exige atribución y que las obras derivadas que redistribuyas se compartan con la misma licencia. Si publicas audio generado con VALENTINA, incluye la atribución anterior.
- **MATEO**: verifica la tarjeta del modelo base `es_ES-davefx-medium` antes de un uso comercial.
- Los modelos se obtuvieron de las publicaciones de modelos de `k2-fsa/sherpa-onnx` en GitHub, espejo de los modelos Piper originales. Las URLs de origen están en cada manifiesto.
- Ninguna voz del catálogo imita a una persona real identificable. Las identidades pendientes (ONIRIA, SANTIAGO, VICENTE, LUCÍA, EFRAÍN) no tienen modelo y no se distribuyen.

## 3. Textos completos de licencias

- MIT: https://opensource.org/license/mit
- ISC: https://opensource.org/license/isc-license-txt
- Apache-2.0: https://www.apache.org/licenses/LICENSE-2.0
- SIL OFL 1.1: https://openfontlicense.org
- CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/
- Unlicense: https://unlicense.org

Los avisos de licencia originales de cada paquete npm están en `node_modules/<paquete>/LICENSE` tras `npm install`.
