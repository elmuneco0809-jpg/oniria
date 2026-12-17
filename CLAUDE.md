# CLAUDE.md — ONIRIA v0.5.3

Guía para asistentes de código que trabajen en este repositorio. La app y su documentación están en español; el código y los comentarios, en inglés.

## Qué es

PWA local-first (React 19 + Vite + Tailwind 4 + three.js) para archivar, reconstruir, narrar y animar sueños. Desde v0.5.3 **no usa ninguna IA externa**: procesamiento con reglas locales (ONIRIA Local Intelligence) y voces neuronales en el navegador (FER Neural Voice Engine, Piper/VITS con onnxruntime-web).

## Comandos

```bash
npm install
npm run dev        # Express + Vite, puerto 3000
npm run lint       # tsc --noEmit (debe quedar limpio)
npm test           # node:test vía tsx (lista explícita de archivos en package.json)
npm run build      # vite build + Service Worker
npm run voices:build -- <spec.json> <salida.ferVoice>
bash tools/fetch-voice-models.sh   # modelos de MATEO/ELENA a .voice-src/ con SHA-256 fijo (--all: VALENTINA)
```

GitHub Pages: `.github/workflows/pages.yml` compila con `ONIRIA_BASE=/<repo>/` y copia las voces con `tools/stage-pages-voices.mjs` (índice con URLs relativas). Toda ruta de recursos en el cliente debe usar `import.meta.env.BASE_URL` o rutas relativas, nunca `/` absoluta: la app vive en una subruta.

E2E sin conexión: `npx vite build && NODE_ENV=production PORT=3123 npx tsx server.ts &` y luego `OUT=/tmp/e2e BASE=http://localhost:3123 node tools/e2e-offline-voice.cjs`. Requiere al menos un `.ferVoice` en `voice-packs/`.

Al crear un archivo de pruebas nuevo, **agrégalo al script `test` de package.json**.

## Mapa

| Ruta | Qué hay |
| --- | --- |
| `src/App.tsx` | Shell dual (Journal vertical / Studio horizontal), navegación, carga diferida de vistas |
| `src/components/` | Vistas. Clave: `SmartDreamIntake`, `DreamJournalView`, `DreamDetailTabsView`, `NightNarratorView`, `DreamCartoonStudioView`, `DreamExplorer3DView`, `FerVoiceStudioView`, `PrivacyBackupView` |
| `src/localIntelligence/` | Reglas y diccionarios en español (corrección, diálogos, entidades, productores 2D/3D) |
| `src/services/localIntelligence.ts` | Fachada usada por la UI + `importPreparedJson` + `dreamProcessingTemplate` |
| `src/engineVoice/` | Motor de voz: normalización, G2P, worker ONNX, paquetes `.ferVoice`, caché, visemas, estilos, dataset de voz propia |
| `src/utils/voiceEngine.ts`, `voiceCatalog.ts` | Puente entre perfiles de personajes y el motor; migración de perfiles Gemini antiguos |
| `src/engine2d/`, `src/engine3d/` | Motores 2D y 3D con validadores estrictos de JSON. 2D: estilo «Toon 2.5D» (`toonStyle.ts` = tinta, luz por ambiente, 12 fps; `characterRenderer.ts` = personajes; `sceneRenderer.ts` = capas con paralaje, piso en perspectiva, `depthScaleAt`) |
| `src/storage/db.ts` | IndexedDB del diario (`DB_VERSION = 3`) |
| `server.ts` | Solo estáticos, `/api/health` y `/voices/*` (en GitHub Pages no existe: la app no depende de él) |
| `tools/` | Empaquetador de voces, comparador del G2P, prueba de humo de voz, E2E |

## Reglas que no se rompen

1. **Cero red externa.** No agregues `fetch` a terceros, SDKs de IA, analíticas, CDNs ni fuentes remotas. Todo recurso debe ser del mismo origen. La prueba `localIntelligence.test.ts` («sin red») y el E2E lo vigilan.
2. **El relato original es inmutable.** Correcciones en `correctedNarrative`; ampliaciones en `userExtensions`.
3. **No censurar** groserías ni modismos del usuario (ni en corrección, ni en normalización de voz).
4. **Honestidad de voz.** «Neuronal» solo si hubo inferencia ONNX real. No marcar como disponibles identidades sin modelo. No simular identidades con cambios de tono. La voz del sistema se etiqueta como tal. Cada estilo declara su limitación.
5. **Honestidad de inteligencia.** Local Intelligence es por reglas: nada de interpretaciones inventadas, emociones solo explícitas, entidades dudosas con `requiresConfirmation`.
6. **Datos de terceros = datos.** JSON importados y paquetes `.ferVoice` se validan por listas cerradas; nunca se ejecuta su contenido.
7. **Migraciones no destructivas.** Campos nuevos opcionales; no subir `DB_VERSION` sin una migración que conserve todo. Las voces viven en la base separada `fer-neural-voice`.
8. **Sin clonación sin permiso.** El flujo de voz propia exige consentimiento y lo guarda con el dataset.
9. **iPhone 11 primero.** Carga diferida, un modelo en memoria, worker de un hilo, cachés con tope. No afirmes compatibilidad con iPhone sin probar en el dispositivo.

## Convenciones

- TypeScript estricto; funciones puras y probables en `utils`/motores, efectos en componentes.
- Textos de interfaz en español mexicano neutro, tuteo.
- Pruebas con `node:test` + `assert/strict`; los archivos de prueba importan rutas relativas.
- Al tocar voz: corre `npm test`. La prueba de síntesis real corre solo si existe `voice-packs/fer.es-mx.ald.medium.ferVoice`; si no, se omite y lo indica.
