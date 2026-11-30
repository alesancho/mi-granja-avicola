import React from 'react';
import { AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { SemaforoEstado } from '../../types/farm';
import { formatNumber } from '../../utils/formatters';

interface TrafficBadgeProps {
  estado: SemaforoEstado;
  cumplimientoPct?: number | null;
  compact?: boolean;
  hasGuide?: boolean;
}

export const TrafficBadge: React.FC<TrafficBadgeProps> = ({
  estado,
  cumplimientoPct,
  compact = false,
  hasGuide,
}) => {
  const pctStr =
    cumplimientoPct !== null && cumplimientoPct !== undefined
      ? `${cumplimientoPct > 0 ? '+' : ''}${formatNumber(cumplimientoPct, 1)} %`
      : null;

  if (estado === 'verde') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#EAF5EB] px-2.5 py-1 text-[13px] font-bold text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC] whitespace-nowrap">
        <CheckCircle2
          className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#7CD481]"
          strokeWidth={2}
        />
        <span>{compact ? pctStr ?? 'Cumple guía' : `Cumple guía${pctStr ? ` (${pctStr})` : ''}`}</span>
      </span>
    );
  }

  if (estado === 'amarillo') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#FFF1D6] px-2.5 py-1 text-[13px] font-bold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D] whitespace-nowrap">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#8A5300] dark:text-[#FFD27D]" strokeWidth={2} />
        <span>{compact ? pctStr ?? 'Atención' : `Atención${pctStr ? ` (${pctStr})` : ''}`}</span>
      </span>
    );
  }

  if (estado === 'rojo') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#FDECEB] px-2.5 py-1 text-[13px] font-bold text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6] whitespace-nowrap">
        <XCircle
          className="h-4 w-4 shrink-0 text-[#B3261E] dark:text-[#F27C74]"
          strokeWidth={2}
        />
        <span>{compact ? pctStr ?? 'Bajo guía' : `Bajo guía${pctStr ? ` (${pctStr})` : ''}`}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#FFF1D6] px-2.5 py-1 text-[13px] font-semibold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D] whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      <span>{hasGuide ? 'Esperando datos' : 'Sin guía'}</span>
    </span>
  );
};
