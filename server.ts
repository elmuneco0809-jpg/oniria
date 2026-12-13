import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = 'gemini-4-hydrogen';
const TRANSCRIBE_MODEL_NAME = 'gemini-3.5-transcribe';
const TTS_FAST_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_DESIGN_MODEL = 'gemini-3.8-flash-tts';
const PROTOCOL_VERSION = '0.5.1';
const PROTOCOL_FILE_PATH = path.resolve(__dirname, 'DREAM_PROCESSING_PROTOCOL.md');

function loadPermanentProtocol(): { loaded: boolean; text: string; version: string; length: number } {
  try {
    const content = fs.readFileSync(PROTOCOL_FILE_PATH, 'utf8').trim();
    if (content.length > 100) {
      return { loaded: true, text: content, version: PROTOCOL_VERSION, length: content.length };
    }
  } catch {
    // Fall back safely to baseline rules
  }
  return { loaded: false, text: '', version: PROTOCOL_VERSION, length: 0 };
}

let cachedTtsClient: GoogleGenAI | null = null;
let cachedTtsKey: string | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Dedicated module-scope v1beta client required for Gemini 3.8 TTS speechMetadata & speechConfig
function getTtsAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (cachedTtsClient && cachedTtsKey === apiKey) {
    return cachedTtsClient;
  }
  cachedTtsKey = apiKey;
  cachedTtsClient = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedTtsClient;
}

function handleAiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(message)) {
    return res.status(403).json({
      error: 'La clave de Gemini API no es válida o no tiene permisos. Verifica la configuración en Settings > Secrets.',
      code: 'API_KEY_ERROR',
    });
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
    return res.status(429).json({
      error: 'Se ha excedido la cuota disponible de Gemini API. Inténtalo de nuevo más tarde o revisa la cuota de tu cuenta.',
      code: 'QUOTA_EXCEEDED',
    });
  }
  if (/NOT_FOUND|404/i.test(message)) {
    return res.status(404).json({
      error: `El modelo configurado (${MODEL_NAME}) no está disponible en este momento.`,
      code: 'MODEL_NOT_FOUND',
    });
  }
  return res.status(500).json({
    error: `Error al comunicarse con Gemini: ${message}`,
    code: 'AI_ERROR',
  });
}

const ETHICS_SYSTEM_RULES = `Eres el motor editorial y creativo de ONIRIA (FER STUDIOS), un archivo personal de sueños humanos.
Reglas obligatorias:
1. Responde siempre en español natural, elegante y cinematográfico.
2. NUNCA presentes interpretaciones psicológicas como diagnósticos clínicos ni afirmes que los sueños predicen el futuro o acontecimientos reales.
3. Cuando corrijas un relato onírico, preserva estrictamente la voz narrativa, el tono y los detalles del usuario sin inventar hechos que contradigan el recuerdo.
4. Distingue con claridad entre lo recordado por el usuario, lo inferido por la IA y lo creado con fines ficticios.`;

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '12mb' }));

  // Health & AI Configuration status (never exposes keys)
  app.get('/api/ai/status', (_req, res) => {
    const client = getAiClient();
    const protocol = loadPermanentProtocol();
    res.json({
      configured: Boolean(client),
      model: MODEL_NAME,
      transcribeModel: TRANSCRIBE_MODEL_NAME,
      protocolLoaded: protocol.loaded,
      protocolVersion: protocol.version,
      provider: 'Google Gemini API (servidor seguro)',
      privacyNotice:
        'Las funciones de IA envían únicamente el texto o referencia del sueño seleccionado a través del servidor seguro de ONIRIA a Google Gemini API. Nunca se envían datos sin tu autorización explícita.',
    });
  });

  app.get('/api/ai/protocol-status', (_req, res) => {
    const protocol = loadPermanentProtocol();
    res.json({
      loaded: protocol.loaded,
      version: protocol.version,
      length: protocol.length,
      file: 'DREAM_PROCESSING_PROTOCOL.md',
    });
  });

  // 1. Analyze dream: proofread preserving voice, organize fragments, extract entities, suggest title, reconstruct & follow-up questions
  app.post('/api/ai/analyze-dream', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor (GEMINI_API_KEY ausente).',
        code: 'NOT_CONFIGURED',
      });
    }

    const {
      originalNarrative,
      fragments = [],
      existingEntities = [],
      priorDreams = [],
      classification = 'normal',
    } = req.body ?? {};
    if (typeof originalNarrative !== 'string' || !originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere el relato original del sueño para analizarlo.' });
    }

    try {
      const priorDreamSummary =
        Array.isArray(priorDreams) && priorDreams.length > 0
          ? priorDreams
              .slice(0, 8)
              .map(
                (d: { title?: string; date?: string; excerpt?: string }, idx: number) =>
                  `${idx + 1}. «${d.title || 'Sin título'}» (${d.date || ''}): ${d.excerpt || ''}`
              )
              .join('\n')
          : '(Aún no hay sueños previos registrados)';

      const prompt = `Analiza el siguiente registro onírico del usuario sin alterar su voz ni inventar recuerdos, diagnósticos clínicos ni predicciones.

Clasificación indicada: ${classification}
Relato original del usuario:
"""
${originalNarrative.trim()}
"""

Fragmentos sueltos adicionales:
${Array.isArray(fragments) && fragments.length > 0 ? fragments.map((f: string, i: number) => `${i + 1}. ${f}`).join('\n') : '(Ninguno)'}

Elementos ya existentes en la Biblioteca de Recuerdos del usuario (si aparecen o coinciden, menciónalos en recurringMatches):
${Array.isArray(existingEntities) && existingEntities.length > 0 ? existingEntities.join(', ') : '(Biblioteca aún vacía)'}

Sueños anteriores del archivo personal (para detectar conexiones narrativas o visuales reales sin inventar):
${priorDreamSummary}

Devuelve un JSON estructurado con:
- suggestedTitle: título evocador y sobrio (máximo 8 palabras).
- correctedNarrative: versión ortográfica y sintácticamente cuidada que organiza el relato conservando íntegramente la voz narrativa del usuario.
- organizedFragments: versión ordenada cronológica o espacialmente de los fragmentos si existen (o resumen de secuencia).
- narrativeReconstruction: reconstrucción literaria inmersiva etiquetada como inferencia narrativa (sin afirmar que esos detalles sean recuerdos confirmados).
- events: lista de acontecimientos clave del sueño.
- emotions: lista de emociones sugeridas presentes en el relato (como sugerencia, nunca diagnóstico).
- extractedEntities: lista de objetos { name, category, description } donde category es exactamente uno de: personas, animales, casas, ciudades, naturaleza, objetos, entidades, fenomenos, emociones (incluye personajes y escenarios detectados).
- recurringMatches: nombres exactos de elementos existentes que parecen reaparecer aquí.
- priorDreamConnections: lista de objetos { dreamTitle, connectionNote } con conexiones concretas con sueños anteriores proporcionados arriba (devuelve lista vacía si no hay sueños previos o no existen conexiones claras).
- cinematicProposal: objeto con propuesta cinematográfica inicial { logline, visualAtmosphere, cameraApproach, soundDirection }.
- followUpQuestions: 4 preguntas sensibles y abiertas para ayudar al usuario a recordar detalles visuales, sonoros o espaciales que quizá olvidó.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: { type: Type.STRING },
              correctedNarrative: { type: Type.STRING },
              organizedFragments: { type: Type.STRING },
              narrativeReconstruction: { type: Type.STRING },
              events: { type: Type.ARRAY, items: { type: Type.STRING } },
              emotions: { type: Type.ARRAY, items: { type: Type.STRING } },
              extractedEntities: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                },
              },
              recurringMatches: { type: Type.ARRAY, items: { type: Type.STRING } },
              priorDreamConnections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dreamTitle: { type: Type.STRING },
                    connectionNote: { type: Type.STRING },
                  },
                },
              },
              cinematicProposal: {
                type: Type.OBJECT,
                properties: {
                  logline: { type: Type.STRING },
                  visualAtmosphere: { type: Type.STRING },
                  cameraApproach: { type: Type.STRING },
                  soundDirection: { type: Type.STRING },
                },
              },
              followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        provenance: 'ai_inference',
        disclaimer: 'Análisis generado por IA como apoyo narrativo y organizativo. No constituye diagnóstico psicológico ni predicción.',
        result: parsed,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 2. Compare two or more dreams
  app.post('/api/ai/compare-dreams', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dreams } = req.body ?? {};
    if (!Array.isArray(dreams) || dreams.length < 2) {
      return res.status(400).json({ error: 'Selecciona al menos dos sueños para compararlos.' });
    }

    try {
      const dreamSummaryText = dreams
        .slice(0, 6)
        .map(
          (d: { title: string; date: string; classification: string; originalNarrative: string; emotions?: string[] }, idx: number) =>
            `SUEÑO ${idx + 1} — "${d.title}" (${d.date}, ${d.classification})\nEmociones: ${(d.emotions ?? []).join(', ')}\nRelato: ${d.originalNarrative}`
        )
        .join('\n\n---\n\n');

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Compara los siguientes sueños del usuario. Identifica patrones visuales, lugares o personajes compartidos, contrastes de atmósfera y evolución narrativa. Recuerda: NUNCA hagas diagnósticos psicológicos ni afirmaciones predictivas.\n\n${dreamSummaryText}`,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overview: { type: Type.STRING },
              sharedElements: { type: Type.ARRAY, items: { type: Type.STRING } },
              atmosphericContrasts: { type: Type.ARRAY, items: { type: Type.STRING } },
              narrativeConnections: { type: Type.ARRAY, items: { type: Type.STRING } },
              reflectionPrompts: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        provenance: 'ai_inference',
        disclaimer: 'Comparación narrativa generada por IA. No es un diagnóstico clínico ni una predicción.',
        result: parsed,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 3. Cinema Director: Transform dream into structured audiovisual production with continuity bible & prompts
  app.post('/api/ai/director-script', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dream, memories = [], defaultDuration = 8, visualStyle = 'Cine atmosférico low-poly y realismo poético nocturno' } = req.body ?? {};
    if (!dream || typeof dream.originalNarrative !== 'string' || !dream.originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere un sueño válido para dirigir una producción.' });
    }

    try {
      const memoryContext = Array.isArray(memories) && memories.length > 0
        ? memories
            .map(
              (m: { name: string; category: string; description?: string; visualContinuityNotes?: string }) =>
                `- ${m.name} (${m.category}): ${m.description || 'Sin descripción'}. Continuidad visual: ${m.visualContinuityNotes || 'Conservar consistencia'}`
            )
            .join('\n')
        : '(Sin fichas visuales vinculadas aún)';

      const prompt = `Transforma este sueño en una producción audiovisual cinematográfica estructurada con continuidad estricta entre escenas.

Título del sueño: ${dream.title}
Clasificación: ${dream.classification}
Relato:
"""
${dream.correctedNarrative || dream.originalNarrative}
"""

Referencias de la Biblioteca de Recuerdos vinculadas:
${memoryContext}

Duración sugerida por escena: ${defaultDuration} segundos (usa valores dentro de [5, 8, 10, 15]).
Dirección visual solicitada: ${visualStyle}

Genera:
1. screenplaySummary: guion literario condensado.
2. continuityBible: objeto con characterTraits (rasgos físicos y vestimenta invariables), architectureAndSpaces (arquitectura, materiales y escala), lightingAndPalette (iluminación, temperatura de color y atmósfera), spatialContinuity (posiciones relativas y eje de cámara).
3. scenes: entre 4 y 6 escenas numeradas, cada una con:
   - sceneNumber (entero)
   - title
   - durationSeconds (5, 8, 10 o 15)
   - storyboardFrame (descripción visual exacta del encuadre)
   - visualReferences (elementos visuales/personajes referenciados)
   - characterDirection (actuación y postura)
   - dialogue (diálogo o silencio intencional)
   - gestures (gesticulaciones sutiles)
   - cameraMovement (movimiento de cámara y lente)
   - lighting (esquema de luz)
   - musicCue (dirección musical)
   - sfxCue (diseño sonoro y ambiente)
   - continuityNote (qué se conserva de la escena anterior)
   - externalPrompt (prompt detallado y autocontenido en inglés optimizado para herramientas externas de generación audiovisual, respetando la biblia de continuidad)`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              screenplaySummary: { type: Type.STRING },
              continuityBible: {
                type: Type.OBJECT,
                properties: {
                  characterTraits: { type: Type.STRING },
                  architectureAndSpaces: { type: Type.STRING },
                  lightingAndPalette: { type: Type.STRING },
                  spatialContinuity: { type: Type.STRING },
                },
              },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    durationSeconds: { type: Type.INTEGER },
                    storyboardFrame: { type: Type.STRING },
                    visualReferences: { type: Type.STRING },
                    characterDirection: { type: Type.STRING },
                    dialogue: { type: Type.STRING },
                    gestures: { type: Type.STRING },
                    cameraMovement: { type: Type.STRING },
                    lighting: { type: Type.STRING },
                    musicCue: { type: Type.STRING },
                    sfxCue: { type: Type.STRING },
                    continuityNote: { type: Type.STRING },
                    externalPrompt: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        provenance: 'ai_inference',
        result: parsed,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 4. Night Narrator: Weave extended story from 1+ dreams
  app.post('/api/ai/narrator-story', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dreams, settings } = req.body ?? {};
    if (!Array.isArray(dreams) || dreams.length === 0) {
      return res.status(400).json({ error: 'Selecciona al menos un sueño para crear la narración nocturna.' });
    }

    const lengthMap: Record<string, string> = {
      corto: 'alrededor de 300 palabras',
      medio: 'alrededor de 600 palabras',
      extenso: 'alrededor de 1000 palabras',
    };

    try {
      const sourceText = dreams
        .map((d: { title: string; originalNarrative: string; correctedNarrative?: string }) => `«${d.title}»: ${d.correctedNarrative || d.originalNarrative}`)
        .join('\n\n');

      const prompt = `Escribe una narración nocturna envolvente y serena pensada para ser escuchada en voz alta antes de dormir, entretejiendo fragmentos de estos sueños del usuario:

${sourceText}

Parámetros solicitados:
- Extensión: ${lengthMap[settings?.duration] || 'alrededor de 550 palabras'}
- Género: ${settings?.genre || 'Poético nocturno'}
- Intensidad emocional (1 a 10): ${settings?.emotionalIntensity ?? 5}
- Nivel de creatividad (1 a 10): ${settings?.creativity ?? 6}
- Perspectiva narrativa: ${settings?.pov === 'first' ? 'Primera persona (yo)' : 'Tercera persona'}
- Personajes destacados a incluir: ${Array.isArray(settings?.selectedCharacters) && settings.selectedCharacters.length > 0 ? settings.selectedCharacters.join(', ') : 'Los presentes en los sueños'}
- Ambiente sonoro previsto: ${settings?.soundscape || 'Lluvia nocturna'}

Cuida el ritmo pausado, frases fluidas aptas para síntesis de voz, y un final tranquilo y reparador. Devuelve JSON con title, story y pacingNotes.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              story: { type: Type.STRING },
              pacingNotes: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        provenance: settings?.creativity >= 6 ? 'fictional' : 'ai_inference',
        result: parsed,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 5. Alternative Reconstruction helper (always fictional)
  app.post('/api/ai/reconstruct-alt', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { originalNarrative, instructions, lightingMood, removedElements = [], restoredCharacters = [] } = req.body ?? {};
    if (typeof originalNarrative !== 'string' || !originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere el sueño base para construir una reconstrucción alternativa.' });
    }

    try {
      const prompt = `Crea una RECONSTRUCCIÓN ALTERNATIVA FICTICIA basada en este sueño original (sin afirmar que sucedió así; es un ejercicio creativo seguro):

Sueño base:
"""
${originalNarrative.trim()}
"""

Cambios deseados por el usuario:
- Instrucciones: ${instructions || 'Transformar hacia un desenlace sereno y luminoso.'}
- Iluminación y atmósfera nueva: ${lightingMood || 'Alba esmeralda suave'}
- Elementos aterradores o perturbadores a eliminar: ${Array.isArray(removedElements) && removedElements.length > 0 ? removedElements.join(', ') : 'Ninguno especificado'}
- Personajes a recuperar o invitar: ${Array.isArray(restoredCharacters) && restoredCharacters.length > 0 ? restoredCharacters.join(', ') : 'Ninguno especificado'}

Devuelve JSON con:
- title: título de la reconstrucción alternativa
- modifiedNarrative: relato reescrito completo, respetuoso y reparador
- changesSummary: resumen breve de lo transformado
- suggestedDialogue: una breve conversación ficticia y amable opcional entre personajes si aplica.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              modifiedNarrative: { type: Type.STRING },
              changesSummary: { type: Type.STRING },
              suggestedDialogue: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        provenance: 'fictional',
        result: parsed,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 6. Dream to World: Convert an authorized dream narrative into a strictly validated 3D ExplorerSceneState JSON
  app.post('/api/ai/dream-to-world', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor (GEMINI_API_KEY ausente).',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dream, memories = [] } = req.body ?? {};
    if (!dream || typeof dream.originalNarrative !== 'string' || !dream.originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere un sueño registrado para reconstruirlo en 3D.' });
    }

    try {
      const { ALLOWED_OBJECT_KINDS, validateAndSanitizeDreamWorld } = await import(
        './src/engine3d/dreamWorldValidator.ts'
      );

      const memoryContext =
        Array.isArray(memories) && memories.length > 0
          ? memories
              .slice(0, 14)
              .map(
                (m: { name: string; category: string; description?: string }) =>
                  `- ${m.name} (${m.category}): ${m.description || ''}`
              )
              .join('\n')
          : '(Sin fichas adicionales)';

      const prompt = `Analiza el siguiente sueño autorizado por el usuario y genera una descripción espacial estructurada en JSON para reconstruirlo en el motor Three.js de ONIRIA (FER STUDIOS).

Título del sueño: ${dream.title || 'Sin título'}
Clasificación: ${dream.classification || 'normal'}
Relato del sueño:
"""
${(dream.correctedNarrative || dream.originalNarrative).trim()}
"""

Recuerdos vinculados:
${memoryContext}

REGLAS CRÍTICAS DE RECONSTRUCCIÓN 3D:
1. NO devuelvas código JavaScript ni expresiones ejecutables. Devuelve únicamente datos espaciales declarativos.
2. El jugador aparece en (x: 0, z: 12) mirando hacia z = 0 y z negativo (-Z). Deja un espacio libre alrededor de (0, 12) para no bloquear el inicio, y sitúa un punto focal arquitectónico o natural memorable frente a la mirada inicial (alrededor de z = -4 a -16).
3. Distingue estrictamente cada objeto con "origin":
   - "recalled" si aparece explícitamente recordado en el relato.
   - "completed" si lo añades para completar visualmente el entorno con coherencia.
4. Usa ÚNICAMENTE valores de "kind" dentro de esta lista exacta:
   ${ALLOWED_OBJECT_KINDS.join(', ')}
5. Incluye entre 10 y 22 objetos bien distribuidos entre x: [-28, 28] y z: [-28, 18] sin encimarlos en las mismas coordenadas (deja al menos 3-5 metros entre estructuras grandes). Incluye arquitectura, habitaciones, terrenos, vegetación, objetos, personajes/animales si aparecen, fuentes de iluminación y al menos 1 portal si hay transición de escenario.
6. "biome" debe ser exactamente uno de: santuario_niebla, lago_esmeralda, ciudad_arcos.
7. "lightingPreset" debe ser exactamente uno de: medianoche_violeta, alba_esmeralda, eclipse_profundo, atardecer_ambar, niebla_lunar.
8. "weather" debe ser exactamente uno de: despejado, niebla_densa, lluvia, ceniza, tormenta.
9. "terrain.surfaceType" debe ser exactamente uno de: stone, grass, dirt, wood, water, metal.
10. Configura "physics" (reducedGravity, floating, scaleShifts, localizedFog, phasingObjects, flickeringLights, portalsEnabled, progressiveAtmosphere, visualDistortion) según los fenómenos descritos en el sueño.
11. Incluye 2 a 4 "pointsOfInterest" para encuadres cinematográficos.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneName: { type: Type.STRING },
              worldSummary: { type: Type.STRING },
              biome: { type: Type.STRING },
              lightingPreset: { type: Type.STRING },
              weather: { type: Type.STRING },
              fogDensity: { type: Type.NUMBER },
              sunElevation: { type: Type.NUMBER },
              ambientLightIntensity: { type: Type.NUMBER },
              terrain: {
                type: Type.OBJECT,
                properties: {
                  roughness: { type: Type.NUMBER },
                  hillScale: { type: Type.NUMBER },
                  waterLevel: { type: Type.NUMBER },
                  surfaceType: { type: Type.STRING },
                },
              },
              physics: {
                type: Type.OBJECT,
                properties: {
                  reducedGravity: { type: Type.BOOLEAN },
                  floating: { type: Type.BOOLEAN },
                  scaleShifts: { type: Type.BOOLEAN },
                  localizedFog: { type: Type.BOOLEAN },
                  phasingObjects: { type: Type.BOOLEAN },
                  flickeringLights: { type: Type.BOOLEAN },
                  portalsEnabled: { type: Type.BOOLEAN },
                  progressiveAtmosphere: { type: Type.BOOLEAN },
                  visualDistortion: { type: Type.BOOLEAN },
                },
              },
              objects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: { type: Type.STRING },
                    label: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    z: { type: Type.NUMBER },
                    rotationY: { type: Type.NUMBER },
                    scale: { type: Type.NUMBER },
                    materialPreset: { type: Type.STRING },
                    colorHex: { type: Type.STRING },
                    origin: { type: Type.STRING },
                    isOpen: { type: Type.BOOLEAN },
                    floating: { type: Type.BOOLEAN },
                    phasing: { type: Type.BOOLEAN },
                    flickering: { type: Type.BOOLEAN },
                    targetBiome: { type: Type.STRING },
                  },
                },
              },
              pointsOfInterest: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    z: { type: Type.NUMBER },
                    note: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const validation = validateAndSanitizeDreamWorld(parsed, {
        dreamId: typeof dream.id === 'string' ? dream.id : undefined,
        fallbackName: `Mundo 3D: ${dream.title || 'Sueño reconstruido'}`,
        provenance: 'ai_inference',
      });

      if (!validation.valid || !validation.scene) {
        return res.status(422).json({
          error:
            validation.error ||
            'Gemini devolvió una estructura 3D incompleta. Intenta reconstruir de nuevo.',
          code: 'INVALID_WORLD_JSON',
        });
      }

      res.json({
        provenance: 'ai_inference',
        scene: validation.scene,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 7. Dream to Experience (v0.4 Living Dreams): Dual validated JSON (`world` + chronological `events`)
  app.post('/api/ai/dream-to-experience', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor (GEMINI_API_KEY ausente).',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dream, memories = [] } = req.body ?? {};
    if (!dream || typeof dream.originalNarrative !== 'string' || !dream.originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere un sueño registrado para generar su experiencia viva.' });
    }

    try {
      const { ALLOWED_OBJECT_KINDS } = await import('./src/engine3d/dreamWorldValidator.ts');
      const {
        ALLOWED_ANIMAL_BEHAVIORS,
        ALLOWED_ANIMAL_SPECIES,
        ALLOWED_HUMAN_ANIMATIONS,
        ALLOWED_SPECIAL_PHENOMENA,
        validateAndSanitizeDreamExperience,
      } = await import('./src/engine3d/livingDreamEngine.ts');

      const memoryContext =
        Array.isArray(memories) && memories.length > 0
          ? memories
              .slice(0, 16)
              .map(
                (m: {
                  id?: string;
                  name: string;
                  category: string;
                  description?: string;
                  characterProfile?: unknown;
                  animalProfile?: unknown;
                }) =>
                  `- ${m.name} (${m.category}${m.id ? `, memoryId:${m.id}` : ''}): ${m.description || ''}`
              )
              .join('\n')
          : '(Sin fichas adicionales en biblioteca)';

      const prompt = `Analiza el siguiente sueño autorizado por el usuario y genera DOS estructuras JSON independientes y estrictamente validadas para ONIRIA v0.4 Living Dreams (FER STUDIOS):
1) "world": el escenario 3D (arquitectura, naturaleza, mobiliario, iluminación, clima, física y actores con IDs estables).
2) "events": una secuencia cronológica de eventos vivos (desplazamientos, animaciones, interacciones con sillas/puertas, diálogos con un solo hablante por evento, comportamientos animales, cambios de luz/clima y fenómenos oníricos).

Título del sueño: ${dream.title || 'Sin título'}
Clasificación: ${dream.classification || 'normal'}
Relato del sueño:
"""
${(dream.correctedNarrative || dream.originalNarrative).trim()}
"""

Recuerdos vinculados en Biblioteca:
${memoryContext}

REGLAS OBLIGATORIAS:
1. NO devuelvas código ejecutable. Solo JSON declarativo.
2. El jugador inicia en (x: 0, z: 12) mirando hacia -Z. Mantén (0, 12) despejado y ubica la acción principal entre x:[-14,14], z:[-14,8].
3. Usa únicamente valores de "kind" dentro de: ${ALLOWED_OBJECT_KINDS.join(', ')}.
4. Para cada objeto de "world.objects", asigna un "id" corto y estable (ej. "casa_1", "silla_1", "actor_elena", "animal_gato") y distingue "origin": "recalled" (recordado) o "completed" (detalle añadido).
5. Para "personaje", puedes incluir characterMeta.animation en: ${ALLOWED_HUMAN_ANIMATIONS.join(', ')}. Para "animal", puedes incluir characterMeta.animalProfile.species en: ${ALLOWED_ANIMAL_SPECIES.join(', ')} y characterMeta.animalBehavior en: ${ALLOWED_ANIMAL_BEHAVIORS.join(', ')}.
6. En "events", crea entre 4 y 8 eventos cronológicos (startTime, duration en segundos) que referencien ÚNICAMENTE los IDs de actores/objetos creados en "world.objects".
7. En cada evento, etiqueta "provenance" como "confirmed_memory" (si el relato lo menciona), "completed_detail" (si completa la puesta en escena) o "fictional".
8. Usa "specialEffect.type" únicamente dentro de: ${ALLOWED_SPECIAL_PHENOMENA.join(', ')}.
9. Si un evento incluye diálogo, define "dialogue": { speakerActorId, speakerName, text, emotion } con un solo hablante activo.
10. Incluye "cameraCue" cinematográfico por evento para permitir el modo cinematográfico automático.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              defaultExperienceMode: { type: Type.STRING },
              world: {
                type: Type.OBJECT,
                properties: {
                  sceneName: { type: Type.STRING },
                  worldSummary: { type: Type.STRING },
                  biome: { type: Type.STRING },
                  lightingPreset: { type: Type.STRING },
                  weather: { type: Type.STRING },
                  fogDensity: { type: Type.NUMBER },
                  sunElevation: { type: Type.NUMBER },
                  ambientLightIntensity: { type: Type.NUMBER },
                  terrain: {
                    type: Type.OBJECT,
                    properties: {
                      roughness: { type: Type.NUMBER },
                      hillScale: { type: Type.NUMBER },
                      waterLevel: { type: Type.NUMBER },
                      surfaceType: { type: Type.STRING },
                    },
                  },
                  physics: {
                    type: Type.OBJECT,
                    properties: {
                      reducedGravity: { type: Type.BOOLEAN },
                      floating: { type: Type.BOOLEAN },
                      scaleShifts: { type: Type.BOOLEAN },
                      localizedFog: { type: Type.BOOLEAN },
                      phasingObjects: { type: Type.BOOLEAN },
                      flickeringLights: { type: Type.BOOLEAN },
                      portalsEnabled: { type: Type.BOOLEAN },
                      progressiveAtmosphere: { type: Type.BOOLEAN },
                      visualDistortion: { type: Type.BOOLEAN },
                    },
                  },
                  objects: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        kind: { type: Type.STRING },
                        label: { type: Type.STRING },
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        z: { type: Type.NUMBER },
                        rotationY: { type: Type.NUMBER },
                        scale: { type: Type.NUMBER },
                        materialPreset: { type: Type.STRING },
                        colorHex: { type: Type.STRING },
                        origin: { type: Type.STRING },
                        isOpen: { type: Type.BOOLEAN },
                        floating: { type: Type.BOOLEAN },
                        phasing: { type: Type.BOOLEAN },
                        flickering: { type: Type.BOOLEAN },
                        targetBiome: { type: Type.STRING },
                      },
                    },
                  },
                  pointsOfInterest: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        z: { type: Type.NUMBER },
                        note: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
              events: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    sceneName: { type: Type.STRING },
                    title: { type: Type.STRING },
                    startTime: { type: Type.NUMBER },
                    duration: { type: Type.NUMBER },
                    actorIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                    seatObjectId: { type: Type.STRING },
                    lookAtActorId: { type: Type.STRING },
                    provenance: { type: Type.STRING },
                    dialogue: {
                      type: Type.OBJECT,
                      properties: {
                        speakerActorId: { type: Type.STRING },
                        speakerName: { type: Type.STRING },
                        text: { type: Type.STRING },
                        emotion: { type: Type.STRING },
                      },
                    },
                    ambientEffects: {
                      type: Type.OBJECT,
                      properties: {
                        lightingPreset: { type: Type.STRING },
                        weather: { type: Type.STRING },
                        fogDensity: { type: Type.NUMBER },
                        soundCue: { type: Type.STRING },
                        animalSoundSpecies: { type: Type.STRING },
                        ambientNote: { type: Type.STRING },
                      },
                    },
                    cameraCue: {
                      type: Type.OBJECT,
                      properties: {
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        z: { type: Type.NUMBER },
                        lookAtX: { type: Type.NUMBER },
                        lookAtY: { type: Type.NUMBER },
                        lookAtZ: { type: Type.NUMBER },
                        fov: { type: Type.NUMBER },
                        label: { type: Type.STRING },
                      },
                    },
                    specialEffect: {
                      type: Type.OBJECT,
                      properties: {
                        type: { type: Type.STRING },
                        targetActorIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                        intensity: { type: Type.NUMBER },
                        colorHex: { type: Type.STRING },
                        note: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const validation = validateAndSanitizeDreamExperience(parsed, {
        dreamId: typeof dream.id === 'string' ? dream.id : undefined,
        fallbackName: `Experiencia viva: ${dream.title || 'Sueño reconstruido'}`,
      });

      if (!validation.valid || !validation.scene) {
        return res.status(422).json({
          error:
            validation.error ||
            'Gemini devolvió una experiencia onírica incompleta. Intenta reconstruir nuevamente.',
          code: 'INVALID_EXPERIENCE_JSON',
        });
      }

      res.json({
        provenance: 'ai_inference',
        scene: validation.scene,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 8. Google Gemini 3.8 Neural Voice Engine (v0.5.2) + local Web Speech API fallback
  app.get('/api/voice/status', async (_req, res) => {
    const ttsClient = getTtsAiClient();
    const { GEMINI_NEURAL_VOICES } = await import('./src/utils/voiceCatalog.ts');
    const configured = Boolean(ttsClient);
    res.json({
      localWebSpeechSupported: true,
      externalConnectorConfigured: configured,
      neuralConfigured: configured,
      fastModel: TTS_FAST_MODEL,
      designModel: TTS_DESIGN_MODEL,
      supportsVoiceDesign: configured,
      supportsDualSpeaker: configured,
      voices: GEMINI_NEURAL_VOICES,
      provider: configured
        ? `Google Gemini Neural TTS (${TTS_FAST_MODEL} · ${TTS_DESIGN_MODEL})`
        : 'Síntesis local Web Speech API del navegador',
      disclosure:
        'Las voces generadas en ONIRIA (Gemini Neural TTS o voz local) son recreaciones vocales sintéticas. Nunca suplantan personas reales y requieren autorización explícita cuando evocan a alguien conocido.',
    });
  });

  app.post('/api/voice/synthesize', async (req, res) => {
    const ttsAi = getTtsAiClient();
    if (!ttsAi) {
      return res.status(503).json({
        error:
          'El motor de voz neuronal Gemini no está configurado en el servidor (GEMINI_API_KEY ausente). Puedes seguir usando la voz local del navegador.',
        code: 'NEURAL_VOICE_NOT_CONFIGURED',
      });
    }

    try {
      const { sanitizeTtsRequest } = await import('./src/utils/voiceCatalog.ts');
      const validation = sanitizeTtsRequest(req.body);
      if (!validation.valid || !validation.data) {
        return res.status(400).json({
          error: validation.error || 'Parámetros de síntesis vocal inválidos.',
          code: 'INVALID_TTS_REQUEST',
        });
      }

      const { text, voiceName, stylePrompt, mode, model, dualSpeaker } = validation.data;

      let response;
      if (dualSpeaker) {
        // Dual-speaker screenplay synthesis using gemini-3.8-flash-tts (strictly 2 speakers)
        const parts = dualSpeaker.lines.map((line) => ({
          text: `${line.speaker}: ${line.text}`,
          speechMetadata: {
            speaker: line.speaker,
            ...(line.style ? { style: line.style } : stylePrompt ? { style: stylePrompt } : {}),
          },
        }));

        response = await ttsAi.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: dualSpeaker.speakers.map((s) => ({
                  speaker: s.speaker,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: s.voiceName },
                  },
                })),
              },
            },
          },
        });
      } else {
        // Single-speaker neural TTS (fast lite or Voice Design flagship)
        response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text,
                  ...(stylePrompt ? { speechMetadata: { style: stylePrompt } } : {}),
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
      }

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const audioBase64 = inlineData?.data;
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(502).json({
          error: 'Gemini TTS no devolvió audio sintetizado. Intenta con un texto más breve o cambia el estilo.',
          code: 'EMPTY_TTS_AUDIO',
        });
      }

      // Gemini 3.8 unary TTS already returns a complete RIFF WAV file (24kHz mono 16-bit)
      return res.json({
        audioBase64,
        mimeType: inlineData?.mimeType || 'audio/wav',
        modelUsed: model,
        mode,
        voiceName,
        disclosure: `Voz neuronal generada con Gemini TTS (${model}) · recreación vocal sintética`,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 9. Dream to Cartoon (v0.5 Dream Cartoon): Gemini film director returning strictly validated 2D production JSON
  app.post('/api/ai/dream-to-cartoon', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor (GEMINI_API_KEY ausente).',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dream, characters = [], aspectRatio = '16:9' } = req.body ?? {};
    if (!dream || typeof dream.originalNarrative !== 'string' || !dream.originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere un sueño registrado para dirigirlo en 2D Cartoon.' });
    }

    try {
      const { validateAndSanitizeCartoonProduction } = await import('./src/engine2d/timelineEngine.ts');
      const { createSignatureCharacters } = await import('./src/engine2d/demoProduction.ts');

      const availableCharacters =
        Array.isArray(characters) && characters.length > 0
          ? characters
          : createSignatureCharacters();

      const castContext = availableCharacters
        .slice(0, 12)
        .map(
          (c: { id: string; name: string; role?: string; ageGroup?: string; hairStyle?: string }) =>
            `- id:"${c.id}" · ${c.name} (${c.role || c.ageGroup || 'personaje'}, cabello ${c.hairStyle || 'estándar'})`
        )
        .join('\n');

      const prompt = `Actúa como DIRECTOR DE CINE DE ANIMACIÓN 2D para ONIRIA v0.5.0 — Dream Cartoon (FER STUDIOS).
Transforma el siguiente sueño autorizado en un guion técnico declarativo en JSON para nuestro motor 2D.

Título del sueño: ${dream.title || 'Sin título'}
Relato:
"""
${(dream.correctedNarrative || dream.originalNarrative).trim()}
"""

Personajes disponibles en biblioteca 2D:
${castContext}

Escenarios 2D disponibles (usa EXACTAMENTE uno de estos IDs en sceneId):
restaurante, habitacion, sala, cocina, corredor, patio, calle, naturaleza

Iluminaciones disponibles (lightingMood):
calido_restaurante, noche_onirica, amanecer_suave, atardecer_dorado, luz_dia, penumbra_azul

Animaciones disponibles:
reposo, respiracion, parpadeo, caminar, girar, sentarse, levantarse, conversar, senalar, cruzar_brazos, sujetar_objeto, entregar_objeto

Expresiones faciales disponibles:
neutral, feliz, triste, enojado, asustado, sorprendido, confundido, preocupado, cansado, risa

Perspectivas disponibles:
frontal, tres_cuartos, lateral, trasera

Planos de cámara disponibles (shot):
plano_general, plano_medio, primer_plano, primerisimo_primer_plano

Props disponibles (kind):
plato_comida, plato_vacio, taza, libro, linterna, bolsa

REGLAS ESTRICTAS:
1. NO devuelvas código ejecutable. Solo JSON declarativo.
2. Usa únicamente IDs de personajes de la lista anterior en characterIds, initialActorStates y events.
3. Si el sueño menciona un personaje, escenario u objeto que NO existe en los catálogos anteriores, descríbelo en "missingAssets" (kind, name, reason, suggestedFallback) en vez de inventar IDs inválidos.
4. En cada evento con diálogo, asigna un ÚNICO speakerActorId.
5. Las coordenadas X del escenario están entre 180 y 1100. Si sceneId es "restaurante", los bancos disponibles en seatIds son "banco_1" (x:375), "banco_2" (x:525) y "banco_3" (x:675).
6. Crea entre 4 y 7 eventos secuenciales con duración total entre 10 y 22 segundos y 3 a 6 planos de cámara variados en cameraTrack.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              sceneId: { type: Type.STRING },
              lightingMood: { type: Type.STRING },
              duration: { type: Type.NUMBER },
              characterIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              props: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    kind: { type: Type.STRING },
                    label: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    visible: { type: Type.BOOLEAN },
                    carrierActorId: { type: Type.STRING },
                  },
                },
              },
              events: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    startTime: { type: Type.NUMBER },
                    duration: { type: Type.NUMBER },
                    provenance: { type: Type.STRING },
                    dialogue: {
                      type: Type.OBJECT,
                      properties: {
                        speakerActorId: { type: Type.STRING },
                        speakerName: { type: Type.STRING },
                        text: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
              cameraTrack: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    startTime: { type: Type.NUMBER },
                    duration: { type: Type.NUMBER },
                    shot: { type: Type.STRING },
                    focusX: { type: Type.NUMBER },
                    focusY: { type: Type.NUMBER },
                    endFocusX: { type: Type.NUMBER },
                    endFocusY: { type: Type.NUMBER },
                    zoom: { type: Type.NUMBER },
                    endZoom: { type: Type.NUMBER },
                    followActorId: { type: Type.STRING },
                    label: { type: Type.STRING },
                  },
                },
              },
              missingAssets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: { type: Type.STRING },
                    name: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    suggestedFallback: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const production = validateAndSanitizeCartoonProduction(parsed, {
        dreamId: typeof dream.id === 'string' ? dream.id : undefined,
        fallbackTitle: `Caricatura 2D: ${dream.title || 'Sueño dirigido'}`,
        availableCharacters,
        defaultAspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
      });

      res.json({
        provenance: 'ai_inference',
        production,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 10. Dream Intelligence — Complete multimodal dream processing under permanent protocol v0.5.1
  app.post('/api/ai/process-dream', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor (GEMINI_API_KEY ausente).',
        code: 'NOT_CONFIGURED',
      });
    }

    const {
      originalNarrative,
      explicitEntryLevel,
      date,
      existingMemories = [],
      priorDreams = [],
      referenceImages = [],
      customCategories = [],
      includeOptionalInterpretation = true,
    } = req.body ?? {};

    if (typeof originalNarrative !== 'string' || !originalNarrative.trim()) {
      return res.status(400).json({ error: 'Se requiere el relato original del sueño para procesarlo.' });
    }

    try {
      const { sanitizeDreamIntelligenceResult } = await import('./src/utils/dreamIntelligence.ts');
      const protocol = loadPermanentProtocol();
      const systemInstruction = protocol.loaded
        ? `${ETHICS_SYSTEM_RULES}\n\n--- PROTOCOLO PERMANENTE DE ONIRIA ---\n${protocol.text}`
        : ETHICS_SYSTEM_RULES;

      const memSummary =
        Array.isArray(existingMemories) && existingMemories.length > 0
          ? existingMemories
              .slice(0, 30)
              .map(
                (m: { name: string; category: string; description?: string; nicknames?: string[] }) =>
                  `- ${m.name} (${m.category}${m.nicknames?.length ? `, apodos: ${m.nicknames.join('/')}` : ''}): ${(m.description || '').slice(0, 120)}`
              )
              .join('\n')
          : '(Biblioteca personal aún vacía)';

      const priorSummary =
        Array.isArray(priorDreams) && priorDreams.length > 0
          ? priorDreams
              .slice(0, 12)
              .map(
                (d: { title?: string; date?: string; excerpt?: string }, idx: number) =>
                  `${idx + 1}. «${d.title || 'Sin título'}» (${d.date || 'sin fecha'}): ${(d.excerpt || '').slice(0, 180)}`
              )
              .join('\n')
          : '(Sin sueños previos registrados)';

      const promptText = `Procesa íntegramente el siguiente sueño personal siguiendo el Protocolo Permanente ONIRIA v0.5.1.

Fecha histórica indicada: ${typeof date === 'string' && date ? date : '(no especificada — NO inventar)'}
Nivel sugerido por usuario: ${explicitEntryLevel || '(detectar automáticamente entre fragmento_pequeno, fragmento, sueno_completo, sin_recuerdo)'}
Categorías personalizadas disponibles: ${Array.isArray(customCategories) && customCategories.length > 0 ? customCategories.join(', ') : '(ninguna)'}

RELATO ORIGINAL DEL USUARIO (NO alterar hechos, preservar español mexicano, modismos e incertidumbre):
"""
${originalNarrative.trim()}
"""

BIBLIOTECA DE RECUERDOS EXISTENTE:
${memSummary}

SUEÑOS ANTERIORES DEL ARCHIVO:
${priorSummary}

INSTRUCCIONES DE SALIDA JSON:
- Devuelve SOLO JSON declarativo válido.
- entryLevel: exactamente uno de fragmento_pequeno, fragmento, sueno_completo, sin_recuerdo.
- suggestedTitle (sobrio, fiel, máx. 8 palabras) y alternativeTitles (2 a 3 opciones).
- primaryCategory y secondaryCategories usando las categorías base del protocolo. Recuerda: "pesadilla" SOLO si hubo miedo/amenaza/angustia real; "lucido" SOLO si fue consciente de estar soñando.
- correctedNarrative: ortografía, puntuación, párrafos y rayas de diálogo conservando estrictamente la voz mexicana y expresiones de duda ("creo que", "parecía").
- organizedFragments: resumen cronológico limpio.
- narrativeAdaptation: versión literaria respetuosa (procedencia: inferencia).
- screenplayDraft: breve guion cinematográfico por escenas.
- events, explicitEmotions (mencionadas por el usuario), suggestedEmotions (inferidas del contexto, SIN porcentajes).
- extractedEntities: [{ name, category, description, entityOrigin ("real"|"desconocido"|"ficticio"|"ambiguo"), requiresConfirmation (boolean), variationNote (si un lugar/persona varió respecto a la vida real) }].
- recurringMatches: nombres exactos de fichas existentes que reaparecen.
- priorDreamConnections: [{ dreamTitle, status ("confirmed"|"suggested"), connectionNote }].
- decomposition: { scenes, locations, characters, animals, keyObjects, dialogues: [{ speaker, text, tone }], phenomena, perspective ("primera_persona"|"tercera_persona"|"mixta"|"no_especificada"), perspectiveShifts, sceneJumps, falseAwakening, preAwakeningMoment, lucidityConfirmed, nightmareConfirmed }.
- cinematicProposal: { logline, visualAtmosphere, cameraApproach, soundDirection }.
- followUpQuestions: 3 a 4 preguntas breves, respetuosas y NO sugestivas.
- optionalInterpretation: ${includeOptionalInterpretation ? 'breve hipótesis reflexiva opcional claramente tentativa (sin diagnósticos ni predicciones)' : 'cadena vacía ""'}.
- fearLevelSuggested (1-10), emotionalIntensitySuggested (1-10), clarityLevelSuggested (1-10).`;

      const contentParts: Array<Record<string, unknown>> = [{ text: promptText }];
      if (Array.isArray(referenceImages)) {
        for (const img of referenceImages.slice(0, 3)) {
          if (img && typeof img.dataUrl === 'string') {
            const match = img.dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
            if (match && match[2].length < 4_500_000) {
              contentParts.push({
                inlineData: {
                  mimeType: match[1],
                  data: match[2],
                },
              });
            }
          }
        }
      }

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [{ role: 'user', parts: contentParts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              entryLevel: { type: Type.STRING },
              suggestedTitle: { type: Type.STRING },
              alternativeTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
              primaryCategory: { type: Type.STRING },
              secondaryCategories: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctedNarrative: { type: Type.STRING },
              organizedFragments: { type: Type.STRING },
              narrativeAdaptation: { type: Type.STRING },
              screenplayDraft: { type: Type.STRING },
              events: { type: Type.ARRAY, items: { type: Type.STRING } },
              explicitEmotions: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedEmotions: { type: Type.ARRAY, items: { type: Type.STRING } },
              extractedEntities: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    description: { type: Type.STRING },
                    entityOrigin: { type: Type.STRING },
                    requiresConfirmation: { type: Type.BOOLEAN },
                    variationNote: { type: Type.STRING },
                  },
                },
              },
              recurringMatches: { type: Type.ARRAY, items: { type: Type.STRING } },
              priorDreamConnections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dreamTitle: { type: Type.STRING },
                    status: { type: Type.STRING },
                    connectionNote: { type: Type.STRING },
                  },
                },
              },
              decomposition: {
                type: Type.OBJECT,
                properties: {
                  scenes: { type: Type.ARRAY, items: { type: Type.STRING } },
                  locations: { type: Type.ARRAY, items: { type: Type.STRING } },
                  characters: { type: Type.ARRAY, items: { type: Type.STRING } },
                  animals: { type: Type.ARRAY, items: { type: Type.STRING } },
                  keyObjects: { type: Type.ARRAY, items: { type: Type.STRING } },
                  dialogues: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        speaker: { type: Type.STRING },
                        text: { type: Type.STRING },
                        tone: { type: Type.STRING },
                      },
                    },
                  },
                  phenomena: { type: Type.ARRAY, items: { type: Type.STRING } },
                  perspective: { type: Type.STRING },
                  perspectiveShifts: { type: Type.ARRAY, items: { type: Type.STRING } },
                  sceneJumps: { type: Type.ARRAY, items: { type: Type.STRING } },
                  falseAwakening: { type: Type.BOOLEAN },
                  preAwakeningMoment: { type: Type.STRING },
                  lucidityConfirmed: { type: Type.BOOLEAN },
                  nightmareConfirmed: { type: Type.BOOLEAN },
                },
              },
              cinematicProposal: {
                type: Type.OBJECT,
                properties: {
                  logline: { type: Type.STRING },
                  visualAtmosphere: { type: Type.STRING },
                  cameraApproach: { type: Type.STRING },
                  soundDirection: { type: Type.STRING },
                },
              },
              followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              optionalInterpretation: { type: Type.STRING },
              fearLevelSuggested: { type: Type.INTEGER },
              emotionalIntensitySuggested: { type: Type.INTEGER },
              clarityLevelSuggested: { type: Type.INTEGER },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const sanitized = sanitizeDreamIntelligenceResult(parsed, {
        originalNarrative,
        explicitEntryLevel,
        existingMemories: Array.isArray(existingMemories) ? existingMemories : [],
        customCategories: Array.isArray(customCategories) ? customCategories : [],
      });

      res.json({
        provenance: 'ai_inference',
        protocolVersion: protocol.version,
        result: sanitized,
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 11. Audio Transcription via gemini-3.5-transcribe
  app.post('/api/ai/transcribe-audio', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { audioDataUrl, mimeType } = req.body ?? {};
    if (typeof audioDataUrl !== 'string' || !audioDataUrl.includes(',')) {
      return res.status(400).json({ error: 'Se requiere un archivo de audio válido en base64.' });
    }

    const match = audioDataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Formato de audio no válido.' });
    }
    const resolvedMime = typeof mimeType === 'string' && mimeType.startsWith('audio/') ? mimeType : match[1];
    const base64Data = match[2];
    if (base64Data.length > 9_000_000) {
      return res.status(413).json({ error: 'El audio excede el límite permitido (máximo ~6 MB).' });
    }

    try {
      const response = await ai.models.generateContent({
        model: TRANSCRIBE_MODEL_NAME,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Transcribe fielmente en español este audio de un relato onírico personal. Conserva exactamente la voz, modismos mexicanos, dudas y pausas del hablante sin inventar detalles ni censurar palabras.',
              },
              {
                inlineData: {
                  mimeType: resolvedMime,
                  data: base64Data,
                },
              },
            ],
          },
        ],
      });

      res.json({
        provenance: 'original_memory',
        model: TRANSCRIBE_MODEL_NAME,
        transcript: (response.text ?? '').trim(),
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 12. Semantic Search across authorized personal dream summaries
  app.post('/api/ai/semantic-search', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { query, dreams = [] } = req.body ?? {};
    if (typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ error: 'Escribe una consulta para buscar en tu archivo.' });
    }
    if (!Array.isArray(dreams) || dreams.length === 0) {
      return res.json({ matches: [] });
    }

    try {
      const catalog = dreams
        .slice(0, 60)
        .map(
          (d: { id: string; title: string; date: string; excerpt: string; categories?: string[] }) =>
            `[id:${d.id}] (${d.date}) «${d.title}» [${(d.categories ?? []).join(', ')}]: ${d.excerpt}`
        )
        .join('\n');

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Busca en este catálogo de sueños personales los registros más relevantes para la consulta semántica del usuario: "${query.trim()}".
Devuelve ÚNICAMENTE los IDs existentes que realmente coincidan por significado, tema, atmósfera, lugar o personaje, con una razón breve y honesta.

CATÁLOGO:
${catalog}`,
        config: {
          systemInstruction: ETHICS_SYSTEM_RULES,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dreamId: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const validIds = new Set(dreams.map((d: { id: string }) => d.id));
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const matches = Array.isArray(parsed.matches)
        ? parsed.matches
            .filter(
              (m: { dreamId?: string; reason?: string }) =>
                typeof m?.dreamId === 'string' && validIds.has(m.dreamId)
            )
            .slice(0, 15)
            .map((m: { dreamId: string; reason?: string }) => ({
              dreamId: m.dreamId,
              reason: typeof m.reason === 'string' ? m.reason.slice(0, 220) : 'Coincidencia semántica',
            }))
        : [];

      res.json({ provenance: 'ai_inference', matches });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // 13. Dream Fusion — Combine fragments of 2+ dreams into a clearly fictional creative project
  app.post('/api/ai/dream-fusion', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'El servicio de Gemini API no está configurado en el servidor.',
        code: 'NOT_CONFIGURED',
      });
    }

    const { dreams = [], format = 'historia', creativeDirection = '' } = req.body ?? {};
    if (!Array.isArray(dreams) || dreams.length < 2) {
      return res.status(400).json({ error: 'Selecciona al menos dos sueños para crear una Dream Fusion.' });
    }

    try {
      const protocol = loadPermanentProtocol();
      const systemInstruction = protocol.loaded
        ? `${ETHICS_SYSTEM_RULES}\n\n--- PROTOCOLO PERMANENTE DE ONIRIA ---\n${protocol.text}`
        : ETHICS_SYSTEM_RULES;

      const sourceList = dreams
        .slice(0, 6)
        .map(
          (d: { title: string; date: string; narrative: string }, idx: number) =>
            `ORIGEN ${idx + 1} — «${d.title}» (${d.date}):\n${d.narrative}`
        )
        .join('\n\n---\n\n');

      const formatLabel =
        format === 'guion'
          ? 'guion cinematográfico estructurado por escenas'
          : format === 'base_2d'
            ? 'sinopsis y escaleta lista para dirigir en el motor Dream Cartoon 2D'
            : 'historia narrativa completa y cohesionada';

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Crea una obra CREATIVA Y FICTICIA llamada DREAM FUSION combinando elementos y fragmentos de estos sueños sin afirmar que hayan ocurrido así en la realidad.

Formato solicitado: ${formatLabel}
Dirección creativa del usuario: ${creativeDirection || 'Mantener una atmósfera cinematográfica coherente y respetuosa con las imágenes de cada sueño.'}

SUEÑOS ORIGEN:
${sourceList}

Devuelve JSON con: title, combinedNarrative y creativeNotes (indicando qué elementos provienen de cada sueño origen).`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              combinedNarrative: { type: Type.STRING },
              creativeNotes: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        provenance: 'fictional',
        result: {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Fusión de sueños',
          combinedNarrative: typeof parsed.combinedNarrative === 'string' ? parsed.combinedNarrative.trim() : '',
          creativeNotes:
            typeof parsed.creativeNotes === 'string'
              ? parsed.creativeNotes.trim()
              : 'Obra creativa ficticia generada a partir de múltiples sueños del archivo.',
        },
      });
    } catch (err) {
      return handleAiError(res, err);
    }
  });

  // Vite middleware for development; static dist serving for production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ONIRIA v0.5.1 Dream Intelligence server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ONIRIA server:', err);
  process.exit(1);
});
