import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  CloudFog,
  Compass,
  Copy,
  Download,
  Eye,
  Film,
  FlaskConical,
  Grid,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AnimalBehaviorType,
  AnimalSpecies,
  AudioMixSettings,
  CameraFramingPreset,
  CapturedFrameRef,
  DirectorCameraBookmark,
  DreamExperienceEvent,
  DreamExperienceMode,
  DreamPhysicsConfig,
  DreamSpecialPhenomenon,
  DreamWeatherType,
  EditableObjectKind,
  ExplorerBiome,
  ExplorerLightingPreset,
  ExplorerPlacedObject,
  ExplorerSceneState,
  GraphicsQuality,
  HumanAnimationType,
  MaterialPresetId,
  MemoryItem,
  PointOfInterest,
  SoundscapeType,
  SurfaceMaterialType,
  TerrainProfile,
} from '../../types/oniria';
import { PROCEDURAL_CATALOG } from '../../engine3d/proceduralModels';
import {
  ALLOWED_HUMAN_ANIMATIONS,
  ALLOWED_SPECIAL_PHENOMENA,
  HUMAN_ANIMATION_LABELS,
  SPECIAL_PHENOMENON_LABELS,
} from '../../engine3d/livingDreamEngine';
import { ANIMAL_BEHAVIOR_LABELS, ANIMAL_SPECIES_LABELS } from '../../engine3d/animalEngine';

export type ExplorerDockTab =
  | 'explore'
  | 'events'
  | 'editor'
  | 'atmosphere'
  | 'physics'
  | 'audio'
  | 'cinema';

interface ExplorerDockProps {
  dockCollapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: ExplorerDockTab;
  onChangeTab: (tab: ExplorerDockTab) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  cameraMode: 'third' | 'first';
  onToggleCameraMode: () => void;
  ambientOn: boolean;
  onToggleAmbient: () => void;
  onSaveScene: () => void;
  autoSaveStatus: string | null;
  // Explore
  sceneName: string;
  onChangeSceneName: (name: string) => void;
  biome: ExplorerBiome;
  onSelectBiome: (biome: ExplorerBiome) => void;
  savedScenes: ExplorerSceneState[];
  activeSceneId: string;
  onLoadSavedScene: (scene: ExplorerSceneState) => void;
  cameraSensitivity: number;
  onChangeSensitivity: (val: number) => void;
  isTestScenario: boolean;
  onLaunchTestScenario: () => void;
  isSushiDreamActive?: boolean;
  onLaunchSushiDream?: () => void;
  experienceMode: DreamExperienceMode;
  onChangeExperienceMode: (mode: DreamExperienceMode) => void;
  // Events Director (v0.4)
  events: DreamExperienceEvent[];
  currentTime: number;
  onSelectEventTime: (time: number) => void;
  onUpdateEvent: (eventId: string, patch: Partial<DreamExperienceEvent>) => void;
  onAddEvent: () => void;
  onDeleteEvent: (eventId: string) => void;
  // Editor
  objects: ExplorerPlacedObject[];
  selectedObj: ExplorerPlacedObject | null;
  onSelectObject: (id: string | null) => void;
  onAddObject: (kind: EditableObjectKind) => void;
  memories?: MemoryItem[];
  onPlaceMemoryActor?: (memory: MemoryItem) => void;
  onUpdateSelected: (patch: Partial<ExplorerPlacedObject>) => void;
  onNudgeSelected: (dx: number, dy: number, dz: number) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  gridSnap: number;
  onCycleGridSnap: () => void;
  onExportJSON: () => void;
  onImportJSON: (e: React.ChangeEvent<HTMLInputElement>) => void;
  // Atmosphere & Terrain
  lightingPreset: ExplorerLightingPreset;
  onChangeLighting: (preset: ExplorerLightingPreset) => void;
  weather: DreamWeatherType;
  onChangeWeather: (weather: DreamWeatherType) => void;
  fogDensity: number;
  onChangeFogDensity: (val: number) => void;
  sunElevation: number;
  onChangeSunElevation: (val: number) => void;
  terrain: TerrainProfile;
  onChangeTerrain: (patch: Partial<TerrainProfile>) => void;
  graphicsQuality: GraphicsQuality;
  onChangeGraphicsQuality?: (q: GraphicsQuality) => void;
  // Dream Physics
  physics: DreamPhysicsConfig;
  onTogglePhysics: (key: keyof DreamPhysicsConfig) => void;
  // Spatial Audio & Voice (v0.4)
  audioMix: AudioMixSettings;
  onChangeAudioMix: (patch: Partial<AudioMixSettings>) => void;
  soundscapeType: SoundscapeType;
  onChangeSoundscape: (type: SoundscapeType) => void;
  voicesEnabled: boolean;
  onToggleVoices: () => void;
  /** v0.5.3: pre-generates every dialogue with FER neural voices and retimes the timeline. */
  onPrepareNeuralVoices?: () => void;
  neuralVoicesStatus?: string | null;
  // Cinema Bridge
  activeFraming: CameraFramingPreset;
  onSelectFraming: (preset: CameraFramingPreset, fov: number) => void;
  cameraBookmarks: DirectorCameraBookmark[];
  pointsOfInterest: PointOfInterest[];
  capturedFrames: CapturedFrameRef[];
  tourPlaying: boolean;
  onAddCameraBookmark: () => void;
  onJumpToCamera: (cam: DirectorCameraBookmark) => void;
  onDeleteCamera: (id: string) => void;
  onAddPOI: () => void;
  onToggleTour: () => void;
  onCaptureFrame: () => void;
  onDownloadFrame: (frame: CapturedFrameRef) => void;
  onSendToDirector?: () => void;
}

const TABS: Array<{
  id: ExplorerDockTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'explore', label: 'Explorar', icon: Compass },
  { id: 'events', label: 'Eventos', icon: Film },
  { id: 'editor', label: 'Editor 3D', icon: Layers },
  { id: 'atmosphere', label: 'Atmósfera', icon: CloudFog },
  { id: 'physics', label: 'Física', icon: Sparkles },
  { id: 'audio', label: 'Audio', icon: Volume2 },
  { id: 'cinema', label: 'Cámara cine', icon: Clapperboard },
];

const BIOME_LIST: Array<{ id: ExplorerBiome; label: string }> = [
  { id: 'santuario_niebla', label: 'Santuario de Niebla' },
  { id: 'lago_esmeralda', label: 'Lago Esmeralda' },
  { id: 'ciudad_arcos', label: 'Ciudad de Arcos' },
];

const LIGHTING_LIST: Array<{ id: ExplorerLightingPreset; label: string }> = [
  { id: 'medianoche_violeta', label: 'Medianoche violeta' },
  { id: 'alba_esmeralda', label: 'Alba esmeralda' },
  { id: 'eclipse_profundo', label: 'Eclipse profundo' },
  { id: 'atardecer_ambar', label: 'Atardecer ámbar' },
  { id: 'niebla_lunar', label: 'Niebla lunar' },
  { id: 'interior_brillante', label: 'Interior iluminado' },
];

const WEATHER_LIST: Array<{ id: DreamWeatherType; label: string }> = [
  { id: 'despejado', label: 'Despejado' },
  { id: 'niebla_densa', label: 'Niebla densa' },
  { id: 'lluvia', label: 'Lluvia' },
  { id: 'ceniza', label: 'Ceniza' },
  { id: 'tormenta', label: 'Tormenta' },
];

const SURFACE_LIST: Array<{ id: SurfaceMaterialType; label: string }> = [
  { id: 'stone', label: 'Piedra' },
  { id: 'ceramic', label: 'Vitropiso blanco' },
  { id: 'grass', label: 'Pasto' },
  { id: 'dirt', label: 'Tierra' },
  { id: 'wood', label: 'Madera' },
  { id: 'water', label: 'Agua' },
  { id: 'metal', label: 'Metal' },
];

const MATERIAL_LIST: Array<{ id: MaterialPresetId; label: string }> = [
  { id: 'piedra', label: 'Piedra' },
  { id: 'madera', label: 'Madera' },
  { id: 'metal', label: 'Metal' },
  { id: 'hormigon', label: 'Hormigón' },
  { id: 'cristal', label: 'Cristal' },
  { id: 'vegetacion', label: 'Vegetación' },
  { id: 'tela', label: 'Tela' },
  { id: 'emisivo', label: 'Emisivo' },
];

const SOUNDSCAPE_LIST: Array<{ id: SoundscapeType; label: string }> = [
  { id: 'silencio', label: 'Silencio' },
  { id: 'lluvia', label: 'Lluvia nocturna' },
  { id: 'brisa_cosmica', label: 'Brisa cósmica' },
  { id: 'dron_armonic', label: 'Dron armónico' },
];

const PHYSICS_LABELS: Array<{ key: keyof DreamPhysicsConfig; label: string }> = [
  { key: 'reducedGravity', label: 'Gravedad reducida' },
  { key: 'floating', label: 'Flotación onírica' },
  { key: 'scaleShifts', label: 'Cambios de escala' },
  { key: 'localizedFog', label: 'Niebla localizada' },
  { key: 'phasingObjects', label: 'Objetos intermitentes' },
  { key: 'flickeringLights', label: 'Luces parpadeantes' },
  { key: 'portalsEnabled', label: 'Portales activos' },
  { key: 'progressiveAtmosphere', label: 'Atmósfera progresiva' },
  { key: 'visualDistortion', label: 'Respiración visual' },
];

const FRAMING_PRESETS: Array<{ id: CameraFramingPreset; label: string; fov: number }> = [
  { id: 'gran_angular', label: 'Gran angular (72°)', fov: 72 },
  { id: 'cine_35mm', label: 'Cine 35mm (54°)', fov: 54 },
  { id: 'retrato_50mm', label: 'Retrato 50mm (40°)', fov: 40 },
  { id: 'tele_85mm', label: 'Tele 85mm (28°)', fov: 28 },
];

export const ExplorerDock: React.FC<ExplorerDockProps> = ({
  dockCollapsed,
  onToggleCollapse,
  activeTab,
  onChangeTab,
  isFullscreen,
  onToggleFullscreen,
  cameraMode,
  onToggleCameraMode,
  ambientOn,
  onToggleAmbient,
  onSaveScene,
  autoSaveStatus,
  sceneName,
  onChangeSceneName,
  biome,
  onSelectBiome,
  savedScenes,
  activeSceneId,
  onLoadSavedScene,
  cameraSensitivity,
  onChangeSensitivity,
  isTestScenario,
  onLaunchTestScenario,
  isSushiDreamActive = false,
  onLaunchSushiDream,
  experienceMode,
  onChangeExperienceMode,
  events,
  currentTime,
  onSelectEventTime,
  onUpdateEvent,
  onAddEvent,
  onDeleteEvent,
  objects,
  selectedObj,
  onSelectObject,
  onAddObject,
  memories = [],
  onPlaceMemoryActor,
  onUpdateSelected,
  onNudgeSelected,
  onDuplicateSelected,
  onDeleteSelected,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  gridSnap,
  onCycleGridSnap,
  onExportJSON,
  onImportJSON,
  lightingPreset,
  onChangeLighting,
  weather,
  onChangeWeather,
  fogDensity,
  onChangeFogDensity,
  sunElevation,
  onChangeSunElevation,
  terrain,
  onChangeTerrain,
  graphicsQuality,
  onChangeGraphicsQuality,
  physics,
  onTogglePhysics,
  audioMix,
  onChangeAudioMix,
  soundscapeType,
  onChangeSoundscape,
  voicesEnabled,
  onToggleVoices,
  onPrepareNeuralVoices,
  neuralVoicesStatus,
  activeFraming,
  onSelectFraming,
  cameraBookmarks,
  pointsOfInterest,
  capturedFrames,
  tourPlaying,
  onAddCameraBookmark,
  onJumpToCamera,
  onDeleteCamera,
  onAddPOI,
  onToggleTour,
  onCaptureFrame,
  onDownloadFrame,
  onSendToDirector,
}) => {
  const [catalogCategory, setCatalogCategory] = useState<'arquitectura' | 'naturaleza' | 'objetos'>(
    'arquitectura'
  );
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  const actorMemories = memories.filter(
    (m) => m.category === 'personas' || m.category === 'animales'
  );
  const editingEvent = events.find((e) => e.id === editingEventId) ?? null;

  return (
    <div
      className="relative z-20 flex w-full flex-col items-stretch"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Compact Header & Tab Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-1.5 border border-slate-700/80 bg-[#06070d]/95 px-2.5 py-1.5 ${
          dockCollapsed ? 'rounded-xl' : 'rounded-t-xl'
        }`}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={dockCollapsed ? 'Expandir panel de controles' : 'Contraer panel de controles'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0d1222] text-slate-300 hover:border-violet-400 hover:text-white"
          >
            {dockCollapsed ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {TABS.map((t) => {
            const Icon = t.icon;
            const isActive = !dockCollapsed && activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`dock-tab-${t.id}`}
                onClick={() => {
                  onChangeTab(t.id);
                  if (dockCollapsed) onToggleCollapse();
                }}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-violet-400 bg-violet-500/25 text-white'
                    : 'border-transparent bg-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Global Actions */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCameraMode}
            title="Cambiar cámara 1ª / 3ª persona"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0d1222] px-2 text-[11px] text-slate-200 hover:border-violet-400"
          >
            <Eye className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
            <span>{cameraMode === 'first' ? '1ª' : '3ª'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleAmbient}
            aria-label={ambientOn ? 'Silenciar ambiente' : 'Activar ambiente'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0d1222] text-slate-200 hover:border-emerald-400"
          >
            {ambientOn ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onSaveScene}
            disabled={isTestScenario}
            title={
              isTestScenario
                ? 'El escenario de pruebas no se guarda en tu archivo personal'
                : 'Guardar escenario en IndexedDB'
            }
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
              isTestScenario
                ? 'cursor-not-allowed border-slate-800 bg-slate-900/60 text-slate-500'
                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
            }`}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">
              {isTestScenario ? 'Solo prueba' : autoSaveStatus || 'Guardar'}
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0d1222] text-slate-200 hover:border-emerald-400"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Tab Content */}
      {!dockCollapsed && (
        <div className="max-h-[36vh] overflow-y-auto rounded-b-xl border-x border-b border-slate-700/80 bg-[#070a13]/96 p-3 text-xs text-slate-200">
          {/* TAB 1: EXPLORAR */}
          {activeTab === 'explore' && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-2">
                <label className="block text-[11px] font-medium text-slate-400">
                  Nombre del escenario
                </label>
                <input
                  type="text"
                  value={sceneName}
                  onChange={(e) => onChangeSceneName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0c1120] px-2.5 py-1.5 text-xs text-white focus:border-violet-400 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {BIOME_LIST.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectBiome(b.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        biome === b.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-700 bg-[#0c1120] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-[11px] font-medium text-slate-400">
                  Experiencias Living Dreams listas
                </span>
                {onLaunchSushiDream && (
                  <button
                    type="button"
                    data-testid="launch-sushi-dream-btn"
                    onClick={onLaunchSushiDream}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      isSushiDreamActive
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                    }`}
                  >
                    <Film className="h-4 w-4" aria-hidden="true" />
                    {isSushiDreamActive
                      ? 'Reiniciar «El restaurante de sushi» (1ª persona)'
                      : 'Vivir «El restaurante de sushi» · 20 ene 2025'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="launch-test-scenario-btn"
                  onClick={onLaunchTestScenario}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isTestScenario
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-violet-400/70 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30'
                  }`}
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  {isTestScenario
                    ? 'Reiniciar Escenario de Pruebas v0.4'
                    : 'Escenario de Pruebas · Living Dreams'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Sensibilidad cámara</span>
                  <span className="font-mono text-slate-200">{cameraSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={cameraSensitivity}
                  onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                  className="w-full accent-violet-400"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-400">Modo:</span>
                  <select
                    aria-label="Seleccionar modo de experiencia"
                    value={experienceMode}
                    onChange={(e) => onChangeExperienceMode(e.target.value as DreamExperienceMode)}
                    className="rounded-lg border border-slate-700 bg-[#0c1120] px-2 py-1 text-[11px] text-white"
                  >
                    <option value="exploracion_libre">Exploración libre</option>
                    <option value="recreacion_interactiva">Recreación interactiva</option>
                    <option value="cinematografico">Modo cinematográfico</option>
                  </select>
                </div>
                {savedScenes.length > 0 && (
                  <div className="pt-1">
                    <select
                      aria-label="Cargar escenario guardado"
                      value={savedScenes.some((s) => s.id === activeSceneId) ? activeSceneId : ''}
                      onChange={(e) => {
                        const found = savedScenes.find((s) => s.id === e.target.value);
                        if (found) onLoadSavedScene(found);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-[#0c1120] px-2 py-1.5 text-[11px] text-slate-200"
                    >
                      <option value="">Cargar escenario guardado ({savedScenes.length})</option>
                      {savedScenes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: DIRECTOR DE EVENTOS (v0.4) */}
          {activeTab === 'events' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-300">
                  Secuencia cronológica editable ({events.length} eventos). Edita tiempos, diálogos
                  o fenómenos sin regenerar el escenario.
                </p>
                <button
                  type="button"
                  onClick={onAddEvent}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/30"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Nuevo evento
                </button>
              </div>

              {events.length === 0 ? (
                <p className="rounded-lg border border-slate-800 bg-[#0b101d] p-3 text-center text-[11px] text-slate-400">
                  No hay eventos cronológicos aún. Agrega un evento o abre el Escenario de Pruebas.
                </p>
              ) : (
                <div className="grid gap-2 md:grid-cols-2">
                  <div className="space-y-1.5">
                    {events.map((ev) => {
                      const isCurrent =
                        currentTime >= ev.startTime && currentTime <= ev.startTime + ev.duration;
                      const isEditing = editingEventId === ev.id;
                      return (
                        <div
                          key={ev.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                            isEditing
                              ? 'border-violet-400 bg-violet-500/15'
                              : isCurrent
                                ? 'border-emerald-400/70 bg-emerald-500/10'
                                : 'border-slate-800 bg-[#0b101d]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectEventTime(ev.startTime + 0.1);
                              setEditingEventId(ev.id);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-emerald-300">
                                {ev.startTime.toFixed(1)}s–{(ev.startTime + ev.duration).toFixed(1)}s
                              </span>
                              <span className="truncate font-medium text-white">{ev.title}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                              <span>{ev.sceneName}</span>
                              <span>·</span>
                              <span>
                                {ev.provenance === 'confirmed_memory'
                                  ? 'Recordado'
                                  : ev.provenance === 'completed_detail'
                                    ? 'Detalle añadido'
                                    : 'Ficción'}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(ev.id)}
                            aria-label={`Eliminar evento ${ev.title}`}
                            className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Event Editor */}
                  {editingEvent ? (
                    <div className="space-y-2 rounded-lg border border-slate-700/80 bg-[#0b101d] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-violet-200">
                          Editar evento seleccionado
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                          <input
                            type="checkbox"
                            checked={editingEvent.enabled !== false}
                            onChange={(e) =>
                              onUpdateEvent(editingEvent.id, { enabled: e.target.checked })
                            }
                            className="accent-emerald-400"
                          />
                          Activo
                        </label>
                      </div>

                      <input
                        type="text"
                        value={editingEvent.title}
                        onChange={(e) => onUpdateEvent(editingEvent.id, { title: e.target.value })}
                        placeholder="Título del evento"
                        className="w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-xs text-white"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-[10px] text-slate-400">
                          Inicio (s)
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            value={editingEvent.startTime}
                            onChange={(e) =>
                              onUpdateEvent(editingEvent.id, {
                                startTime: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-xs text-white"
                          />
                        </label>
                        <label className="block text-[10px] text-slate-400">
                          Duración (s)
                          <input
                            type="number"
                            min={1}
                            step={0.5}
                            value={editingEvent.duration}
                            onChange={(e) =>
                              onUpdateEvent(editingEvent.id, {
                                duration: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-xs text-white"
                          />
                        </label>
                      </div>

                      <label className="block text-[10px] text-slate-400">
                        Diálogo del hablante activo (opcional)
                        <input
                          type="text"
                          value={editingEvent.dialogue?.text ?? ''}
                          onChange={(e) => {
                            const txt = e.target.value;
                            const defaultSpeaker =
                              editingEvent.dialogue?.speakerActorId ||
                              editingEvent.actorIds[0] ||
                              'actor_elena';
                            const speakerObj = objects.find((o) => o.id === defaultSpeaker);
                            onUpdateEvent(editingEvent.id, {
                              dialogue: txt.trim()
                                ? {
                                    speakerActorId: defaultSpeaker,
                                    speakerName:
                                      editingEvent.dialogue?.speakerName ||
                                      speakerObj?.label ||
                                      'Personaje',
                                    text: txt,
                                    emotion: editingEvent.dialogue?.emotion ?? 'sereno',
                                    voiceProfile: editingEvent.dialogue?.voiceProfile,
                                  }
                                : undefined,
                            });
                          }}
                          placeholder="Escribe una línea de diálogo..."
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-xs text-white"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-[10px] text-slate-400">
                          Fenómeno onírico
                          <select
                            value={editingEvent.specialEffect?.type ?? 'ninguno'}
                            onChange={(e) => {
                              const fxType = e.target.value as DreamSpecialPhenomenon;
                              onUpdateEvent(editingEvent.id, {
                                specialEffect:
                                  fxType === 'ninguno'
                                    ? undefined
                                    : {
                                        type: fxType,
                                        targetActorIds: editingEvent.actorIds,
                                        intensity: 1,
                                      },
                              });
                            }}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-[11px] text-white"
                          >
                            {ALLOWED_SPECIAL_PHENOMENA.map((p) => (
                              <option key={p} value={p}>
                                {SPECIAL_PHENOMENON_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-[10px] text-slate-400">
                          Iluminación del evento
                          <select
                            value={editingEvent.ambientEffects?.lightingPreset ?? ''}
                            onChange={(e) => {
                              const val = e.target.value as ExplorerLightingPreset | '';
                              onUpdateEvent(editingEvent.id, {
                                ambientEffects: {
                                  ...(editingEvent.ambientEffects ?? {}),
                                  lightingPreset: val || undefined,
                                },
                              });
                            }}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-[11px] text-white"
                          >
                            <option value="">Sin cambio</option>
                            {LIGHTING_LIST.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-800 p-4 text-[11px] text-slate-500">
                      Selecciona un evento de la lista para ajustar su tiempo, diálogo o fenómeno.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: EDITOR 3D */}
          {activeTab === 'editor' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(['arquitectura', 'naturaleza', 'objetos'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatalogCategory(cat)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] capitalize ${
                        catalogCategory === cat
                          ? 'border-violet-400 bg-violet-500/20 text-white'
                          : 'border-slate-700 bg-[#0c1120] text-slate-400'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onUndo}
                    disabled={!canUndo}
                    aria-label="Deshacer"
                    className="rounded-lg border border-slate-700 bg-[#0c1120] p-1.5 text-slate-300 disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onRedo}
                    disabled={!canRedo}
                    aria-label="Rehacer"
                    className="rounded-lg border border-slate-700 bg-[#0c1120] p-1.5 text-slate-300 disabled:opacity-40"
                  >
                    <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onCycleGridSnap}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0c1120] px-2 py-1 text-[11px] text-slate-200"
                  >
                    <Grid className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                    {gridSnap === 0 ? 'Libre' : `${gridSnap}m`}
                  </button>
                  <button
                    type="button"
                    onClick={onExportJSON}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0c1120] px-2 py-1 text-[11px] text-slate-200"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    JSON
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-[#0c1120] px-2 py-1 text-[11px] text-slate-200">
                    <Upload className="h-3 w-3" aria-hidden="true" />
                    Importar
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={onImportJSON}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Procedural Object Catalog */}
              <div className="flex flex-wrap gap-1.5">
                {PROCEDURAL_CATALOG.filter((c) => c.category === catalogCategory).map((entry) => (
                  <button
                    key={entry.kind}
                    type="button"
                    onClick={() => onAddObject(entry.kind)}
                    className="rounded-lg border border-slate-700/80 bg-[#0c1120] px-2.5 py-1 text-[11px] text-slate-200 hover:border-emerald-400 hover:text-white"
                  >
                    + {entry.label}
                  </button>
                ))}
              </div>

              {/* Reusable Characters & Animals from Memory Library */}
              {actorMemories.length > 0 && onPlaceMemoryActor && (
                <div className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-violet-200">
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Insertar personaje o animal guardado en tu Biblioteca
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {actorMemories.map((mem) => (
                      <button
                        key={mem.id}
                        type="button"
                        onClick={() => onPlaceMemoryActor(mem)}
                        className="rounded-lg border border-violet-400/50 bg-[#0c1120] px-2.5 py-1 text-[11px] text-violet-100 hover:bg-violet-500/20"
                      >
                        + {mem.name} ({mem.category === 'personas' ? 'Humano' : 'Animal'})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Object Inspector */}
              {selectedObj ? (
                <div className="grid gap-2 rounded-lg border border-emerald-500/40 bg-[#0b101d] p-2.5 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-200">{selectedObj.label}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={onDuplicateSelected}
                          aria-label="Duplicar"
                          className="rounded border border-slate-700 p-1 text-slate-300 hover:text-white"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={onDeleteSelected}
                          aria-label="Eliminar"
                          className="rounded border border-rose-500/40 p-1 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => onNudgeSelected(-0.5, 0, 0)}
                        className="rounded border border-slate-700 bg-[#070a13] py-1 text-[10px]"
                      >
                        -X
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeSelected(0, 0, -0.5)}
                        className="rounded border border-slate-700 bg-[#070a13] py-1 text-[10px]"
                      >
                        -Z
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeSelected(0.5, 0, 0)}
                        className="rounded border border-slate-700 bg-[#070a13] py-1 text-[10px]"
                      >
                        +X
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeSelected(0, 0.25, 0)}
                        className="rounded border border-slate-700 bg-[#070a13] py-1 text-[10px]"
                      >
                        +Y
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeSelected(0, 0, 0.5)}
                        className="rounded border border-slate-700 bg-[#070a13] py-1 text-[10px]"
                      >
                        +Z
                      </button>
                      <button
                        type="button"
                        onClick={() => onNudgeSelected(0, -0.25, 0)}
                        className="rounded border border-slate-700 bg-[#070a13] py-1 text-[10px]"
                      >
                        -Y
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] text-slate-400">
                      Escala ({selectedObj.scale.toFixed(2)}x)
                      <input
                        type="range"
                        min={0.4}
                        max={2.6}
                        step={0.05}
                        value={selectedObj.scale}
                        onChange={(e) => onUpdateSelected({ scale: Number(e.target.value) })}
                        className="w-full accent-emerald-400"
                      />
                    </label>
                    <label className="block text-[10px] text-slate-400">
                      Rotación ({Math.round((selectedObj.rotationY * 180) / Math.PI)}°)
                      <input
                        type="range"
                        min={-3.14}
                        max={3.14}
                        step={0.1}
                        value={selectedObj.rotationY}
                        onChange={(e) => onUpdateSelected({ rotationY: Number(e.target.value) })}
                        className="w-full accent-violet-400"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    {selectedObj.kind === 'personaje' ? (
                      <label className="block text-[10px] text-slate-400">
                        Animación base
                        <select
                          value={selectedObj.characterMeta?.animation ?? 'respirar'}
                          onChange={(e) =>
                            onUpdateSelected({
                              characterMeta: {
                                ...(selectedObj.characterMeta ?? {}),
                                animation: e.target.value as HumanAnimationType,
                              },
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-[11px] text-white"
                        >
                          {ALLOWED_HUMAN_ANIMATIONS.map((a) => (
                            <option key={a} value={a}>
                              {HUMAN_ANIMATION_LABELS[a]}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : selectedObj.kind === 'animal' ? (
                      <>
                        <label className="block text-[10px] text-slate-400">
                          Especie animal
                          <select
                            value={selectedObj.characterMeta?.animalProfile?.species ?? 'gato'}
                            onChange={(e) =>
                              onUpdateSelected({
                                characterMeta: {
                                  ...(selectedObj.characterMeta ?? {}),
                                  animalProfile: {
                                    primaryColor: '#c9ccd6',
                                    secondaryColor: '#6f7484',
                                    eyeColor: '#5eead4',
                                    sizeScale: 1,
                                    defaultBehavior: 'observar',
                                    ...(selectedObj.characterMeta?.animalProfile ?? {}),
                                    species: e.target.value as AnimalSpecies,
                                  },
                                },
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-[11px] text-white"
                          >
                            {(Object.keys(ANIMAL_SPECIES_LABELS) as AnimalSpecies[]).map((sp) => (
                              <option key={sp} value={sp}>
                                {ANIMAL_SPECIES_LABELS[sp]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-[10px] text-slate-400">
                          Comportamiento
                          <select
                            value={selectedObj.characterMeta?.animalBehavior ?? 'observar'}
                            onChange={(e) =>
                              onUpdateSelected({
                                characterMeta: {
                                  ...(selectedObj.characterMeta ?? {}),
                                  animalBehavior: e.target.value as AnimalBehaviorType,
                                },
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-[11px] text-white"
                          >
                            {(Object.keys(ANIMAL_BEHAVIOR_LABELS) as AnimalBehaviorType[]).map(
                              (bh) => (
                                <option key={bh} value={bh}>
                                  {ANIMAL_BEHAVIOR_LABELS[bh]}
                                </option>
                              )
                            )}
                          </select>
                        </label>
                      </>
                    ) : (
                      <label className="block text-[10px] text-slate-400">
                        Material
                        <select
                          value={selectedObj.materialPreset ?? ''}
                          onChange={(e) =>
                            onUpdateSelected({
                              materialPreset: (e.target.value as MaterialPresetId) || undefined,
                            })
                          }
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#070a13] px-2 py-1 text-[11px] text-white"
                        >
                          <option value="">Predeterminado</option>
                          {MATERIAL_LIST.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectObject(null)}
                      className="text-[10px] text-slate-400 hover:text-white"
                    >
                      Deseleccionar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Haz clic sobre cualquier objeto, personaje o animal en el escenario para editarlo ({objects.length} elementos activos).
                </p>
              )}
            </div>
          )}

          {/* TAB 4: ATMÓSFERA Y TERRENO */}
          {activeTab === 'atmosphere' && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-slate-400">Iluminación</span>
                <div className="flex flex-wrap gap-1">
                  {LIGHTING_LIST.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onChangeLighting(l.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        lightingPreset === l.id
                          ? 'border-violet-400 bg-violet-500/20 text-white'
                          : 'border-slate-700 bg-[#0c1120] text-slate-300'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                <span className="block pt-1 text-[11px] font-medium text-slate-400">Clima</span>
                <div className="flex flex-wrap gap-1">
                  {WEATHER_LIST.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onChangeWeather(w.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        weather === w.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-700 bg-[#0c1120] text-slate-300'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] text-slate-400">
                  Densidad de niebla ({fogDensity.toFixed(3)})
                  <input
                    type="range"
                    min={0.005}
                    max={0.055}
                    step={0.002}
                    value={fogDensity}
                    onChange={(e) => onChangeFogDensity(Number(e.target.value))}
                    className="w-full accent-violet-400"
                  />
                </label>
                <label className="block text-[11px] text-slate-400">
                  Altura luz principal ({sunElevation.toFixed(2)})
                  <input
                    type="range"
                    min={0.18}
                    max={1.35}
                    step={0.05}
                    value={sunElevation}
                    onChange={(e) => onChangeSunElevation(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </label>
                {onChangeGraphicsQuality && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">Calidad gráfica</span>
                    <select
                      value={graphicsQuality}
                      onChange={(e) => onChangeGraphicsQuality(e.target.value as GraphicsQuality)}
                      className="rounded border border-slate-700 bg-[#0c1120] px-2 py-1 text-[11px] text-white"
                    >
                      <option value="low">Móvil / Baja</option>
                      <option value="medium">Equilibrada</option>
                      <option value="high">Alta</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <span className="block text-[11px] font-medium text-slate-400">
                  Superficie del terreno
                </span>
                <div className="flex flex-wrap gap-1">
                  {SURFACE_LIST.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onChangeTerrain({ surfaceType: s.id })}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        terrain.surfaceType === s.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-700 bg-[#0c1120] text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <label className="block text-[11px] text-slate-400">
                  Relieve ({terrain.hillScale.toFixed(2)})
                  <input
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.1}
                    value={terrain.hillScale}
                    onChange={(e) => onChangeTerrain({ hillScale: Number(e.target.value) })}
                    className="w-full accent-emerald-400"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 5: FÍSICA ONÍRICA */}
          {activeTab === 'physics' && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PHYSICS_LABELS.map((item) => {
                const active = physics[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onTogglePhysics(item.key)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'border-violet-400 bg-violet-500/20 text-white'
                        : 'border-slate-800 bg-[#0b101d] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 6: AUDIO ESPACIAL Y VOCES (v0.4) */}
          {activeTab === 'audio' && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-300">
                    Paisaje sonoro ambiental
                  </span>
                  <button
                    type="button"
                    onClick={onToggleVoices}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                      voicesEnabled
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : 'border-slate-700 bg-[#0c1120] text-slate-400'
                    }`}
                  >
                    {voicesEnabled ? 'Voces activas' : 'Voces silenciadas'}
                  </button>
                </div>
                {onPrepareNeuralVoices && (
                  <div className="space-y-1 rounded-lg border border-violet-500/25 bg-violet-950/20 p-2">
                    <button
                      type="button"
                      onClick={onPrepareNeuralVoices}
                      className="w-full rounded-lg border border-violet-400/50 bg-violet-600/25 px-2.5 py-1.5 text-[11px] font-semibold text-violet-100"
                    >
                      Preparar voces neuronales (FER)
                    </button>
                    <p className="text-[10px] text-slate-400">
                      {neuralVoicesStatus ??
                        'Genera en tu dispositivo el audio de todos los diálogos y ajusta la duración de cada evento al audio real.'}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {SOUNDSCAPE_LIST.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => onChangeSoundscape(sc.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                        soundscapeType === sc.id
                          ? 'border-violet-400 bg-violet-500/25 text-white'
                          : 'border-slate-700 bg-[#0c1120] text-slate-300'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] leading-relaxed text-slate-400">
                  Audio espacial estéreo con atenuación por distancia y reverberación Web Audio.
                  Las voces utilizan síntesis local Web Speech API y se identifican siempre como
                  recreaciones vocales sintéticas.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {(
                  [
                    ['voices', 'Voces'],
                    ['ambient', 'Ambiente'],
                    ['music', 'Música'],
                    ['sfx', 'Efectos / Animales'],
                    ['reverb', 'Reverberación'],
                  ] as Array<[keyof AudioMixSettings, string]>
                ).map(([key, label]) => (
                  <label key={key} className="block text-[11px] text-slate-300">
                    <span className="flex justify-between">
                      <span>{label}</span>
                      <span className="font-mono text-slate-400">
                        {Math.round((audioMix[key] ?? 0.5) * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={audioMix[key] ?? 0.5}
                      onChange={(e) => onChangeAudioMix({ [key]: Number(e.target.value) })}
                      className="w-full accent-emerald-400"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: CÁMARA CINE */}
          {activeTab === 'cinema' && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-2">
                <span className="block text-[11px] font-medium text-slate-400">Lente / Encuadre</span>
                <div className="flex flex-wrap gap-1">
                  {FRAMING_PRESETS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSelectFraming(f.id, f.fov)}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        activeFraming === f.id
                          ? 'border-violet-400 bg-violet-500/20 text-white'
                          : 'border-slate-700 bg-[#0c1120] text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={onAddCameraBookmark}
                    className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-100"
                  >
                    + Cámara
                  </button>
                  <button
                    type="button"
                    onClick={onAddPOI}
                    className="rounded-lg border border-slate-700 bg-[#0c1120] px-2.5 py-1 text-[11px] text-slate-200"
                  >
                    + Punto ({pointsOfInterest.length})
                  </button>
                  <button
                    type="button"
                    onClick={onToggleTour}
                    disabled={cameraBookmarks.length < 2}
                    className="rounded-lg border border-violet-400/50 bg-violet-500/15 px-2.5 py-1 text-[11px] text-violet-100 disabled:opacity-40"
                  >
                    {tourPlaying ? 'Detener recorrido' : 'Recorrido'}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-slate-400">
                  Cámaras guardadas ({cameraBookmarks.length})
                </span>
                <div className="max-h-24 space-y-1 overflow-y-auto">
                  {cameraBookmarks.map((cam) => (
                    <div
                      key={cam.id}
                      className="flex items-center justify-between rounded border border-slate-800 bg-[#0b101d] px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToCamera(cam)}
                        className="truncate text-left text-[11px] text-slate-200 hover:text-white"
                      >
                        {cam.name} ({cam.fov}°)
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCamera(cam.id)}
                        aria-label={`Eliminar ${cam.name}`}
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={onCaptureFrame}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-medium text-emerald-100"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Capturar fotograma
                  </button>
                  {onSendToDirector && !isTestScenario && (
                    <button
                      type="button"
                      onClick={onSendToDirector}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/60 bg-violet-500/20 px-2.5 py-1.5 text-[11px] font-medium text-violet-100"
                    >
                      <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                      Enviar a Director
                    </button>
                  )}
                </div>
                {capturedFrames.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto">
                    {capturedFrames.slice(0, 4).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onDownloadFrame(f)}
                        title={`Descargar ${f.cameraName}`}
                        className="shrink-0 overflow-hidden rounded border border-slate-700"
                      >
                        <img
                          src={f.dataUrl}
                          alt={f.cameraName}
                          className="h-10 w-16 object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
