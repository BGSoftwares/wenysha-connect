import type jsPDF from "jspdf";
import { loadJsPdf } from "@/lib/loadJsPdf";
import { formatLocalDateKey } from "@/lib/zimbabweSchoolCalendar";
import { qrMatrix } from "@/lib/qrCode";
import { drawAccentStripe, fillGradient, getReportPalette, GOLD, loadSchoolLogoDataUrl } from "@/lib/pdfBranding";
import { schoolContact } from "@/lib/schoolContact";
import { calculateGrade } from "@/lib/grading";

export interface ReportCardPdfData {
  studentName: string;
  grade: string;
  class: string;
  exam: string;
  position: number;
  totalStudents: number;
  date: string;
  results: Array<{
    subject: string;
    marks: number;
    scored: number;
    absent?: boolean;
    percentage: number;
    grade: string;
    comment: string;
  }>;
  average: number;
  averageGrade: string;
  teacherComment: string;
  headComment: string;
  attendance: {
    totalDays: number;
    present: number;
    absent: number;
    behavior: string;
  };
}

export interface FeeStatementPdfData {
  studentName: string;
  studentId: string;
  grade: string;
  date: string;
  summary: {
    totalFees: number;
    totalPaid: number;
    balance: number;
    arrears: number;
  };
  currencyBreakdown?: Array<{
    currency: "USD" | "ZWG";
    totalFees: number;
    totalPaid: number;
    balance: number;
  }>;
  transactions: Array<{
    date: string;
    description: string;
    amount: number;
    type: "payment" | "invoice" | "discount" | "penalty";
    reference: string;
    currency?: "USD" | "ZWG";
  }>;
}

export interface StudentReportCardPdfData {
  studentName: string;
  studentId: string;
  className: string;
  examName: string;
  termLabel: string;
  reportHeading: string;
  reportPeriod: string;
  issuedDate: string;
  average: number;
  overallGrade: string;
  passed: number;
  totalSubjects: number;
  classPosition: string;
  levelPosition: string;
  /** "Position in 3B1 & 3B2" when the class shares a level; the class position then already is the overall one. */
  positionLabel?: string;
  /** Link to the report in the student's portal account, printed as a QR code. */
  qrUrl?: string;
  teacherComment: string;
  principalComment: string;
  teacherName?: string | null;
  principalName?: string | null;
  /** Uploaded signature images (URLs); drawn above the signature lines when they can be fetched. */
  teacherSignatureUrl?: string | null;
  principalSignatureUrl?: string | null;
  attendance: {
    totalDays: number;
    schoolDays: number;
    present: number;
    absent: number;
    late: number;
    excused?: number;
    sickBay?: number;
    suspended?: number;
    unrecorded: number;
    absentDates: string[];
    throughDate: string;
    calendarLabel: string;
    isOutOfDate?: boolean;
  };
  results: Array<{ subject: string; marks: number; scored: number; absent?: boolean; percentage: number; grade: string; comment: string }>;
}

const GRADE_CHIP: Record<string, { fill: [number, number, number]; text: [number, number, number] }> = {
  A: { fill: [209, 250, 229], text: [4, 120, 87] },
  B: { fill: [224, 242, 254], text: [3, 105, 161] },
  C: { fill: [207, 250, 254], text: [21, 94, 117] },
  D: { fill: [254, 243, 199], text: [146, 64, 14] },
  E: { fill: [255, 237, 213], text: [154, 52, 18] },
  U: { fill: [254, 226, 226], text: [185, 28, 28] },
};
const ATTENDANCE_COLOURS: Record<"present" | "late" | "excused" | "absent", [number, number, number]> = {
  present: [16, 185, 129], late: [251, 191, 36], excused: [56, 189, 248], absent: [244, 63, 94],
};

/** Fetches a signature image as a data URL so it can be drawn into the PDF; a failure just leaves the line blank. */
const loadImageDataUrl = async (url?: string | null): Promise<string | null> => {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

export const exportReportCardPdf = async (data: StudentReportCardPdfData) => {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf("p", "mm", "a4");
  const [schoolLogo, teacherSignature, principalSignature] = await Promise.all([
    loadSchoolLogoDataUrl(),
    loadImageDataUrl(data.teacherSignatureUrl),
    loadImageDataUrl(data.principalSignatureUrl),
  ]);
  drawReportCardPage(pdf, data, getReportPalette(), schoolLogo, teacherSignature, principalSignature);
  const safeName = data.studentName.trim().replace(/[^a-z0-9-_]+/gi, "_") || "Student";
  pdf.save(`Report_Card_${safeName}_${formatLocalDateKey(new Date())}.pdf`);
};

/** Draws the report card in the same style as the on-screen card. Separate from the download so it can be tested. */
export function drawReportCardPage(
  pdf: jsPDF,
  data: StudentReportCardPdfData,
  palette: ReturnType<typeof getReportPalette>,
  schoolLogo: string | null,
  teacherSignature: string | null,
  principalSignature: string | null,
) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const left = 12;
  const right = pageWidth - left;
  const width = right - left;

  // Soft pink page, like the on-screen card.
  pdf.setFillColor(...palette.tint);
  pdf.rect(0, 0, pageWidth, pageHeight, "F");

  /* ---------- Header ---------- */
  fillGradient(pdf, 0, 0, pageWidth, 36, palette.navy, palette.pink, 0.38);
  pdf.setFillColor(...palette.paper);
  pdf.roundedRect(left, 7, 22, 22, 3.5, 3.5, "F");
  if (schoolLogo) pdf.addImage(schoolLogo, "PNG", left + 2, 9, 18, 18);
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("times", "bold");
  pdf.setFontSize(17);
  pdf.text(schoolContact.name, left + 28, 19);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  pdf.setTextColor(...GOLD);
  pdf.text("B'EZRAT HESHAM", left + 28, 25.5);
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(6);
  pdf.text("CONTACT", right, 11, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.text(schoolContact.phones.map((phone) => phone.label).join(" / "), right, 16, { align: "right", maxWidth: 80 });
  pdf.text(schoolContact.address, right, 21, { align: "right", maxWidth: 80 });
  drawAccentStripe(pdf, 36, 1.3);

  /* ---------- Title row ---------- */
  pdf.setTextColor(...palette.navy);
  pdf.setFont("times", "bold");
  pdf.setFontSize(13);
  const title = "STUDENT ONLINE REPORT CARD";
  pdf.text(title, left, 48);
  const issued = `Issued ${data.issuedDate}`;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  const issuedWidth = pdf.getTextWidth(issued);
  pdf.setFont("times", "bold");
  pdf.setFontSize(13);
  const titleEnd = left + pdf.getTextWidth(title) + 4;
  pdf.setDrawColor(...palette.border);
  pdf.setLineWidth(0.3);
  pdf.line(titleEnd, 47, right - issuedWidth - 4, 47);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(...palette.muted);
  pdf.text(issued, right, 48, { align: "right" });

  /* ---------- Learner card, average tile, passed + position ---------- */
  const cardsY = 53;
  const cardH = 32;
  pdf.setDrawColor(...palette.border);
  pdf.setFillColor(...palette.paper);
  pdf.roundedRect(left, cardsY, 88, cardH, 2.5, 2.5, "FD");
  pdf.setFillColor(...palette.pink);
  pdf.rect(left, cardsY + 1.5, 1.1, cardH - 3, "F");
  const caption = (text: string, x: number, y: number) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6);
    pdf.setTextColor(...palette.muted);
    pdf.text(text, x, y);
  };
  caption("LEARNER", left + 6, cardsY + 6);
  pdf.setFont("times", "bold");
  pdf.setFontSize(14.5);
  pdf.setTextColor(...palette.navy);
  pdf.text((pdf.splitTextToSize(data.studentName, 78) as string[])[0], left + 6, cardsY + 13);
  caption("CLASS", left + 6, cardsY + 19);
  caption("EXAMINATION", left + 30, cardsY + 19);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(...palette.ink);
  pdf.text((pdf.splitTextToSize(data.className || "—", 22) as string[])[0], left + 6, cardsY + 24);
  pdf.text((pdf.splitTextToSize(data.examName, 54) as string[])[0], left + 30, cardsY + 24);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...palette.muted);
  pdf.text((pdf.splitTextToSize(`${data.reportPeriod}${data.studentId ? ` · ${data.studentId}` : ""}`, 78) as string[])[0], left + 6, cardsY + 29.5);

  const tileX = left + 91;
  fillGradient(pdf, tileX, cardsY, 46, cardH, palette.navy, palette.pink, 0.2);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6);
  pdf.setTextColor(225, 225, 240);
  pdf.text("AVERAGE", tileX + 5, cardsY + 10);
  pdf.setFont("times", "bold");
  pdf.setFontSize(20);
  pdf.setTextColor(255, 255, 255);
  pdf.text(`${data.average.toFixed(2)}%`, tileX + 5, cardsY + 20);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(225, 225, 240);
  pdf.text(`Overall grade ${data.overallGrade}`, tileX + 5, cardsY + 27);

  const statX = tileX + 49;
  const statW = right - statX;
  const stat = (y: number, label: string, value: string, note: string) => {
    pdf.setDrawColor(...palette.border);
    pdf.setFillColor(...palette.paper);
    pdf.roundedRect(statX, y, statW, 15, 2, 2, "FD");
    caption(label, statX + 4, y + 5);
    pdf.setFont("times", "bold");
    pdf.setFontSize(11.5);
    pdf.setTextColor(...palette.navy);
    pdf.text((pdf.splitTextToSize(value, statW - 7) as string[])[0], statX + 4, y + 10.5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6);
    pdf.setTextColor(...palette.muted);
    pdf.text((pdf.splitTextToSize(note, statW - 7) as string[])[0], statX + 4, y + 13.6);
  };
  stat(cardsY, "PASSED", `${data.passed} / ${data.totalSubjects}`, "subjects");
  stat(cardsY + 17, "POSITION", data.classPosition, data.positionLabel ?? `Level: ${data.levelPosition}`);

  /* ---------- Layout measurements (nothing below is ever cut off; long text grows its box or flows to a new page) ---------- */
  const PAGE_BOTTOM = pageHeight - 18;
  const FOOTER_TOP = pageHeight - 23;
  const startPage = () => {
    pdf.addPage();
    pdf.setFillColor(...palette.tint);
    pdf.rect(0, 0, pageWidth, pageHeight, "F");
    return 16;
  };

  const col = { subject: left + 4, outOf: 66, score: 80, bar: 84, barW: 20, pct: 106, grade: 130, comment: 137 };
  const commentWidth = right - col.comment - 2;
  const SUBJECT_LINE = 3.2;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  const rowComments = data.results.map((result) =>
    (pdf.splitTextToSize(result.comment || (result.absent ? "Did not sit this paper" : ""), commentWidth) as string[]));

  const gap = 4;
  const commentW = (width - gap) / 2;
  const commentItems = [
    { label: "TEACHER'S COMMENT", text: data.teacherComment || "—", name: data.teacherName, role: "Class teacher", tinted: false },
    { label: "PRINCIPAL'S OVERALL COMMENT", text: data.principalComment || "Awaiting principal review.", name: data.principalName, role: "Principal", tinted: true },
  ];
  pdf.setFont("times", "italic");
  pdf.setFontSize(8.5);
  const commentLines = commentItems.map((item) => pdf.splitTextToSize(item.text, commentW - 9) as string[]);
  const COMMENT_LINE = 3.9;
  const commentH = 11.5 + Math.max(...commentLines.map((lines) => lines.length)) * COMMENT_LINE + (commentItems.some((item) => item.name) ? 5 : 1.5);

  const a = data.attendance;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.5);
  const absentText = a.absentDates.length ? `Unexcused absence dates: ${a.absentDates.join(", ")}` : "Unexcused absence dates: none recorded";
  const absentLines = pdf.splitTextToSize(absentText, width - 10) as string[];
  const attendanceH = 26 + (absentLines.length - 1) * 2.8;

  /* ---------- Results table ---------- */
  const tableTop = 91;
  const headerHeight = 8;
  const averageRowHeight = 7.5;
  const rowsAvailable = (244 - (4 + commentH + 3 + attendanceH + 3)) - tableTop - headerHeight - averageRowHeight;
  const baseRow = data.results.length ? Math.max(5.2, Math.min(8.2, rowsAvailable / data.results.length)) : 8;

  const drawTableHeader = (top: number) => {
    pdf.setFillColor(...palette.navy);
    pdf.roundedRect(left, top, width, headerHeight, 2.5, 2.5, "F");
    pdf.rect(left, top + headerHeight - 3, width, 3, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    const headY = top + 5.2;
    pdf.text("SUBJECT", col.subject, headY);
    pdf.text("OUT OF", col.outOf, headY, { align: "right" });
    pdf.text("SCORE", col.score, headY, { align: "right" });
    pdf.text("PERCENTAGE", col.bar, headY);
    pdf.text("GRADE", col.grade, headY, { align: "center" });
    pdf.text("COMMENT", col.comment, headY);
  };
  const drawChip = (grade: string, cx: number, cy: number) => {
    const colours = GRADE_CHIP[grade] ?? { fill: palette.tint as unknown as [number, number, number], text: palette.navy as unknown as [number, number, number] };
    pdf.setFillColor(...colours.fill);
    pdf.circle(cx, cy, 2.5, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(...colours.text);
    pdf.text(grade, cx, cy + 0.9, { align: "center" });
  };
  const drawBar = (x: number, y: number, percentage: number, solid = false) => {
    pdf.setFillColor(226, 228, 240);
    pdf.roundedRect(x, y - 0.8, col.barW, 1.6, 0.8, 0.8, "F");
    const filled = Math.max(0, Math.min(100, percentage)) / 100 * col.barW;
    if (filled > 0.5) {
      if (solid) {
        pdf.setFillColor(...palette.pink);
        pdf.roundedRect(x, y - 0.8, filled, 1.6, 0.8, 0.8, "F");
      } else {
        fillGradient(pdf, x, y - 0.8, filled, 1.6, palette.navy, palette.pink, 0, 16);
      }
    }
  };

  let segmentTop = tableTop;
  const closeSegment = (bottom: number) => {
    pdf.setDrawColor(...palette.border);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(left, segmentTop, width, bottom - segmentTop, 2.5, 2.5, "D");
  };
  drawTableHeader(tableTop);
  let y = tableTop + headerHeight;
  data.results.forEach((result, index) => {
    const lines = rowComments[index];
    const rowH = Math.max(baseRow, 2.8 + lines.length * SUBJECT_LINE);
    if (y + rowH + averageRowHeight > PAGE_BOTTOM && index > 0) {
      closeSegment(y);
      y = startPage();
      segmentTop = y;
      drawTableHeader(y);
      y += headerHeight;
    }
    pdf.setFillColor(...(index % 2 === 1 ? palette.tint : palette.paper));
    pdf.rect(left + 0.3, y, width - 0.6, rowH, "F");
    pdf.setDrawColor(...palette.border);
    pdf.setLineWidth(0.15);
    pdf.line(left + 0.3, y + rowH, right - 0.3, y + rowH);
    const mid = y + rowH / 2;
    const base = mid + 1.1;
    pdf.setTextColor(...palette.ink);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.text((pdf.splitTextToSize(result.subject, 46) as string[])[0], col.subject, base);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(...palette.muted);
    pdf.text(String(result.marks), col.outOf, base, { align: "right" });
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(...palette.ink);
    pdf.text(result.absent ? "ABS" : (Math.round(result.scored * 100) / 100).toFixed(2), col.score, base, { align: "right" });
    if (result.absent) {
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(...palette.muted);
      pdf.text("—", col.bar, base);
      pdf.text("—", col.grade, base, { align: "center" });
    } else {
      drawBar(col.bar, mid, result.percentage);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...palette.muted);
      pdf.text(`${result.percentage.toFixed(2)}%`, col.pct, base);
      drawChip(result.grade, col.grade, mid);
    }
    if (lines.length) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...palette.muted);
      pdf.text(lines, col.comment, y + (rowH - lines.length * SUBJECT_LINE) / 2 + 2.4);
    }
    y += rowH;
  });

  // Average row
  pdf.setFillColor(...palette.tint);
  pdf.rect(left + 0.3, y, width - 0.6, averageRowHeight - 0.3, "F");
  pdf.setDrawColor(...palette.pink);
  pdf.setLineWidth(0.5);
  pdf.line(left + 0.3, y, right - 0.3, y);
  const avgMid = y + averageRowHeight / 2;
  const avgBase = avgMid + 1.1;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...palette.navy);
  pdf.text("Average", col.subject, avgBase);
  pdf.text("–", col.outOf, avgBase, { align: "right" });
  pdf.text(data.average.toFixed(2), col.score, avgBase, { align: "right" });
  drawBar(col.bar, avgMid, data.average, true);
  pdf.setFontSize(7.5);
  pdf.text(`${data.average.toFixed(2)}%`, col.pct, avgBase);
  drawChip(data.overallGrade, col.grade, avgMid);
  pdf.setFontSize(8);
  pdf.text(calculateGrade(data.average).meaning, col.comment, avgBase);
  y += averageRowHeight;
  closeSegment(y);

  /* ---------- Comments (every line is printed; the boxes grow to fit) ---------- */
  y += 4;
  if (y + commentH > PAGE_BOTTOM) y = startPage();
  commentItems.forEach((item, index) => {
    const x = left + index * (commentW + gap);
    pdf.setDrawColor(...(item.tinted ? palette.pink : palette.border));
    pdf.setLineWidth(item.tinted ? 0.2 : 0.25);
    pdf.setFillColor(...(item.tinted ? ([253, 232, 243] as [number, number, number]) : palette.paper));
    pdf.roundedRect(x, y, commentW, commentH, 2.5, 2.5, "FD");
    caption(item.label, x + 4.5, y + 6);
    pdf.setFont("times", "italic");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...palette.ink);
    pdf.text(commentLines[index], x + 4.5, y + 11.5);
    if (item.name) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.setTextColor(...palette.muted);
      pdf.text(`${item.role} · ${item.name}`, x + 4.5, y + commentH - 3);
    }
  });
  y += commentH + 3;

  /* ---------- Attendance ---------- */
  if (y + attendanceH > PAGE_BOTTOM) y = startPage();
  pdf.setDrawColor(...palette.border);
  pdf.setLineWidth(0.25);
  pdf.setFillColor(...palette.paper);
  pdf.roundedRect(left, y, width, attendanceH, 2.5, 2.5, "FD");
  caption("ATTENDANCE", left + 5, y + 6);
  pdf.setFont("times", "bold");
  pdf.setFontSize(12.5);
  pdf.setTextColor(...palette.navy);
  pdf.text(`${a.present} / ${a.totalDays} days`, left + 5, y + 12.5);
  const barX = left + 5;
  const barW = 74;
  const barY = y + 15.5;
  pdf.setFillColor(226, 228, 240);
  pdf.roundedRect(barX, barY, barW, 1.8, 0.9, 0.9, "F");
  const segmentTotal = Math.max(a.present + a.late + (a.excused ?? 0) + a.absent, 0);
  if (segmentTotal > 0) {
    let segmentX = barX;
    (["present", "late", "excused", "absent"] as const).forEach((key) => {
      const count = key === "excused" ? (a.excused ?? 0) : a[key];
      const segmentW = (count / segmentTotal) * barW;
      if (segmentW <= 0) return;
      pdf.setFillColor(...ATTENDANCE_COLOURS[key]);
      pdf.rect(segmentX, barY, segmentW, 1.8, "F");
      segmentX += segmentW;
    });
  }
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.5);
  pdf.setTextColor(...palette.muted);
  pdf.text(`${a.calendarLabel} through ${a.throughDate} · ${a.schoolDays} school days`, barX, y + 21);
  pdf.text(absentLines, barX, y + 24.2);

  const absentX = left + 96;
  caption("ABSENT", absentX, y + 6);
  pdf.setFont("times", "bold");
  pdf.setFontSize(12.5);
  pdf.setTextColor(...palette.navy);
  pdf.text(`${a.absent} ${a.absent === 1 ? "day" : "days"}`, absentX, y + 12.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.5);
  pdf.setTextColor(...palette.muted);
  pdf.text(`${a.excused ?? 0} excused · ${a.late} late`, absentX, y + 16.5);

  const otherX = left + 138;
  caption("OTHER", otherX, y + 6);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(...palette.ink);
  pdf.text(`${a.unrecorded} unmarked`, otherX, y + 12.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.5);
  pdf.setTextColor(...palette.muted);
  pdf.text(`${a.sickBay ?? 0} sick bay · ${a.suspended ?? 0} suspended`, otherX, y + 16.5);
  y += attendanceH + 3;

  /* ---------- Signatures ---------- */
  let signY = Math.max(y + 13, 256);
  if (signY + 9 > FOOTER_TOP) {
    y = startPage();
    signY = y + 16;
  }
  const signW = (width - 16) / 2;
  [
    { role: "CLASS TEACHER", name: data.teacherName, image: teacherSignature },
    { role: "PRINCIPAL", name: data.principalName, image: principalSignature },
  ].forEach((item, index) => {
    const x = left + index * (signW + 16);
    if (item.image) {
      try {
        pdf.addImage(item.image, item.image.startsWith("data:image/jpeg") ? "JPEG" : "PNG", x, signY - 11, 32, 10.5);
      } catch {
        // an unreadable signature just leaves the line blank
      }
    }
    pdf.setDrawColor(...palette.ink);
    pdf.setLineWidth(0.25);
    pdf.line(x, signY, x + signW, signY);
    caption(item.role, x, signY + 4);
    if (item.name) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...palette.ink);
      pdf.text(item.name, x, signY + 8);
    }
  });

  /* ---------- Footer: QR + generated note ---------- */
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(...palette.muted);
  const qr = data.qrUrl ? qrMatrix(data.qrUrl) : null;
  let noteX = left;
  if (qr) {
    const quiet = 2;
    const modules = qr.length + quiet * 2;
    const side = 17;
    const unit = side / modules;
    const qrTop = pageHeight - 8 - side;
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...palette.border);
    pdf.rect(left, qrTop, side, side, "FD");
    pdf.setFillColor(11, 27, 58);
    qr.forEach((row, r) => row.forEach((dark, c) => {
      if (dark) pdf.rect(left + (c + quiet) * unit, qrTop + (r + quiet) * unit, unit + 0.02, unit + 0.02, "F");
    }));
    noteX = left + side + 4;
    pdf.text("This report is electronically generated.", noteX, qrTop + 7);
    pdf.text("Scan the code to open it in the student's portal account.", noteX, qrTop + 11);
  } else {
    pdf.text("This report is electronically generated.", noteX, pageHeight - 9);
  }
  pdf.text(`${schoolContact.name} · Masvingo, Zimbabwe`, right, pageHeight - 9, { align: "right" });
}

export const exportFeeStatementPdf = async (data: FeeStatementPdfData) => {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf("p", "mm", "a4");
  const pageWidth = 210;
  const margin = 15;
  let yPos = 20;

  // Header
  pdf.setFontSize(18);
  pdf.setFont("helvetica", "bold");
  pdf.text("ABLE GOD GROUP OF SCHOOLS", pageWidth / 2, yPos, { align: "center" });
  yPos += 8;
  
  pdf.setFontSize(14);
  pdf.text("FEE STATEMENT", pageWidth / 2, yPos, { align: "center" });
  yPos += 10;

  // Student Info
  pdf.setFontSize(10);
  pdf.setFont("helvetica", "normal");
  pdf.text(`Student: ${data.studentName}`, margin, yPos);
  pdf.text(`Date: ${data.date}`, pageWidth - margin, yPos, { align: "right" });
  yPos += 6;
  pdf.text(`Student ID: ${data.studentId}`, margin, yPos);
  pdf.text(`Grade: ${data.grade}`, pageWidth - margin, yPos, { align: "right" });
  yPos += 12;

  // Summary Box
  const breakdown = data.currencyBreakdown?.length ? data.currencyBreakdown : [{ currency: "USD" as const, ...data.summary }];
  const summaryHeight = 18 + breakdown.length * 7;
  pdf.setFillColor(240, 240, 240);
  pdf.rect(margin, yPos, pageWidth - 2 * margin, summaryHeight, "F");
  pdf.setFont("helvetica", "bold");
  pdf.text("Account Summary", margin + 5, yPos + 8);
  pdf.setFont("helvetica", "normal");
  const summaryY = yPos + 15;
  const colWidth = (pageWidth - 2 * margin) / 4;
  pdf.setFontSize(8);
  pdf.setFont("helvetica", "bold");
  ["Currency", "Total Fees", "Paid", "Balance"].forEach((label, index) => pdf.text(label, margin + 5 + index * colWidth, summaryY));
  pdf.setFont("helvetica", "normal");
  breakdown.forEach((item, index) => {
    const rowY = summaryY + 6 + index * 7;
    const symbol = item.currency === "USD" ? "US$" : "ZiG";
    [item.currency, `${symbol} ${item.totalFees.toFixed(2)}`, `${symbol} ${item.totalPaid.toFixed(2)}`, `${symbol} ${item.balance.toFixed(2)}`]
      .forEach((value, column) => pdf.text(value, margin + 5 + column * colWidth, rowY));
  });
  pdf.setFontSize(9);
  yPos += summaryHeight + 10;

  // Transaction History Header
  pdf.setFont("helvetica", "bold");
  pdf.text("Transaction History", margin, yPos);
  yPos += 8;

  // Table Header
  pdf.setFillColor(34, 45, 50);
  pdf.setTextColor(255, 255, 255);
  pdf.rect(margin, yPos, pageWidth - 2 * margin, 8, "F");
  
  const cols = [margin + 3, margin + 28, margin + 88, margin + 118, margin + 148];
  pdf.setFontSize(9);
  pdf.text("Date", cols[0], yPos + 5.5);
  pdf.text("Description", cols[1], yPos + 5.5);
  pdf.text("Type", cols[2], yPos + 5.5);
  pdf.text("Reference", cols[3], yPos + 5.5);
  pdf.text("Amount", cols[4], yPos + 5.5);
  yPos += 8;

  // Transaction Rows
  pdf.setTextColor(0, 0, 0);
  pdf.setFont("helvetica", "normal");
  
  data.transactions.forEach((txn, idx) => {
    if (yPos > 270) {
      pdf.addPage();
      yPos = 20;
    }
    
    const bgColor = idx % 2 === 0 ? 255 : 245;
    pdf.setFillColor(bgColor, bgColor, bgColor);
    pdf.rect(margin, yPos, pageWidth - 2 * margin, 7, "F");
    
    pdf.text(txn.date, cols[0], yPos + 5);
    pdf.text(txn.description.substring(0, 30), cols[1], yPos + 5);
    pdf.text(txn.type.charAt(0).toUpperCase() + txn.type.slice(1), cols[2], yPos + 5);
    pdf.text(txn.reference.substring(0, 15), cols[3], yPos + 5);
    
    const amountStr = txn.type === "payment" || txn.type === "discount" 
      ? `-${txn.currency === "ZWG" ? "ZiG" : "US$"} ${Math.abs(txn.amount).toFixed(2)}`
      : `${txn.currency === "ZWG" ? "ZiG" : "US$"} ${txn.amount.toFixed(2)}`;
    pdf.text(amountStr, cols[4], yPos + 5);
    
    yPos += 7;
  });

  // Footer
  yPos += 15;
  pdf.setFontSize(8);
  pdf.setTextColor(100, 100, 100);
  pdf.text("This is an electronically generated statement.", margin, yPos);
  pdf.text(`Generated on: ${new Date().toLocaleString()}`, margin, yPos + 5);

  pdf.save(`Fee_Statement_${data.studentName.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.pdf`);
};

export interface AttendancePdfRow {
  name: string;
  status: string;
}

export const buildAttendancePdf = async (opts: {
  className: string;
  date: string;
  teacherName: string;
  rows: AttendancePdfRow[];
}) => {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf("p", "mm", "a4");
  const pageWidth = pdf.internal.pageSize.getWidth();
  let y = 18;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text("ABLE GOD GROUP OF SCHOOLS", pageWidth / 2, y, { align: "center" });
  y += 8;
  pdf.setFontSize(13);
  pdf.text("Class Attendance Register", pageWidth / 2, y, { align: "center" });
  y += 10;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`Class: ${opts.className}`, 14, y);
  pdf.text(`Date: ${opts.date}`, pageWidth - 14, y, { align: "right" });
  y += 6;
  pdf.text(`Class teacher: ${opts.teacherName}`, 14, y);
  y += 10;

  const present = opts.rows.filter((row) => row.status === "present").length;
  const absent = opts.rows.filter((row) => row.status === "absent").length;
  const late = opts.rows.filter((row) => row.status === "late").length;
  const unmarked = opts.rows.filter((row) => row.status === "unmarked").length;
  pdf.setFont("helvetica", "bold");
  pdf.text(`Present: ${present}    Absent: ${absent}    Late: ${late}    Unmarked: ${unmarked}    Total: ${opts.rows.length}`, 14, y, { maxWidth: pageWidth - 28 });
  y += 8;

  pdf.text("#", 14, y);
  pdf.text("Learner", 24, y);
  pdf.text("Status", 150, y);
  pdf.setFont("helvetica", "normal");
  pdf.line(14, y + 2, pageWidth - 14, y + 2);
  y += 8;

  opts.rows.forEach((row, index) => {
    if (y > 280) {
      pdf.addPage();
      y = 20;
    }
    pdf.text(String(index + 1), 14, y);
    pdf.text(pdf.splitTextToSize(row.name, 120)[0], 24, y);
    pdf.text(row.status.toUpperCase(), 150, y);
    y += 7;
  });

  y += 8;
  pdf.setFontSize(8);
  pdf.setTextColor(100, 100, 100);
  pdf.text("Generated from the Able God Group of Schools teacher portal for the class parents WhatsApp group.", 14, y);
  return pdf;
};

export async function sharePdfToWhatsApp(opts: {
  pdf: jsPDF;
  fileName: string;
  text: string;
  groupUrl?: string;
}): Promise<"shared" | "opened"> {
  const blob = opts.pdf.output("blob");
  const file = new File([blob], opts.fileName, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: opts.fileName, text: opts.text });
      return "shared";
    } catch { /* fall back to a downloadable PDF and WhatsApp link */ }
  }
  opts.pdf.save(opts.fileName);
  const destination = opts.groupUrl?.trim()
    ? opts.groupUrl.trim()
    : `https://wa.me/?text=${encodeURIComponent(`${opts.text} Attach the downloaded attendance PDF.`)}`;
  window.open(destination, "_blank", "noopener,noreferrer");
  return "opened";
}


const money = (value: number | string, currency: string) =>
  `${currency} ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const schoolHeader = (pdf: jsPDF, title: string) => {
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("ABLE GOD GROUP OF SCHOOLS", 105, 20, { align: "center" });
  pdf.setFontSize(14);
  pdf.text(title, 105, 29, { align: "center" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
};

const detailRows = (pdf: jsPDF, rows: Array<[string, string]>, startY: number) => {
  let y = startY;
  for (const [label, value] of rows) {
    pdf.setFont("helvetica", "bold");
    pdf.text(label, 20, y);
    pdf.setFont("helvetica", "normal");
    pdf.text(value || "—", 70, y);
    y += 8;
  }
  return y;
};

export interface InvoicePdfData {
  invoice_no: string;
  student_name: string;
  student_id?: string;
  class_name?: string;
  term: string;
  amount: string | number;
  paid: string | number;
  currency: string;
  status: string;
  date: string;
}

/** A one page invoice the accounts office can print or send. */
export const exportInvoicePdf = async (data: InvoicePdfData) => {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf("p", "mm", "a4");
  schoolHeader(pdf, "INVOICE");
  const balance = Number(data.amount) - Number(data.paid);
  const y = detailRows(pdf, [
    ["Invoice number", data.invoice_no],
    ["Date", data.date],
    ["Student", data.student_name],
    ["Student ID", data.student_id ?? ""],
    ["Class", data.class_name ?? ""],
    ["Term", data.term],
    ["Status", data.status.toUpperCase()],
  ], 48);
  pdf.setDrawColor(200);
  pdf.line(20, y + 2, 190, y + 2);
  detailRows(pdf, [
    ["Amount billed", money(data.amount, data.currency)],
    ["Paid so far", money(data.paid, data.currency)],
    ["Balance due", money(Math.max(0, balance), data.currency)],
  ], y + 12);
  pdf.setFontSize(9);
  pdf.text("Pay using the invoice number as your reference. Payments are credited automatically.", 105, 280, { align: "center" });
  pdf.save(`invoice-${data.invoice_no}.pdf`);
};

export interface ReceiptPdfData {
  receipt_no: string;
  invoice_no: string;
  student_name: string;
  student_id?: string;
  class_name?: string;
  /** What the money was for, e.g. "School fees - Term 1 2026" or "School uniform - Blazer". */
  reason?: string;
  amount: string | number;
  currency: string;
  method: string;
  reference?: string;
  date: string;
  /** Full name of the person who served the payer. */
  recorded_by?: string;
}

const RECEIPT_WIDTH_MM = 80;

/** Draws the till-roll receipt and returns the y position after the last line. */
const drawThermalReceipt = (pdf: jsPDF, data: ReceiptPdfData): number => {
  const left = 4;
  const right = RECEIPT_WIDTH_MM - 4;
  const centre = RECEIPT_WIDTH_MM / 2;
  const textWidth = right - left;
  let y = 8;
  const centred = (text: string, size: number, bold = false) => {
    pdf.setFont("courier", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    for (const line of pdf.splitTextToSize(text, textWidth) as string[]) {
      pdf.text(line, centre, y, { align: "center" });
      y += size * 0.45;
    }
  };
  const rule = () => {
    pdf.setLineDashPattern([0.8, 0.8], 0);
    pdf.setDrawColor(90);
    pdf.line(left, y - 1.5, right, y - 1.5);
    pdf.setLineDashPattern([], 0);
    y += 2;
  };
  const row = (label: string, value: string) => {
    pdf.setFontSize(8);
    pdf.setFont("courier", "bold");
    pdf.text(label, left, y);
    pdf.setFont("courier", "normal");
    const lines = pdf.splitTextToSize(value || "-", textWidth - 22) as string[];
    lines.forEach((line, index) => pdf.text(line, left + 22, y + index * 3.6));
    y += Math.max(1, lines.length) * 3.6 + 0.6;
  };

  centred(schoolContact.name.toUpperCase(), 11, true);
  centred(schoolContact.address, 7);
  centred(schoolContact.phones.map((phone) => phone.label).join(" / "), 7);
  y += 1.5;
  centred("PAYMENT RECEIPT", 10, true);
  rule();
  row("Receipt", data.receipt_no);
  row("Date", data.date);
  row("Student", data.student_name);
  if (data.student_id) row("Student ID", data.student_id);
  row("Class", data.class_name ?? "");
  row("For", data.reason ?? "");
  row("Invoice", data.invoice_no);
  row("Paid by", data.method);
  if (data.reference) row("Reference", data.reference);
  rule();
  pdf.setFont("courier", "bold");
  pdf.setFontSize(10);
  pdf.text("TOTAL PAID", left, y + 2);
  pdf.text(money(data.amount, data.currency), right, y + 2, { align: "right" });
  y += 7;
  rule();
  row("Served by", data.recorded_by ?? "");
  y += 2;
  centred("Thank you.", 8, true);
  centred("Keep this receipt as proof of payment.", 7);
  return y + 4;
};

/** The receipt handed to a payer after a payment: 80mm wide, the size of a point-of-sale till roll. */
export const exportReceiptPdf = async (data: ReceiptPdfData) => {
  const JsPdf = await loadJsPdf();
  // First pass on a tall scratch page measures how long this receipt is; the real page is cut to fit.
  const scratch = new JsPdf({ unit: "mm", format: [RECEIPT_WIDTH_MM, 400] });
  const height = Math.max(60, Math.ceil(drawThermalReceipt(scratch, data)));
  const pdf = new JsPdf({ unit: "mm", format: [RECEIPT_WIDTH_MM, height] });
  drawThermalReceipt(pdf, data);
  pdf.save(`receipt-${data.receipt_no}.pdf`);
};
