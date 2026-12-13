import React from 'react';
import { CheckCircle2, Sparkles, Wand2 } from 'lucide-react';
import type { ProvenanceType } from '../types/oniria';

interface ProvenanceLabelProps {
  type: ProvenanceType;
  compact?: boolean;
}

const PROVENANCE_CONFIG: Record<
  ProvenanceType,
  { label: string; shortLabel: string; colorClass: string; Icon: React.FC<{ className?: string }> }
> = {
  confirmed_memory: {
    label: 'Recuerdo confirmado por el usuario',
    shortLabel: 'Recuerdo confirmado',
    colorClass: 'text-emerald-300',
    Icon: CheckCircle2,
  },
  ai_inference: {
    label: 'Inferencia o interpretación de la IA',
    shortLabel: 'Inferencia IA',
    colorClass: 'text-violet-300',
    Icon: Sparkles,
  },
  fictional: {
    label: 'Contenido completamente ficticio',
    shortLabel: 'Contenido ficticio',
    colorClass: 'text-amber-300',
    Icon: Wand2,
  },
};

export const ProvenanceLabel: React.FC<ProvenanceLabelProps> = ({ type, compact = false }) => {
  const cfg = PROVENANCE_CONFIG[type];
  const Icon = cfg.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cfg.colorClass}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? cfg.shortLabel : cfg.label}</span>
    </span>
  );
};
