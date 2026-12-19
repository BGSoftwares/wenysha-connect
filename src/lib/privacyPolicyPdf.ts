import type jsPDF from "jspdf";
import { loadJsPdf } from "@/lib/loadJsPdf";
import { getReportPalette, loadSchoolLogoDataUrl } from "@/lib/pdfBranding";
import { schoolContact } from "@/lib/schoolContact";
import { dataPrivacyPolicy, itemLabels, PRIVACY_PDF_FILENAME } from "@/lib/privacyPolicy";

const MARGIN = 20;
const BODY_FONT_SIZE = 10.5;
const LINE_HEIGHT = 5.4;

/** Downloads the Able God Group of Schools Data Privacy Policy as a formatted, printable PDF. */
export async function downloadPrivacyPolicyPdf(): Promise<void> {
  const JsPdf = await loadJsPdf();
  const doc = new JsPdf({ orientation: "portrait", unit: "mm", format: "a4" });
  const logo = await loadSchoolLogoDataUrl();
  buildPrivacyPolicyPdf(doc, logo, getReportPalette());
  doc.save(PRIVACY_PDF_FILENAME);
}

type Palette = ReturnType<typeof getReportPalette>;

/** Draws the whole document onto `doc`. Exported separately so it can be exercised without a browser. */
export function buildPrivacyPolicyPdf(doc: jsPDF, logo: string | null, palette: Palette) {
  const policy = dataPrivacyPolicy;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - MARGIN * 2;
  const bottomLimit = pageHeight - 22;

  /* ---------- Page 1: cover ---------- */
  doc.setFillColor(...palette.navy);
  doc.rect(0, 0, pageWidth, 70, "F");
  doc.setFillColor(...palette.pink);
  doc.rect(0, 70, pageWidth, 2, "F");
  if (logo) {
    doc.setFillColor(...palette.paper);
    doc.roundedRect(pageWidth / 2 - 14, 12, 28, 28, 3, 3, "F");
    doc.addImage(logo, "PNG", pageWidth / 2 - 11.5, 14.5, 23, 23);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("times", "bold");
  doc.setFontSize(24);
  doc.text(schoolContact.name, pageWidth / 2, 53, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("B'EZRAT HESHAM", pageWidth / 2, 61, { align: "center" });

  doc.setTextColor(...palette.navy);
  doc.setFont("times", "bold");
  doc.setFontSize(30);
  doc.text(policy.title, pageWidth / 2, 112, { align: "center" });
  doc.setFillColor(...palette.pink);
  doc.rect(pageWidth / 2 - 18, 118, 36, 1.2, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...palette.muted);
  doc.text(doc.splitTextToSize(policy.subtitle, contentWidth - 30), pageWidth / 2, 128, { align: "center" });

  doc.setTextColor(...palette.ink);
  doc.setFontSize(10.5);
  const prepared = ["Prepared by:", "School Administration and ICT", "Able God Group of Schools", schoolContact.address, `Website: ${policy.contacts.website}`];
  prepared.forEach((line, index) => {
    doc.setFont("helvetica", index === 0 ? "bold" : "normal");
    doc.text(line, pageWidth / 2, 158 + index * 6, { align: "center" });
  });

  const signY = 232;
  const columns = [MARGIN, pageWidth / 2 + 8];
  policy.signatories.forEach((role, index) => {
    const x = columns[index];
    doc.setDrawColor(...palette.ink);
    doc.setLineWidth(0.3);
    doc.line(x, signY, x + 70, signY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text("Signed", x, signY - 2);
    doc.setFont("helvetica", "normal");
    doc.text(role, x, signY + 5);
  });
  doc.setFont("helvetica", "normal");
  doc.text("Date: ____ / ____ / ________", pageWidth / 2, signY + 20, { align: "center" });

  /* ---------- Page 2: policy details ---------- */
  doc.addPage();
  let y = 30;
  const labelWidth = 58;
  doc.setLineWidth(0.25);
  doc.setDrawColor(...palette.border);
  policy.details.forEach(([label, value], index) => {
    const valueLines = doc.splitTextToSize(value, contentWidth - labelWidth - 6) as string[];
    const rowHeight = Math.max(9, valueLines.length * 5 + 4.5);
    if (index % 2 === 0) {
      doc.setFillColor(...palette.tint);
      doc.rect(MARGIN, y, contentWidth, rowHeight, "F");
    }
    doc.rect(MARGIN, y, contentWidth, rowHeight);
    doc.line(MARGIN + labelWidth, y, MARGIN + labelWidth, y + rowHeight);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...palette.navy);
    doc.text(label, MARGIN + 3, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...palette.ink);
    doc.text(valueLines, MARGIN + labelWidth + 3, y + 6);
    y += rowHeight;
  });

  /* ---------- Page 3: contents (filled once page numbers are known) ---------- */
  doc.addPage();
  const tocPage = doc.getNumberOfPages();

  /* ---------- Body ---------- */
  doc.addPage();
  y = 28;
  const sectionPages: number[] = [];
  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 28;
    }
  };
  const writeLines = (lines: string[], x: number) => {
    lines.forEach((line) => {
      ensureSpace(LINE_HEIGHT);
      doc.text(line, x, y);
      y += LINE_HEIGHT;
    });
  };

  policy.sections.forEach((section, sectionIndex) => {
    const number = sectionIndex + 1;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    const headingLines = doc.splitTextToSize(`${number}. ${section.title}`, contentWidth) as string[];
    ensureSpace(headingLines.length * 7 + 18); // keep a heading with at least a few lines of text
    sectionPages.push(doc.getNumberOfPages());
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...palette.navy);
    headingLines.forEach((line) => {
      doc.text(line, MARGIN, y);
      y += 7;
    });
    y += 1;

    doc.setFontSize(BODY_FONT_SIZE);
    doc.setTextColor(...palette.ink);
    if (section.intro) {
      doc.setFont("helvetica", "normal");
      writeLines(doc.splitTextToSize(section.intro, contentWidth) as string[], MARGIN);
      y += 1.5;
    }

    if (section.items) {
      const labels = itemLabels(number, section.items);
      section.items.forEach((item, itemIndex) => {
        const indent = item.sub ? 20 : 8;
        const labelX = MARGIN + (item.sub ? 8 : 0);
        const textX = MARGIN + indent + (item.sub ? 6 : 0);
        const available = contentWidth - (textX - MARGIN);
        const full = item.term ? `${item.term} ${item.text}` : item.text;
        const lines = doc.splitTextToSize(full, available) as string[];
        ensureSpace(LINE_HEIGHT * Math.min(lines.length, 2));
        doc.setFont("helvetica", "bold");
        doc.text(labels[itemIndex], labelX, y);
        // Bold lead-in term, then the rest of the first line in regular weight.
        if (item.term) {
          doc.text(item.term, textX, y);
          const termWidth = doc.getTextWidth(`${item.term} `);
          doc.setFont("helvetica", "normal");
          const firstRest = (doc.splitTextToSize(item.text, available - termWidth) as string[])[0] ?? "";
          doc.text(firstRest, textX + termWidth, y);
          const remaining = item.text.slice(firstRest.length).trim();
          y += LINE_HEIGHT;
          if (remaining) writeLines(doc.splitTextToSize(remaining, available) as string[], textX);
        } else {
          doc.setFont("helvetica", "normal");
          doc.text(lines[0], textX, y);
          y += LINE_HEIGHT;
          writeLines(lines.slice(1), textX);
        }
        y += 1.2;
      });
    }

    if (section.outro) {
      y += 1;
      doc.setFont("helvetica", "normal");
      writeLines(doc.splitTextToSize(section.outro, contentWidth) as string[], MARGIN);
    }
    y += 6;
  });

  /* ---------- Contact block (last section of the policy) ---------- */
  const contactNumber = policy.sections.length + 1;
  ensureSpace(60);
  sectionPages.push(doc.getNumberOfPages());
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...palette.navy);
  doc.text(`${contactNumber}. Contact Us`, MARGIN, y);
  y += 8;
  doc.setFontSize(BODY_FONT_SIZE);
  doc.setTextColor(...palette.ink);
  doc.setFont("helvetica", "normal");
  writeLines(["For data privacy-related inquiries or to exercise data subject rights, please contact:"], MARGIN);
  y += 2;
  const { contacts } = policy;
  [
    contacts.officer,
    `Email: ${contacts.email}`,
    `Website: ${contacts.website}`,
    `Phone: ${contacts.phones.join(" / ")}`,
    `Address: ${contacts.address}`,
  ].forEach((line) => {
    writeLines(doc.splitTextToSize(line, contentWidth) as string[], MARGIN);
    y += 1.5;
  });

  /* ---------- Contents page ---------- */
  doc.setPage(tocPage);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...palette.navy);
  doc.text("Table of Contents", MARGIN, 34);
  let tocY = 48;
  const titles = [...policy.sections.map((section) => section.title), "Contact Us"];
  titles.forEach((title, index) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...palette.ink);
    const label = `${index + 1}. ${title}`;
    const pageLabel = String(sectionPages[index]);
    const labelLines = doc.splitTextToSize(label, contentWidth - 22) as string[];
    doc.text(labelLines[0], MARGIN, tocY);
    // dotted leader between title and page number
    const startX = MARGIN + doc.getTextWidth(labelLines[0]) + 2;
    const endX = pageWidth - MARGIN - doc.getTextWidth(pageLabel) - 2;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...palette.muted);
    const dot = doc.getTextWidth(". ");
    const dots = Math.max(0, Math.floor((endX - startX) / dot));
    doc.text(". ".repeat(dots), startX, tocY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...palette.ink);
    doc.text(pageLabel, pageWidth - MARGIN, tocY, { align: "right" });
    tocY += 9;
  });

  /* ---------- Running header and footer on every page after the cover ---------- */
  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.muted);
    if (page > 1) doc.text(policy.reference, MARGIN, 14);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.25);
    if (page > 1) doc.line(MARGIN, 17, pageWidth - MARGIN, 17);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...palette.navy);
    doc.text(String(page), pageWidth / 2 - 6, pageHeight - 10, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...palette.muted);
    doc.text("| Page", pageWidth / 2 - 4, pageHeight - 10);
  }
}
