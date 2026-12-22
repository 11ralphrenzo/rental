import { Connection } from "@/models/connection";

/** Tag colours for main meters. Class names are written out so Tailwind can see them. */
export const METER_COLORS = [
  { key: "sky", label: "Blue", bar: "bg-sky-500", tint: "bg-sky-50 text-sky-800" },
  { key: "emerald", label: "Green", bar: "bg-emerald-500", tint: "bg-emerald-50 text-emerald-800" },
  { key: "amber", label: "Amber", bar: "bg-amber-500", tint: "bg-amber-50 text-amber-800" },
  { key: "rose", label: "Rose", bar: "bg-rose-500", tint: "bg-rose-50 text-rose-800" },
  { key: "violet", label: "Violet", bar: "bg-violet-500", tint: "bg-violet-50 text-violet-800" },
  { key: "teal", label: "Teal", bar: "bg-teal-500", tint: "bg-teal-50 text-teal-800" },
  { key: "orange", label: "Orange", bar: "bg-orange-500", tint: "bg-orange-50 text-orange-800" },
  { key: "fuchsia", label: "Pink", bar: "bg-fuchsia-500", tint: "bg-fuchsia-50 text-fuchsia-800" },
] as const;

export type MeterColor = (typeof METER_COLORS)[number];

const hash = (text: string) => [...text].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** The meter's chosen colour, or a steady one picked from its id */
export const colorOf = (meter: Pick<Connection, "id" | "color">): MeterColor =>
  METER_COLORS.find((c) => c.key === meter.color) ?? METER_COLORS[hash(meter.id) % METER_COLORS.length];

/** The first colour no other meter uses, for a meter being added */
export const freeColor = (connections: Connection[]) =>
  (METER_COLORS.find((c) => !connections.some((m) => colorOf(m).key === c.key)) ?? METER_COLORS[connections.length % METER_COLORS.length]).key;
