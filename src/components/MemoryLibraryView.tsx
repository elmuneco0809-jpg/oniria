import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ImagePlus, Plus, Save, Search, Trash2, X } from 'lucide-react';
import type {
  AnimalProfile,
  DreamRecord,
  EntityOriginType,
  HumanAppearanceProfile,
  MemoryCategory,
  MemoryItem,
  ProvenanceType,
  ReferenceImage,
  VoiceIdentityProfile,
} from '../types/oniria';
import {
  MEMORY_CATEGORIES,
  MEMORY_CATEGORY_LABELS,
  generateId,
  getMemoryAppearances,
} from '../utils/dreamLogic';
import { compressImageFile } from '../utils/imageCompression';
import { ProvenanceLabel } from './ProvenanceLabel';
import { CharacterProfileEditor } from './CharacterProfileEditor';
import { CartoonCharacterEditor } from './CartoonCharacterEditor';
import type { CartoonCharacterProfile } from '../engine2d/types';
import { createDefaultCartoonCharacter } from '../engine2d/demoProduction';

interface MemoryLibraryViewProps {
  memories: MemoryItem[];
  dreams: DreamRecord[];
  compressPhotos?: boolean;
  onSaveMemory: (memory: MemoryItem) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onMergeMemories?: (primaryId: string, duplicateId: string) => Promise<void>;
  onOpenDream: (dreamId: string) => void;
  onRequestAIConsent?: (action: () => Promise<void>) => void;
}

export const MemoryLibraryView: React.FC<MemoryLibraryViewProps> = ({
  memories,
  dreams,
  compressPhotos = true,
  onSaveMemory,
  onDeleteMemory,
  onMergeMemories,
  onOpenDream,
  onRequestAIConsent,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | MemoryCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(memories[0]?.id ?? null);
  const [isCreating, setIsCreating] = useState<boolean>(memories.length === 0);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('personas');
  const [description, setDescription] = useState('');
  const [visualContinuityNotes, setVisualContinuityNotes] = useState('');
  const [provenance, setProvenance] = useState<ProvenanceType>('confirmed_memory');
  const [entityOrigin, setEntityOrigin] = useState<EntityOriginType>('desconocido');
  const [nicknamesText, setNicknamesText] = useState('');
  const [relationship, setRelationship] = useState('');
  const [physicalDescription, setPhysicalDescription] = useState('');
  const [spatialLayout, setSpatialLayout] = useState('');
  const [furnitureNotes, setFurnitureNotes] = useState('');
  const [architectureNotes, setArchitectureNotes] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [confirmMerge, setConfirmMerge] = useState(false);
  const [referenceImages, setReferenceImages] = useState<ReferenceImage[]>([]);
  const [characterProfile, setCharacterProfile] = useState<HumanAppearanceProfile | undefined>(
    undefined
  );
  const [animalProfile, setAnimalProfile] = useState<AnimalProfile | undefined>(undefined);
  const [voiceIdentity, setVoiceIdentity] = useState<VoiceIdentityProfile | undefined>(undefined);
  const [cartoonCharacter, setCartoonCharacter] = useState<CartoonCharacterProfile | undefined>(
    undefined
  );
  const [characterVisualTab, setCharacterVisualTab] = useState<'cartoon2d' | 'model3d'>('cartoon2d');
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedMemory = useMemo(
    () => memories.find((m) => m.id === selectedId) ?? null,
    [memories, selectedId]
  );

  const filteredMemories = useMemo(() => {
    return memories.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.visualContinuityNotes.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [memories, categoryFilter, search]);

  const appearances = useMemo(
    () => (selectedMemory ? getMemoryAppearances(selectedMemory.id, dreams) : []),
    [selectedMemory, dreams]
  );

  const coOccurringMemories = useMemo(() => {
    if (!selectedMemory || appearances.length === 0) return [];
    const counts = new Map<string, number>();
    for (const d of appearances) {
      for (const mId of d.memoryIds) {
        if (mId !== selectedMemory.id) {
          counts.set(mId, (counts.get(mId) ?? 0) + 1);
        }
      }
    }
    return memories
      .filter((m) => counts.has(m.id))
      .map((m) => ({ memory: m, sharedDreams: counts.get(m.id)! }))
      .sort((a, b) => b.sharedDreams - a.sharedDreams);
  }, [selectedMemory, appearances, memories]);

  const loadIntoForm = (mem: MemoryItem) => {
    setIsCreating(false);
    setSelectedId(mem.id);
    setName(mem.name);
    setCategory(mem.category);
    setDescription(mem.description);
    setVisualContinuityNotes(mem.visualContinuityNotes);
    setProvenance(mem.provenance);
    setEntityOrigin(mem.entityOrigin ?? 'desconocido');
    setNicknamesText((mem.nicknames ?? []).join(', '));
    setRelationship(mem.relationship ?? '');
    setPhysicalDescription(mem.physicalDescription ?? '');
    setSpatialLayout(mem.spatialLayout ?? '');
    setFurnitureNotes(mem.furnitureNotes ?? '');
    setArchitectureNotes(mem.architectureNotes ?? '');
    setMergeTargetId('');
    setConfirmMerge(false);
    setReferenceImages([...mem.referenceImages]);
    setCharacterProfile(mem.characterProfile);
    setAnimalProfile(mem.animalProfile);
    setVoiceIdentity(mem.voiceIdentity);
    setCartoonCharacter(mem.cartoonCharacter);
    setError(null);
    setSavedNotice(null);
    setConfirmDelete(false);
  };

  const startNew = () => {
    setIsCreating(true);
    setSelectedId(null);
    setName('');
    setCategory(categoryFilter === 'all' ? 'personas' : categoryFilter);
    setDescription('');
    setVisualContinuityNotes('');
    setProvenance('confirmed_memory');
    setEntityOrigin('desconocido');
    setNicknamesText('');
    setRelationship('');
    setPhysicalDescription('');
    setSpatialLayout('');
    setFurnitureNotes('');
    setArchitectureNotes('');
    setMergeTargetId('');
    setConfirmMerge(false);
    setReferenceImages([]);
    setCharacterProfile(undefined);
    setAnimalProfile(undefined);
    setVoiceIdentity(undefined);
    setCartoonCharacter(undefined);
    setError(null);
    setSavedNotice(null);
    setConfirmDelete(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, { enabled: compressPhotos });
      if (!dataUrl) return;
      setReferenceImages((prev) => [
        ...prev,
        {
          id: generateId('mimg'),
          name: file.name,
          dataUrl,
          addedAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setError('No se pudo procesar la fotografía seleccionada.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    if (!name.trim()) {
      setError('Escribe el nombre del recuerdo o elemento recurrente.');
      return;
    }
    const now = new Date().toISOString();
    const parsedNicknames = nicknamesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const permanentFields = {
      entityOrigin,
      nicknames: parsedNicknames.length > 0 ? parsedNicknames : undefined,
      relationship: relationship.trim() || undefined,
      physicalDescription: physicalDescription.trim() || undefined,
      spatialLayout: spatialLayout.trim() || undefined,
      furnitureNotes: furnitureNotes.trim() || undefined,
      architectureNotes: architectureNotes.trim() || undefined,
    };
    const record: MemoryItem =
      isCreating || !selectedMemory
        ? {
            id: generateId('mem'),
            name: name.trim(),
            category,
            description: description.trim(),
            visualContinuityNotes: visualContinuityNotes.trim(),
            referenceImages,
            provenance,
            ...permanentFields,
            characterProfile: category === 'personas' ? characterProfile : undefined,
            animalProfile: category === 'animales' ? animalProfile : undefined,
            voiceIdentity: category === 'personas' ? voiceIdentity : undefined,
            cartoonCharacter:
              category === 'personas' && cartoonCharacter
                ? { ...cartoonCharacter, name: name.trim() }
                : undefined,
            createdAt: now,
            updatedAt: now,
          }
        : {
            ...selectedMemory,
            name: name.trim(),
            category,
            description: description.trim(),
            visualContinuityNotes: visualContinuityNotes.trim(),
            referenceImages,
            provenance,
            ...permanentFields,
            characterProfile: category === 'personas' ? characterProfile : undefined,
            animalProfile: category === 'animales' ? animalProfile : undefined,
            voiceIdentity: category === 'personas' ? voiceIdentity : undefined,
            cartoonCharacter:
              category === 'personas' && cartoonCharacter
                ? { ...cartoonCharacter, name: name.trim(), linkedMemoryId: selectedMemory.id }
                : undefined,
            updatedAt: now,
          };

    await onSaveMemory(record);
    setIsCreating(false);
    setSelectedId(record.id);
    setSavedNotice('Ficha guardada y disponible para reutilizar en todos tus sueños y escenas.');
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">
            Biblioteca de Recuerdos
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Base de datos relacional de personas, animales, espacios y fenómenos recurrentes con
            fotografías reutilizables.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nueva ficha de recuerdo
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Categorías de recuerdos">
        <button
          type="button"
          role="tab"
          aria-selected={categoryFilter === 'all'}
          onClick={() => setCategoryFilter('all')}
          className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors ${
            categoryFilter === 'all'
              ? 'bg-violet-600 text-white'
              : 'bg-[#0b1020] text-slate-400 hover:text-slate-100'
          }`}
        >
          Todas ({memories.length})
        </button>
        {MEMORY_CATEGORIES.map((cat) => {
          const count = memories.filter((m) => m.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-violet-600 text-white'
                  : 'bg-[#0b1020] text-slate-400 hover:text-slate-100'
              }`}
            >
              {MEMORY_CATEGORY_LABELS[cat]}{' '}
              <span className="font-mono opacity-75 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Elements List */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en la biblioteca…"
              aria-label="Buscar en biblioteca de recuerdos"
              className="min-h-[44px] w-full rounded-xl border border-slate-800 bg-[#0b1020] pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {filteredMemories.length === 0 ? (
            <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/70 p-6 text-center">
              <p className="text-sm text-slate-300">
                {memories.length === 0
                  ? 'La biblioteca está vacía.'
                  : 'No hay elementos en esta categoría.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Crea fichas aquí o vincúlalas directamente al registrar un sueño.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredMemories.map((mem) => {
                const count = getMemoryAppearances(mem.id, dreams).length;
                const active = !isCreating && selectedId === mem.id;
                return (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => loadIntoForm(mem)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-emerald-500/60 bg-[#111830]'
                        : 'border-slate-800/80 bg-[#0b1020]/85 hover:border-slate-700'
                    }`}
                  >
                    {mem.referenceImages[0] ? (
                      <img
                        src={mem.referenceImages[0].dataUrl}
                        alt={mem.name}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover border border-slate-700"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#06070d] font-editorial text-lg text-violet-300">
                        {mem.name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-100">{mem.name}</p>
                      <p className="text-xs text-slate-400">
                        {MEMORY_CATEGORY_LABELS[mem.category]} ·{' '}
                        <span className="font-mono tabular-nums">
                          {count} {count === 1 ? 'aparición' : 'apariciones'}
                        </span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Editable Sheet + Appearances */}
        <section className="space-y-6 rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-6 lg:col-span-8">
          <form onSubmit={handleSave} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-white">
                  {isCreating ? 'Nueva ficha relacional' : name || 'Editar ficha'}
                </h2>
                <div className="mt-1">
                  <ProvenanceLabel type={provenance} />
                </div>
              </div>
              <select
                value={provenance}
                onChange={(e) => setProvenance(e.target.value as ProvenanceType)}
                aria-label="Procedencia del elemento"
                className="min-h-[40px] rounded-lg border border-slate-700 bg-[#06070d] px-3 text-xs text-slate-200"
              >
                <option value="confirmed_memory">Recuerdo confirmado</option>
                <option value="ai_inference">Inferencia automática</option>
                <option value="fictional">Contenido ficticio</option>
              </select>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}
            {savedNotice && (
              <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
                {savedNotice}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="mem-name" className="block text-xs font-medium text-slate-300">
                  Nombre
                </label>
                <input
                  id="mem-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Casa de la abuela, Gato negro, Torre de cristal…"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#06070d] px-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="mem-category" className="block text-xs font-medium text-slate-300">
                  Categoría
                </label>
                <select
                  id="mem-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-700/80 bg-[#06070d] px-3 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  {MEMORY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {MEMORY_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="mem-desc" className="block text-xs font-medium text-slate-300">
                Descripción y significado personal
              </label>
              <textarea
                id="mem-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Cómo suele aparecer, qué sensaciones despierta o qué papel cumple en tus sueños…"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#06070d] p-3.5 text-sm text-slate-200 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mem-continuity" className="block text-xs font-medium text-slate-300">
                Notas de continuidad visual (para el Director Cinematográfico)
              </label>
              <textarea
                id="mem-continuity"
                rows={2}
                value={visualContinuityNotes}
                onChange={(e) => setVisualContinuityNotes(e.target.value)}
                placeholder="Vestimenta habitual, rasgos físicos, materiales arquitectónicos, colores o iluminación característica…"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#06070d] p-3.5 text-sm text-slate-200 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            {/* v0.5.1 Permanent Memory Fields */}
            <div className="space-y-3 rounded-xl border border-slate-800/80 bg-[#06070d]/60 p-4">
              <p className="text-xs font-semibold text-emerald-300">
                Memoria permanente de ONIRIA (identidad y continuidad)
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="mem-origin" className="block text-[11px] font-medium text-slate-400">
                    Origen
                  </label>
                  <select
                    id="mem-origin"
                    value={entityOrigin}
                    onChange={(e) => setEntityOrigin(e.target.value as EntityOriginType)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-2.5 text-xs text-slate-100"
                  >
                    <option value="real">Real (vida cotidiana)</option>
                    <option value="ficticio">Ficticio / onírico</option>
                    <option value="ambiguo">Ambiguo (pendiente de confirmar)</option>
                    <option value="desconocido">No especificado</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="mem-nicknames" className="block text-[11px] font-medium text-slate-400">
                    Apodos o variantes (separados por coma)
                  </label>
                  <input
                    id="mem-nicknames"
                    type="text"
                    value={nicknamesText}
                    onChange={(e) => setNicknamesText(e.target.value)}
                    placeholder="Ej. Mi hermana, Ana, la casa vieja…"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-2.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label htmlFor="mem-relation" className="block text-[11px] font-medium text-slate-400">
                    Relación o rol
                  </label>
                  <input
                    id="mem-relation"
                    type="text"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="Ej. Familia, mascota, hogar infantil…"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-2.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </div>

              {(category === 'personas' || category === 'animales') && (
                <div>
                  <label htmlFor="mem-physical" className="block text-[11px] font-medium text-slate-400">
                    Rasgos físicos / vestimenta base recordada
                  </label>
                  <input
                    id="mem-physical"
                    type="text"
                    value={physicalDescription}
                    onChange={(e) => setPhysicalDescription(e.target.value)}
                    placeholder="Ej. Cabello castaño ondulado, camiseta morada con lobo, ojos oscuros…"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-3 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              )}

              {(category === 'casas' || category === 'ciudades' || category === 'naturaleza') && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="mem-spatial" className="block text-[11px] font-medium text-slate-400">
                      Distribución espacial
                    </label>
                    <input
                      id="mem-spatial"
                      type="text"
                      value={spatialLayout}
                      onChange={(e) => setSpatialLayout(e.target.value)}
                      placeholder="Ej. Patio central, pasillo largo…"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-2.5 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="mem-furniture" className="block text-[11px] font-medium text-slate-400">
                      Mobiliario habitual
                    </label>
                    <input
                      id="mem-furniture"
                      type="text"
                      value={furnitureNotes}
                      onChange={(e) => setFurnitureNotes(e.target.value)}
                      placeholder="Ej. Bancos de madera, mesa blanca…"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-2.5 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="mem-arch" className="block text-[11px] font-medium text-slate-400">
                      Arquitectura y materiales
                    </label>
                    <input
                      id="mem-arch"
                      type="text"
                      value={architectureNotes}
                      onChange={(e) => setArchitectureNotes(e.target.value)}
                      placeholder="Ej. Vitropiso blanco, paredes lisas…"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-700/80 bg-[#0b1020] px-2.5 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* v0.5 2D Cartoon + v0.4 3D Character / Animal & Voice Identity Profile */}
            {category === 'personas' && (
              <div className="space-y-3 border-t border-slate-800/80 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Perfil visual reutilizable del personaje
                  </span>
                  <div className="flex rounded-lg border border-slate-800 bg-[#06070d] p-0.5">
                    <button
                      type="button"
                      onClick={() => setCharacterVisualTab('cartoon2d')}
                      className={`min-h-[34px] rounded-md px-3 text-xs font-medium ${
                        characterVisualTab === 'cartoon2d'
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Perfil 2D Cartoon
                    </button>
                    <button
                      type="button"
                      onClick={() => setCharacterVisualTab('model3d')}
                      className={`min-h-[34px] rounded-md px-3 text-xs font-medium ${
                        characterVisualTab === 'model3d'
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Perfil 3D y Voz
                    </button>
                  </div>
                </div>

                {characterVisualTab === 'cartoon2d' ? (
                  cartoonCharacter ? (
                    <CartoonCharacterEditor
                      compact
                      value={cartoonCharacter}
                      onChange={setCartoonCharacter}
                    />
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#06070d]/80 p-4">
                      <p className="text-xs text-slate-400">
                        Crea un avatar 2D en estilo ONIRIA Cartoon Style para usar a esta persona en
                        animaciones 2D y Dream to Cartoon.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setCartoonCharacter(
                            createDefaultCartoonCharacter(name.trim() || 'Personaje', selectedId ?? undefined)
                          )
                        }
                        className="min-h-[38px] rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        Activar personaje 2D
                      </button>
                    </div>
                  )
                ) : (
                  <CharacterProfileEditor
                    mode="human"
                    actorName={name}
                    humanProfile={characterProfile}
                    animalProfile={animalProfile}
                    voiceIdentity={voiceIdentity}
                    onChangeHuman={setCharacterProfile}
                    onChangeAnimal={setAnimalProfile}
                    onChangeVoice={setVoiceIdentity}
                    onRequestAIConsent={onRequestAIConsent}
                  />
                )}
              </div>
            )}

            {category === 'animales' && (
              <CharacterProfileEditor
                mode="animal"
                actorName={name}
                humanProfile={characterProfile}
                animalProfile={animalProfile}
                voiceIdentity={voiceIdentity}
                onChangeHuman={setCharacterProfile}
                onChangeAnimal={setAnimalProfile}
                onChangeVoice={setVoiceIdentity}
                onRequestAIConsent={onRequestAIConsent}
              />
            )}

            {/* Reusable Reference Photos */}
            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Fotografías de referencia reutilizables
                </span>
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs text-slate-200 hover:border-emerald-400">
                  <ImagePlus className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>Subir fotografía</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="sr-only" />
                </label>
              </div>
              {referenceImages.length > 0 ? (
                <div className="flex flex-wrap gap-3">
                  {referenceImages.map((img) => (
                    <div key={img.id} className="relative w-28">
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="h-20 w-28 rounded-lg border border-slate-700 object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Eliminar fotografía ${img.name}`}
                        onClick={() =>
                          setReferenceImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-black/75 text-white hover:bg-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Las fotografías que subas aquí se vincularán automáticamente a todos los sueños y
                  guiones donde aparezca este elemento.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
              <div>
                {!isCreating && selectedMemory && (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-rose-300">¿Eliminar esta ficha?</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteMemory(selectedMemory.id);
                          startNew();
                        }}
                        className="min-h-[38px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[38px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-xs text-rose-300/80 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Eliminar ficha
                    </button>
                  )
                )}
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                Guardar ficha
              </button>
            </div>
          </form>

          {/* Appearance History & Connections */}
          {!isCreating && selectedMemory && (
            <div className="grid gap-5 border-t border-slate-800/80 pt-5 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-emerald-300">
                  Historial de apariciones ({appearances.length})
                </h3>
                {appearances.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Aún no está vinculado a ningún sueño registrado.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {appearances.map((d) => (
                      <li key={d.id}>
                        <button
                          type="button"
                          onClick={() => onOpenDream(d.id)}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#06070d]/70 px-3 py-2 text-left text-xs text-slate-200 hover:border-violet-500/50"
                        >
                          <span className="truncate">{d.title}</span>
                          <span className="ml-2 flex shrink-0 items-center gap-1 font-mono text-[11px] text-slate-400 tabular-nums">
                            {d.date}
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-violet-300">
                  Conexiones con otros recuerdos ({coOccurringMemories.length})
                </h3>
                {coOccurringMemories.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Las conexiones aparecen cuando dos elementos comparten uno o más sueños.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {coOccurringMemories.map(({ memory, sharedDreams }) => (
                      <li key={memory.id}>
                        <button
                          type="button"
                          onClick={() => loadIntoForm(memory)}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#06070d]/70 px-3 py-2 text-left text-xs text-slate-200 hover:border-emerald-500/50"
                        >
                          <span>
                            {memory.name}{' '}
                            <span className="text-slate-500">
                              · {MEMORY_CATEGORY_LABELS[memory.category]}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
                            {sharedDreams} {sharedDreams === 1 ? 'sueño' : 'sueños'}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Dream Variations History */}
              {selectedMemory.dreamVariations && selectedMemory.dreamVariations.length > 0 && (
                <div className="sm:col-span-2 rounded-xl border border-slate-800/80 bg-[#06070d]/60 p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-amber-300">
                    Variaciones oníricas registradas ({selectedMemory.dreamVariations.length})
                  </h3>
                  <ul className="space-y-1.5">
                    {selectedMemory.dreamVariations.map((v, i) => (
                      <li
                        key={`${v.dreamId}-${i}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b1020]/70 px-3 py-2 text-xs text-slate-200"
                      >
                        <span>{v.variationNote}</span>
                        <button
                          type="button"
                          onClick={() => onOpenDream(v.dreamId)}
                          className="font-mono text-[11px] text-violet-300 hover:text-violet-200"
                        >
                          {v.recordedAt.slice(0, 10)} · Ver sueño
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Authorized Duplicate Merge */}
              {onMergeMemories && memories.length > 1 && (
                <div className="sm:col-span-2 rounded-xl border border-slate-800/80 bg-[#06070d]/60 p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-200">
                    Fusionar ficha duplicada (con tu autorización)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Combina otra ficha duplicada dentro de «{selectedMemory.name}», conservando sus
                    apodos, fotografías, variaciones y enlaces en todos los sueños.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Seleccionar ficha duplicada para fusionar"
                      value={mergeTargetId}
                      onChange={(e) => {
                        setMergeTargetId(e.target.value);
                        setConfirmMerge(false);
                      }}
                      className="min-h-[40px] flex-1 rounded-lg border border-slate-700 bg-[#0b1020] px-3 text-xs text-slate-200"
                    >
                      <option value="">Selecciona una ficha duplicada…</option>
                      {memories
                        .filter((m) => m.id !== selectedMemory.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({MEMORY_CATEGORY_LABELS[m.category]})
                          </option>
                        ))}
                    </select>
                    {mergeTargetId && !confirmMerge && (
                      <button
                        type="button"
                        onClick={() => setConfirmMerge(true)}
                        className="min-h-[40px] rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
                      >
                        Fusionar en esta ficha
                      </button>
                    )}
                    {mergeTargetId && confirmMerge && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await onMergeMemories(selectedMemory.id, mergeTargetId);
                            setMergeTargetId('');
                            setConfirmMerge(false);
                            setSavedNotice('Fichas fusionadas correctamente conservando todos los vínculos.');
                          }}
                          className="min-h-[40px] rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-500"
                        >
                          Confirmar fusión
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmMerge(false)}
                          className="min-h-[40px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
