import React from 'react';
import { AlertCircle, CheckCircle2, Minus, XCircle } from 'lucide-react';
import { SemaforoEstado } from '../../types/farm';
import { formatNumber } from '../../utils/formatters';

interface TrafficBadgeProps {
  estado: SemaforoEstado;
  cumplimientoPct?: number | null;
  compact?: boolean;
}

export const TrafficBadge: React.FC<TrafficBadgeProps> = ({
  estado,
  cumplimientoPct,
  compact = false,
}) => {
  const pctStr =
    cumplimientoPct !== null && cumplimientoPct !== undefined
      ? `${cumplimientoPct > 0 ? '+' : ''}${formatNumber(cumplimientoPct, 1)} %`
      : null;

  if (estado === 'verde') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3F6B23] dark:text-[#82B95C] whitespace-nowrap">
        <CheckCircle2
          className="h-4 w-4 shrink-0 text-[#5B8C3A] dark:text-[#82B95C]"
          strokeWidth={2.25}
        />
        <span>{compact ? pctStr ?? 'Cumple' : `Cumple guía${pctStr ? ` (${pctStr})` : ''}`}</span>
      </span>
    );
  }

  if (estado === 'amarillo') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8A5400] dark:text-[#F7BC46] whitespace-nowrap">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#D98D0B] dark:text-[#F7BC46]" strokeWidth={2.25} />
        <span>{compact ? pctStr ?? '0 a -5 %' : `Atención${pctStr ? ` (${pctStr})` : ''}`}</span>
      </span>
    );
  }

  if (estado === 'rojo') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C8372D] dark:text-[#E66358] whitespace-nowrap">
        <XCircle
          className="h-4 w-4 shrink-0 text-[#C8372D] dark:text-[#E66358]"
          strokeWidth={2.25}
        />
        <span>{compact ? pctStr ?? '< -5 %' : `Bajo guía${pctStr ? ` (${pctStr})` : ''}`}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6] whitespace-nowrap">
      <Minus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
      <span>Sin guía</span>
    </span>
  );
};
