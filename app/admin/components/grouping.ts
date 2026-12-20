import { useState } from "react";
import { Property } from "@/models/property";

// Grouping shared by the dashboard and the Properties page.
const STORAGE_KEY = "properties_group_by";

export const GROUPINGS = [
  { value: "none", label: "No grouping" },
  { value: "group", label: "By group" },
  { value: "type", label: "By type" },
  { value: "status", label: "By status" },
];

export const unique = (values: (string | undefined)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );

// The section a unit belongs under
const sectionOf = (p: Property, groupBy: string) => {
  if (groupBy === "group") return p.group || "Ungrouped";
  if (groupBy === "type") return p.type || "No type";
  return p.status || "No status";
};

const LAST = ["Ungrouped", "No type", "No status"];

export function groupUnits<T>(items: T[], propertyOf: (item: T) => Property, groupBy: string) {
  return (
    unique(items.map((item) => sectionOf(propertyOf(item), groupBy)))
      // Units without a group or type go last
      .sort((a, b) => Number(LAST.includes(a)) - Number(LAST.includes(b)))
      .map((name) => ({
        name,
        items: items.filter((item) => sectionOf(propertyOf(item), groupBy) === name),
      }))
  );
}

export const rentedTotal = (list: Property[]) =>
  list.reduce((sum, p) => sum + (p.status === "Occupied" ? p.monthly || 0 : 0), 0);

/** The saved choice, or by group until one is made */
export function useGroupBy() {
  const [saved, setSaved] = useState(() =>
    typeof window === "undefined" ? null : localStorage.getItem(STORAGE_KEY),
  );
  const groupBy = GROUPINGS.some((g) => g.value === saved) ? saved! : "group";

  const change = (next: string) => {
    setSaved(next);
    localStorage.setItem(STORAGE_KEY, next);
  };

  return [groupBy, change] as const;
}
