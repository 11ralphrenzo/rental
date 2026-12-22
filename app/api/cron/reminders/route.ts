import { NextRequest, NextResponse } from "next/server";
import { differenceInCalendarDays, format, startOfDay } from "date-fns";
import { db } from "@/lib/firebaseAdmin";
import { Bill } from "@/models/bill";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { Property } from "@/models/property";
import { Utility } from "@/models/utility";
import { buildAlerts, Alert } from "@/app/admin/components/alerts";
import { peso, toDate } from "@/app/admin/components/dashboard-utils";
import { readingsDue } from "@/app/admin/utilities/components/connections";

/** Papers due within this many days are listed as coming up */
const PAPER_DAYS = 7;
/** Sub-meter readings due within this many days are listed as coming up */
const READING_DAYS = 3;

/** Many landlords means many reads; give the job room */
export const maxDuration = 60;

/**
 * Vercel runs in UTC but the landlords are in the Philippines (UTC+8, no daylight
 * saving). A due date at midnight there is 16:00 UTC the day before, so calendar
 * days come out a day early. Moving every date forward 8 hours makes its UTC
 * fields read as Philippine time, and the date helpers then work unchanged.
 */
const PH_OFFSET_MS = 8 * 3_600_000;
const inPh = (ms: number) => new Date(ms + PH_OFFSET_MS);
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Firestore timestamps and dates come out as plain JSON, like the API routes send them */
const load = async <T>(collection: string, adminId: string) => {
  const snap = await db.collection(collection).where("adminId", "==", adminId).get();
  const json = JSON.stringify(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  return JSON.parse(json, (_key, value) => {
    if (typeof value === "string" && ISO.test(value)) {
      const ms = Date.parse(value);
      return Number.isNaN(ms) ? value : inPh(ms).toISOString();
    }
    // A Firestore timestamp serialised as { _seconds, _nanoseconds }
    if (value && typeof value === "object" && typeof value._seconds === "number") {
      return inPh(value._seconds * 1000).toISOString();
    }
    return value;
  }) as T[];
};

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function digestFor(adminId: string) {
  const [bills, connections, papers, readings, properties, utilities, renters] = await Promise.all([
    load<Bill>("bills", adminId),
    load<Connection>("connections", adminId),
    load<MainBill>("mainBills", adminId),
    load<MeterReading>("meterReadings", adminId),
    load<Property>("properties", adminId),
    load<Utility>("utilities", adminId),
    load<{ id: string; propertyId: string }>("renters", adminId),
  ]);

  // Alerts group houses through the renter's property, as the bills API does
  const houseOf = new Map(renters.map((r) => [r.id, r.propertyId]));
  for (const bill of bills) {
    const propertyId = houseOf.get(bill.renterId);
    if (propertyId) bill.renter = { ...(bill.renter ?? {}), id: bill.renterId, propertyId } as Bill["renter"];
  }

  const today = startOfDay(inPh(Date.now()));
  // The email goes out daily, so only what needs action: a quiet-house "usage dropped"
  // note would repeat every morning until the next reading
  const alerts: Alert[] = buildAlerts({ bills, connections, papers, readings, properties, utilities }, today).filter(
    (a) => a.severity !== "low",
  );

  const nameOf = (connectionId: string) => connections.find((c) => c.id === connectionId)?.name ?? "A main meter";
  const when = (days: number) => (days < 0 ? `${-days} day${days === -1 ? "" : "s"} late` : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

  // Alerts already cover papers due in 3 days or less, so list the rest of the week here
  const alertedPaper = (id: string) => alerts.some((a) => a.id.startsWith(`paper:${id}:`));
  const comingUp: string[] = [];
  for (const paper of papers) {
    const due = toDate(paper.dueDate);
    if (paper.paid || !due || alertedPaper(paper.id)) continue;
    const days = differenceInCalendarDays(due, today);
    if (days >= 0 && days <= PAPER_DAYS) {
      comingUp.push(`${nameOf(paper.connectionId)}: ${peso(paper.amount)} bill due ${when(days)} (${format(due, "MMM d")})`);
    }
  }
  for (const r of readingsDue(connections, papers, READING_DAYS).filter((r) => r.days >= 0)) {
    comingUp.push(`${r.connection.name}: read the sub-meters ${when(r.days)} (${format(r.date, "MMM d")})`);
  }

  return { alerts, comingUp };
}

const render = (alerts: Alert[], comingUp: string[], appUrl: string) => {
  const dot = { high: "#dc2626", medium: "#d97706", low: "#71717a" } as const;
  const list = (items: string) => `<ul style="padding-left:18px;margin:8px 0 20px">${items}</ul>`;
  const html = `<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;color:#18181b">
  <h2 style="margin:0 0 4px">Rental reminders</h2>
  <p style="color:#71717a;margin:0 0 16px">${format(inPh(Date.now()), "EEEE, MMM d")}</p>
  ${alerts.length ? `<h3 style="margin:0">Needs attention</h3>${list(alerts.map((a) => `<li style="margin-bottom:8px"><span style="color:${dot[a.severity]}">●</span> <b>${escape(a.title)}</b><br><span style="color:#52525b">${escape(a.detail)}</span></li>`).join(""))}` : ""}
  ${comingUp.length ? `<h3 style="margin:0">Coming up</h3>${list(comingUp.map((c) => `<li style="margin-bottom:6px">${escape(c)}</li>`).join(""))}` : ""}
  ${appUrl ? `<p><a href="${appUrl}/admin/utilities">Open the dashboard</a></p>` : ""}
</div>`;
  const text = [
    "Rental reminders",
    ...(alerts.length ? ["", "Needs attention:", ...alerts.map((a) => `- ${a.title}: ${a.detail}`)] : []),
    ...(comingUp.length ? ["", "Coming up:", ...comingUp.map((c) => `- ${c}`)] : []),
  ].join("\n");
  return { html, text };
};

export async function GET(request: NextRequest) {
  // Vercel Cron sends `Authorization: Bearer $CRON_SECRET`
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return NextResponse.json({ message: "RESEND_API_KEY must be set." }, { status: 500 });

  try {
    const dryRun = new URL(request.url).searchParams.has("dry");
    const appUrl = process.env.APP_URL?.replace(/\/$/, "") ?? "";
    // Only landlords who set an email; this also keeps the others' data unread
    const admins = await db.collection("admins").where("reminder_email", ">", "").get();

    const results: { adminId: string; sent: boolean; reason?: string; alerts?: number; comingUp?: number | string[] }[] = [];

    // Each landlord gets their own digest, built only from their own data
    for (const admin of admins.docs) {
      const to = String(admin.data().reminder_email ?? "").trim();
      if (!to) {
        results.push({ adminId: admin.id, sent: false, reason: "No reminder email set" });
        continue;
      }
      try {
        const { alerts, comingUp } = await digestFor(admin.id);
        if (!alerts.length && !comingUp.length) {
          results.push({ adminId: admin.id, sent: false, reason: "Nothing to report" });
          continue;
        }
        if (dryRun) {
          results.push({ adminId: admin.id, sent: false, reason: "Dry run", alerts: alerts.length, comingUp });
          continue;
        }

        const { html, text } = render(alerts, comingUp, appUrl);
        const subject = `Rental: ${alerts.length ? `${alerts.length} need${alerts.length === 1 ? "s" : ""} attention` : "coming up"}${comingUp.length ? `, ${comingUp.length} due soon` : ""}`;
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.REMINDER_FROM || "Rental <onboarding@resend.dev>",
            to: [to],
            subject,
            html,
            text,
          }),
        });
        if (!res.ok) {
          results.push({ adminId: admin.id, sent: false, reason: `Email failed: ${await res.text()}` });
          continue;
        }
        results.push({ adminId: admin.id, sent: true, alerts: alerts.length, comingUp: comingUp.length });
      } catch (error) {
        // One landlord's failure must not stop the others
        results.push({ adminId: admin.id, sent: false, reason: (error as Error).message });
      }
    }
    return NextResponse.json({ results });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
