import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { DreamRecord, MemoryCategory, MemoryItem } from '../types/oniria';
import {
  CLASSIFICATION_LABELS,
  MEMORY_CATEGORIES,
  MEMORY_CATEGORY_LABELS,
  buildDreamAtlasGraph,
  type AtlasEdge,
  type AtlasNode,
} from '../utils/dreamLogic';

interface DreamAtlasViewProps {
  dreams: DreamRecord[];
  memories: MemoryItem[];
  onOpenDream: (dreamId: string) => void;
  onOpenLibrary: () => void;
}

export const DreamAtlasView: React.FC<DreamAtlasViewProps> = ({
  dreams,
  memories,
  onOpenDream,
  onOpenLibrary,
}) => {
  const [filter, setFilter] = useState<'all' | 'dream' | 'event' | MemoryCategory>('all');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [nodeOffsets, setNodeOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<
    | { mode: 'pan'; startX: number; startY: number; origX: number; origY: number }
    | { mode: 'node'; nodeId: string; startX: number; startY: number; origX: number; origY: number }
    | null
  >(null);

  const graph = useMemo(
    () => buildDreamAtlasGraph(dreams, memories, filter),
    [dreams, memories, filter]
  );

  const resolvedNodes = useMemo(
    () =>
      graph.nodes.map((n) => {
        const off = nodeOffsets[n.id];
        return off ? { ...n, x: n.x + off.x, y: n.y + off.y } : n;
      }),
    [graph.nodes, nodeOffsets]
  );

  const nodeMap = useMemo(() => new Map(resolvedNodes.map((n) => [n.id, n])), [resolvedNodes]);

  const selectedNode: AtlasNode | null = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;
  const selectedEdge: AtlasEdge | null = selectedEdgeId
    ? graph.edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  const recurringNodes = useMemo(
    () => resolvedNodes.filter((n) => n.isRecurring),
    [resolvedNodes]
  );

  const relatedDreamsForSelection = useMemo(() => {
    if (!selectedNode) return [];
    if (selectedNode.nodeType === 'dream' || selectedNode.nodeType === 'event') {
      return dreams.filter((d) => d.id === selectedNode.refId);
    }
    return dreams.filter((d) => d.memoryIds.includes(selectedNode.refId));
  }, [selectedNode, dreams]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-atlas-node="true"]')) return;
    dragStateRef.current = {
      mode: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: AtlasNode) => {
    e.stopPropagation();
    const off = nodeOffsets[node.id] ?? { x: 0, y: 0 };
    dragStateRef.current = {
      mode: 'node',
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: off.x,
      origY: off.y,
    };
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / zoom;
    const dy = (e.clientY - drag.startY) / zoom;
    if (drag.mode === 'pan') {
      setPan({ x: drag.origX + dx, y: drag.origY + dy });
    } else {
      setNodeOffsets((prev) => ({
        ...prev,
        [drag.nodeId]: { x: drag.origX + dx, y: drag.origY + dy },
      }));
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.12 : 0.12;
    setZoom((z) => Math.max(0.45, Math.min(2.4, Number((z + delta).toFixed(2)))));
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setNodeOffsets({});
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-4xl font-semibold text-white">Atlas Onírico</h1>
          <p className="mt-1 text-sm text-slate-400">
            Constelación dinámica de sueños, personas, lugares y acontecimientos construida con tus
            registros reales.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
            aria-label="Acercar atlas"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-[#0b1020] text-slate-200 hover:border-violet-400"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.2).toFixed(2))))}
            aria-label="Alejar atlas"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-[#0b1020] text-slate-200 hover:border-violet-400"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Restablecer vista del atlas"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0b1020] px-3 text-xs text-slate-200 hover:border-violet-400"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Centrar
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
            filter === 'all' ? 'bg-violet-600 text-white' : 'bg-[#0b1020] text-slate-400 hover:text-white'
          }`}
        >
          Todo el universo
        </button>
        <button
          type="button"
          onClick={() => setFilter('event')}
          className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
            filter === 'event' ? 'bg-violet-600 text-white' : 'bg-[#0b1020] text-slate-400 hover:text-white'
          }`}
        >
          Acontecimientos
        </button>
        {MEMORY_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
              filter === cat ? 'bg-violet-600 text-white' : 'bg-[#0b1020] text-slate-400 hover:text-white'
            }`}
          >
            {MEMORY_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {dreams.length === 0 && memories.length === 0 ? (
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b1020]/85 p-10 text-center space-y-3">
          <h2 className="font-editorial text-2xl text-white">El mapa espera tus primeros sueños</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            Cuando registres sueños y vincules personas, animales o lugares en la Biblioteca, el
            Atlas trazará automáticamente sus conexiones y elementos recurrentes.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Interactive Graph Canvas */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#070a15] lg:col-span-8">
            <div className="flex items-center justify-between border-b border-slate-800/70 px-4 py-2.5 text-xs text-slate-400">
              <span>Arrastra el fondo para desplazarte · Arrastra nodos para reorganizar</span>
              <span className="font-mono tabular-nums">
                {resolvedNodes.length} nodos · {graph.edges.length} conexiones · {Math.round(zoom * 100)}%
              </span>
            </div>

            <svg
              ref={svgRef}
              data-testid="dream-atlas-svg"
              viewBox="0 0 960 600"
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className="h-[460px] w-full cursor-grab touch-none active:cursor-grabbing sm:h-[540px]"
            >
              <defs>
                <radialGradient id="atlas-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#06070d" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width="960" height="600" fill="url(#atlas-glow)" />

              <g transform={`translate(${480 + pan.x * zoom}, ${300 + pan.y * zoom}) scale(${zoom}) translate(-480, -300)`}>
                {/* Edges */}
                {graph.edges.map((edge) => {
                  const s = nodeMap.get(edge.source);
                  const t = nodeMap.get(edge.target);
                  if (!s || !t) return null;
                  const isEdgeActive =
                    selectedEdgeId === edge.id ||
                    selectedNodeId === edge.source ||
                    selectedNodeId === edge.target;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={s.x}
                        y1={s.y}
                        x2={t.x}
                        y2={t.y}
                        stroke={
                          isEdgeActive
                            ? '#34d399'
                            : edge.status === 'suggested'
                              ? '#8b5cf6'
                              : '#64748b'
                        }
                        strokeOpacity={isEdgeActive ? 0.92 : edge.status === 'suggested' ? 0.62 : 0.58}
                        strokeWidth={isEdgeActive ? 2.4 : 1.4}
                        strokeDasharray={edge.status === 'suggested' ? '6 4' : undefined}
                      />
                      <line
                        x1={s.x}
                        y1={s.y}
                        x2={t.x}
                        y2={t.y}
                        stroke="transparent"
                        strokeWidth={14}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdgeId(edge.id);
                          setSelectedNodeId(null);
                        }}
                      />
                    </g>
                  );
                })}

                {/* Nodes */}
                {resolvedNodes.map((node) => {
                  const isSel = selectedNodeId === node.id;
                  const radius =
                    node.nodeType === 'dream'
                      ? Math.min(26, 15 + node.weight * 3)
                      : node.nodeType === 'memory'
                        ? Math.min(22, 11 + node.weight * 3)
                        : 9;
                  const fill =
                    node.nodeType === 'dream'
                      ? '#7c3aed'
                      : node.nodeType === 'memory'
                        ? node.isRecurring
                          ? '#10b981'
                          : '#334155'
                        : '#1e293b';
                  const stroke = isSel
                    ? '#f8fafc'
                    : node.isRecurring
                      ? '#6ee7b7'
                      : node.nodeType === 'dream'
                        ? '#c4b5fd'
                        : '#64748b';

                  return (
                    <g
                      key={node.id}
                      data-atlas-node="true"
                      transform={`translate(${node.x}, ${node.y})`}
                      onPointerDown={(e) => handleNodePointerDown(e, node)}
                      className="cursor-pointer"
                    >
                      {node.isRecurring && (
                        <circle r={radius + 6} fill="none" stroke="#34d399" strokeOpacity="0.35" strokeWidth="1.5" />
                      )}
                      <circle r={radius} fill={fill} stroke={stroke} strokeWidth={isSel ? 2.5 : 1.4} />
                      <text
                        y={radius + 15}
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize="11"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                        className="pointer-events-none select-none"
                      >
                        {node.label.length > 22 ? `${node.label.slice(0, 22)}…` : node.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-800/70 px-4 py-2.5 text-xs text-slate-400">
              <span>Violeta: Sueño</span>
              <span>Esmeralda con halo: Elemento recurrente (2+ apariciones)</span>
              <span>Línea continua: conexión confirmada · Discontinua: similitud sugerida</span>
            </div>
          </div>

          {/* Inspector Sidebar */}
          <aside className="space-y-5 rounded-2xl border border-slate-800/80 bg-[#0b1020]/90 p-5 lg:col-span-4">
            {selectedNode ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-slate-400">
                    {selectedNode.nodeType === 'dream'
                      ? 'Sueño'
                      : selectedNode.nodeType === 'memory'
                        ? `Recuerdo · ${MEMORY_CATEGORY_LABELS[selectedNode.category as MemoryCategory] ?? selectedNode.category}`
                        : 'Acontecimiento'}
                  </p>
                  <h2 className="mt-1 font-editorial text-2xl font-semibold text-white">
                    {selectedNode.label}
                  </h2>
                  {selectedNode.isRecurring && (
                    <p className="mt-1 text-xs font-medium text-emerald-300">
                      Elemento recurrente detectado en tu archivo
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Sueños relacionados ({relatedDreamsForSelection.length})
                  </h3>
                  {relatedDreamsForSelection.length === 0 ? (
                    <p className="text-xs text-slate-500">Sin sueños vinculados aún.</p>
                  ) : (
                    relatedDreamsForSelection.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onOpenDream(d.id)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-[#06070d]/80 px-3.5 py-2.5 text-left text-xs text-slate-200 hover:border-violet-500/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{d.title}</p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {d.date} · {CLASSIFICATION_LABELS[d.classification]}
                          </p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-violet-300" aria-hidden="true" />
                      </button>
                    ))
                  )}
                </div>

                {selectedNode.nodeType === 'memory' && (
                  <button
                    type="button"
                    onClick={onOpenLibrary}
                    className="min-h-[42px] w-full rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                  >
                    Ver ficha en Biblioteca de Recuerdos
                  </button>
                )}
              </div>
            ) : selectedEdge ? (
              <div className="space-y-3">
                <p className={`text-xs font-medium ${selectedEdge.status === 'suggested' ? 'text-violet-300' : 'text-emerald-300'}`}>
                  {selectedEdge.status === 'suggested'
                    ? 'Similitud sugerida'
                    : 'Conexión confirmada'}
                </p>
                <h2 className="font-editorial text-2xl font-semibold text-white">
                  {nodeMap.get(selectedEdge.source)?.label} ↔{' '}
                  {nodeMap.get(selectedEdge.target)?.label}
                </h2>
                <p className="text-xs text-slate-400">Tipo de vínculo: {selectedEdge.relation}</p>
                {selectedEdge.reasons && selectedEdge.reasons.length > 0 && (
                  <div className="space-y-1 border-t border-slate-800 pt-2.5">
                    <p className="text-[11px] font-semibold text-slate-300">Motivos detectados</p>
                    <ul className="space-y-1 text-xs text-slate-400">
                      {selectedEdge.reasons.map((reason, idx) => (
                        <li key={idx}>• {reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="font-editorial text-2xl font-semibold text-white">
                  Inspector del Atlas
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  Pulsa sobre cualquier nodo o línea de conexión para consultar los sueños
                  relacionados y explorar cómo se entrelaza tu universo onírico.
                </p>
                <div className="border-t border-slate-800 pt-4">
                  <h3 className="text-xs font-semibold text-emerald-300">
                    Elementos recurrentes ({recurringNodes.length})
                  </h3>
                  {recurringNodes.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Cuando un personaje, lugar u objeto aparezca en 2 o más sueños, se destacará
                      aquí automáticamente.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {recurringNodes.map((rn) => (
                        <li key={rn.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(rn.id)}
                            className="w-full rounded-lg border border-slate-800 bg-[#06070d]/70 px-3 py-2 text-left text-xs text-slate-200 hover:border-emerald-500/50"
                          >
                            {rn.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
