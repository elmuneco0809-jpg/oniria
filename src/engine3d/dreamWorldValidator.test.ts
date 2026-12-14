import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createHistoryStack,
  hydrateSceneState,
  pushHistoryState,
  redoHistoryState,
  snapToGrid,
  undoHistoryState,
  validateAndSanitizeDreamWorld,
} from './dreamWorldValidator';
import type { ExplorerSceneState } from '../types/oniria';

test('validateAndSanitizeDreamWorld accepts imported JSON, clamps coordinates, and preserves recalled vs completed origin', () => {
  const raw = {
    sceneName: 'Casa junto al río dormido',
    biome: 'lago_esmeralda',
    lightingPreset: 'atardecer_ambar',
    weather: 'lluvia',
    fogDensity: 0.025,
    terrain: { roughness: 1.4, hillScale: 1.1, waterLevel: -0.2, surfaceType: 'grass' },
    physics: { reducedGravity: true, floating: true, flickeringLights: true },
    objects: [
      {
        kind: 'casa_rural',
        label: 'Casa de la abuela',
        x: 500, // should clamp to 40
        z: -12,
        rotationY: 0.5,
        scale: 1.2,
        colorHex: '#3A4B5C',
        origin: 'recalled',
      },
      {
        kind: 'unknown_dangerous_script',
        label: '<script>alert(1)</script> Árbol cercano',
        x: -6,
        z: -4,
        scale: 99, // should clamp to 3.2
        origin: 'completed',
      },
    ],
  };

  const res = validateAndSanitizeDreamWorld(raw, { dreamId: 'drm_1' });
  assert.equal(res.valid, true);
  assert.ok(res.scene);
  assert.equal(res.scene.dreamId, 'drm_1');
  assert.equal(res.scene.weather, 'lluvia');
  assert.equal(res.scene.physics?.reducedGravity, true);
  assert.equal(res.scene.objects.length, 2);
  assert.equal(res.scene.objects[0].x, 40);
  assert.equal(res.scene.objects[0].origin, 'recalled');
  assert.equal(res.scene.objects[0].colorHex, '#3a4b5c');
  assert.equal(res.scene.objects[1].kind, 'monolito'); // unknown sanitized to safe allowlisted kind
  assert.equal(res.scene.objects[1].scale, 3.2);
  assert.equal(res.scene.objects[1].origin, 'completed');
  assert.ok(!res.scene.objects[1].label.includes('<'));
});

test('validateAndSanitizeDreamWorld rejects malformed payloads without objects', () => {
  assert.equal(validateAndSanitizeDreamWorld(null).valid, false);
  assert.equal(validateAndSanitizeDreamWorld({ objects: [] }).valid, false);
});

test('snapToGrid rounds coordinates cleanly to configured grid step', () => {
  assert.equal(snapToGrid(2.34, 0.5), 2.5);
  assert.equal(snapToGrid(-1.74, 1), -2);
  assert.equal(snapToGrid(1.234, 0), 1.23);
});

test('Undo/Redo history stack tracks edits cleanly and clears redo branch on new edits', () => {
  let stack = createHistoryStack(['a']);
  stack = pushHistoryState(stack, ['a', 'b']);
  stack = pushHistoryState(stack, ['a', 'b', 'c']);
  assert.deepEqual(stack.present, ['a', 'b', 'c']);

  stack = undoHistoryState(stack);
  assert.deepEqual(stack.present, ['a', 'b']);

  stack = redoHistoryState(stack);
  assert.deepEqual(stack.present, ['a', 'b', 'c']);

  stack = undoHistoryState(stack);
  stack = pushHistoryState(stack, ['a', 'b', 'd']);
  assert.deepEqual(stack.present, ['a', 'b', 'd']);
  assert.equal(stack.future.length, 0);
});

test('hydrateSceneState upgrades legacy v0.1/v0.2 scenes with v0.3 defaults without data loss', () => {
  const legacy: ExplorerSceneState = {
    id: 'scn_v01',
    name: 'Escenario clásico',
    biome: 'santuario_niebla',
    fogDensity: 0.02,
    lightingPreset: 'medianoche_violeta',
    objects: [{ id: 'a1', kind: 'arco', label: 'Arco', x: 0, z: 0, rotationY: 0, scale: 1 }],
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const hydrated = hydrateSceneState(legacy);
  assert.equal(hydrated.objects.length, 1);
  assert.equal(hydrated.weather, 'despejado');
  assert.equal(hydrated.physics?.portalsEnabled, true);
  assert.equal(hydrated.terrain?.surfaceType, 'stone');
});
