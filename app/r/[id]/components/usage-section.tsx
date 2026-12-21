"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, ArrowDown, ArrowUp, Droplets, Minus, Zap } from "lucide-react";
import { Bill } from "@/models/bill";
import { cn, formatCurrency } from "@/lib/utils";
import { Sheet } from "./sheet";
import { formatMonth, formatMonthLong, formatMonthYear, number, surface } from "./portal-utils";

// ── Data ─────────────────────────────────────────────────────────────────────

type Reading = {
  i: number;
  time: number;
  /** "Jan 26" */
  month: string;
  /** "January 2026" */
  fullDate: string;
  value: number;
  prev: number;
  curr: number;
  rate?: number;
  cost: number;
};

type Series = {
  name: string;
  unit: string;
  color: string;
  icon: typeof Zap;
  readings: Reading[];
};

const isNum = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

// The first three slots of the validated categorical palette, in order. A
// utility keeps its colour by what it is, not by where it falls in the list.
// Anything beyond those three goes neutral rather than inventing a fourth hue.
const WATER = /water/i;
const POWER = /electric|power|kwh/i;

function colorsFor(names: string[]) {
  const colors = new Map<string, string>();
  const rest: string[] = [];
  for (const name of names) {
    if (WATER.test(name)) colors.set(name, "var(--viz-blue)");
    else if (POWER.test(name)) colors.set(name, "var(--viz-orange)");
    else rest.push(name);
  }
  rest.sort().forEach((name, i) => {
    colors.set(name, i === 0 ? "var(--viz-aqua)" : "var(--viz-muted)");
  });
  return colors;
}

function buildSeries(bills: Bill[]): Series[] {
  const byName = new Map<string, { unit: string; readings: Omit<Reading, "i">[] }>();

  for (const bill of bills) {
    const time = new Date(bill.month).getTime();
    if (Number.isNaN(time)) continue;

    for (const u of bill.utilities ?? []) {
      // A blank reading means the meter wasn't read: nothing was used or charged
      if (!isNum(u.prev) || !isNum(u.curr) || u.curr - u.prev <= 0) continue;

      const entry = byName.get(u.name) ?? { unit: "", readings: [] };
      if (u.unit) entry.unit = u.unit;
      entry.readings.push({
        time,
        month: formatMonthYear(time),
        fullDate: formatMonthLong(time),
        value: Number((u.curr - u.prev).toFixed(2)),
        prev: Number(u.prev.toFixed(2)),
        curr: Number(u.curr.toFixed(2)),
        rate: isNum(u.rate) ? u.rate : undefined,
        cost: u.total || 0,
      });
      byName.set(u.name, entry);
    }
  }

  const colors = colorsFor([...byName.keys()]);

  return [...byName.entries()]
    .map(([name, { unit, readings }]) => ({
      name,
      unit,
      color: colors.get(name)!,
      icon: WATER.test(name) ? Droplets : POWER.test(name) ? Zap : Activity,
      readings: readings
        .sort((a, b) => a.time - b.time)
        .map((reading, i) => ({ ...reading, i })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ── Sparkline ────────────────────────────────────────────────────────────────

const SPARK_POINTS = 12;

/**
 * Quiet context line with the current reading picked out in the series colour.
 * The dot is HTML, not SVG, so it stays a circle however the line stretches.
 */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const data = values.slice(-SPARK_POINTS);
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const padY = 8;

  const points = data.map((v, i) => ({
    x: data.length === 1 ? 100 : (i / (data.length - 1)) * 100,
    y: data.length === 1 || max === min ? 20 : padY + (1 - (v - min) / span) * (40 - padY * 2),
  }));
  const last = points[points.length - 1];

  return (
    <div className="relative mx-1.5 h-7" aria-hidden>
      {points.length > 1 && (
        <svg
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <polyline
            points={points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="var(--viz-muted)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      <span
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
        style={{ left: `${last.x}%`, top: `${(last.y / 40) * 100}%`, backgroundColor: color }}
      />
    </div>
  );
}

// ── Tile ─────────────────────────────────────────────────────────────────────

function UsageTile({ series, onOpen }: { series: Series; onOpen: () => void }) {
  const { readings, unit, name, color } = series;
  const latest = readings[readings.length - 1];
  const before = readings[readings.length - 2];

  // Direction only. More or less water isn't good or bad in itself, so this
  // stays neutral instead of borrowing a status colour.
  const change = before ? (latest.value - before.value) / before.value : null;
  const pct = change === null ? null : Math.round(Math.abs(change) * 100);
  const Arrow = change === null || pct === 0 ? Minus : change > 0 ? ArrowUp : ArrowDown;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${name}: ${number(latest.value)} ${unit} in ${latest.fullDate}. Open usage history.`}
      className={cn(
        surface,
        "group flex flex-col gap-2 rounded-2xl p-3 text-left outline-none transition",
        "hover:ring-black/10 active:scale-[0.98] focus-visible:ring-[3px] focus-visible:ring-ring/50",
      )}
    >
      <div className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
        <span className="truncate text-sm font-medium text-muted-foreground">{name}</span>
      </div>

      <div>
        <p className="text-2xl font-semibold leading-none tracking-tight text-foreground">
          {number(latest.value)}
          <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>
        </p>
        <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
          <Arrow className="size-3.5 shrink-0" aria-hidden />
          {before
            ? pct === 0
              ? `Same as ${formatMonth(before.time)}`
              : `${pct}% vs ${formatMonth(before.time)}`
            : latest.fullDate}
        </p>
      </div>

      <Sparkline values={readings.map((r) => r.value)} color={color} />
    </button>
  );
}

// ── Detail sheet ─────────────────────────────────────────────────────────────

function ChartTooltip({
  active,
  payload,
  unit,
  color,
}: {
  active?: boolean;
  payload?: { payload: Reading }[];
  unit: string;
  color: string;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-xl bg-card px-3 py-2.5 shadow-lg ring-1 ring-black/10">
      <p className="flex items-center gap-2 text-base font-semibold leading-none text-foreground">
        <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
        {number(d.value)} <span className="text-xs font-medium text-muted-foreground">{unit}</span>
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {d.fullDate} · {formatCurrency(d.cost)}
      </p>
    </div>
  );
}

function UsageSheet({ series, onClose }: { series: Series | null; onClose: () => void }) {
  // Keep the last series while the sheet animates out
  const [shown, setShown] = useState(series);
  if (series && series !== shown) setShown(series);
  const s = series ?? shown;

  const stats = useMemo(() => {
    if (!s) return null;
    const n = s.readings.length;
    const totalCost = s.readings.reduce((sum, r) => sum + r.cost, 0);
    const avgUsage = s.readings.reduce((sum, r) => sum + r.value, 0) / n;
    return { avgUsage, avgCost: totalCost / n, totalCost };
  }, [s]);

  if (!s || !stats) return null;
  const Icon = s.icon;
  const last = s.readings[s.readings.length - 1];

  return (
    <Sheet
      open={!!series}
      onClose={onClose}
      title={s.name}
      description={`Usage history${s.unit ? ` in ${s.unit}` : ""}`}
      icon={<Icon className="size-5" aria-hidden />}
    >
      <div className="px-3 pb-2">
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 360, height: 192 }}>
            <LineChart data={s.readings} margin={{ top: 12, right: 48, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="i"
                tickLine={false}
                axisLine={{ stroke: "var(--viz-axis)" }}
                tickFormatter={(i: number) => s.readings[i]?.month ?? ""}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                interval="preserveStartEnd"
                minTickGap={20}
                padding={{ left: 12, right: 12 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                tickFormatter={(v: number) => number(v, 0)}
              />
              <Tooltip
                cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
                content={<ChartTooltip unit={s.unit} color={s.color} />}
              />
              {s.readings.length > 1 && (
                <ReferenceLine
                  y={stats.avgUsage}
                  stroke="var(--muted-foreground)"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{
                    // In the right margin so it can never sit on the data line
                    value: `Avg ${number(stats.avgUsage, 0)}`,
                    position: "right",
                    fill: "var(--muted-foreground)",
                    fontSize: 11,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="value"
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={false}
                activeDot={{ r: 5, fill: s.color, stroke: "var(--card)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
              <ReferenceDot
                x={last.i}
                y={last.value}
                r={5}
                fill={s.color}
                stroke="var(--card)"
                strokeWidth={2}
                ifOverflow="visible"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <dl className="mx-5 grid grid-cols-3 divide-x divide-border rounded-2xl bg-muted/60 py-3 text-center">
        {[
          ["Avg usage", `${number(stats.avgUsage)}${s.unit ? ` ${s.unit}` : ""}`],
          ["Avg cost", formatCurrency(stats.avgCost)],
          ["Total billed", formatCurrency(stats.totalCost)],
        ].map(([label, value]) => (
          <div key={label} className="px-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      {/* Every value on the chart, readable without hovering */}
      <ul className="mt-2 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {s.readings
          .slice()
          .reverse()
          .map((r) => (
            <li
              key={r.time}
              className="flex items-start justify-between gap-4 border-b border-border py-3 last:border-0"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">{r.fullDate}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {number(r.prev)} → {number(r.curr)}
                  {r.rate !== undefined && ` · ${formatCurrency(r.rate)}/${s.unit || "unit"}`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold text-foreground">{formatCurrency(r.cost)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {number(r.value)} {s.unit}
                </p>
              </div>
            </li>
          ))}
      </ul>
    </Sheet>
  );
}

// ── Section ──────────────────────────────────────────────────────────────────

export function UsageSection({ bills }: { bills: Bill[] }) {
  const series = useMemo(() => buildSeries(bills), [bills]);
  const [openName, setOpenName] = useState<string | null>(null);

  if (series.length === 0) return null;

  return (
    <section aria-labelledby="usage-heading" className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 id="usage-heading" className="text-sm font-semibold tracking-tight text-foreground">
          Usage
        </h2>
        <p className="text-xs text-muted-foreground">Tap for history</p>
      </div>

      <div className={cn("grid gap-2", series.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
        {series.map((s) => (
          <UsageTile key={s.name} series={s} onOpen={() => setOpenName(s.name)} />
        ))}
      </div>

      <UsageSheet
        series={series.find((s) => s.name === openName) ?? null}
        onClose={() => setOpenName(null)}
      />
    </section>
  );
}
