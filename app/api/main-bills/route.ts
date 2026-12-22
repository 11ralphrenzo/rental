import { db } from "@/lib/firebaseAdmin";
import { MainBill } from "@/models/connection";
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "../middleware/auth";

const clean = (data: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined && v !== null && !Number.isNaN(v)),
  );

const fields = (b: Partial<MainBill>) => ({
  connectionId: b.connectionId,
  periodStart: b.periodStart,
  periodEnd: b.periodEnd,
  units: b.units,
  amount: b.amount,
  dueDate: b.dueDate,
  paid: typeof b.paid === "boolean" ? b.paid : undefined,
  notes: b.notes?.trim() ?? undefined,
});

export async function GET(request: NextRequest) {
  const tokenData = await verifyToken(request);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const snapshot = await db.collection("mainBills").where("adminId", "==", tokenData.id).get();
    const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as MainBill);
    const time = (b: MainBill) => (b.periodEnd ? new Date(b.periodEnd as string).getTime() : 0);
    data.sort((a, b) => time(b) - time(a));
    return NextResponse.json(data.map(formatResponse));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

/** The meter must be the caller's own */
async function ownsConnection(adminId: string, connectionId?: string) {
  if (!connectionId) return false;
  const doc = await db.collection("connections").doc(connectionId).get();
  return doc.exists && doc.data()?.adminId === adminId;
}

export async function POST(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body: MainBill = await req.json();
    if (!(await ownsConnection(tokenData.id, body.connectionId))) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    if (!body.periodStart || !body.periodEnd) {
      return NextResponse.json({ message: "The billing period is required." }, { status: 400 });
    }

    const newDoc = db.collection("mainBills").doc();
    const data = clean({
      id: newDoc.id,
      ...fields(body),
      paid: !!body.paid,
      adminId: tokenData.id,
      createdAt: new Date(),
    });
    await newDoc.set(data);
    return NextResponse.json(formatResponse(data as unknown as MainBill));
  } catch (err) {
    return NextResponse.json({ message: "Something went wrong." + err }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body: MainBill = await req.json();
    if (!body.id) return NextResponse.json({ message: "ID is required" }, { status: 400 });

    const docRef = db.collection("mainBills").doc(body.id);
    const docSnap = await docRef.get();
    if (!docSnap.exists || docSnap.data()?.adminId !== tokenData.id) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    // A paper can't be moved onto someone else's meter
    if (body.connectionId && !(await ownsConnection(tokenData.id, body.connectionId))) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await docRef.update(clean(fields(body)));
    const updated = await docRef.get();
    return NextResponse.json(formatResponse({ id: updated.id, ...updated.data() } as MainBill));
  } catch (err) {
    return NextResponse.json({ message: "Something went wrong." + err }, { status: 500 });
  }
}

const formatResponse = (b: MainBill) => ({
  id: b.id,
  connectionId: b.connectionId,
  periodStart: b.periodStart,
  periodEnd: b.periodEnd,
  units: b.units ?? 0,
  amount: b.amount ?? 0,
  dueDate: b.dueDate ?? null,
  paid: !!b.paid,
  notes: b.notes ?? "",
});
