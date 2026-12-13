import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLivingDreamTestScenario,
  evaluateLivingDreamAtTime,
  validateAndSanitizeDreamExperience,
} from './livingDreamEngine';
import { hydrateSceneState } from './dreamWorldValidator';
import {
  SUSHI_DREAM_ID,
  SUSHI_DREAM_ORIGINAL_NARRATIVE,
  SUSHI_SCENE_ID,
  createSushiDreamMemories,
  createSushiDreamRecord,
  createSushiRestaurantScene,
} from './sushiRestaurantDream';
import { buildHumanCharacterRig, updateHumanCharacterRig } from './humanCharacterEngine';

test('Living Dreams Test Scenario is isolated and never linked to a personal dream', () => {
  const scenario = createLivingDreamTestScenario();
  assert.equal(scenario.isTestScenario, true);
  assert.equal(scenario.dreamId, undefined);
  assert.ok(scenario.objects.some((o) => o.kind === 'casa_rural'));
  assert.ok(scenario.objects.some((o) => o.kind === 'corredor'));
  assert.ok(scenario.objects.some((o) => o.kind === 'patio'));
  assert.ok(scenario.objects.some((o) => o.kind === 'silla'));
  assert.ok(scenario.objects.some((o) => o.kind === 'mesa'));
  assert.ok(scenario.objects.some((o) => o.kind === 'puerta'));
  assert.ok(scenario.objects.some((o) => o.id === 'actor_elena' && o.kind === 'personaje'));
  assert.ok(scenario.objects.some((o) => o.id === 'actor_mateo' && o.kind === 'personaje'));
  assert.ok(scenario.objects.some((o) => o.id === 'actor_nube' && o.kind === 'animal'));
  assert.ok((scenario.events?.length ?? 0) >= 6);
});

test('evaluateLivingDreamAtTime progresses smoothly across walking, sitting, single-speaker dialogue, cat reaction, and float', () => {
  const scenario = createLivingDreamTestScenario();

  // t = 3.0s: Elena walking through corridor, nobody speaking
  const snapWalk = evaluateLivingDreamAtTime(scenario, 3.0, { mode: 'recreacion_interactiva' });
  assert.equal(snapWalk.actors.actor_elena.animation, 'caminar');
  assert.ok(snapWalk.actors.actor_elena.movingSpeed > 0.1);
  assert.equal(snapWalk.activeDialogue, null);
  assert.equal(snapWalk.actors.actor_elena.isSpeaking, false);
  assert.equal(snapWalk.actors.actor_mateo.isSpeaking, false);

  // t = 8.5s: Elena sitting on chair, Mateo waving
  const snapSit = evaluateLivingDreamAtTime(scenario, 8.5, { mode: 'recreacion_interactiva' });
  assert.equal(snapSit.actors.actor_elena.animation, 'sentarse');
  assert.equal(snapSit.actors.actor_elena.seatObjectId, 'test_silla');
  assert.equal(snapSit.actors.actor_mateo.animation, 'saludar');

  // t = 14.0s: Elena speaking, Mateo silent (strict single-speaker lip sync)
  const snapElenaTalk = evaluateLivingDreamAtTime(scenario, 14.0, { mode: 'recreacion_interactiva' });
  assert.equal(snapElenaTalk.activeDialogue?.speakerActorId, 'actor_elena');
  assert.equal(snapElenaTalk.actors.actor_elena.isSpeaking, true);
  assert.equal(snapElenaTalk.actors.actor_mateo.isSpeaking, false);
  assert.equal(snapElenaTalk.actors.actor_nube.isSpeaking, false);

  // t = 19.5s: Mateo speaking, Elena silent, cat reacting, lighting shifting to alba_esmeralda
  const snapMateoTalk = evaluateLivingDreamAtTime(scenario, 19.5, { mode: 'recreacion_interactiva' });
  assert.equal(snapMateoTalk.activeDialogue?.speakerActorId, 'actor_mateo');
  assert.equal(snapMateoTalk.actors.actor_mateo.isSpeaking, true);
  assert.equal(snapMateoTalk.actors.actor_elena.isSpeaking, false);
  assert.equal(snapMateoTalk.actors.actor_nube.animation, 'reaccionar');
  assert.equal(snapMateoTalk.ambientOverride.lightingPreset, 'alba_esmeralda');
  assert.equal(snapMateoTalk.ambientOverride.animalSoundSpecies, 'gato');

  // t = 32.5s: Dream float phenomenon active on Elena
  const snapFloat = evaluateLivingDreamAtTime(scenario, 32.5, { mode: 'recreacion_interactiva' });
  assert.ok(snapFloat.actors.actor_elena.floatingOffset > 0.1);
  assert.equal(snapFloat.ambientOverride.lightingPreset, 'atardecer_ambar');

  // Deterministic backward scrub to t = 14.0s yields identical state
  const snapScrubBack = evaluateLivingDreamAtTime(scenario, 14.0, { mode: 'recreacion_interactiva' });
  assert.deepEqual(snapScrubBack.actors.actor_elena, snapElenaTalk.actors.actor_elena);
  assert.equal(snapScrubBack.activeDialogue?.speakerActorId, 'actor_elena');
  assert.equal(snapScrubBack.actors.actor_elena.floatingOffset, 0);
});

test('evaluateLivingDreamAtTime respects proximity triggers in interactive mode and auto-plays in cinematic mode', () => {
  const base = createLivingDreamTestScenario();
  const withProx = {
    ...base,
    events: [
      {
        id: 'ev_prox',
        sceneName: 'Encuentro',
        title: 'Susurro al acercarse',
        startTime: 2,
        duration: 5,
        actorIds: ['actor_mateo'],
        animations: { actor_mateo: 'saludar' as const },
        triggerCondition: {
          type: 'proximity' as const,
          targetX: 3,
          targetZ: 3,
          radius: 4,
          promptLabel: 'Acércate a Mateo',
        },
        provenance: 'confirmed_memory' as const,
      },
    ],
  };

  // Far away in interactive mode -> pending prompt, event not yet active
  const farSnap = evaluateLivingDreamAtTime(withProx, 4, {
    mode: 'recreacion_interactiva',
    playerPos: { x: 0, z: 14 },
  });
  assert.equal(farSnap.activeEvents.length, 0);
  assert.equal(farSnap.pendingProximityPrompt?.eventId, 'ev_prox');

  // Within radius -> triggers!
  const nearSnap = evaluateLivingDreamAtTime(withProx, 4, {
    mode: 'recreacion_interactiva',
    playerPos: { x: 2.5, z: 3.2 },
  });
  assert.equal(nearSnap.activeEvents.length, 1);
  assert.equal(nearSnap.actors.actor_mateo.animation, 'saludar');

  // Cinematic mode always plays full choreography
  const cineSnap = evaluateLivingDreamAtTime(withProx, 4, {
    mode: 'cinematografico',
    playerPos: { x: 0, z: 14 },
  });
  assert.equal(cineSnap.activeEvents.length, 1);
});

test('validateAndSanitizeDreamExperience strips HTML/injection, enforces allowlists, and preserves valid events', () => {
  const result = validateAndSanitizeDreamExperience({
    world: {
      sceneName: '<script>alert(1)</script>Casa Nocturna',
      biome: 'invalid_biome',
      lightingPreset: 'alba_esmeralda',
      objects: [
        {
          id: 'p1',
          kind: 'personaje',
          label: '<b>Sofía</b>',
          x: 999,
          z: -4,
          origin: 'recalled',
        },
        {
          id: 's1',
          kind: 'silla',
          label: 'Silla',
          x: 2,
          z: -2,
          origin: 'completed',
        },
      ],
    },
    events: [
      {
        id: 'ev_1',
        sceneName: 'Inicio',
        title: 'Sofía camina',
        startTime: 0,
        duration: 4,
        actorIds: ['p1', 'nonexistent_actor'],
        animations: { p1: 'caminar', p2: 'eval(malicious)' },
        seatObjectId: 's1',
        dialogue: {
          speakerActorId: 'p1',
          speakerName: 'Sofía',
          text: '<i>Hola</i> desde el patio.',
          emotion: 'sereno',
        },
        specialEffect: {
          type: 'aparecer',
          targetActorIds: ['p1'],
        },
        provenance: 'confirmed_memory',
      },
    ],
  });

  assert.equal(result.valid, true);
  assert.ok(result.scene);
  assert.equal(result.scene.biome, 'santuario_niebla');
  assert.ok(!result.scene.name.includes('<script>'));
  assert.equal(result.scene.objects[0].x, 40); // Clamped
  assert.equal(result.scene.events?.length, 1);
  assert.deepEqual(result.scene.events?.[0].actorIds, ['p1']);
  assert.equal(result.scene.events?.[0].animations?.p1, 'caminar');
  assert.equal(result.scene.events?.[0].animations?.p2, undefined);
  assert.equal(result.scene.events?.[0].dialogue?.text, 'iHola/i desde el patio.');
});

test('hydrateSceneState safely upgrades v0.1-v0.3 scenes without events', () => {
  const legacyScene = hydrateSceneState({
    id: 'scn_legacy',
    name: 'Escena v0.2',
    biome: 'ciudad_arcos',
    fogDensity: 0.02,
    lightingPreset: 'medianoche_violeta',
    objects: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.deepEqual(legacyScene.events, []);
  assert.equal(legacyScene.defaultExperienceMode, 'exploracion_libre');
});

test('El restaurante de sushi preserves verbatim dream narrative, date, and reusable character memories', () => {
  const dream = createSushiDreamRecord();
  assert.equal(dream.id, SUSHI_DREAM_ID);
  assert.equal(dream.title, 'El restaurante de sushi');
  assert.equal(dream.date, '2025-01-20');
  assert.equal(dream.originalNarrative, SUSHI_DREAM_ORIGINAL_NARRATIVE);
  assert.ok(dream.originalNarrative.includes('¿Qué es esta madre? ¡Tráigamela cocida!'));
  assert.ok(dream.originalNarrative.includes('Si no lo quieres, dámelo a mí'));
  assert.ok(dream.originalNarrative.includes('¡Esto sí se ve rico!'));

  const mems = createSushiDreamMemories();
  assert.equal(mems.length, 3);
  const sister = mems.find((m) => m.name === 'Mi hermana');
  assert.ok(sister);
  assert.equal(sister.characterProfile?.clothingStyle, 'camiseta_lobo');
  assert.equal(sister.characterProfile?.pantsStyle, 'mezclilla_remangado');

  const chef = mems.find((m) => m.name.includes('coreano'));
  assert.ok(chef);
  assert.equal(chef.characterProfile?.clothingStyle, 'camiseta_mandil');
});

test('El restaurante de sushi 3D choreography plays all 10 beats accurately in first-person with strict lip-sync and prop handoffs', () => {
  const scene = createSushiRestaurantScene();
  assert.equal(scene.id, SUSHI_SCENE_ID);
  assert.equal(scene.lightingPreset, 'interior_brillante');
  assert.equal(scene.terrain?.surfaceType, 'ceramic');
  assert.equal(scene.initialCameraMode, 'first');
  assert.equal(scene.firstPersonSeated, true);
  assert.equal(scene.events?.length, 10);

  // Act I (t=2.0): Sister seated against white wall with arms crossed; plates hidden; door closed
  const snap1 = evaluateLivingDreamAtTime(scene, 2.0, { mode: 'cinematografico' });
  assert.equal(snap1.actors.actor_hermana.animation, 'brazos_cruzados');
  assert.equal(snap1.actors.actor_hermana.seatObjectId, 'banco_hermana_pared');
  assert.equal(snap1.objectVisibility.prop_plato_sushi, false);
  assert.equal(snap1.objectVisibility.prop_plato_sushi_pan, false);
  assert.equal(snap1.doorStates.door_cocina, false);

  // Act II (t=6.5): Korean man speaks standing behind counter; sister remains seated & silent
  const snap2 = evaluateLivingDreamAtTime(scene, 6.5, { mode: 'cinematografico' });
  assert.equal(snap2.activeDialogue?.speakerActorId, 'actor_coreano');
  assert.equal(snap2.actors.actor_coreano.isSpeaking, true);
  assert.equal(snap2.actors.actor_coreano.seatObjectId, undefined);
  assert.equal(snap2.actors.actor_hermana.seatObjectId, 'banco_hermana_pared');
  assert.equal(snap2.actors.actor_hermana.isSpeaking, false);

  // Act III (t=14.5): Korean man returns carrying raw sushi plate through open door
  const snap3 = evaluateLivingDreamAtTime(scene, 14.5, { mode: 'cinematografico' });
  assert.equal(snap3.objectVisibility.prop_plato_sushi, true);
  assert.equal(snap3.objectVisibility.prop_plato_sushi_pan, false);
  assert.equal(snap3.carriedProps.actor_coreano, 'prop_plato_sushi');
  assert.equal(snap3.doorStates.door_cocina, true);

  // Act IV (t=18.5): Dreamer first-person exclamation -> ZERO NPC lip-sync!
  const snap4 = evaluateLivingDreamAtTime(scene, 18.5, { mode: 'cinematografico' });
  assert.equal(snap4.activeDialogue?.speakerActorId, 'sonador');
  assert.equal(snap4.activeDialogue?.text, '¿Qué es esta madre? ¡Tráigamela cocida!');
  assert.equal(snap4.actors.actor_coreano.isSpeaking, false);
  assert.equal(snap4.actors.actor_hermana.isSpeaking, false);
  assert.equal(snap4.carriedProps.actor_coreano ?? null, null);
  assert.equal(snap4.objectVisibility.prop_plato_sushi, true);

  // Act V (t=25.0): Sister sits on adjacent wooden stool & speaks exclusively
  const snap5 = evaluateLivingDreamAtTime(scene, 25.0, { mode: 'cinematografico' });
  assert.equal(snap5.actors.actor_hermana.seatObjectId, 'banco_hermana_lado');
  assert.equal(snap5.actors.actor_hermana.isSpeaking, true);
  assert.equal(snap5.actors.actor_coreano.isSpeaking, false);
  assert.equal(snap5.activeDialogue?.text, 'Si no lo quieres, dámelo a mí');

  // Act VI (t=32.0): Korean man returns carrying sushi wrapped in baking bread
  const snap6 = evaluateLivingDreamAtTime(scene, 32.0, { mode: 'cinematografico' });
  assert.equal(snap6.objectVisibility.prop_plato_sushi, false);
  assert.equal(snap6.objectVisibility.prop_plato_sushi_pan, true);
  assert.equal(snap6.carriedProps.actor_coreano, 'prop_plato_sushi_pan');

  // Act VII (t=37.5): Dreamer exclaims & wakes up (white fade active, zero NPC lip-sync)
  const snap7 = evaluateLivingDreamAtTime(scene, 37.5, { mode: 'cinematografico' });
  assert.equal(snap7.activeDialogue?.speakerActorId, 'sonador');
  assert.equal(snap7.activeDialogue?.text, '¡Esto sí se ve rico!');
  assert.equal(snap7.actors.actor_coreano.isSpeaking, false);
  assert.equal(snap7.actors.actor_hermana.isSpeaking, false);
  assert.ok(snap7.wakeFadeOpacity > 0.5);
});

test('Human character rig snaps cleanly on frame 1 to seated brazos_cruzados pose without bind-pose lag', () => {
  const rig = buildHumanCharacterRig({
    heightMeters: 1.6,
    clothingStyle: 'camiseta_lobo',
    pantsStyle: 'mezclilla_remangado',
  });
  updateHumanCharacterRig(rig, {
    dt: 0,
    elapsed: 1.5,
    animation: 'brazos_cruzados',
    moveSpeed: 0,
    mouthOpenLevel: 0,
    seatHeight: 0.58,
    snap: true,
  });

  // Seated IK: pelvis lowered onto 0.58m stool and hips/knees bent ~90 degrees
  assert.ok(rig.pelvis.position.y < rig.basePelvisY - 0.1);
  assert.ok(rig.hipL.rotation.x <= -1.45);
  assert.ok(rig.hipR.rotation.x <= -1.45);
  assert.ok(rig.kneeL.rotation.x >= 1.45);
  assert.ok(rig.kneeR.rotation.x >= 1.45);

  // Crossed arms cleanly angled forward and folded inward across torso
  assert.ok(rig.shoulderL.rotation.x <= -0.7);
  assert.ok(rig.shoulderR.rotation.x <= -0.8);
  assert.ok(rig.elbowL.rotation.z >= 1.35);
  assert.ok(rig.elbowR.rotation.z <= -1.35);
});
