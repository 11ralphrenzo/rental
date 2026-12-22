import { db } from "@/lib/firebaseAdmin";
import { Connection } from "@/models/connection";
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "../middleware/auth";

const clean = (data: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined && v !== null && !Number.isNaN(v)),
  );

const fields = (body: Partial<Connection>) => ({
  name: body.name?.trim(),
  utilityId: body.utilityId,
  provider: body.provider?.trim() ?? undefined,
  accountNo: body.accountNo?.trim() ?? undefined,
  color: typeof body.color === "string" ? body.color.slice(0, 20) : undefined,
  propertyIds: Array.isArray(body.propertyIds) ? body.propertyIds : undefined,
  readFor: body.readFor,
});

export async function GET(request: NextRequest) {
  const tokenData = await verifyToken(request);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const snapshot = await db.collection("connections").where("adminId", "==", tokenData.id).get();
    const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as Connection);
    data.sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { numeric: true }));
    return NextResponse.json(data.map(formatResponse));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body: Connection = await req.json();
    if (!body.name?.trim() || !body.utilityId) {
      return NextResponse.json({ message: "Name and utility are required." }, { status: 400 });
    }

    const newDoc = db.collection("connections").doc();
    const data = clean({
      id: newDoc.id,
      ...fields(body),
      propertyIds: body.propertyIds ?? [],
      adminId: tokenData.id,
      createdAt: new Date(),
    });
    await newDoc.set(data);
    return NextResponse.json(formatResponse(data as unknown as Connection));
  } catch (err) {
    return NextResponse.json({ message: "Something went wrong." + err }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body: Connection = await req.json();
    if (!body.id) return NextResponse.json({ message: "ID is required" }, { status: 400 });

    const docRef = db.collection("connections").doc(body.id);
    const docSnap = await docRef.get();
    if (!docSnap.exists || docSnap.data()?.adminId !== tokenData.id) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await docRef.update(clean(fields(body)));
    const updated = await docRef.get();
    return NextResponse.json(formatResponse({ id: updated.id, ...updated.data() } as Connection));
  } catch (err) {
    return NextResponse.json({ message: "Something went wrong." + err }, { status: 500 });
  }
}

const formatResponse = (c: Connection) => ({
  id: c.id,
  name: c.name,
  utilityId: c.utilityId,
  provider: c.provider ?? "",
  accountNo: c.accountNo ?? "",
  color: c.color ?? "",
  propertyIds: c.propertyIds ?? [],
  readFor: c.readFor ?? null,
});
