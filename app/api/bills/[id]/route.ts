import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/lib/firebaseAdmin";
import { BillStatus } from "@/lib/enum";
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "../../middleware/auth";

export async function DELETE(request: NextRequest) {
  const tokenData = await verifyToken(request);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const url = new URL(request.url);
    const segments = url.pathname.split("/");
    const id = segments.at(-1);

    if (!id) {
      return NextResponse.json(
        { message: "ID is not a valid input." },
        { status: 400 },
      );
    }

    const docRef = db.collection("bills").doc(id);
    const docSnap = await docRef.get();
    
    if (!docSnap.exists) {
       return NextResponse.json(true);
    }
    
    if (docSnap.data()?.adminId && docSnap.data()?.adminId !== tokenData.id) {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await docRef.delete();

    return NextResponse.json(true);
  } catch (err: any) {
    return NextResponse.json(
      { message: "Something went wrong." + err },
      { status: 500 },
    );
  }
}
// Changes the status only. PUT /api/bills rewrites the whole bill, so a partial
// body there would wipe its utilities and custom charges.
export async function PATCH(request: NextRequest) {
  const tokenData = await verifyToken(request);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const id = new URL(request.url).pathname.split("/").at(-1);
    const { status } = await request.json();

    if (!id || !Object.values(BillStatus).includes(status)) {
      return NextResponse.json({ message: "Invalid bill or status." }, { status: 400 });
    }

    const docRef = db.collection("bills").doc(id);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return NextResponse.json({ message: "Bill not found." }, { status: 404 });
    }
    if (docSnap.data()?.adminId !== tokenData.id) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    // Remember the day a bill became paid, and forget it if the bill is reopened
    const wasPaid = docSnap.data()?.status === BillStatus.PAID;
    const paidAt =
      status === BillStatus.PAID
        ? wasPaid ? undefined : new Date()
        : wasPaid ? FieldValue.delete() : undefined;

    await docRef.update({ status, updatedAt: new Date(), ...(paidAt !== undefined && { paidAt }) });

    return NextResponse.json({ id, status });
  } catch (err: any) {
    return NextResponse.json(
      { message: "Something went wrong." + err },
      { status: 500 },
    );
  }
}
