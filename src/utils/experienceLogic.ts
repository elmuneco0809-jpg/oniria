import type {
  ExperienceMode,
  ExperienceModePreference,
  GraphicsQuality,
  OniriaSettings,
} from '../types/oniria';

export interface GraphicsProfileConfig {
  quality: GraphicsQuality;
  label: string;
  description: string;
  maxPixelRatio: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  moteCount: number;
  atmosphereParticles: number;
  environmentIntensity: number;
}

/**
 * Resolves whether ONIRIA should render the Portrait Dream Journal or Landscape Dream Studio
 * based on viewport dimensions and the user's manual override preference.
 */
export function resolveExperienceMode(
  width: number,
  height: number,
  preference: ExperienceModePreference = 'auto'
): ExperienceMode {
  if (preference === 'journal') return 'journal';
  if (preference === 'studio') return 'studio';
  // Automatic orientation rule: landscape viewports (width > height) with usable horizontal space
  // open Dream Studio; portrait or compact square viewports open Dream Journal.
  return width > height && width >= 560 ? 'studio' : 'journal';
}

/**
 * Returns deterministic 3D & atmospheric rendering budgets for Low / Medium / High profiles,
 * automatically respecting software WebGL (e.g., headless environments or weak GPUs).
 */
export function getGraphicsProfileConfig(
  quality: GraphicsQuality,
  isSoftwareGl = false,
  reducedEffects = false
): GraphicsProfileConfig {
  if (quality === 'low') {
    return {
      quality: 'low',
      label: 'Bajo',
      description: 'Máxima autonomía y fluidez en iPhone y dispositivos con recursos limitados.',
      maxPixelRatio: 1,
      antialias: false,
      shadowsEnabled: false,
      shadowMapSize: 512,
      moteCount: reducedEffects ? 0 : 24,
      atmosphereParticles: reducedEffects ? 0 : 10,
      environmentIntensity: 0.2,
    };
  }

  if (quality === 'high') {
    return {
      quality: 'high',
      label: 'Alto',
      description: 'Máxima nitidez, sombras suaves y densidad atmosférica completa.',
      maxPixelRatio: isSoftwareGl ? 1 : 2,
      antialias: !isSoftwareGl,
      shadowsEnabled: !isSoftwareGl,
      shadowMapSize: 1024,
      moteCount: reducedEffects ? 24 : 90,
      atmosphereParticles: reducedEffects ? 8 : 44,
      environmentIntensity: 0.3,
    };
  }

  // Default: 'medium'
  return {
    quality: 'medium',
    label: 'Medio',
    description: 'Equilibrio recomendado entre nitidez visual y rendimiento móvil.',
    maxPixelRatio: isSoftwareGl ? 1 : 1.5,
    antialias: !isSoftwareGl,
    shadowsEnabled: false,
    shadowMapSize: 512,
    moteCount: reducedEffects ? 12 : 52,
    atmosphereParticles: reducedEffects ? 6 : 24,
    environmentIntensity: 0.26,
  };
}

/**
 * Safely merges persisted v0.1 or partial settings with v0.2 defaults
 * without ever losing prior user preferences.
 */
export function hydrateOniriaSettings(
  stored: Partial<OniriaSettings> | undefined | null,
  defaults: OniriaSettings
): OniriaSettings {
  if (!stored || typeof stored !== 'object') {
    return { ...defaults };
  }
  const validQuality: GraphicsQuality =
    stored.graphicsQuality === 'low' ||
    stored.graphicsQuality === 'medium' ||
    stored.graphicsQuality === 'high'
      ? stored.graphicsQuality
      : defaults.graphicsQuality;

  const validModePref: ExperienceModePreference =
    stored.experienceModePreference === 'auto' ||
    stored.experienceModePreference === 'journal' ||
    stored.experienceModePreference === 'studio'
      ? stored.experienceModePreference
      : defaults.experienceModePreference;

  const clamp01 = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fb;
  const defMix = defaults.audioMix ?? {
    voices: 0.9,
    ambient: 0.65,
    music: 0.45,
    sfx: 0.75,
    reverb: 0.35,
  };
  const rawMix = stored.audioMix;

  const defAuto = defaults.automation ?? {
    defaultTier: 'smart_processing' as const,
    autoCorrect: true,
    autoExtractEntities: true,
    autoDetectConnections: true,
    showOptionalInterpretations: true,
    defaultDreamerName: '',
    customCategories: [],
  };
  const rawAuto = stored.automation;
  const validTier =
    rawAuto?.defaultTier === 'quick_record' ||
    rawAuto?.defaultTier === 'smart_processing' ||
    rawAuto?.defaultTier === 'full_production'
      ? rawAuto.defaultTier
      : defAuto.defaultTier;

  return {
    id: 'user_preferences',
    aiConsentGranted: Boolean(stored.aiConsentGranted ?? defaults.aiConsentGranted),
    hideDisturbingContent: Boolean(stored.hideDisturbingContent ?? defaults.hideDisturbingContent),
    reducedIntensity: Boolean(stored.reducedIntensity ?? defaults.reducedIntensity),
    nightModeDim: Boolean(stored.nightModeDim ?? defaults.nightModeDim),
    graphicsQuality: validQuality,
    reducedEffects: Boolean(stored.reducedEffects ?? defaults.reducedEffects),
    experienceModePreference: validModePref,
    compressPhotos:
      stored.compressPhotos !== undefined
        ? Boolean(stored.compressPhotos)
        : (defaults.compressPhotos ?? true),
    cameraSensitivity:
      typeof stored.cameraSensitivity === 'number' && Number.isFinite(stored.cameraSensitivity)
        ? Math.max(0.4, Math.min(2.2, stored.cameraSensitivity))
        : (defaults.cameraSensitivity ?? 1.0),
    maxActiveActors:
      typeof stored.maxActiveActors === 'number' && Number.isFinite(stored.maxActiveActors)
        ? Math.max(2, Math.min(16, Math.round(stored.maxActiveActors)))
        : (defaults.maxActiveActors ?? 8),
    audioMix: {
      voices: clamp01(rawMix?.voices, defMix.voices),
      ambient: clamp01(rawMix?.ambient, defMix.ambient),
      music: clamp01(rawMix?.music, defMix.music),
      sfx: clamp01(rawMix?.sfx, defMix.sfx),
      reverb: clamp01(rawMix?.reverb, defMix.reverb),
    },
    automation: {
      defaultTier: validTier,
      autoCorrect: rawAuto?.autoCorrect !== undefined ? Boolean(rawAuto.autoCorrect) : defAuto.autoCorrect,
      autoExtractEntities:
        rawAuto?.autoExtractEntities !== undefined
          ? Boolean(rawAuto.autoExtractEntities)
          : defAuto.autoExtractEntities,
      autoDetectConnections:
        rawAuto?.autoDetectConnections !== undefined
          ? Boolean(rawAuto.autoDetectConnections)
          : defAuto.autoDetectConnections,
      showOptionalInterpretations:
        rawAuto?.showOptionalInterpretations !== undefined
          ? Boolean(rawAuto.showOptionalInterpretations)
          : defAuto.showOptionalInterpretations,
      defaultDreamerName:
        typeof rawAuto?.defaultDreamerName === 'string'
          ? rawAuto.defaultDreamerName.trim().slice(0, 60)
          : defAuto.defaultDreamerName,
      customCategories: Array.isArray(rawAuto?.customCategories)
        ? rawAuto.customCategories
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .map((c) => c.trim().slice(0, 40))
        : defAuto.customCategories,
    },
  };
}
