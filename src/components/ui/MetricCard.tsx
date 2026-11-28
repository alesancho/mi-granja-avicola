import React from 'react';
import { SemaforoEstado } from '../../types/farm';
import { EggTrayProgressBar } from './FarmIllustrations';
import { TrafficBadge } from './TrafficBadge';

interface MetricCardProps {
  title: string;
  value: string;
  subtitle?: string;
  guideLine?: string;
  semaforo?: {
    estado: SemaforoEstado;
    cumplimientoPct?: number | null;
  };
  trayPercent?: {
    value: number;
    tone?: 'verde' | 'amarillo' | 'rojo' | 'yema';
    label?: string;
  };
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  guideLine,
  semaforo,
  trayPercent,
}) => {
  const surfaceAccent =
    semaforo?.estado === 'rojo'
      ? 'border-[#C8372D]/60 bg-[#FDECEA]/60 dark:border-[#E66358]/60 dark:bg-[#49201C]'
      : semaforo?.estado === 'amarillo'
      ? 'border-[#F2A81D] bg-[#FEF4DA]/70 dark:border-[#F7BC46]/70 dark:bg-[#473317]'
      : 'border-[#DCC3A1] bg-[#FFFDF7] dark:border-[#5C402D] dark:bg-[#33231A]';

  return (
    <div
      className={`flex flex-col justify-between rounded-[20px] border p-4 shadow-[0_2px_8px_rgba(59,35,20,0.04)] dark:shadow-none ${surfaceAccent}`}
    >
      <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">{title}</p>

      <div className="mt-2">
        <p className="font-display tabular-nums-mono text-2xl font-extrabold tracking-tight text-[#3B2314] dark:text-[#FFF4E2]">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6] tabular-nums">
            {subtitle}
          </p>
        )}
      </div>

      {trayPercent && (
        <div className="mt-3">
          <EggTrayProgressBar
            percent={trayPercent.value}
            tone={trayPercent.tone}
            label={trayPercent.label}
          />
        </div>
      )}

      {(guideLine || semaforo) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8D6BC] pt-2.5 dark:border-[#5C402D]">
          {guideLine ? (
            <span className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6] tabular-nums">
              {guideLine}
            </span>
          ) : (
            <span />
          )}
          {semaforo && (
            <TrafficBadge
              estado={semaforo.estado}
              cumplimientoPct={semaforo.cumplimientoPct}
              compact
            />
          )}
        </div>
      )}
    </div>
  );
};
