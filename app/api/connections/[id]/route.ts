import { db } from "@/lib/firebaseAdmin";
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "../../middleware/auth";

export async function DELETE(request: NextRequest) {
  const tokenData = await verifyToken(request);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const id = new URL(request.url).pathname.split("/").at(-1);
    if (!id) return NextResponse.json({ message: "ID is not a valid input." }, { status: 400 });

    const docRef = db.collection("connections").doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) return NextResponse.json(true);
    if (docSnap.data()?.adminId !== tokenData.id) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    // Its billing papers go with it
    const papers = await db
      .collection("mainBills")
      .where("adminId", "==", tokenData.id)
      .where("connectionId", "==", id)
      .get();
    const batch = db.batch();
    papers.docs.forEach((paper) => batch.delete(paper.ref));
    batch.delete(docRef);
    await batch.commit();

    return NextResponse.json(true);
  } catch (err) {
    return NextResponse.json({ message: "Something went wrong." + err }, { status: 500 });
  }
}
