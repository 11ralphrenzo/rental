import { db } from "@/lib/firebaseAdmin";
import { notFound } from "next/navigation";
import { Renter } from "@/models/renter";
import { Bill } from "@/models/bill";
import { Property } from "@/models/property";
import { RenterPortalClient } from "./portal-client";
import { isUnpaid } from "./components/portal-utils";
import type { PortalRequest } from "./components/requests-section";

export const revalidate = 3600; // Cache for 1 hour

// Firestore timestamps, ISO strings and Dates all end up as an ISO string
const toIso = (value: unknown): string | null => {
  if (!value) return null;
  const v = value as { toDate?: () => Date; _seconds?: number };
  const date = v.toDate
    ? v.toDate()
    : v._seconds !== undefined
      ? new Date(v._seconds * 1000)
      : new Date(value as string | Date);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export default async function RenterPortal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const renterDoc = await db.collection("renters").doc(id).get();
  if (!renterDoc.exists) notFound();

  const renter = { id: renterDoc.id, ...renterDoc.data() } as Renter;

  let property: Property | null = null;
  let adminId: string | null = null;
  
  if (renter.propertyId) {
    const propDoc = await db.collection("properties").doc(renter.propertyId).get();
    if (propDoc.exists) {
      property = { id: propDoc.id, ...propDoc.data() } as Property;
      adminId = propDoc.data()?.adminId || null;
    }
  }
  
  // Fallback to renter.adminId if needed, though property is the source of truth
  if (!adminId && (renter as any).adminId) {
    adminId = (renter as any).adminId;
  }
  
  let messenger = null;
  let viber = null;
  let paymentChannels = [];
  let allowRequests = true;
  if (adminId) {
    const adminDoc = await db.collection("admins").doc(adminId).get();
    if (adminDoc.exists) {
      const adminData = adminDoc.data();
      messenger = adminData?.messenger || null;
      viber = adminData?.viber || null;
      paymentChannels = adminData?.payment_channels || [];
      allowRequests = adminData?.allow_requests ?? true;
    }
  }

  const billsSnapshot = await db.collection("bills").where("renterId", "==", id).get();
  const bills = billsSnapshot.docs
    .map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        month: data.month?.toDate ? data.month.toDate().toISOString() : data.month,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
      };
    })
    .sort((a, b) => new Date(b.month).getTime() - new Date(a.month).getTime());

  // Same rule as the admin dashboard: cancelled bills are not owed
  const allBills = bills as unknown as Bill[];
  const unpaidBills = allBills.filter(isUnpaid);
  const historyBills = allBills.filter((b) => !isUnpaid(b));

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let nextBillingDate: string | null = null;
  let daysUntilBilling: number | null = null;
  if (typeof renter.billing_day === "number") {
    let next = new Date(today.getFullYear(), today.getMonth(), renter.billing_day);
    if (next <= today) next = new Date(today.getFullYear(), today.getMonth() + 1, renter.billing_day);
    nextBillingDate = next.toISOString();
    daysUntilBilling = Math.ceil((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  }

  const requestsSnapshot = await db.collection("requests").where("renterId", "==", id).get();
  const requests: PortalRequest[] = requestsSnapshot.docs
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        type: data.type,
        subject: data.subject ?? "",
        message: data.message ?? "",
        status: data.status ?? "pending",
        createdAt: toIso(data.createdAt),
        resolvedAt: toIso(data.resolvedAt),
        adminNote: data.adminNote || undefined,
      } as PortalRequest;
    })
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());

  const tenancy = {
    unit: property?.name ?? null,
    address: property?.address ?? null,
    monthly: property?.monthly ?? null,
    since: toIso(renter.start_date),
    until: toIso(renter.end_date),
  };

  const totalUnpaid = unpaidBills.reduce((sum, b) => sum + (b.total || 0), 0);

  return (
    <RenterPortalClient
      renterId={id}
      renterName={renter.name}
      propertyName={property?.name || "No Property Assigned"}
      billingDay={renter.billing_day}
      daysUntilBilling={daysUntilBilling}
      nextBillingDate={nextBillingDate}
      totalUnpaid={totalUnpaid}
      unpaidBills={unpaidBills}
      historyBills={historyBills}
      requests={requests}
      tenancy={tenancy}
      messenger={messenger}
      viber={viber}
      paymentChannels={paymentChannels}
      allowRequests={allowRequests}
    />
  );
}
