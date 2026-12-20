import { db } from "@/lib/firebaseAdmin";
import { Property } from "@/models/property";
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "../middleware/auth";
import { cleanLabel } from "@/lib/property-labels";

export async function GET(request: NextRequest) {
  const tokenData = await verifyToken(request);

  if (!tokenData) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  try {
    const snapshot = await db.collection("properties").where("adminId", "==", tokenData.id).get();
    const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Property));
    data.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    return NextResponse.json(data.map(formatResponse));
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body: Property = await req.json();
    const { name, monthly, address, type, status, bedrooms, bathrooms } = body;
    const group = cleanLabel(body.group);

    const newDoc = db.collection("properties").doc();
    const id = newDoc.id;
    // Remove undefined, null, or NaN fields, add adminId
    const propertyData = Object.fromEntries(
      Object.entries({ id, name, monthly, address, type, status, bedrooms, bathrooms, group, adminId: tokenData.id }).filter(([_, v]) => v !== undefined && v !== null && !Number.isNaN(v))
    );
    
    await newDoc.set(propertyData);

    return NextResponse.json(formatResponse(propertyData as unknown as Property));
  } catch (err: any) {
    return NextResponse.json(
      { message: "Something went wrong." + err },
      { status: 500 },
    );
  }
}

export async function PUT(req: NextRequest) {
  const tokenData = await verifyToken(req);
  if (!tokenData) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body: Property = await req.json();
    const { id, name, monthly, address, type, status, bedrooms, bathrooms } = body;
    const group = cleanLabel(body.group);

    if (!id) {
       return NextResponse.json({ message: "ID is required" }, { status: 400 });
    }

    const docRef = db.collection("properties").doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists || (docSnap.data()?.adminId && docSnap.data()?.adminId !== tokenData.id)) {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const updateData = Object.fromEntries(
      Object.entries({ name, monthly, address, type, status, bedrooms, bathrooms, group }).filter(([_, v]) => v !== undefined && v !== null && !Number.isNaN(v))
    );
    await docRef.update(updateData);
    
    const updatedDoc = await docRef.get();
    const data = { id: updatedDoc.id, ...updatedDoc.data() } as Property;

    return NextResponse.json(formatResponse(data));
  } catch (err: any) {
    return NextResponse.json(
      { message: "Something went wrong." + err },
      { status: 500 },
    );
  }
}

const formatResponse = (property: Property) => ({
  id: property.id,
  name: property.name,
  monthly: property.monthly,
  address: property.address,
  type: property.type,
  status: property.status,
  bedrooms: property.bedrooms,
  bathrooms: property.bathrooms,
  group: property.group,
});
