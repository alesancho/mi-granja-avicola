import React from 'react';
import { SemaforoEstado } from '../../types/farm';
import { EggTrayProgressBar } from './FarmIllustrations';
import { TrafficBadge } from './TrafficBadge';

interface MetricCardProps {
  title: string;
  value: string;
  subtitle?: string;
  guideLine?: string;
  hasGuide?: boolean;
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
  hasGuide,
  semaforo,
  trayPercent,
}) => {
  const surfaceAccent =
    semaforo?.estado === 'rojo'
      ? 'border-[#B3261E] bg-[#FFFFFF] dark:border-[#F27C74] dark:bg-[#261B12]'
      : semaforo?.estado === 'amarillo'
      ? 'border-[#E5B85C] bg-[#FFFFFF] dark:border-[#F5B536] dark:bg-[#261B12]'
      : 'border-[#E8D9B8] bg-[#FFFFFF] dark:border-[#4A3625] dark:bg-[#261B12]';

  const isEmptyPlaceholder = value === 'Sin datos aún' || value === 'Esperando datos';

  return (
    <div
      className={`flex h-full flex-col justify-between rounded-[16px] border p-3.5 shadow-[0_2px_10px_rgba(43,29,16,0.05)] dark:shadow-none sm:p-4 ${surfaceAccent}`}
    >
      <p className="text-[14px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">{title}</p>

      <div className="mt-2">
        <p
          className={`font-display font-extrabold leading-tight tracking-tight tabular-nums ${
            isEmptyPlaceholder
              ? 'whitespace-nowrap text-[15px] text-[#5E4630] dark:text-[#DFCEB4] sm:text-[18px]'
              : 'text-[26px] text-[#2B1D10] dark:text-[#FFF8EC] sm:text-[28px]'
          }`}
        >
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 text-[13px] font-medium text-[#5E4630] [text-wrap:balance] tabular-nums dark:text-[#DFCEB4]">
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
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8D9B8] pt-2.5 dark:border-[#4A3625]">
          {guideLine ? (
            <span className="text-[13px] font-medium text-[#5E4630] [text-wrap:balance] tabular-nums dark:text-[#DFCEB4]">
              {guideLine}
            </span>
          ) : (
            <span />
          )}
          {semaforo && (
            <TrafficBadge
              estado={semaforo.estado}
              cumplimientoPct={semaforo.cumplimientoPct}
              hasGuide={hasGuide}
              compact
            />
          )}
        </div>
      )}
    </div>
  );
};
