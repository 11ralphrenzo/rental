import { formatCurrency, cn } from "@/lib/utils";
import { formatDay, surface } from "./portal-utils";

export type Tenancy = {
  unit: string | null;
  address: string | null;
  monthly: number | null;
  since: string | null;
  until: string | null;
};

export function TenancyCard({ tenancy }: { tenancy: Tenancy }) {
  const rows = [
    tenancy.monthly != null && ["Monthly rent", formatCurrency(tenancy.monthly)],
    tenancy.since && ["Moved in", formatDay(tenancy.since)],
    tenancy.until && ["Lease ends", formatDay(tenancy.until)],
  ].filter(Boolean) as [string, string][];

  if (!tenancy.unit && rows.length === 0) return null;

  return (
    <section aria-label="Your tenancy" className="space-y-2">
      <h2 className="px-1 text-sm font-semibold tracking-tight text-foreground">Your tenancy</h2>
      <div className={cn(surface, "rounded-2xl p-3")}>
        {(tenancy.unit || tenancy.address) && (
          <div className={cn(rows.length > 0 && "mb-3 border-b border-border pb-3")}>
            {tenancy.unit && <p className="text-sm font-semibold text-foreground">{tenancy.unit}</p>}
            {tenancy.address && <p className="text-xs text-muted-foreground">{tenancy.address}</p>}
          </div>
        )}
        {rows.length > 0 && (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
