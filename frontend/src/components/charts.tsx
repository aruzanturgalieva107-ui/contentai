// Графики на Recharts в палитре дизайн-системы.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";
import { formatDay, formatNumber } from "../labels";

export const CHART = {
  series: "#2459e8", // основной синий — одна серия
  seriesSoft: "#bcd0ff",
  good: "#0aac23", // статус «успешно»
  critical: "#dc3c3d", // статус «ошибка»
  grid: "#ece6db",
  axis: "#d9d2c5",
  ink: "#1c1b22",
  inkMuted: "#6d6a78",
};

const axisProps = {
  tick: { fill: CHART.inkMuted, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: CHART.axis },
} as const;

interface TooltipRow {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
}

function ChartTooltip({ active, payload, label, labelFormatter, unit = "" }: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  labelFormatter?: (l: string) => string;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-xl">
      <p className="mb-1 font-semibold">{labelFormatter ? labelFormatter(String(label)) : label}</p>
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center gap-2 text-white/80">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="tabular font-semibold text-white">{formatNumber(Number(p.value), 1)}{unit}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-xs text-mute">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Активность по дням. createdOnly — только созданные материалы (одна серия, без легенды);
 *  иначе успешные и неудачные попытки столбцами с накоплением. */
export function DailyGenerationsChart({ data, height = 240, createdOnly = false }: {
  data: { date: string; success: number; error: number }[];
  height?: number;
  createdOnly?: boolean;
}) {
  if (createdOnly) {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="date" tickFormatter={formatDay} {...axisProps} minTickGap={16} />
          <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
          <Tooltip cursor={{ fill: "rgba(36,89,232,0.06)" }} content={<ChartTooltip labelFormatter={formatDay} />} />
          <Bar isAnimationActive={false} dataKey="success" name="Создано материалов" fill={CHART.series} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <div>
      <Legend items={[{ label: "Успешные", color: CHART.good }, { label: "С ошибкой", color: CHART.critical }]} />
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="date" tickFormatter={formatDay} {...axisProps} minTickGap={16} />
          <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
          <Tooltip cursor={{ fill: "rgba(36,89,232,0.06)" }} content={<ChartTooltip labelFormatter={formatDay} />} />
          <Bar isAnimationActive={false} dataKey="success" name="Успешные" stackId="a" fill={CHART.good} stroke="#fffdf9" strokeWidth={1} />
          <Bar isAnimationActive={false} dataKey="error" name="С ошибкой" stackId="a" fill={CHART.critical} stroke="#fffdf9" strokeWidth={1} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Среднее время создания материала по дням (секунды). Дни без данных — разрыв линии. */
export function LatencyChart({ data, height = 240 }: { data: { date: string; avg_latency_ms: number | null }[]; height?: number }) {
  const prepared = data.map((d) => ({ date: d.date, seconds: d.avg_latency_ms === null ? null : d.avg_latency_ms / 1000 }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={prepared} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
        <defs>
          <linearGradient id="lat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART.series} stopOpacity={0.22} />
            <stop offset="100%" stopColor={CHART.series} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="date" tickFormatter={formatDay} {...axisProps} minTickGap={16} />
        <YAxis {...axisProps} axisLine={false} />
        <Tooltip content={<ChartTooltip labelFormatter={formatDay} unit=" с" />} />
        <Area
          isAnimationActive={false}
          type="monotone"
          dataKey="seconds"
          name="Среднее время создания"
          stroke={CHART.series}
          strokeWidth={2}
          fill="url(#lat)"
          dot={{ r: 4, fill: CHART.series, stroke: "#fffdf9", strokeWidth: 2 }}
          activeDot={{ r: 5 }}
          connectNulls={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Горизонтальные полосы (HTML): одна серия, подписи слева, значения справа. */
export function BarList({ data, unit = "", max }: { data: { label: string; value: number; icon?: ReactNode }[]; unit?: string; max?: number }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label} className="group" title={`${d.label}: ${formatNumber(d.value, 1)}${unit}`}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-ink-soft">
              {d.icon}
              <span className="truncate">{d.label}</span>
            </span>
            <span className="tabular shrink-0 font-semibold text-ink">{formatNumber(d.value, 1)}{unit}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-milk-deep">
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] duration-700 group-hover:bg-brand-700"
              style={{ width: `${Math.max(d.value > 0 ? 2 : 0, (d.value / top) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
