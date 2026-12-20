import { Bill } from "@/models/bill";
import { formatDate } from "@/lib/utils";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

// Primary color (Zinc 900)
const PRIMARY_R = 24;
const PRIMARY_G = 24;
const PRIMARY_B = 27;

// PDF-safe currency formatter (Helvetica cannot render ₱)
function pdfCurrency(amount: number): string {
  const formatted = new Intl.NumberFormat("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount ?? 0);
  return `PHP ${formatted}`;
}

// Load logo as base64 data URL
function loadLogoAsDataUrl(): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject("No canvas context");
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = reject;
    img.src = "/logo.svg";
  });
}

async function buildBillPdf(bill: Bill): Promise<jsPDF> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // ─── Load Logo ─────────────────────────────────────────────────────
  let logoDataUrl: string | null = null;
  try {
    logoDataUrl = await loadLogoAsDataUrl();
  } catch {
    // Logo not found — continue without it
  }

  // ─── Header Section ────────────────────────────────────────────────
  // Company Info (Top Right)
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, "PNG", pageWidth - 38, 14, 24, 0); // Put logo on right
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(24, 24, 27);
    doc.text("Property Management", pageWidth - 14, 22, { align: "right" });
  }

  // "INVOICE" Title (Top Left)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.setTextColor(PRIMARY_R, PRIMARY_G, PRIMARY_B);
  doc.text("INVOICE", 14, 24);

  // ─── Status Badge ──────────────────────────────────────────────────
  const isPaid = bill.status === "PAID";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  if (bill.status === "CANCELLED") {
    doc.setTextColor(113, 113, 122); // zinc-500
    doc.text("STATUS: CANCELLED", 14, 32);
  } else if (isPaid) {
    doc.setTextColor(22, 163, 74); // green-600
    doc.text("STATUS: PAID", 14, 32);
  } else {
    doc.setTextColor(220, 38, 38); // red-600
    doc.text("STATUS: UNPAID", 14, 32);
  }

  // ─── Bill Details (2 Columns) ──────────────────────────────────────
  const startY = 46;

  // Left Column (Billed To)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(113, 113, 122); // zinc-500
  doc.text("BILLED TO:", 14, startY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(39, 39, 42); // zinc-800
  doc.text(bill.renter?.name ?? "—", 14, startY + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(82, 82, 91); // zinc-600
  if (bill.renter?.property) {
    doc.text(`Unit: ${bill.renter.property.name}`, 14, startY + 11);
    if (bill.renter.property.address) {
      // split address if it's too long
      const splitAddress = doc.splitTextToSize(bill.renter.property.address, 90);
      doc.text(splitAddress, 14, startY + 16);
    }
  }

  // Right Column (Invoice Details)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(113, 113, 122);
  doc.text("INVOICE DETAILS", pageWidth - 14, startY, { align: "right" });
  
  const detailY = startY + 6;
  const labelX = pageWidth - 45;
  const valueX = pageWidth - 14;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(113, 113, 122);
  doc.text("Billing Period:", labelX, detailY, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setTextColor(39, 39, 42);
  doc.text(formatDate(bill.month, "MMMM yyyy"), valueX, detailY, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setTextColor(113, 113, 122);
  doc.text("Date Issued:", labelX, detailY + 6, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setTextColor(39, 39, 42);
  doc.text(formatDate(bill.month, "MMM dd, yyyy"), valueX, detailY + 6, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setTextColor(113, 113, 122);
  doc.text("Amount Due:", labelX, detailY + 12, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setTextColor(39, 39, 42);
  doc.text(pdfCurrency(bill.total), valueX, detailY + 12, { align: "right" });

  // ─── Divider ───────────────────────────────────────────────────────
  const lineY = startY + 28;
  doc.setDrawColor(228, 228, 231); // zinc-200
  doc.setLineWidth(0.5);
  doc.line(14, lineY, pageWidth - 14, lineY);

  // ─── Bill Breakdown Table ──────────────────────────────────────────
  const tableWidth = pageWidth - 28;
  const body = [];
  body.push(["Monthly Rent", "", "", "", pdfCurrency(bill.rent)]);
  
  if (bill.utilities && bill.utilities.length > 0) {
    bill.utilities.forEach((u) => {
      const consumed = (u.curr ?? 0) - (u.prev ?? 0);
      body.push([
        `${u.name} ${u.unit ? `(${u.unit})` : ''}`,
        new Intl.NumberFormat("en-US").format(u.prev ?? 0),
        new Intl.NumberFormat("en-US").format(u.curr ?? 0),
        new Intl.NumberFormat("en-US").format(consumed),
        pdfCurrency(u.total),
      ]);
    });
  }

  if (bill.customCharges && bill.customCharges.length > 0) {
    bill.customCharges.forEach((c) => {
      body.push([c.name, "", "", "", pdfCurrency(c.amount)]);
    });
  }

  autoTable(doc, {
    startY: lineY + 6,
    tableWidth: tableWidth,
    head: [[
      { content: "DESCRIPTION", styles: { halign: "left" } },
      { content: "PREV", styles: { halign: "center" } },
      { content: "CURR", styles: { halign: "center" } },
      { content: "USAGE", styles: { halign: "center" } },
      { content: "AMOUNT", styles: { halign: "right" } }
    ]],
    body: body,
    theme: "plain",
    headStyles: {
      textColor: [113, 113, 122], // zinc-500
      fontStyle: "bold",
      fontSize: 9,
      fillColor: [250, 250, 250],
    },
    bodyStyles: {
      fontSize: 10,
      textColor: [63, 63, 70], // zinc-700
      cellPadding: 5,
    },
    columnStyles: {
      0: { cellWidth: tableWidth * 0.38, fontStyle: "bold", textColor: [24, 24, 27] },
      1: { cellWidth: tableWidth * 0.13, halign: "center" },
      2: { cellWidth: tableWidth * 0.13, halign: "center" },
      3: { cellWidth: tableWidth * 0.12, halign: "center", fontStyle: "bold", textColor: [39, 39, 42] },
      4: { cellWidth: tableWidth * 0.24, halign: "right", fontStyle: "bold", textColor: [24, 24, 27] },
    },
    margin: { left: 14, right: 14 },
    didDrawCell: (data) => {
      if (data.row.section === 'head') {
        doc.setDrawColor(228, 228, 231);
        doc.setLineWidth(0.1);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
      if (data.row.section === 'body') {
        doc.setDrawColor(244, 244, 245);
        doc.setLineWidth(0.1);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    }
  });

  // ─── Total Section ─────────────────────────────────────────────────
  const finalY = (doc as any).lastAutoTable.finalY + 10;
  
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(113, 113, 122);
  doc.text("TOTAL DUE", pageWidth - 60, finalY, { align: "right" });
  
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(pdfCurrency(bill.total), pageWidth - 14, finalY, { align: "right" });

  // ─── Footer ────────────────────────────────────────────────────────
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(161, 161, 170); // zinc-400
  doc.text(
    `Generated on ${formatDate(new Date(), "MMMM dd, yyyy 'at' hh:mm a")}`,
    pageWidth / 2,
    pageHeight - 14,
    { align: "center" },
  );

  return doc;
}

function getBillFilename(bill: Bill): string {
  const renterName = (bill.renter?.name ?? "bill").replace(/\s+/g, "_");
  const period = formatDate(bill.month, "yyyy-MM");
  return `rental_bill_${renterName}_${period}.pdf`;
}

export async function downloadBillPdf(bill: Bill): Promise<void> {
  try {
    const doc = await buildBillPdf(bill);
    doc.save(getBillFilename(bill));
    toast.success("Bill downloaded successfully.");
  } catch {
    toast.error("Failed to download bill.");
  }
}

export async function viewBillPdf(bill: Bill): Promise<void> {
  const doc = await buildBillPdf(bill);
  const blobUrl = doc.output("bloburl") as unknown as string;
  window.open(blobUrl, "_blank");
}
