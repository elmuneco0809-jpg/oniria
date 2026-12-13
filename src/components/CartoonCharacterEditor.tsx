import React, { useEffect, useRef, useState } from 'react';
import { Copy, FlipHorizontal, Save, Sparkles } from 'lucide-react';
import type {
  CartoonAccessory,
  CartoonAgeGroup,
  CartoonAnimationId,
  CartoonBodyDistribution,
  CartoonBottomClothing,
  CartoonBuildType,
  CartoonCharacterProfile,
  CartoonClothingFit,
  CartoonExpressionId,
  CartoonFootwear,
  CartoonHairStyle,
  CartoonHeadShape,
  CartoonOuterLayer,
  CartoonPerspective,
  CartoonPrintPattern,
  CartoonTopClothing,
  CartoonViseme,
} from '../engine2d/types';
import { DreamCartoonRenderer } from '../engine2d/renderer2d';

interface CartoonCharacterEditorProps {
  value: CartoonCharacterProfile;
  onChange: (next: CartoonCharacterProfile) => void;
  onSave?: (profile: CartoonCharacterProfile) => Promise<void> | void;
  onDuplicate?: (profile: CartoonCharacterProfile) => Promise<void> | void;
  compact?: boolean;
}

const AGE_OPTIONS: Array<{ id: CartoonAgeGroup; label: string }> = [
  { id: 'nino', label: 'Niño/a' },
  { id: 'adolescente', label: 'Adolescente' },
  { id: 'adulto_joven', label: 'Adulto joven' },
  { id: 'adulto', label: 'Adulto' },
  { id: 'adulto_mayor', label: 'Adulto mayor' },
];

const BUILD_OPTIONS: Array<{ id: CartoonBuildType; label: string }> = [
  { id: 'delgada', label: 'Delgada' },
  { id: 'media', label: 'Media' },
  { id: 'atletica', label: 'Atlética' },
  { id: 'robusta', label: 'Robusta' },
  { id: 'corpulenta', label: 'Corpulenta' },
];

const DISTRIBUTION_OPTIONS: Array<{ id: CartoonBodyDistribution; label: string }> = [
  { id: 'equilibrada', label: 'Equilibrada' },
  { id: 'hombros_anchos', label: 'Hombros anchos' },
  { id: 'cadera_ancha', label: 'Cadera ancha' },
  { id: 'torso_largo', label: 'Torso largo' },
  { id: 'piernas_largas', label: 'Piernas largas' },
];

const HEAD_OPTIONS: Array<{ id: CartoonHeadShape; label: string }> = [
  { id: 'ovalada', label: 'Ovalada' },
  { id: 'redondeada', label: 'Redondeada' },
  { id: 'angulosa', label: 'Angulosa' },
  { id: 'corazon', label: 'Corazón' },
  { id: 'alargada', label: 'Alargada' },
];

const HAIR_OPTIONS: Array<{ id: CartoonHairStyle; label: string }> = [
  { id: 'corto', label: 'Corto' },
  { id: 'largo', label: 'Largo' },
  { id: 'lacio', label: 'Lacio' },
  { id: 'ondulado', label: 'Ondulado' },
  { id: 'rizado', label: 'Rizado' },
  { id: 'muy_rizado', label: 'Muy rizado' },
  { id: 'recogido', label: 'Recogido' },
  { id: 'coletas', label: 'Coletas' },
  { id: 'trenzas', label: 'Trenzas' },
  { id: 'rapado', label: 'Rapado' },
  { id: 'calvicie', label: 'Calvicie parcial' },
  { id: 'canas', label: 'Canas' },
];

const TOP_OPTIONS: Array<{ id: CartoonTopClothing; label: string }> = [
  { id: 'camiseta', label: 'Camiseta' },
  { id: 'camiseta_estampada', label: 'Camiseta estampada' },
  { id: 'camisa', label: 'Camisa' },
  { id: 'sudadera', label: 'Sudadera' },
  { id: 'abrigo', label: 'Abrigo' },
  { id: 'vestido', label: 'Vestido' },
  { id: 'uniforme', label: 'Uniforme' },
  { id: 'pijama', label: 'Pijama' },
];

const BOTTOM_OPTIONS: Array<{ id: CartoonBottomClothing; label: string }> = [
  { id: 'pantalon', label: 'Pantalón' },
  { id: 'mezclilla', label: 'Mezclilla' },
  { id: 'shorts', label: 'Shorts' },
  { id: 'falda', label: 'Falda' },
  { id: 'pijama', label: 'Pijama' },
  { id: 'ninguno', label: 'Ninguno' },
];

const PRINT_OPTIONS: Array<{ id: CartoonPrintPattern; label: string }> = [
  { id: 'ninguno', label: 'Sin estampado' },
  { id: 'lobo', label: 'Lobo' },
  { id: 'estrellas', label: 'Estrellas' },
  { id: 'rayas', label: 'Rayas' },
  { id: 'botanico', label: 'Botánico' },
  { id: 'emblema', label: 'Emblema' },
];

const OUTER_OPTIONS: Array<{ id: CartoonOuterLayer; label: string }> = [
  { id: 'ninguno', label: 'Ninguna' },
  { id: 'mandil', label: 'Mandil' },
  { id: 'chamarra', label: 'Chamarra' },
  { id: 'bufanda', label: 'Bufanda' },
];

const FOOTWEAR_OPTIONS: Array<{ id: CartoonFootwear; label: string }> = [
  { id: 'tenis', label: 'Tenis' },
  { id: 'zapatos', label: 'Zapatos' },
  { id: 'botas', label: 'Botas' },
  { id: 'sandalias', label: 'Sandalias' },
  { id: 'descalzo', label: 'Descalzo' },
];

const ACCESSORY_OPTIONS: Array<{ id: CartoonAccessory; label: string }> = [
  { id: 'ninguno', label: 'Ninguno' },
  { id: 'lentes', label: 'Lentes' },
  { id: 'aretes', label: 'Aretes' },
  { id: 'collar', label: 'Collar' },
  { id: 'gorra', label: 'Gorra' },
  { id: 'reloj', label: 'Reloj' },
];

const PERSPECTIVE_OPTIONS: Array<{ id: CartoonPerspective; label: string }> = [
  { id: 'frontal', label: 'Frontal' },
  { id: 'tres_cuartos', label: '3/4' },
  { id: 'lateral', label: 'Lateral' },
  { id: 'trasera', label: 'Trasera' },
];

const ANIMATION_OPTIONS: Array<{ id: CartoonAnimationId; label: string }> = [
  { id: 'reposo', label: 'Reposo' },
  { id: 'respiracion', label: 'Respiración' },
  { id: 'parpadeo', label: 'Parpadeo' },
  { id: 'caminar', label: 'Caminar' },
  { id: 'girar', label: 'Girar' },
  { id: 'sentarse', label: 'Sentarse' },
  { id: 'levantarse', label: 'Levantarse' },
  { id: 'conversar', label: 'Conversar' },
  { id: 'senalar', label: 'Señalar' },
  { id: 'cruzar_brazos', label: 'Cruzar brazos' },
  { id: 'sujetar_objeto', label: 'Sujetar objeto' },
  { id: 'entregar_objeto', label: 'Entregar objeto' },
];

const EXPRESSION_OPTIONS: Array<{ id: CartoonExpressionId; label: string }> = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'feliz', label: 'Feliz' },
  { id: 'risa', label: 'Risa' },
  { id: 'sorprendido', label: 'Sorprendido' },
  { id: 'triste', label: 'Triste' },
  { id: 'enojado', label: 'Enojado' },
  { id: 'asustado', label: 'Asustado' },
  { id: 'confundido', label: 'Confundido' },
  { id: 'preocupado', label: 'Preocupado' },
  { id: 'cansado', label: 'Cansado' },
];

const VISEME_OPTIONS: CartoonViseme[] = ['rest', 'A', 'E', 'I', 'O', 'U', 'MBP', 'FV', 'CONS'];

const SKIN_SWATCHES = ['#f5dfd0', '#f0cfb8', '#e8c1a0', '#d9a47e', '#ba825b', '#8d5b3e', '#5e3b28'];
const HAIR_SWATCHES = ['#1b1a24', '#2d211d', '#4a2e22', '#7d4d32', '#b88547', '#d8b46c', '#983d36', '#aeb6c4'];

type EditorSection = 'cuerpo' | 'rostro' | 'cabello' | 'vestimenta';

export const CartoonCharacterEditor: React.FC<CartoonCharacterEditorProps> = ({
  value,
  onChange,
  onSave,
  onDuplicate,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<DreamCartoonRenderer | null>(null);

  const [section, setSection] = useState<EditorSection>('cuerpo');
  const [perspective, setPerspective] = useState<CartoonPerspective>(value.defaultPerspective);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [animation, setAnimation] = useState<CartoonAnimationId>('reposo');
  const [expression, setExpression] = useState<CartoonExpressionId>(value.defaultExpression);
  const [viseme, setViseme] = useState<CartoonViseme>('rest');
  const [saving, setSaving] = useState(false);

  const liveStateRef = useRef({ value, perspective, facing, animation, expression, viseme });
  liveStateRef.current = { value, perspective, facing, animation, expression, viseme };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new DreamCartoonRenderer(canvas, { quality: 'high', reducedEffects: false });
    rendererRef.current = renderer;

    let rafId = 0;
    const startTs = performance.now();
    let lastDraw = 0;

    const loop = (now: number) => {
      if (!document.hidden && now - lastDraw >= 33) {
        lastDraw = now;
        const s = liveStateRef.current;
        const elapsed = (now - startTs) / 1000;
        renderer.renderCharacterPreview({
          profile: s.value,
          perspective: s.perspective,
          facing: s.facing,
          animation: s.animation,
          expression: s.expression,
          viseme: s.viseme,
          time: elapsed,
          showGuideGrid: true,
        });
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  const patch = (partial: Partial<CartoonCharacterProfile>) =>
    onChange({ ...value, ...partial, updatedAt: new Date().toISOString() });

  const patchProps = (partial: Partial<CartoonCharacterProfile['proportions']>) =>
    patch({ proportions: { ...value.proportions, ...partial } });

  const patchFace = (partial: Partial<CartoonCharacterProfile['face']>) =>
    patch({ face: { ...value.face, ...partial } });

  const patchWardrobe = (partial: Partial<CartoonCharacterProfile['wardrobe']>) =>
    patch({ wardrobe: { ...value.wardrobe, ...partial } });

  return (
    <div
      data-testid="cartoon-character-editor"
      className={`grid gap-5 rounded-2xl border border-slate-700/45 bg-[#090d1b]/95 p-4 ${
        compact ? 'lg:grid-cols-12' : 'lg:grid-cols-12 sm:p-5'
      }`}
    >
      {/* Left: Live High-DPI Canvas 2D Character Preview */}
      <div className="space-y-3 lg:col-span-5">
        <div className="relative overflow-hidden rounded-xl border border-slate-700/60 bg-[#0b0e1e]">
          <canvas
            ref={canvasRef}
            data-testid="cartoon-editor-canvas"
            className="block h-[310px] w-full sm:h-[340px]"
          />
          <button
            type="button"
            onClick={() => setFacing((f) => (f === 1 ? -1 : 1))}
            title="Voltear orientación"
            aria-label="Voltear orientación del personaje"
            className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0b1020]/85 text-slate-200 hover:border-violet-400"
          >
            <FlipHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Perspective Switcher */}
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Perspectiva 2D">
          {PERSPECTIVE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setPerspective(opt.id);
                patch({ defaultPerspective: opt.id });
              }}
              className={`min-h-[38px] rounded-lg border text-xs font-medium transition-colors ${
                perspective === opt.id
                  ? 'border-violet-400/70 bg-violet-600/25 text-white'
                  : 'border-slate-800 bg-[#06070d] text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Live Animation, Expression & Viseme Test Controls */}
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] text-slate-400">
            <span>Probar animación</span>
            <select
              value={animation}
              onChange={(e) => setAnimation(e.target.value as CartoonAnimationId)}
              className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-slate-100"
            >
              {ANIMATION_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-[11px] text-slate-400">
            <span>Probar expresión</span>
            <select
              value={expression}
              onChange={(e) => {
                const ex = e.target.value as CartoonExpressionId;
                setExpression(ex);
                patch({ defaultExpression: ex });
              }}
              className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-slate-100"
            >
              {EXPRESSION_OPTIONS.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Viseme Tester */}
        <div className="space-y-1">
          <span className="text-[11px] text-slate-400">Visemas de sincronización labial</span>
          <div className="flex flex-wrap gap-1">
            {VISEME_OPTIONS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setViseme(v)}
                className={`min-h-[30px] rounded-md border px-2 font-mono text-[11px] transition-colors ${
                  viseme === v
                    ? 'border-emerald-400/70 bg-emerald-600/25 text-emerald-100'
                    : 'border-slate-800 bg-[#06070d] text-slate-400 hover:text-slate-200'
                }`}
              >
                {v === 'rest' ? 'Reposo' : v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Organized Artistic Attribute Controls */}
      <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-300" aria-hidden="true" />
              <span className="text-xs font-semibold text-white">
                Editor ONIRIA Cartoon Style (2D)
              </span>
            </div>
            {(onSave || onDuplicate) && (
              <div className="flex items-center gap-2">
                {onDuplicate && (
                  <button
                    type="button"
                    onClick={() => onDuplicate(value)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 text-xs text-slate-200 hover:border-violet-400"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Duplicar
                  </button>
                )}
                {onSave && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onSave(value);
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {saving ? 'Guardando…' : 'Guardar personaje'}
                  </button>
                )}
              </div>
            )}
          </div>

          {!compact && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="space-y-1 text-[11px] text-slate-400">
                <span>Nombre del personaje</span>
                <input
                  type="text"
                  value={value.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white"
                />
              </label>
              <label className="space-y-1 text-[11px] text-slate-400">
                <span>Rol o rasgo distintivo</span>
                <input
                  type="text"
                  value={value.role ?? ''}
                  onChange={(e) => patch({ role: e.target.value })}
                  placeholder="Ej. Protagonista, Hermana, Cocinero…"
                  className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-3 text-xs text-white"
                />
              </label>
            </div>
          )}

          {/* Section Tabs */}
          <div className="grid grid-cols-4 gap-1.5 border-b border-slate-800 pb-3" role="tablist">
            {(
              [
                { id: 'cuerpo', label: 'Cuerpo' },
                { id: 'rostro', label: 'Rostro' },
                { id: 'cabello', label: 'Cabello' },
                { id: 'vestimenta', label: 'Vestimenta' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={section === tab.id}
                onClick={() => setSection(tab.id)}
                className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                  section === tab.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-[#06070d] text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* SECTION 1: CUERPO */}
          {section === 'cuerpo' && (
            <div className="space-y-3.5">
              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Edad aparente</span>
                  <select
                    value={value.ageGroup}
                    onChange={(e) => patch({ ageGroup: e.target.value as CartoonAgeGroup })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-white"
                  >
                    {AGE_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Complexión</span>
                  <select
                    value={value.build}
                    onChange={(e) => patch({ build: e.target.value as CartoonBuildType })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-white"
                  >
                    {BUILD_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Distribución corporal</span>
                  <select
                    value={value.distribution}
                    onChange={(e) =>
                      patch({ distribution: e.target.value as CartoonBodyDistribution })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-white"
                  >
                    {DISTRIBUTION_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400">Tono de piel</span>
                <div className="flex flex-wrap items-center gap-2">
                  {SKIN_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patch({ skinTone: hex })}
                      aria-label={`Tono de piel ${hex}`}
                      className={`h-7 w-7 rounded-full border-2 ${
                        value.skinTone.toLowerCase() === hex.toLowerCase()
                          ? 'border-emerald-300 scale-110'
                          : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={value.skinTone}
                    onChange={(e) => patch({ skinTone: e.target.value })}
                    aria-label="Color personalizado de piel"
                    className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {(
                  [
                    { key: 'heightScale', label: 'Estatura', min: 0.78, max: 1.15 },
                    { key: 'shoulderWidth', label: 'Ancho de hombros', min: 0.82, max: 1.24 },
                    { key: 'waistWidth', label: 'Cintura', min: 0.8, max: 1.28 },
                    { key: 'legLength', label: 'Largo de piernas', min: 0.86, max: 1.16 },
                  ] as const
                ).map((s) => (
                  <label key={s.key} className="space-y-1 text-[11px] text-slate-400">
                    <div className="flex justify-between">
                      <span>{s.label}</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {Math.round(value.proportions[s.key] * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={0.02}
                      value={value.proportions[s.key]}
                      onChange={(e) => patchProps({ [s.key]: Number(e.target.value) })}
                      className="w-full accent-violet-500"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 2: ROSTRO */}
          {section === 'rostro' && (
            <div className="space-y-3.5">
              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Forma de cabeza</span>
                  <select
                    value={value.face.headShape}
                    onChange={(e) => patchFace({ headShape: e.target.value as CartoonHeadShape })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-white"
                  >
                    {HEAD_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Nariz</span>
                  <select
                    value={value.face.noseStyle}
                    onChange={(e) =>
                      patchFace({
                        noseStyle: e.target.value as CartoonCharacterProfile['face']['noseStyle'],
                      })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-white"
                  >
                    <option value="suave">Suave</option>
                    <option value="definida">Definida</option>
                    <option value="pequena">Pequeña</option>
                    <option value="aguilena">Aguileña</option>
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Vello facial</span>
                  <select
                    value={value.face.facialHair ?? 'ninguno'}
                    onChange={(e) =>
                      patchFace({
                        facialHair: e.target.value as CartoonCharacterProfile['face']['facialHair'],
                      })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2.5 text-xs text-white"
                  >
                    <option value="ninguno">Ninguno</option>
                    <option value="barba_corta">Barba corta</option>
                    <option value="bigote">Bigote</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <div className="flex justify-between">
                    <span>Tamaño de ojos</span>
                    <span className="font-mono text-slate-200">{Math.round(value.face.eyeSize * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.2}
                    step={0.02}
                    value={value.face.eyeSize}
                    onChange={(e) => patchFace({ eyeSize: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <div className="flex justify-between">
                    <span>Grosor de cejas</span>
                    <span className="font-mono text-slate-200">
                      {Math.round(value.face.eyebrowThickness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.03}
                    value={value.face.eyebrowThickness}
                    onChange={(e) => patchFace({ eyebrowThickness: Number(e.target.value) })}
                    className="w-full accent-violet-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Color de ojos</span>
                  <input
                    type="color"
                    value={value.face.eyeColor}
                    onChange={(e) => patchFace({ eyeColor: e.target.value })}
                    className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(value.face.freckles)}
                    onChange={(e) => patchFace({ freckles: e.target.checked })}
                    className="h-4 w-4 accent-violet-500"
                  />
                  <span>Pecas sutiles</span>
                </label>
              </div>
            </div>
          )}

          {/* SECTION 3: CABELLO */}
          {section === 'cabello' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {HAIR_OPTIONS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => patch({ hairStyle: h.id })}
                    className={`min-h-[36px] rounded-lg border px-2 text-xs transition-colors ${
                      value.hairStyle === h.id
                        ? 'border-violet-400/70 bg-violet-600/25 text-white'
                        : 'border-slate-800 bg-[#06070d] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400">Color de cabello</span>
                <div className="flex flex-wrap items-center gap-2">
                  {HAIR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patch({ hairColor: hex })}
                      aria-label={`Color de cabello ${hex}`}
                      className={`h-7 w-7 rounded-full border-2 ${
                        value.hairColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-emerald-300 scale-110'
                          : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={value.hairColor}
                    onChange={(e) => patch({ hairColor: e.target.value })}
                    aria-label="Color personalizado de cabello"
                    className="h-7 w-9 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: VESTIMENTA */}
          {section === 'vestimenta' && (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Prenda superior</span>
                  <select
                    value={value.wardrobe.top}
                    onChange={(e) => patchWardrobe({ top: e.target.value as CartoonTopClothing })}
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2 text-xs text-white"
                  >
                    {TOP_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Estampado</span>
                  <select
                    value={value.wardrobe.printPattern}
                    onChange={(e) =>
                      patchWardrobe({ printPattern: e.target.value as CartoonPrintPattern })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2 text-xs text-white"
                  >
                    {PRINT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Manga / Ajuste</span>
                  <div className="flex gap-1.5">
                    <select
                      value={value.wardrobe.sleeveLength}
                      onChange={(e) =>
                        patchWardrobe({
                          sleeveLength: e.target.value as CartoonCharacterProfile['wardrobe']['sleeveLength'],
                        })
                      }
                      className="min-h-[38px] w-1/2 rounded-lg border border-slate-700/80 bg-[#06070d] px-1.5 text-xs text-white"
                    >
                      <option value="corta">Corta</option>
                      <option value="media">Media</option>
                      <option value="larga">Larga</option>
                    </select>
                    <select
                      value={value.wardrobe.fit}
                      onChange={(e) =>
                        patchWardrobe({ fit: e.target.value as CartoonClothingFit })
                      }
                      className="min-h-[38px] w-1/2 rounded-lg border border-slate-700/80 bg-[#06070d] px-1.5 text-xs text-white"
                    >
                      <option value="ajustado">Ajust.</option>
                      <option value="regular">Reg.</option>
                      <option value="holgado">Holg.</option>
                    </select>
                  </div>
                </label>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Prenda inferior</span>
                  <select
                    value={value.wardrobe.bottom}
                    onChange={(e) =>
                      patchWardrobe({ bottom: e.target.value as CartoonBottomClothing })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2 text-xs text-white"
                  >
                    {BOTTOM_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Capa exterior</span>
                  <select
                    value={value.wardrobe.outerLayer}
                    onChange={(e) =>
                      patchWardrobe({ outerLayer: e.target.value as CartoonOuterLayer })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#06070d] px-2 text-xs text-white"
                  >
                    {OUTER_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-400">
                  <span>Calzado / Accesorio</span>
                  <div className="flex gap-1.5">
                    <select
                      value={value.wardrobe.footwear}
                      onChange={(e) =>
                        patchWardrobe({ footwear: e.target.value as CartoonFootwear })
                      }
                      className="min-h-[38px] w-1/2 rounded-lg border border-slate-700/80 bg-[#06070d] px-1.5 text-xs text-white"
                    >
                      {FOOTWEAR_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={value.wardrobe.accessory}
                      onChange={(e) =>
                        patchWardrobe({ accessory: e.target.value as CartoonAccessory })
                      }
                      className="min-h-[38px] w-1/2 rounded-lg border border-slate-700/80 bg-[#06070d] px-1.5 text-xs text-white"
                    >
                      {ACCESSORY_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5">
                  <span>Superior</span>
                  <input
                    type="color"
                    value={value.wardrobe.topColor}
                    onChange={(e) => patchWardrobe({ topColor: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Inferior</span>
                  <input
                    type="color"
                    value={value.wardrobe.bottomColor}
                    onChange={(e) => patchWardrobe({ bottomColor: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Capa</span>
                  <input
                    type="color"
                    value={value.wardrobe.outerColor}
                    onChange={(e) => patchWardrobe({ outerColor: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Calzado</span>
                  <input
                    type="color"
                    value={value.wardrobe.footwearColor}
                    onChange={(e) => patchWardrobe({ footwearColor: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(value.wardrobe.rolledCuffs)}
                    onChange={(e) => patchWardrobe({ rolledCuffs: e.target.checked })}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span>Dobladillo remangado</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <p className="border-t border-slate-800/70 pt-2.5 text-[11px] text-slate-500">
          Las fotografías adjuntas en Biblioteca sirven como referencia visual local para ajustar
          manualmente estos rasgos estilizados; ONIRIA no reconstruye rostros reales automáticamente.
        </p>
      </div>
    </div>
  );
};
