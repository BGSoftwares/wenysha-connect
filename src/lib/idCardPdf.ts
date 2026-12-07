import type jsPDF from "jspdf";
import { loadJsPdf } from "@/lib/loadJsPdf";
import { fillGradient, getReportPalette, GOLD, loadSchoolLogoDataUrl } from "@/lib/pdfBranding";
import { layoutCode128 } from "@/lib/code128";
import { schoolContact } from "@/lib/schoolContact";

export interface IdCardStudent {
  student_id: string;
  name: string;
  class_name: string;
  gender?: string;
  /** The learner's photo as a data URL (JPEG or PNG). Initials are printed in the frame when there is none. */
  photo?: string | null;
}

export interface IdCardOptions {
  /** Print a matching back for every front, on the page after it (flip on the long edge). Defaults to true. */
  includeBacks?: boolean;
  /** Year printed on the card. Defaults to the current year. */
  academicYear?: number;
}

type Palette = ReturnType<typeof getReportPalette>;

const CARD_W = 85.6; // standard ID card size (CR80), in millimetres
const CARD_H = 54;
const GAP = 4;
const PER_PAGE = 10; // two columns by five rows

/** Up to two initials from a name, for the picture frame when a learner has no photo yet. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

/** Finds the largest font size (down to `min`) at which `text` wraps to at most `maxLines` lines. */
function fitText(doc: jsPDF, text: string, width: number, maxLines: number, start: number, min: number) {
  let size = start;
  for (; size >= min; size -= 0.5) {
    doc.setFontSize(size);
    if ((doc.splitTextToSize(text, width) as string[]).length <= maxLines) break;
  }
  size = Math.max(size, min);
  doc.setFontSize(size);
  return { size, lines: (doc.splitTextToSize(text, width) as string[]).slice(0, maxLines) };
}

/** Shrinks single-line text (which cannot wrap, like a long student number) until it fits `width`. */
function fitOneLine(doc: jsPDF, text: string, width: number, start: number, min: number) {
  let size = start;
  doc.setFontSize(size);
  while (size > min && doc.getTextWidth(text) > width) {
    size -= 0.25;
    doc.setFontSize(size);
  }
  return size;
}

/** Front: crest and school name on a navy-to-magenta band, a picture frame, and the learner's details. */
export function drawIdCardFront(doc: jsPDF, x: number, y: number, student: IdCardStudent, logo: string | null, palette: Palette, year: number) {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.25);
  doc.rect(x, y, CARD_W, CARD_H, "FD");

  // Header band
  fillGradient(doc, x, y, CARD_W, 15.5, palette.navy, palette.pink, 0.4);
  doc.setFillColor(...GOLD);
  doc.rect(x, y + 15.5, CARD_W, 0.9, "F");
  doc.setFillColor(255, 255, 255);
  doc.circle(x + 9.5, y + 7.75, 5.6, "F");
  if (logo) doc.addImage(logo, "PNG", x + 5.2, y + 3.45, 8.6, 8.6);

  doc.setTextColor(255, 255, 255);
  doc.setFont("times", "bold");
  doc.setFontSize(11.5);
  doc.text(schoolContact.name, x + 17.5, y + 7.4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(5.6);
  doc.setTextColor(...GOLD);
  doc.text("B'EZRAT HESHAM", x + 17.5, y + 11.6);

  // "Student ID" tag
  doc.setFillColor(...GOLD);
  doc.roundedRect(x + CARD_W - 25, y + 4.2, 21, 6.6, 1.2, 1.2, "F");
  doc.setTextColor(...palette.navy);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("STUDENT ID", x + CARD_W - 14.5, y + 8.55, { align: "center" });

  // Picture frame: the learner's photo, or their initials until one is taken
  const frameX = x + 5;
  const frameY = y + 20.5;
  const frameW = 21;
  const frameH = 26.5;
  doc.setFillColor(...palette.tint);
  doc.setDrawColor(...palette.pink);
  doc.setLineWidth(0.5);
  let drewPhoto = false;
  if (student.photo) {
    try {
      const format = student.photo.startsWith("data:image/png") ? "PNG" : "JPEG";
      doc.addImage(student.photo, format, frameX, frameY, frameW, frameH);
      drewPhoto = true;
    } catch {
      drewPhoto = false; // a damaged photo falls back to initials rather than stopping the whole print
    }
  }
  if (drewPhoto) {
    doc.roundedRect(frameX, frameY, frameW, frameH, 1.2, 1.2, "S");
  } else {
    doc.roundedRect(frameX, frameY, frameW, frameH, 1.8, 1.8, "FD");
    doc.setTextColor(...palette.navy);
    doc.setFont("times", "bold");
    doc.setFontSize(21);
    doc.text(initialsOf(student.name), frameX + 10.5, frameY + 16.2, { align: "center" });
  }

  // Details
  const textX = x + 30;
  const textW = CARD_W - 30 - 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...palette.muted);
  doc.text("Name", textX, y + 21.2);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...palette.navy);
  const name = fitText(doc, student.name, textW, 2, 11, 8);
  const nameLineHeight = name.size * 0.3528 * 1.15;
  const nameTop = y + 25.4;
  name.lines.forEach((line, index) => doc.text(line, textX, nameTop + index * nameLineHeight));
  const classY = nameTop + (name.lines.length - 1) * nameLineHeight + 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...palette.muted);
  doc.text("Class", textX, classY);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...palette.ink);
  const classText = student.class_name || "Class not set";
  fitOneLine(doc, classText, textW, 9.5, 6.5);
  doc.text(classText, textX, classY + 4.1);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(...palette.muted);
  doc.text("Student number", textX, classY + 8.9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...palette.pink);
  fitOneLine(doc, student.student_id, textW, 9, 5.5);
  doc.text(student.student_id, textX, classY + 13);

  // Footer
  fillGradient(doc, x, y + CARD_H - 4.6, CARD_W, 4.6, palette.navy, palette.pink, 0.55);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(5.8);
  doc.setTextColor(255, 255, 255);
  doc.text(`Academic year ${year}`, x + 5, y + CARD_H - 1.5);
  doc.text("Masvingo, Zimbabwe", x + CARD_W - 5, y + CARD_H - 1.5, { align: "right" });
}

/** Back: return details, the scannable Code 128 barcode with the number printed under it, and signature lines. */
export function drawIdCardBack(doc: jsPDF, x: number, y: number, student: IdCardStudent, palette: Palette) {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.25);
  doc.rect(x, y, CARD_W, CARD_H, "FD");
  fillGradient(doc, x, y, CARD_W, 3.2, palette.navy, palette.pink, 0.4);
  doc.setFillColor(...GOLD);
  doc.rect(x, y + 3.2, CARD_W, 0.6, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...palette.navy);
  doc.text("If found, please return to", x + 5, y + 9);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.6);
  doc.setTextColor(...palette.ink);
  doc.text(`${schoolContact.name}, ${schoolContact.address}`, x + 5, y + 13, { maxWidth: CARD_W - 10 });
  doc.text(schoolContact.phones.map((phone) => phone.label).join("  ·  "), x + 5, y + 16.8);
  doc.setFontSize(5.6);
  doc.setTextColor(...palette.muted);
  doc.text("This card belongs to the school. Please show it when asked.", x + 5, y + 20.4);

  // Barcode panel
  const panelX = x + 5;
  const panelW = CARD_W - 10;
  doc.setFillColor(...palette.tint);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.2);
  doc.roundedRect(panelX, y + 23.2, panelW, 18.8, 1.5, 1.5, "FD");
  try {
    const modules = layoutCode128(student.student_id, 1, () => undefined);
    const moduleWidth = Math.min(0.3, (panelW - 8) / modules);
    const width = modules * moduleWidth;
    const barLeft = x + (CARD_W - width) / 2;
    doc.setFillColor(0, 0, 0);
    layoutCode128(student.student_id, moduleWidth, (offset, barWidth) => doc.rect(barLeft + offset, y + 25.3, barWidth, 11, "F"));
  } catch {
    // A number with characters a barcode cannot hold is still printed below in full.
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...palette.ink);
  doc.text(student.student_id, x + CARD_W / 2, y + 40, { align: "center" });

  // Signatures
  doc.setDrawColor(...palette.ink);
  doc.setLineWidth(0.25);
  doc.line(x + 5, y + 49, x + 37, y + 49);
  doc.line(x + CARD_W - 37, y + 49, x + CARD_W - 5, y + 49);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(5.6);
  doc.setTextColor(...palette.muted);
  doc.text("Student's signature", x + 5, y + 51.6);
  doc.text("Principal", x + CARD_W - 5, y + 51.6, { align: "right" });
  doc.setFillColor(...palette.pink);
  doc.rect(x, y + CARD_H - 1.2, CARD_W, 1.2, "F");
}

/**
 * Ten cards per A4 page with gaps for cutting. Each page of fronts is followed by a page of backs laid out
 * mirrored, so printing double-sided (flip on the long edge) puts every back behind its own front.
 */
export async function exportStudentIdCardsPdf(students: IdCardStudent[], fileName = "student-id-cards.pdf", options: IdCardOptions = {}) {
  if (!students.length) throw new Error("There are no students to print cards for.");
  const { includeBacks = true, academicYear = new Date().getFullYear() } = options;
  const palette = getReportPalette();
  const logo = await loadSchoolLogoDataUrl();
  const JsPdf = await loadJsPdf();
  const doc = new JsPdf({ unit: "mm", format: "a4" });
  const left = (doc.internal.pageSize.getWidth() - (CARD_W * 2 + GAP)) / 2;
  const top = (doc.internal.pageSize.getHeight() - (CARD_H * 5 + GAP * 4)) / 2;
  const slotOrigin = (slot: number, mirrored: boolean) => {
    const column = slot % 2;
    return {
      x: left + (mirrored ? 1 - column : column) * (CARD_W + GAP),
      y: top + Math.floor(slot / 2) * (CARD_H + GAP),
    };
  };

  for (let start = 0; start < students.length; start += PER_PAGE) {
    const batch = students.slice(start, start + PER_PAGE);
    if (start > 0) doc.addPage();
    batch.forEach((student, slot) => {
      const { x, y } = slotOrigin(slot, false);
      drawIdCardFront(doc, x, y, student, logo, palette, academicYear);
    });
    if (includeBacks) {
      doc.addPage();
      batch.forEach((student, slot) => {
        const { x, y } = slotOrigin(slot, true);
        drawIdCardBack(doc, x, y, student, palette);
      });
    }
  }

  doc.save(fileName);
}
