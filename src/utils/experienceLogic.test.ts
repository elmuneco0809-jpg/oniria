import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getGraphicsProfileConfig,
  hydrateOniriaSettings,
  resolveExperienceMode,
} from './experienceLogic';
import type { OniriaSettings } from '../types/oniria';

const BASE_DEFAULTS: OniriaSettings = {
  id: 'user_preferences',
  aiConsentGranted: false,
  hideDisturbingContent: false,
  reducedIntensity: false,
  nightModeDim: false,
  graphicsQuality: 'medium',
  reducedEffects: false,
  experienceModePreference: 'auto',
};

test('resolveExperienceMode switches automatically between portrait Journal and landscape Studio', () => {
  // iPhone Portrait (390x844) -> Dream Journal
  assert.equal(resolveExperienceMode(390, 844, 'auto'), 'journal');
  // iPhone Landscape (844x390) -> Dream Studio
  assert.equal(resolveExperienceMode(844, 390, 'auto'), 'studio');
  // Desktop Landscape (1440x900) -> Dream Studio
  assert.equal(resolveExperienceMode(1440, 900, 'auto'), 'studio');
  // Narrow portrait tablet (768x1024) -> Dream Journal
  assert.equal(resolveExperienceMode(768, 1024, 'auto'), 'journal');
});

test('resolveExperienceMode honors manual override regardless of device orientation', () => {
  assert.equal(resolveExperienceMode(390, 844, 'studio'), 'studio');
  assert.equal(resolveExperienceMode(1440, 900, 'journal'), 'journal');
  assert.equal(resolveExperienceMode(844, 390, 'journal'), 'journal');
});

test('getGraphicsProfileConfig enforces mobile budgets and software WebGL safety', () => {
  const low = getGraphicsProfileConfig('low', false, false);
  const med = getGraphicsProfileConfig('medium', false, false);
  const high = getGraphicsProfileConfig('high', false, false);
  const highSw = getGraphicsProfileConfig('high', true, false);
  const lowReduced = getGraphicsProfileConfig('low', false, true);

  assert.equal(low.maxPixelRatio, 1);
  assert.equal(low.shadowsEnabled, false);
  assert.ok(low.moteCount < med.moteCount);
  assert.ok(med.moteCount < high.moteCount);
  assert.equal(high.shadowsEnabled, true);
  assert.equal(highSw.shadowsEnabled, false);
  assert.equal(highSw.maxPixelRatio, 1);
  assert.equal(lowReduced.moteCount, 0);
  assert.equal(lowReduced.atmosphereParticles, 0);
});

test('hydrateOniriaSettings upgrades legacy v0.1 settings without data loss', () => {
  const legacyV01 = {
    id: 'user_preferences' as const,
    aiConsentGranted: true,
    hideDisturbingContent: true,
    reducedIntensity: false,
    nightModeDim: true,
  };
  const merged = hydrateOniriaSettings(legacyV01, BASE_DEFAULTS);
  assert.equal(merged.aiConsentGranted, true);
  assert.equal(merged.hideDisturbingContent, true);
  assert.equal(merged.nightModeDim, true);
  assert.equal(merged.graphicsQuality, 'medium');
  assert.equal(merged.reducedEffects, false);
  assert.equal(merged.experienceModePreference, 'auto');
});
