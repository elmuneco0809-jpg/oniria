# ONIRIA v0.5.1 — DREAM INTELLIGENCE

**FER STUDIOS · The Dream Archive**  
*«Un universo construido mientras duermes»*

ONIRIA es una aplicación web progresiva (PWA) local-first dedicada a preservar, organizar, analizar, reconstruir y animar sueños personales. Combina un protocolo inteligente de procesamiento onírico (**Dream Intelligence**) con un **motor independiente de animación cinematográfica 2D** (*ONIRIA Cartoon Style*) y un **explorador 3D interactivo** (*Living Dreams*), con interfaz dual adaptativa optimizada para iPhone y Safari.

## Novedades clave en v0.5.1 — Dream Intelligence

- **Protocolo Permanente (`DREAM_PROCESSING_PROTOCOL.md`)**: cargado dinámicamente desde el servidor en cada procesamiento autorizado con Gemini. Protege permanentemente el relato original (inmutable), respeta modismos y dudas del soñador, separa estrictamente 5 niveles de procedencia y prohíbe diagnósticos clínicos, predicciones o porcentajes arbitrarios.
- **Recepción Inteligente de Sueños**: captura por texto libre, dictado en vivo, transcripción de audio (`gemini-3.5-transcribe`) y fotos/dibujos (hasta 3), botón rápido «Hoy no recuerdo nada», detección automática de duplicados o ampliaciones y selector de 3 niveles (*Solo archivo local*, *Procesamiento inteligente*, *Procesar + Dirigir 2D*).
- **Página Individual de 6 Pestañas**: `Relato` (original bloqueado, corregido, ampliaciones fechadas, adaptación narrativa y guion), `Personajes y lugares`, `Conexiones`, `Análisis` (3 momentos emocionales e interpretación opcional), `Producciones` (5 modalidades) e `Historial`, con exportación `.txt`/`.json`.
- **7 Vistas de Archivo, Importación Masiva y Estadísticas Reales**: `Lista cronológica`, `Calendario`, `Línea temporal`, `Galería`, `Colecciones`, `Favoritos` y `Atlas`; importación masiva `.txt`/`.md`/`.json` conservando fechas históricas y excluyendo bloques que no son sueños; estadísticas con rango personalizado separando *Días sin recuerdo* de *Días sin registro*; búsqueda semántica con Gemini.
- **Dream Fusion y Memoria Permanente**: estudio creativo para combinar 2 o más sueños en historias/guiones/bases 2D marcadas como ficción con rastreo de origen; fichas permanentes con origen, apodos, relación, rasgos, distribución espacial, variaciones oníricas y fusión autorizada de duplicados; aristas confirmadas vs sugeridas en el Atlas; y panel de automatización + exportación `.md` en Perfil/Privacidad.
- **Conservación íntegra de v0.1–v0.5.0**: Motor 2D *ONIRIA Cartoon Style*, Explorador 3D *Living Dreams*, «El restaurante de sushi», Director Cinematográfico, Narrador Nocturno, Reconstrucciones Alternativas y PWA.

## Requisitos de entorno

- **Local-first**: opera sin cuentas ni claves externas mediante IndexedDB (`oniria_dream_archive_v01`, migración no destructiva a `DB_VERSION = 3`), iniciando con el archivo personal vacío y respaldos compatibles con `v0.1`–`v0.5.1`.
- **Funciones con Gemini (opcionales)**: requieren `GEMINI_API_KEY` en el servidor (`server.ts`) y autorización explícita del usuario.

## Comandos principales

- `npm run dev` — servidor Express + Vite en puerto 3000.
- `npm run build` — bundle de producción y Service Worker PWA en `dist/`.
- `npm run lint` — verificación TypeScript (`tsc --noEmit`).
- `npx --yes tsx --test src/utils/dreamLogic.test.ts src/utils/experienceLogic.test.ts src/utils/dreamIntelligence.test.ts src/engine3d/worldMath.test.ts src/engine3d/dreamWorldValidator.test.ts src/engine3d/livingDreamEngine.test.ts src/engine2d/engine2d.test.ts` — 48 pruebas unitarias.
