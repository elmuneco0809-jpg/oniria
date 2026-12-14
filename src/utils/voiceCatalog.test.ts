import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VOICE_IDENTITY,
  EMOTION_TO_STYLE,
  LEGACY_GEMINI_TO_FER,
  NARRATOR_VOICE_STYLES,
  emotionFromHint,
  languageToDialect,
  normalizeVoiceProfile,
  pickDefaultFerIdentity,
  pitchToSemitones,
  profileToSynthesisParams,
  resolveProfileIdentityId,
  synthesizableIdentities,
} from './voiceCatalog.ts';
import { FER_VOICE_IDENTITIES } from '../engineVoice/voices/identityCatalog.ts';

describe('FER voice catalog (v0.5.3, no external providers)', () => {
  it('defaults to the on-device FER neural engine', () => {
    assert.equal(DEFAULT_VOICE_IDENTITY.engine, 'fer_neural');
    assert.ok(!/gemini/i.test(DEFAULT_VOICE_IDENTITY.disclosureLabel ?? ''));
  });

  it('migrates v0.5.2 Gemini profiles on read without inventing identities', () => {
    const migrated = normalizeVoiceProfile({ engine: 'gemini_neural', geminiVoiceName: 'Charon', disclosureLabel: 'Voz Gemini' });
    assert.equal(migrated.engine, 'fer_neural');
    assert.equal(migrated.ferVoiceId, 'mateo');
    assert.ok(!/gemini/i.test(migrated.disclosureLabel ?? ''));
    assert.equal(resolveProfileIdentityId({ geminiVoiceName: 'Kore' }), 'elena');
    for (const id of Object.values(LEGACY_GEMINI_TO_FER)) {
      const identity = FER_VOICE_IDENTITIES.find((v) => v.id === id);
      assert.ok(identity?.basePackId, `${id} must have a real model`);
    }
  });

  it('keeps an explicit system-voice choice as system voice', () => {
    assert.equal(normalizeVoiceProfile({ engine: 'local_browser' }).engine, 'local_browser');
  });

  it('only offers identities that have a neural model', () => {
    const ids = synthesizableIdentities().map((v) => v.id);
    assert.deepEqual(ids.sort(), ['elena', 'mateo', 'valentina']);
    assert.equal(pickDefaultFerIdentity('Mi hermana'), 'elena');
    assert.equal(pickDefaultFerIdentity('Hombre coreano'), 'mateo');
    assert.ok(['mateo', 'elena'].includes(pickDefaultFerIdentity('Xq')));
    for (const preset of NARRATOR_VOICE_STYLES) {
      assert.ok(ids.includes(preset.identityId), `${preset.id} uses a real identity`);
    }
  });

  it('maps every profile emotion to a real performance style', () => {
    assert.equal(Object.keys(EMOTION_TO_STYLE).length, 10);
    assert.equal(emotionFromHint('miedo'), 'tenso');
    assert.equal(emotionFromHint('desconocido'), undefined);
  });

  it('resolves dialects, pitch and speed', () => {
    assert.equal(languageToDialect('es-MX', 'Michoacán'), 'es_MX_michoacan');
    assert.equal(languageToDialect('es-AR'), 'es_AR');
    assert.equal(languageToDialect('es-CO'), 'es_CO');
    assert.equal(languageToDialect('es-ES'), 'es_419');
    assert.equal(pitchToSemitones(1), 0);
    assert.equal(pitchToSemitones(2), 6);
    const p = profileToSynthesisParams({ profile: { ferVoiceId: 'elena', rate: 0.9, emotion: 'susurro' } });
    assert.equal(p.identityId, 'elena');
    assert.equal(p.style, 'susurro');
    assert.equal(p.speed, 0.9);
    const over = profileToSynthesisParams({ profile: { ferVoiceId: 'mateo', emotion: 'sereno' }, emotionOverride: 'enojo' });
    assert.equal(over.style, 'enojo');
  });
});
