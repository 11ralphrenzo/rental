import { db } from "@/lib/firebaseAdmin";
import { MeterReading } from "@/models/connection";
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "../middleware/auth";

export async function GET(request: NextRequest) {
  const tokenData = await verifyToken(request);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const snapshot = await db.collection("meterReadings").where("adminId", "==", tokenData.id).get();
    const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as MeterReading);
    const time = (r: MeterReading) => (r.date ? new Date(r.date as string).getTime() : 0);
    data.sort((a, b) => time(b) - time(a));
    return NextResponse.json(data.map(formatResponse));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

type Body = {
  connectionId?: string;
  /** yyyy-MM-dd, which makes saving the same day again replace the reading */
  dateKey?: string;
  /** The same day as an ISO date */
  date?: string;
  /** First day of the period, as an ISO date */
  periodFrom?: string;
  readings?: { propertyId?: string; value?: number; previousValue?: number | null }[];
};

export async function POST(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const { connectionId, dateKey, date, periodFrom, readings }: Body = await req.json();
    if (!connectionId || !dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !date || !Array.isArray(readings) || !readings.length) {
      return NextResponse.json({ message: "A date and at least one reading are required." }, { status: 400 });
    }

    const connectionDoc = await db.collection("connections").doc(connectionId).get();
    const connection = connectionDoc.data();
    if (!connectionDoc.exists || connection?.adminId !== tokenData.id) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    if (periodFrom && (Number.isNaN(new Date(periodFrom).getTime()) || new Date(periodFrom) > new Date(date))) {
      return NextResponse.json({ message: "The From date must not be after the To date." }, { status: 400 });
    }
    const houses = new Set<string>(connection.propertyIds ?? []);

    const batch = db.batch();
    const saved: MeterReading[] = [];
    for (const { propertyId, value, previousValue } of readings) {
      const badPrevious =
        previousValue != null &&
        (typeof previousValue !== "number" || !Number.isFinite(previousValue) || previousValue < 0 || previousValue > (value ?? 0));
      if (!propertyId || !houses.has(propertyId) || typeof value !== "number" || !Number.isFinite(value) || value < 0 || badPrevious) {
        return NextResponse.json({ message: "A reading is not valid." }, { status: 400 });
      }
      const id = `${propertyId}_${connection.utilityId}_${dateKey}`;
      const data = {
        id,
        propertyId,
        utilityId: connection.utilityId,
        connectionId,
        date,
        ...(periodFrom && { periodFrom }),
        ...(previousValue != null && { previousValue }),
        value,
        adminId: tokenData.id,
        createdAt: new Date(),
      };
      batch.set(db.collection("meterReadings").doc(id), data);
      saved.push(data as unknown as MeterReading);
    }
    await batch.commit();

    return NextResponse.json(saved.map(formatResponse));
  } catch (err) {
    return NextResponse.json({ message: "Something went wrong." + err }, { status: 500 });
  }
}

const formatResponse = (r: MeterReading) => ({
  id: r.id,
  propertyId: r.propertyId,
  utilityId: r.utilityId,
  connectionId: r.connectionId,
  date: r.date,
  periodFrom: r.periodFrom ?? null,
  previousValue: r.previousValue ?? null,
  value: r.value,
});
