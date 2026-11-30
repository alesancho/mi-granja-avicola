import React from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FARM_CHART_COLORS, FARM_UI } from '../../theme/farmTheme';
import { formatNumber } from '../../utils/formatters';

export interface ChartPoint {
  semana: number;
  real: number | null;
  guia: number | null;
}

interface SimpleLineChartProps {
  title: string;
  unit: string;
  decimals?: number;
  data: ChartPoint[];
  realColor?: string;
  guideColor?: string;
  emptyMessage?: string;
}

export const SimpleLineChart: React.FC<SimpleLineChartProps> = ({
  title,
  unit,
  decimals = 1,
  data,
  realColor = FARM_CHART_COLORS.real,
  guideColor = FARM_CHART_COLORS.guia,
  emptyMessage = 'Aún no hay datos suficientes para graficar.',
}) => {
  const validPoints = data.filter((d) => d.real !== null || d.guia !== null);

  if (validPoints.length === 0) {
    return (
      <div className={`${FARM_UI.card} p-5`}>
        <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
          {title}
        </h3>
        <div className="mt-4 flex h-44 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFF8EC] px-4 text-center text-sm text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
          {emptyMessage}
        </div>
      </div>
    );
  }

  const chartData = validPoints.map((p) => ({
    label: `S${p.semana}`,
    real: p.real !== null ? Number(p.real.toFixed(decimals)) : null,
    guia: p.guia !== null ? Number(p.guia.toFixed(decimals)) : null,
  }));

  return (
    <div className={`${FARM_UI.card} p-5`}>
      <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
        {title}
      </h3>
      <div className="mt-3 h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={FARM_CHART_COLORS.gridLight} opacity={0.75} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 12, fill: '#5E4630' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 12, fill: '#5E4630' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              formatter={(value: unknown, name: unknown) => {
                if (typeof value !== 'number') return ['-', String(name)];
                return [`${formatNumber(value, decimals)} ${unit}`, name === 'real' ? 'Real' : 'Guía'];
              }}
              contentStyle={{
                borderRadius: '14px',
                border: '1px solid #E8D9B8',
                backgroundColor: '#FFFFFF',
                color: '#2B1D10',
                fontSize: '13px',
              }}
            />
            <Legend
              formatter={(value) => (value === 'real' ? 'Real' : 'Guía')}
              wrapperStyle={{ fontSize: '13px' }}
            />
            <Line
              type="monotone"
              dataKey="guia"
              name="guia"
              stroke={guideColor}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={{ r: 2.5 }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="real"
              name="real"
              stroke={realColor}
              strokeWidth={2.75}
              dot={{ r: 3.5 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
