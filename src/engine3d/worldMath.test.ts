import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCollidersFromObjects,
  checkPortalTrigger,
  evaluateCameraPath,
  findNearbyDoor,
  getDefaultBiomeObjects,
  getSupportElevationAt,
  groundHeightAt,
  resolvePlayerMovement,
  stepVerticalPhysics,
} from './worldMath';
import type { DirectorCameraBookmark, ExplorerPlacedObject } from '../types/oniria';

test('groundHeightAt is deterministic and keeps central spawn plaza flat', () => {
  const center = groundHeightAt(0, 0, 'santuario_niebla');
  const nearSpawn = groundHeightAt(2, 3, 'santuario_niebla');
  assert.equal(center, 0);
  assert.equal(nearSpawn, 0);
  assert.equal(
    groundHeightAt(25, -18, 'lago_esmeralda'),
    groundHeightAt(25, -18, 'lago_esmeralda')
  );
});

test('resolvePlayerMovement blocks penetration into solid obstacles and clamps world perimeter', () => {
  const obstacles = [{ id: 'pillar', x: 0, z: 0, radius: 2 }];
  const res = resolvePlayerMovement({ x: 0.5, z: 0 }, 0.65, obstacles, 40);
  assert.equal(res.collided, true);
  assert.ok(Math.hypot(res.x, res.z) >= 2.64);

  const rim = resolvePlayerMovement({ x: 90, z: 0 }, 0.65, [], 40);
  assert.equal(rim.collided, true);
  assert.ok(Math.hypot(rim.x, rim.z) <= 39.36);
});

test('dream archway center remains walkable while side pillars collide', () => {
  const objs = getDefaultBiomeObjects('santuario_niebla');
  const colliders = buildCollidersFromObjects(objs);
  const throughCenter = resolvePlayerMovement({ x: 0, z: 2 }, 0.65, colliders);
  assert.equal(throughCenter.collided, false);

  const intoPillar = resolvePlayerMovement({ x: -2.65, z: 2 }, 0.65, colliders);
  assert.equal(intoPillar.collided, true);
});

test('interactive hinged door blocks passage when closed and allows passage when open', () => {
  const closedDoor: ExplorerPlacedObject = {
    id: 'door_1',
    kind: 'puerta',
    label: 'Puerta',
    x: 0,
    z: 0,
    rotationY: 0,
    scale: 1,
    isOpen: false,
  };
  const closedRes = resolvePlayerMovement({ x: 0, z: 0 }, 0.65, buildCollidersFromObjects([closedDoor]));
  assert.equal(closedRes.collided, true);

  const openDoor: ExplorerPlacedObject = { ...closedDoor, isOpen: true };
  const openRes = resolvePlayerMovement({ x: 0, z: 0 }, 0.65, buildCollidersFromObjects([openDoor]));
  assert.equal(openRes.collided, false);

  assert.ok(findNearbyDoor({ x: 0, z: 1.5 }, [closedDoor]));
});

test('climbable stairs smoothly raise player support elevation from bottom to top', () => {
  const stairs: ExplorerPlacedObject = {
    id: 'stair_1',
    kind: 'escalera',
    label: 'Escalera',
    x: 0,
    z: 0,
    rotationY: 0,
    scale: 1,
  };
  const bottom = getSupportElevationAt(0, 2.2, 'santuario_niebla', [stairs]);
  const mid = getSupportElevationAt(0, 0, 'santuario_niebla', [stairs]);
  const top = getSupportElevationAt(0, -2.2, 'santuario_niebla', [stairs]);

  assert.equal(bottom.onStairs, true);
  assert.equal(mid.onStairs, true);
  assert.equal(top.onStairs, true);
  assert.ok(mid.elevation > bottom.elevation + 0.8);
  assert.ok(top.elevation > mid.elevation + 0.8);
});

test('stepVerticalPhysics handles jump, reduced gravity, and floating cushion', () => {
  const normalJump = stepVerticalPhysics({
    y: 0,
    vy: 0,
    supportY: 0,
    jumpRequested: true,
    reducedGravity: false,
    floating: false,
    dt: 0.05,
  });
  const lowGravJump = stepVerticalPhysics({
    y: 0,
    vy: 0,
    supportY: 0,
    jumpRequested: true,
    reducedGravity: true,
    floating: false,
    dt: 0.05,
  });
  assert.ok(lowGravJump.y > normalJump.y);

  const floatFall = stepVerticalPhysics({
    y: 5,
    vy: -6,
    supportY: 0,
    jumpRequested: false,
    reducedGravity: false,
    floating: true,
    dt: 0.05,
  });
  assert.ok(floatFall.vy >= -1.8);
});

test('evaluateCameraPath smoothly interpolates between Director camera bookmarks', () => {
  const cams: DirectorCameraBookmark[] = [
    { id: 'c1', name: 'A', x: 0, y: 2, z: 10, yaw: 0, pitch: 0, fov: 50, framingPreset: 'cine_35mm', createdAt: '' },
    { id: 'c2', name: 'B', x: 10, y: 6, z: 0, yaw: 1, pitch: -0.2, fov: 35, framingPreset: 'tele_85mm', createdAt: '' },
  ];
  const mid = evaluateCameraPath(cams, 0.5);
  assert.ok(mid);
  assert.equal(Math.round(mid.x), 5);
  assert.equal(Math.round(mid.y), 4);
  assert.equal(Math.round(mid.z), 5);
});

test('checkPortalTrigger detects when player enters a portal', () => {
  const objs = getDefaultBiomeObjects('santuario_niebla');
  const portal = objs.find((o) => o.kind === 'portal')!;
  const hit = checkPortalTrigger({ x: portal.x + 0.2, z: portal.z - 0.1 }, objs);
  assert.ok(hit);
  assert.equal(hit.targetBiome, portal.targetBiome);
  assert.equal(checkPortalTrigger({ x: 0, z: 12 }, objs), null);
});
