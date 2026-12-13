import React, { useState } from 'react';
import { Loader2, PawPrint, ShieldAlert, Sparkles, UserRound, Volume2 } from 'lucide-react';
import type {
  AccessoryStyleType,
  AnatomicalProportionStyle,
  AnimalBehaviorType,
  AnimalProfile,
  AnimalSpecies,
  ApparentAgeGroup,
  BodyBuildType,
  ClothingStyleType,
  FacialTraitStyle,
  FootwearStyleType,
  HairStyleType,
  HumanAppearanceProfile,
  VoiceEmotion,
  VoiceIdentityProfile,
} from '../types/oniria';
import { DEFAULT_HUMAN_PROFILE } from '../engine3d/humanCharacterEngine';
import {
  ANIMAL_BEHAVIOR_LABELS,
  ANIMAL_SPECIES_DEFAULTS,
  ANIMAL_SPECIES_LABELS,
} from '../engine3d/animalEngine';
import { DEFAULT_VOICE_IDENTITY, voiceEngine } from '../utils/voiceEngine';
import {
  GEMINI_NEURAL_VOICES,
  pickDefaultGeminiVoice,
  type GeminiVoiceName,
} from '../utils/voiceCatalog';

interface CharacterProfileEditorProps {
  mode: 'human' | 'animal';
  actorName: string;
  humanProfile?: HumanAppearanceProfile;
  animalProfile?: AnimalProfile;
  voiceIdentity?: VoiceIdentityProfile;
  onChangeHuman?: (next: HumanAppearanceProfile) => void;
  onChangeAnimal?: (next: AnimalProfile) => void;
  onChangeVoice?: (next: VoiceIdentityProfile) => void;
  onRequestAIConsent?: (action: () => Promise<void>) => void;
}

const AGE_OPTIONS: Array<{ id: ApparentAgeGroup; label: string }> = [
  { id: 'nino', label: 'Niño/a' },
  { id: 'joven', label: 'Joven' },
  { id: 'adulto', label: 'Adulto/a' },
  { id: 'mayor', label: 'Mayor' },
];

const BUILD_OPTIONS: Array<{ id: BodyBuildType; label: string }> = [
  { id: 'delgado', label: 'Delgado' },
  { id: 'medio', label: 'Medio' },
  { id: 'atletico', label: 'Atlético' },
  { id: 'robusto', label: 'Robusto' },
];

const PROPORTION_OPTIONS: Array<{ id: AnatomicalProportionStyle; label: string }> = [
  { id: 'estilizado', label: 'Estilizado' },
  { id: 'natural', label: 'Natural' },
  { id: 'esbelto', label: 'Esbelto' },
];

const FACIAL_OPTIONS: Array<{ id: FacialTraitStyle; label: string }> = [
  { id: 'suave', label: 'Suave' },
  { id: 'sereno', label: 'Sereno' },
  { id: 'expresivo', label: 'Expresivo' },
  { id: 'marcado', label: 'Marcado' },
];

const HAIR_OPTIONS: Array<{ id: HairStyleType; label: string }> = [
  { id: 'corto', label: 'Corto' },
  { id: 'largo', label: 'Largo' },
  { id: 'lacio', label: 'Lacio' },
  { id: 'ondulado', label: 'Ondulado' },
  { id: 'rizado', label: 'Rizado' },
  { id: 'rapado', label: 'Rapado' },
];

const CLOTHING_OPTIONS: Array<{ id: ClothingStyleType; label: string }> = [
  { id: 'casual', label: 'Casual' },
  { id: 'abrigo', label: 'Abrigo' },
  { id: 'vestido', label: 'Vestido' },
  { id: 'formal', label: 'Formal' },
  { id: 'tunica', label: 'Túnica' },
  { id: 'camiseta_lobo', label: 'Camiseta con lobo' },
  { id: 'camiseta_mandil', label: 'Camiseta y mandil' },
];

const FOOTWEAR_OPTIONS: Array<{ id: FootwearStyleType; label: string }> = [
  { id: 'zapatos', label: 'Zapatos' },
  { id: 'botas', label: 'Botas' },
  { id: 'tenis', label: 'Tenis' },
  { id: 'descalzo', label: 'Descalzo' },
];

const ACCESSORY_OPTIONS: Array<{ id: AccessoryStyleType; label: string }> = [
  { id: 'ninguno', label: 'Ninguno' },
  { id: 'lentes', label: 'Lentes' },
  { id: 'bufanda', label: 'Bufanda' },
  { id: 'sombrero', label: 'Sombrero' },
  { id: 'collar', label: 'Collar' },
  { id: 'bolso', label: 'Bolso' },
];

const EMOTION_OPTIONS: Array<{ id: VoiceEmotion; label: string }> = [
  { id: 'sereno', label: 'Sereno' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'nostalgico', label: 'Nostálgico' },
  { id: 'alegre', label: 'Alegre' },
  { id: 'triste', label: 'Triste' },
  { id: 'tenso', label: 'Tenso' },
  { id: 'susurro', label: 'Susurro' },
];

export const CharacterProfileEditor: React.FC<CharacterProfileEditorProps> = ({
  mode,
  actorName,
  humanProfile,
  animalProfile,
  voiceIdentity,
  onChangeHuman,
  onChangeAnimal,
  onChangeVoice,
  onRequestAIConsent,
}) => {
  const [testingNeural, setTestingNeural] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const hp: HumanAppearanceProfile = { ...DEFAULT_HUMAN_PROFILE, ...(humanProfile ?? {}) };
  const ap: AnimalProfile = {
    ...ANIMAL_SPECIES_DEFAULTS[animalProfile?.species ?? 'gato'],
    ...(animalProfile ?? {}),
  };
  const vp: VoiceIdentityProfile = { ...DEFAULT_VOICE_IDENTITY, ...(voiceIdentity ?? {}) };

  const patchHuman = (patch: Partial<HumanAppearanceProfile>) => {
    onChangeHuman?.({ ...hp, ...patch });
  };

  const patchAnimal = (patch: Partial<AnimalProfile>) => {
    onChangeAnimal?.({ ...ap, ...patch });
  };

  const patchVoice = (patch: Partial<VoiceIdentityProfile>) => {
    onChangeVoice?.({ ...vp, ...patch });
  };

  return (
    <div
      data-testid="character-profile-editor"
      className="space-y-4 rounded-xl border border-violet-500/30 bg-[#080c18] p-4"
    >
      {mode === 'human' ? (
        <>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <UserRound className="h-4 w-4 text-violet-300" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-white">
                Perfil 3D del personaje humano (reutilizable en sueños)
              </h3>
            </div>
            <span className="font-mono text-[11px] text-emerald-300">
              {hp.heightMeters.toFixed(2)} m · {hp.clothingStyle}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-[11px] text-slate-300">
              Edad aparente
              <select
                value={hp.apparentAge}
                onChange={(e) => patchHuman({ apparentAge: e.target.value as ApparentAgeGroup })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {AGE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Estatura ({hp.heightMeters.toFixed(2)} m)
              <input
                type="range"
                min={1.15}
                max={2.05}
                step={0.02}
                value={hp.heightMeters}
                onChange={(e) => patchHuman({ heightMeters: Number(e.target.value) })}
                className="mt-2 w-full accent-violet-400"
              />
            </label>

            <label className="block text-[11px] text-slate-300">
              Complexión corporal
              <select
                value={hp.bodyBuild}
                onChange={(e) => patchHuman({ bodyBuild: e.target.value as BodyBuildType })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {BUILD_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Proporciones anatómicas
              <select
                value={hp.proportions}
                onChange={(e) =>
                  patchHuman({ proportions: e.target.value as AnatomicalProportionStyle })
                }
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {PROPORTION_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Rasgos faciales
              <select
                value={hp.facialTraits}
                onChange={(e) => patchHuman({ facialTraits: e.target.value as FacialTraitStyle })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {FACIAL_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Cabello
              <select
                value={hp.hairStyle}
                onChange={(e) => patchHuman({ hairStyle: e.target.value as HairStyleType })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {HAIR_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Vestimenta
              <select
                value={hp.clothingStyle}
                onChange={(e) => patchHuman({ clothingStyle: e.target.value as ClothingStyleType })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {CLOTHING_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Calzado
              <select
                value={hp.footwear}
                onChange={(e) => patchHuman({ footwear: e.target.value as FootwearStyleType })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {FOOTWEAR_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Accesorio
              <select
                value={hp.accessory}
                onChange={(e) => patchHuman({ accessory: e.target.value as AccessoryStyleType })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {ACCESSORY_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {(
              [
                ['skinTone', 'Piel'],
                ['eyeColor', 'Ojos'],
                ['hairColor', 'Cabello'],
                ['clothingColor', 'Prenda'],
                ['pantsColor', 'Pantalón'],
                ['footwearColor', 'Calzado'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block text-center text-[10px] text-slate-400">
                <input
                  type="color"
                  value={hp[key]}
                  onChange={(e) => patchHuman({ [key]: e.target.value })}
                  className="mx-auto block h-8 w-full cursor-pointer rounded border border-slate-700 bg-transparent"
                />
                <span className="mt-1 block">{label}</span>
              </label>
            ))}
          </div>

          {/* Synthetic Voice Identity Section */}
          <div className="space-y-3 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <span className="text-xs font-semibold text-white">
                  Identidad vocal neuronal y local (reutilizable)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={testingNeural}
                  onClick={() => {
                    const runPreview = async () => {
                      setTestingNeural(true);
                      setVoiceFeedback(null);
                      try {
                        const effectiveProfile: VoiceIdentityProfile = {
                          ...vp,
                          engine: 'gemini_neural',
                          geminiVoiceName:
                            vp.geminiVoiceName || pickDefaultGeminiVoice(actorName || 'personaje', hp.apparentAge),
                        };
                        const res = await voiceEngine.previewNeuralVoice(
                          effectiveProfile,
                          actorName || 'este personaje'
                        );
                        setVoiceFeedback({
                          type: 'ok',
                          text: `Voz neuronal ${res.voiceName} (${res.modelUsed}) reproducida.`,
                        });
                      } catch (err) {
                        setVoiceFeedback({
                          type: 'err',
                          text:
                            err instanceof Error
                              ? err.message
                              : 'No se pudo sintetizar la voz neuronal.',
                        });
                      } finally {
                        setTestingNeural(false);
                      }
                    };
                    if (onRequestAIConsent) {
                      onRequestAIConsent(runPreview);
                    } else {
                      void runPreview();
                    }
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-violet-400/60 bg-violet-600/25 px-3 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-600/40 disabled:opacity-50"
                >
                  {testingNeural ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {testingNeural ? 'Generando…' : 'Probar voz neuronal'}
                </button>
                <button
                  type="button"
                  onClick={() => voiceEngine.previewVoice(vp, actorName || 'este personaje')}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/25"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Voz local
                </button>
              </div>
            </div>

            {voiceFeedback && (
              <p
                role={voiceFeedback.type === 'err' ? 'alert' : 'status'}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                  voiceFeedback.type === 'err'
                    ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                    : 'border-violet-400/40 bg-violet-950/30 text-violet-100'
                }`}
              >
                {voiceFeedback.text}
              </p>
            )}

            {/* Gemini Neural Voice Selector & Mode */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11px] text-slate-300">
                Motor de voz preferido
                <select
                  value={vp.engine ?? 'gemini_neural'}
                  onChange={(e) =>
                    patchVoice({
                      engine: e.target.value as 'gemini_neural' | 'local_browser',
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="gemini_neural">Voz neuronal Gemini 3.8 (alta calidad)</option>
                  <option value="local_browser">Voz local del navegador (sin conexión)</option>
                </select>
              </label>

              <label className="block text-[11px] text-slate-300">
                Timbre neuronal Gemini
                <select
                  value={
                    vp.geminiVoiceName ||
                    pickDefaultGeminiVoice(actorName || 'personaje', hp.apparentAge)
                  }
                  onChange={(e) =>
                    patchVoice({ geminiVoiceName: e.target.value as GeminiVoiceName })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
                >
                  {GEMINI_NEURAL_VOICES.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label} ({voice.timbre})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-[11px] text-slate-300">
              Diseño de voz personalizado (Gemini Voice Design · opcional)
              <input
                type="text"
                value={vp.voiceDesignStyle ?? ''}
                onChange={(e) =>
                  patchVoice({
                    voiceDesignStyle: e.target.value,
                    useVoiceDesign: e.target.value.trim().length > 0,
                  })
                }
                placeholder="Ej. Voz mexicana cálida, ligeramente bromista y relajada..."
                maxLength={260}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-[11px] text-slate-300">
                Idioma / acento
                <select
                  value={vp.language}
                  onChange={(e) => patchVoice({ language: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="es-MX">Español (México / Latam)</option>
                  <option value="es-ES">Español (España)</option>
                  <option value="es-AR">Español (Argentina)</option>
                  <option value="en-US">Inglés (EE. UU.)</option>
                </select>
              </label>

              <label className="block text-[11px] text-slate-300">
                Emoción base
                <select
                  value={vp.emotion}
                  onChange={(e) => patchVoice({ emotion: e.target.value as VoiceEmotion })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
                >
                  {EMOTION_OPTIONS.map((em) => (
                    <option key={em.id} value={em.id}>
                      {em.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block text-[10px] text-slate-400">
                  Tono ({vp.pitch.toFixed(2)})
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={vp.pitch}
                    onChange={(e) => patchVoice({ pitch: Number(e.target.value) })}
                    className="mt-1 w-full accent-violet-400"
                  />
                </label>
                <label className="block text-[10px] text-slate-400">
                  Ritmo ({vp.rate.toFixed(2)}x)
                  <input
                    type="range"
                    min={0.65}
                    max={1.35}
                    step={0.05}
                    value={vp.rate}
                    onChange={(e) => patchVoice({ rate: Number(e.target.value) })}
                    className="mt-1 w-full accent-emerald-400"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-2.5 text-[11px] text-amber-100/90">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <div className="space-y-1.5">
                  <p>
                    Transparencia vocal: ONIRIA usa Google Gemini Neural TTS (y respaldo local del
                    navegador) y etiqueta siempre los diálogos como{' '}
                    <strong>recreación vocal sintética</strong>.
                  </p>
                  <label className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      checked={Boolean(vp.isRealPersonRecreation)}
                      onChange={(e) =>
                        patchVoice({
                          isRealPersonRecreation: e.target.checked,
                          authorizationConfirmed: e.target.checked
                            ? Boolean(vp.authorizationConfirmed)
                            : false,
                        })
                      }
                      className="accent-amber-400"
                    />
                    Evoca a una persona real (requiere autorización explícita)
                  </label>
                  {vp.isRealPersonRecreation && (
                    <label className="flex items-center gap-2 text-emerald-200">
                      <input
                        type="checkbox"
                        checked={Boolean(vp.authorizationConfirmed)}
                        onChange={(e) => patchVoice({ authorizationConfirmed: e.target.checked })}
                        className="accent-emerald-400"
                      />
                      Confirmo uso personal privado y autorización explícita para esta recreación
                      sintética.
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <PawPrint className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-white">
                Perfil 3D del animal (7 especies con locomoción propia)
              </h3>
            </div>
            <span className="font-mono text-[11px] text-emerald-300">
              {ANIMAL_SPECIES_LABELS[ap.species]}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-[11px] text-slate-300">
              Especie
              <select
                value={ap.species}
                onChange={(e) => {
                  const sp = e.target.value as AnimalSpecies;
                  patchAnimal({ ...ANIMAL_SPECIES_DEFAULTS[sp], species: sp });
                }}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {(Object.keys(ANIMAL_SPECIES_LABELS) as AnimalSpecies[]).map((sp) => (
                  <option key={sp} value={sp}>
                    {ANIMAL_SPECIES_LABELS[sp]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Comportamiento habitual
              <select
                value={ap.defaultBehavior}
                onChange={(e) =>
                  patchAnimal({ defaultBehavior: e.target.value as AnimalBehaviorType })
                }
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#06070d] px-2.5 py-1.5 text-xs text-white"
              >
                {(Object.keys(ANIMAL_BEHAVIOR_LABELS) as AnimalBehaviorType[]).map((bh) => (
                  <option key={bh} value={bh}>
                    {ANIMAL_BEHAVIOR_LABELS[bh]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-slate-300">
              Tamaño ({ap.sizeScale.toFixed(2)}x)
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={ap.sizeScale}
                onChange={(e) => patchAnimal({ sizeScale: Number(e.target.value) })}
                className="mt-2 w-full accent-emerald-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ['primaryColor', 'Pelaje / plumaje principal'],
                ['secondaryColor', 'Detalles / manchas'],
                ['eyeColor', 'Color de ojos'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block text-center text-[10px] text-slate-400">
                <input
                  type="color"
                  value={ap[key]}
                  onChange={(e) => patchAnimal({ [key]: e.target.value })}
                  className="mx-auto block h-8 w-full cursor-pointer rounded border border-slate-700 bg-transparent"
                />
                <span className="mt-1 block">{label}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
