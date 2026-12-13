import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_NEURAL_VOICES,
  TTS_DESIGN_MODEL,
  TTS_FAST_MODEL,
  buildNeuralStylePrompt,
  isValidGeminiVoiceName,
  pickDefaultGeminiVoice,
  sanitizeTtsRequest,
} from './voiceCatalog.ts';

describe('Gemini 3.8 Neural Voice Catalog & Sanitizer', () => {
  it('exposes the 5 supported Gemini prebuilt voices', () => {
    assert.equal(GEMINI_NEURAL_VOICES.length, 5);
    assert.equal(isValidGeminiVoiceName('Kore'), true);
    assert.equal(isValidGeminiVoiceName('Zephyr'), true);
    assert.equal(isValidGeminiVoiceName('Puck'), true);
    assert.equal(isValidGeminiVoiceName('Charon'), true);
    assert.equal(isValidGeminiVoiceName('Fenrir'), true);
    assert.equal(isValidGeminiVoiceName('UnknownVoice'), false);
  });

  it('assigns coherent default voices based on character name & age', () => {
    assert.equal(pickDefaultGeminiVoice('Mi hermana'), 'Kore');
    assert.equal(pickDefaultGeminiVoice('Abuela'), 'Zephyr');
    assert.equal(pickDefaultGeminiVoice('Hombre coreano'), 'Charon');
    assert.equal(pickDefaultGeminiVoice('Narrador nocturno'), 'Charon');
  });

  it('builds rich Spanish style prompt from voice profile and custom Voice Design', () => {
    const prompt = buildNeuralStylePrompt({
      profile: {
        language: 'es-MX',
        emotion: 'nostalgico',
        rate: 0.8,
        pitch: 0.82,
        voiceDesignStyle: 'con pausas cinematográficas suaves',
      },
    });
    assert.match(prompt, /español de México/i);
    assert.match(prompt, /nostálgico/i);
    assert.match(prompt, /lento y pausado/i);
    assert.match(prompt, /pausas cinematográficas suaves/i);
  });

  it('routes fast TTS to gemini-3.8-flash-lite-tts and custom Voice Design to gemini-3.8-flash-tts', () => {
    const fast = sanitizeTtsRequest({
      text: 'Hola, ¿qué va a llevar?',
      voiceName: 'Charon',
      language: 'es-MX',
      emotion: 'neutral',
    });
    assert.equal(fast.valid, true);
    assert.equal(fast.data?.model, TTS_FAST_MODEL);
    assert.equal(fast.data?.voiceName, 'Charon');

    const design = sanitizeTtsRequest({
      text: '¿Qué es esta madre? ¡Tráigamela cocida!',
      voiceName: 'Puck',
      stylePrompt: 'Voz mexicana sorprendida y bromista',
    });
    assert.equal(design.valid, true);
    assert.equal(design.data?.model, TTS_DESIGN_MODEL);
    assert.equal(design.data?.mode, 'design');
  });

  it('sanitizes invalid voice names back to Kore and rejects empty text', () => {
    const empty = sanitizeTtsRequest({ text: '   ' });
    assert.equal(empty.valid, false);

    const fallback = sanitizeTtsRequest({
      text: 'Prueba de voz segura',
      voiceName: 'InjectedVoice<script>',
    });
    assert.equal(fallback.valid, true);
    assert.equal(fallback.data?.voiceName, 'Kore');
  });

  it('enforces exactly 2 distinct speakers for dual-speaker screenplay synthesis', () => {
    const invalidCount = sanitizeTtsRequest({
      dualSpeaker: {
        speakers: [{ speaker: 'Yo', voiceName: 'Puck' }],
        lines: [{ speaker: 'Yo', text: 'Hola' }],
      },
    });
    assert.equal(invalidCount.valid, false);

    const validDual = sanitizeTtsRequest({
      dualSpeaker: {
        speakers: [
          { speaker: 'Yo', voiceName: 'Puck' },
          { speaker: 'Hermana', voiceName: 'Kore' },
        ],
        lines: [
          { speaker: 'Yo', text: '¿Qué es esta madre?' },
          { speaker: 'Hermana', text: 'Si no lo quieres, dámelo a mí.' },
        ],
      },
    });
    assert.equal(validDual.valid, true);
    assert.equal(validDual.data?.model, TTS_DESIGN_MODEL);
    assert.equal(validDual.data?.dualSpeaker?.speakers.length, 2);
    assert.equal(validDual.data?.dualSpeaker?.lines.length, 2);
  });
});
