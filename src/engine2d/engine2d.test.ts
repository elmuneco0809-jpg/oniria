import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeAnatomicalMetrics,
  solveCartoonPose,
  solveTwoBoneIK2D,
} from './skeleton';
import {
  createArtisticDemoProduction,
  createDefaultCartoonCharacter,
  createSignatureCharacters,
} from './demoProduction';
import {
  evaluateCartoonAtTime,
  validateAndSanitizeCartoonProduction,
} from './timelineEngine';
import { buildVisemeTrackFromText, resolveActorViseme } from './voiceAdapter';
import { buildBackupPayload, validateBackupPayload } from '../utils/dreamLogic';
import { DEFAULT_SETTINGS } from '../storage/db';

describe('ONIRIA v0.5.0 — 2D Skeleton, Proportions & IK', () => {
  it('computes genuinely age-differentiated anatomical proportions rather than uniform scaling', () => {
    const child = { ...createDefaultCartoonCharacter('Niño'), ageGroup: 'nino' as const };
    const adult = { ...createDefaultCartoonCharacter('Adulto'), ageGroup: 'adulto' as const };

    const childM = computeAnatomicalMetrics(child);
    const adultM = computeAnatomicalMetrics(adult);

    assert.ok(childM.totalHeight < adultM.totalHeight, 'Child must be shorter than adult');
    assert.ok(
      childM.headHeight / childM.totalHeight > adultM.headHeight / adultM.totalHeight + 0.04,
      'Child head-to-height ratio must be noticeably larger than adult ratio'
    );
    assert.ok(childM.eyeScale > adultM.eyeScale, 'Child eyes must be proportionally larger');
  });

  it('solves 2-bone IK continuously with exact bone lengths and forward knee bend', () => {
    const root = { x: 0, y: -120 };
    const target = { x: 24, y: -6 };
    const len1 = 62;
    const len2 = 60;
    const solved = solveTwoBoneIK2D(root, target, len1, len2, -1);

    const d1 = Math.hypot(solved.mid.x - root.x, solved.mid.y - root.y);
    const d2 = Math.hypot(solved.end.x - solved.mid.x, solved.end.y - solved.mid.y);

    assert.ok(Math.abs(d1 - len1) < 0.01, `Upper bone length drifted: ${d1}`);
    assert.ok(Math.abs(d2 - len2) < 0.01, `Lower bone length drifted: ${d2}`);
    assert.ok(solved.mid.x > root.x, 'Knee must bend forward (+X)');
  });

  it('plants feet on ground plane y=0 when standing/sitting and drives 3-node hair physics', () => {
    const [tomas] = createSignatureCharacters();
    const walkPose = solveCartoonPose({
      profile: tomas,
      time: 1.2,
      animation: 'caminar',
      animationProgress: 0.4,
      perspective: 'lateral',
      facing: 1,
      velocityX: 110,
      distanceWalked: 165,
      windStrength: 0.5,
    });

    assert.equal(walkPose.hairChain.length, 3);
    assert.ok(
      walkPose.nearLeg.tip.y === 0 || walkPose.farLeg.tip.y === 0,
      'At least one foot must remain planted on y = 0 during stance phase'
    );
    assert.ok(walkPose.hairChain[2].x < walkPose.headCenter.x, 'Long curly hair trails behind walk velocity');
  });
});

describe('ONIRIA v0.5.0 — Deterministic Timeline, Artistic Demo & Single-Speaker Visemes', () => {
  it('evaluates the 3-character Artistic Demo deterministically across forward & backward scrubbing', () => {
    const demo = createArtisticDemoProduction();
    assert.equal(demo.isDemo, true);
    assert.equal(demo.characters.length, 3);
    assert.ok(demo.duration >= 10 && demo.duration <= 15);

    const fLate1 = evaluateCartoonAtTime(demo, 11.4);
    const fEarly = evaluateCartoonAtTime(demo, 3.6);
    const fLate2 = evaluateCartoonAtTime(demo, 11.4);

    assert.deepEqual(fLate1.camera, fLate2.camera);
    assert.deepEqual(
      fLate1.actors.map((a) => ({ x: a.x, expr: a.expression, seat: a.seatId })),
      fLate2.actors.map((a) => ({ x: a.x, expr: a.expression, seat: a.seatId }))
    );

    // Beat 2 (t=3.6s): Haneul speaks and hands off the dish
    assert.equal(fEarly.activeDialogue?.speakerActorId, 'demo_personaje_c');
    const haneulEarly = fEarly.actors.find((a) => a.id === 'demo_personaje_c');
    assert.equal(haneulEarly?.animation, 'entregar_objeto');

    // Beat 3 (t=6.0s): Tomás reacts with surprise in primer plano
    const fSurprise = evaluateCartoonAtTime(demo, 6.0);
    const tomasSurprise = fSurprise.actors.find((a) => a.id === 'demo_personaje_a');
    assert.equal(tomasSurprise?.expression, 'sorprendido');
    assert.equal(fSurprise.camera.shot, 'primer_plano');

    // Beat 6 (t=11.4s): Valeria sits on banco_1 next to Tomás on banco_2 and speaks while Tomás stays silent
    const valeriaLate = fLate1.actors.find((a) => a.id === 'demo_personaje_b');
    const tomasLate = fLate1.actors.find((a) => a.id === 'demo_personaje_a');
    assert.equal(valeriaLate?.seatId, 'banco_1');
    assert.equal(tomasLate?.seatId, 'banco_2');
    assert.equal(valeriaLate?.isSpeaking, true);
    assert.equal(tomasLate?.isSpeaking, false);
    assert.equal(tomasLate?.viseme, 'rest', 'Non-speaking character must never move mouth');
  });

  it('enforces strict single-speaker viseme sync for voice adapter tracks', () => {
    const cue = {
      speakerActorId: 'demo_personaje_a',
      speakerName: 'Tomás',
      text: 'Hola mundo onírico',
    };
    const track = buildVisemeTrackFromText(cue.text, 2.2);
    assert.ok(track.length > 4, 'Must produce Spanish phoneme viseme sequence');

    const nonSpeakerViseme = resolveActorViseme('demo_personaje_b', cue, 0.3, 2.2);
    assert.equal(nonSpeakerViseme, 'rest');

    const speakerViseme = resolveActorViseme('demo_personaje_a', cue, 0.3, 2.2);
    assert.notEqual(speakerViseme, 'rest');
  });
});

describe('ONIRIA v0.5.0 — Dream to Cartoon Sanitizer & v0.5 Backup Compatibility', () => {
  it('sanitizes untrusted director output (imported JSON) via strict allowlists and flags missing assets', () => {
    const cast = createSignatureCharacters();
    const sanitized = validateAndSanitizeCartoonProduction(
      {
        title: 'Estación espacial inexistente',
        sceneId: 'nave_espacial_no_existe',
        lightingMood: 'neon_invalido',
        characterIds: ['demo_personaje_a', 'malicious_script_id'],
        events: [
          {
            title: 'Evento de prueba',
            startTime: 0,
            duration: 3,
            animations: { demo_personaje_a: 'volar_invalido' },
            expressions: { demo_personaje_a: 'sorprendido' },
          },
        ],
        missingAssets: [
          {
            kind: 'prop',
            name: 'Telescopio antiguo',
            reason: 'No existe en catálogo base.',
            suggestedFallback: 'linterna',
          },
        ],
      },
      {
        fallbackTitle: 'Fallback',
        availableCharacters: cast,
      }
    );

    assert.equal(sanitized.sceneId, 'restaurante', 'Invalid scene must safely fall back to allowlist');
    assert.equal(sanitized.characters.length, 1);
    assert.equal(sanitized.characters[0].id, 'demo_personaje_a');
    assert.ok((sanitized.missingAssets?.length ?? 0) >= 2, 'Must record both unknown scene and missing prop');
  });

  it('builds schemaVersion 0.5 backups and keeps full compatibility with v0.4 backups', () => {
    const cast = createSignatureCharacters();
    const demo = createArtisticDemoProduction();
    const backup = buildBackupPayload({
      dreams: [],
      memories: [],
      productions: [],
      narrations: [],
      reconstructions: [],
      scenes3d: [],
      cartoonCharacters: cast,
      cartoonProductions: [demo],
      settings: DEFAULT_SETTINGS,
    });

    assert.equal(backup.schemaVersion, '0.5.1');
    const validated = validateBackupPayload(backup);
    assert.equal(validated.valid, true);
    assert.equal(validated.payload?.cartoonCharacters?.length, 3);
    assert.equal(validated.payload?.cartoonProductions?.length, 1);

    // Legacy v0.4 backup without cartoon arrays still validates cleanly
    const legacyCheck = validateBackupPayload({
      schemaVersion: '0.4',
      app: 'ONIRIA',
      exportedAt: '2026-01-01T00:00:00.000Z',
      dreams: [],
      memories: [],
      settings: DEFAULT_SETTINGS,
    });
    assert.equal(legacyCheck.valid, true);
    assert.deepEqual(legacyCheck.payload?.cartoonCharacters, []);
  });
});
