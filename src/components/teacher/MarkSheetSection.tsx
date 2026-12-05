import { useEffect, useRef, useState } from "react";
import type jsPDF from "jspdf";
import { loadJsPdf } from "@/lib/loadJsPdf";
import { toast } from "sonner";
import { Download, Send, Save, Share2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage, getStoredUser } from "@/lib/api";
import { enqueue, isOfflineError } from "@/lib/offlineOutbox";
import { calculateGrade, formatScore, getGradeComment } from "@/lib/grading";
import { EXAM_REPORT_TYPES, useSaveExamMarkSheet, type ExamMark, type ExamReportType } from "@/lib/hooks";
import { formatLocalDateTime } from "@/lib/examDisplay";
import { drawSchoolLetterhead, loadSchoolLogoDataUrl } from "@/lib/pdfBranding";

interface Props {
  students: { id: number; name: string; student_id?: string }[];
  marks: ExamMark[];
  examId: number | null;
  examName: string;
  reportType: ExamReportType;
  subjectId: number;
  subjectName: string;
  classId: number;
  className: string;
  teacherName: string;
  /** Reports an unsaved score and the total it is marked out of, so previews elsewhere stay in step. */
  onGradeChange: (studentId: number, score: string, total: number) => void;
}

type Row = { score: string; total: string; absent: boolean; comment: string };

const totalOf = (value: string) => Number(value);
const isValidTotal = (value: string) => { const n = totalOf(value); return value.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= 1000; };
const percentageOf = (score: string, total: string) => (isValidTotal(total) ? (Number(score) / totalOf(total)) * 100 : 0);

// New rows start from the total already used on this subject's sheet, or 100.
const defaultTotal = (marks: ExamMark[], subjectId: number) => marks.find(mark => mark.subject === subjectId)?.total_marks ?? 100;

const MarkSheetSection = ({ students, marks, examId, examName, reportType, subjectId, subjectName, classId, className, teacherName, onGradeChange }: Props) => {
  const saveMarkSheet = useSaveExamMarkSheet();
  const [rows, setRows] = useState<Record<number, Row>>({});
  const [busy, setBusy] = useState(false);
  // Papers are marked out of different totals (50, 80, 100…); each learner's row has its own total and grades use the percentage.
  const [bulkTotal, setBulkTotal] = useState("");
  const dirtyRows = useRef(new Set<number>());
  const markSheetKey = `${examId ?? ""}:${classId}:${subjectId}`;
  const previousMarkSheetKey = useRef(markSheetKey);

  useEffect(() => {
    if (previousMarkSheetKey.current !== markSheetKey) {
      dirtyRows.current.clear();
      previousMarkSheetKey.current = markSheetKey;
      setBulkTotal("");
    }
  }, [markSheetKey]);

  useEffect(() => {
    setRows(current => {
      const next: Record<number, Row> = { ...current };
      students.forEach((student) => {
        if (dirtyRows.current.has(student.id) && current[student.id]) return;
        const mark = marks.find(savedMark => savedMark.student === student.id && savedMark.subject === subjectId);
        next[student.id] = { score: mark && !mark.absent ? formatScore(mark.scored) : "", total: String(mark?.total_marks ?? defaultTotal(marks, subjectId)), absent: Boolean(mark?.absent), comment: mark?.comment ?? "" };
      });
      return next;
    });
  }, [students, marks, subjectId]);

  const applyTotalToAll = (value: string) => {
    setBulkTotal(value);
    if (!isValidTotal(value)) return;
    setRows((current) => {
      const next = { ...current };
      students.forEach((student) => {
        const row = next[student.id];
        if (!row) return;
        dirtyRows.current.add(student.id);
        next[student.id] = { ...row, total: value };
        if (row.score.trim()) onGradeChange(student.id, row.score, totalOf(value));
      });
      return next;
    });
  };

  const update = (id: number, patch: Partial<Row>) => {
    dirtyRows.current.add(id);
    setRows((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
    const merged = { ...rows[id], ...patch };
    if (patch.score !== undefined || patch.total !== undefined) onGradeChange(id, merged.score, isValidTotal(merged.total) ? totalOf(merged.total) : 100);
    if (patch.absent) onGradeChange(id, "", isValidTotal(merged.total) ? totalOf(merged.total) : 100);
  };

  const isEntered = (r?: Row) => Boolean(r && (r.absent || r.score.trim()));
  const entered = students.filter((s) => isEntered(rows[s.id]));
  const sat = entered.filter((s) => !rows[s.id].absent);

  const saveAll = async () => {
    if (!examId) return toast.error("Select an exam first.");
    if (entered.length === 0) return toast.error("Enter at least one mark.");
    const badTotal = entered.find((s) => !isValidTotal(rows[s.id].total));
    if (badTotal) return toast.error(`"Out of" for ${badTotal.name} must be a whole number between 1 and 1000.`);
    const bad = sat.find((s) => { const n = Number(rows[s.id].score); return !Number.isFinite(n) || n < 0 || n > totalOf(rows[s.id].total) || Math.round(n * 100) !== n * 100; });
    if (bad) return toast.error(`Mark for ${bad.name} must be between 0 and ${rows[bad.id].total}, with at most 2 decimal places.`);
    setBusy(true);
    try {
      await saveMarkSheet.mutateAsync({
        exam: examId,
        school_class: classId,
        subject: subjectId,
        marks: entered.map(student => ({
          student: student.id,
          total_marks: totalOf(rows[student.id].total),
          scored: rows[student.id].absent ? 0 : Number(rows[student.id].score),
          absent: rows[student.id].absent,
          comment: rows[student.id].comment.trim(),
        })),
      });
      entered.forEach(student => dirtyRows.current.delete(student.id));
      toast.success(`Saved marks for ${entered.length} learners`);
      return true;
    } catch (e) {
      if (isOfflineError(e)) {
        const userId = getStoredUser()?.id;
        if (userId !== undefined) {
          enqueue({
            key: `marks:${examId}:${classId}:${subjectId}`,
            kind: "marks",
            path: "/exams/mark-sheets/",
            body: {
              exam: examId,
              school_class: classId,
              subject: subjectId,
              marks: entered.map(student => ({
                student: student.id,
                total_marks: totalOf(rows[student.id].total),
                scored: rows[student.id].absent ? 0 : Number(rows[student.id].score),
                absent: rows[student.id].absent,
                comment: rows[student.id].comment.trim(),
              })),
            },
            label: `Marks for ${entered.length} learners`,
            userId,
          });
          entered.forEach(student => dirtyRows.current.delete(student.id));
          toast.warning(`No connection. Marks for ${entered.length} learners are saved on this phone and will be sent when you are back online.`);
          return true;
        }
      }
      toast.error(getErrorMessage(e));
      return false;
    } finally { setBusy(false); }
  };

  const buildPdf = async () => {
    const JsPdf = await loadJsPdf();
    const doc = new JsPdf("p", "mm", "a4");
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const left = 14;
    const right = pageWidth - left;
    const width = right - left;
    const reportTypeLabel = EXAM_REPORT_TYPES.find(type => type.value === reportType)?.label ?? "Report card";
    const issuedAt = new Date();
    const issuedDate = issuedAt.toLocaleDateString("en-GB");
    const issueStamp = reportType === "monthly_report_card" || reportType === "fortnightly_tests"
      ? formatLocalDateTime(issuedAt)
      : issuedDate;
    const schoolLogo = await loadSchoolLogoDataUrl();

    const drawTableHeader = (y: number) => {
      doc.setFillColor(20, 35, 79);
      doc.roundedRect(left, y, width, 8, 1.2, 1.2, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("#", left + 5, y + 5.2, { align: "center" });
      doc.text("Learner", left + 12, y + 5.2);
      doc.text("Mark", left + 84, y + 5.2, { align: "center" });
      doc.text("Grade", left + 105, y + 5.2, { align: "center" });
      doc.text("Teacher comment", left + 114, y + 5.2);
      return y + 8;
    };

    const drawPageHeader = () => {
      drawSchoolLetterhead(doc, schoolLogo, "Class Mark Sheet", `${reportTypeLabel} · Issued ${issueStamp}`);
      const metaTop = 43;
      const metaHeight = 22;
      const gap = 1.5;
      const cellWidth = (width - gap) / 2;
      const cells = [
        { label: "Class", value: className, x: left, y: metaTop },
        { label: "Subject", value: subjectName, x: left + cellWidth + gap, y: metaTop },
        { label: "Examination", value: examName || "—", x: left, y: metaTop + metaHeight / 2 },
        { label: "Teacher", value: teacherName, x: left + cellWidth + gap, y: metaTop + metaHeight / 2 },
      ];

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(234, 221, 229);
      doc.roundedRect(left, metaTop, width, metaHeight, 2, 2, "FD");
      doc.line(left, metaTop + metaHeight / 2, right, metaTop + metaHeight / 2);
      doc.line(left + cellWidth + gap / 2, metaTop, left + cellWidth + gap / 2, metaTop + metaHeight);
      cells.forEach((cell) => {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.setTextColor(126, 120, 136);
        doc.text(cell.label.toUpperCase(), cell.x + 3, cell.y + 3.5);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(23, 36, 76);
        doc.text(doc.splitTextToSize(cell.value, cellWidth - 6)[0], cell.x + 3, cell.y + 8.5);
      });

      return drawTableHeader(metaTop + metaHeight + 4);
    };

    let y = drawPageHeader();
    students.forEach((student, index) => {
      const r = rows[student.id] ?? { score: "", total: "100", absent: false, comment: "" };
      const comment = r.comment.trim();
      const commentLines = doc.splitTextToSize(comment || "—", 64) as string[];
      const learnerLines = doc.splitTextToSize(student.name, 56) as string[];
      const lineCount = Math.max(commentLines.length, learnerLines.length, 1);
      const rowHeight = Math.max(8, lineCount * 4.2 + 3);

      if (y + rowHeight > pageHeight - 18) {
        doc.addPage();
        y = drawPageHeader();
      }

      doc.setFillColor(255, index % 2 === 0 ? 255 : 243, index % 2 === 0 ? 255 : 248);
      doc.rect(left, y, width, rowHeight, "F");
      doc.setDrawColor(234, 221, 229);
      doc.line(left, y + rowHeight, right, y + rowHeight);
      doc.setTextColor(23, 36, 76);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const baseline = y + 5.2;
      doc.text(String(index + 1), left + 5, baseline, { align: "center" });
      doc.text(learnerLines, left + 12, baseline);
      doc.text(r.absent ? "ABS" : r.score.trim() ? `${formatScore(r.score)}/${r.total} (${percentageOf(r.score, r.total).toFixed(1)}%)` : "—", left + 84, baseline, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.text(!r.absent && r.score.trim() ? calculateGrade(percentageOf(r.score, r.total)).grade : "—", left + 105, baseline, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(87, 82, 102);
      doc.text(commentLines, left + 114, baseline);
      y += rowHeight;
    });

    const scored = sat.map((s) => percentageOf(rows[s.id].score, rows[s.id].total));
    if (scored.length) {
      if (y + 18 > pageHeight - 18) {
        doc.addPage();
        y = drawPageHeader();
      }
      y += 4;
      doc.setFillColor(253, 234, 243);
      doc.setDrawColor(237, 207, 223);
      doc.roundedRect(left, y, width, 14, 2, 2, "FD");
      doc.setTextColor(23, 36, 76);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(`Class average: ${(scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(1)}%`, left + 4, y + 8.5);
      doc.setTextColor(179, 22, 105);
      doc.text(`Pass rate: ${Math.round((scored.filter((n) => n >= 40).length / scored.length) * 100)}%`, right - 4, y + 8.5, { align: "right" });
    }

    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(234, 221, 229);
      doc.line(left, pageHeight - 13, right, pageHeight - 13);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 130);
      doc.text(`Issued ${issueStamp} · ${teacherName}`, left, pageHeight - 7, { maxWidth: width - 22 });
      doc.text(`Page ${page} of ${pageCount}`, right, pageHeight - 7, { align: "right" });
    }
    return doc;
  };

  const fileName = `${className}-${subjectName}-${examName}.pdf`.replace(/\s+/g, "_");

  const download = async () => (await buildPdf()).save(fileName);

  const submitToAdmin = async () => {
    if (!examId) return toast.error("Select an exam first.");
    const ok = await saveAll();
    if (!ok) return;
    try {
      await api.post("/exams/mark-submissions/", { exam: examId, subject: subjectId, school_class: classId, teacher_name: teacherName, note: `${entered.length} of ${students.length} learners marked` });
      toast.success("Marks sent to the admin and made available to the class teacher.");
    } catch (e) {
      toast.error(isOfflineError(e) ? "Your marks are saved on this phone. Press the send button again once you are back online." : getErrorMessage(e));
    }
  };

  const shareWhatsApp = async () => {
    const blob = (await buildPdf()).output("blob");
    const file = new File([blob], fileName, { type: "application/pdf" });
    const text = `${className} ${subjectName} results (${examName}) from ${teacherName}.`;
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], title: fileName, text }); return; } catch { /* cancelled */ return; }
    }
    // Desktop fallback: download the PDF, then open WhatsApp so it can be attached to the parents' group.
    await download();
    window.open(`https://wa.me/?text=${encodeURIComponent(text + " The mark sheet PDF is attached.")}`, "_blank");
    toast.info("PDF downloaded — attach it in the WhatsApp chat that just opened.");
  };

  return (
    <div className="bg-card rounded-xl border border-border p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{className} · {subjectName} · {examName || "No exam selected"}</p>
          <p className="text-xs font-medium text-primary">{EXAM_REPORT_TYPES.find(type => type.value === reportType)?.label}</p>
          <h3 className="font-semibold text-foreground">Mark Sheet ({students.length} learners)</h3>
        </div>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <span className="font-medium">Set every "Out of" to</span>
          <input
            aria-label="Set every learner's total marks"
            type="number"
            min={1}
            max={1000}
            step={1}
            inputMode="numeric"
            placeholder="e.g. 50"
            value={bulkTotal}
            onChange={(e) => applyTotalToAll(e.target.value)}
            className="w-24 rounded-md border border-border bg-background px-2 py-1.5 text-center"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void saveAll()} disabled={busy}><Save className="h-4 w-4 mr-1" />Save marks</Button>
          <Button size="sm" variant="outline" onClick={() => void download()}><Download className="h-4 w-4 mr-1" />PDF</Button>
          <Button size="sm" variant="gold" onClick={() => void submitToAdmin()} disabled={busy}><Send className="h-4 w-4 mr-1" />Send marks to admin &amp; class teacher</Button>
          <Button size="sm" variant="outline" onClick={() => void shareWhatsApp()}><Share2 className="h-4 w-4 mr-1" />WhatsApp</Button>
        </div>
      </div>
      {students.length === 0 ? (
        <p className="text-sm text-muted-foreground italic">No learners are enrolled in this class yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60">
              <tr>
                <th className="px-3 py-2 text-left w-10">#</th>
                <th className="px-3 py-2 text-left">Learner</th>
                <th className="px-3 py-2 text-center w-28">Mark</th>
                <th className="px-3 py-2 text-center w-24">Out of</th>
                <th className="px-3 py-2 text-center w-20">Absent</th>
                <th className="px-3 py-2 text-center w-20">Grade</th>
                <th className="px-3 py-2 text-left">Comment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((s, i) => {
                const r = rows[s.id] ?? { score: "", total: String(defaultTotal(marks, subjectId)), absent: false, comment: "" };
                const score = Number(r.score);
                const totalOk = isValidTotal(r.total);
                const canGenerateComment = !r.absent && r.score.trim() !== "" && Number.isFinite(score) && score >= 0 && totalOk && score <= totalOf(r.total);
                return (
                  <tr key={s.id} className="odd:bg-card even:bg-secondary/20">
                    <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2 font-medium text-foreground">{s.name}</td>
                    <td className="px-3 py-2"><input aria-label={`Mark for ${s.name}`} type="number" min={0} max={totalOk ? totalOf(r.total) : undefined} step={0.01} inputMode="decimal" disabled={r.absent} value={r.absent ? "" : r.score} onChange={(e) => update(s.id, { score: e.target.value })} className="w-full px-2 py-1.5 rounded-md border border-border bg-background text-center disabled:opacity-50" /></td>
                    <td className="px-3 py-2"><input aria-label={`Total marks for ${s.name}`} type="number" min={1} max={1000} step={1} inputMode="numeric" disabled={r.absent} value={r.total} onChange={(e) => update(s.id, { total: e.target.value })} aria-invalid={!totalOk} className="w-full px-2 py-1.5 rounded-md border border-border bg-background text-center disabled:opacity-50 aria-[invalid=true]:border-red-500" /></td>
                    <td className="px-3 py-2 text-center"><input type="checkbox" aria-label={`${s.name} was absent`} checked={r.absent} onChange={(e) => update(s.id, e.target.checked ? { absent: true, score: "" } : { absent: false })} className="h-4 w-4" /></td>
                    <td className="px-3 py-2 text-center font-semibold">{r.absent ? "ABS" : r.score && totalOk && score <= totalOf(r.total) ? calculateGrade(percentageOf(r.score, r.total)).grade : "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex min-w-[300px] items-center gap-2">
                        <input aria-label={`Subject comment for ${s.name}`} value={r.comment} maxLength={500} onChange={(e) => update(s.id, { comment: e.target.value })} placeholder="Subject comment for report card" className="w-full min-w-0 px-2 py-1.5 rounded-md border border-border bg-background" />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label={`Generate comment for ${s.name}`}
                          onClick={() => update(s.id, { comment: getGradeComment(calculateGrade(percentageOf(r.score, r.total)).grade, subjectName) })}
                          disabled={!canGenerateComment}
                        >
                          <Sparkles className="mr-1 h-4 w-4" />
                          Generate
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default MarkSheetSection;
