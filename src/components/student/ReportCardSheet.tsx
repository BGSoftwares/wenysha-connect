import type { ReactNode } from "react";
import { calculateGrade } from "@/lib/grading";
import type { ReportAttendanceSummary } from "@/lib/reportAttendance";
import { schoolContact } from "@/lib/schoolContact";
import logo from "/able-god-college-logo.png";
import { QrCode } from "@/components/QrCode";

export interface SheetResult {
  subject: string;
  marks: number;
  scored: number;
  absent: boolean;
  comment: string;
}

export type PositionState =
  | { status: "provisional" }
  | { status: "loading" }
  | { status: "ready"; position: number | null | undefined; total: number | null | undefined };

export interface TermAttendance {
  id: number | string;
  term_name: string;
  attendance_percentage: number | string;
  days_present: number;
  days_late: number;
  days_absent: number;
  total_school_days: number;
  is_out_of_date?: boolean;
}

export interface ReportCardSheetProps {
  heading: string;
  /** Date the report was issued, already formatted. */
  issuedDate: string;
  /** Period shown under the title, e.g. "Term 3 2026" or "October 2026". */
  periodLabel?: string;
  learnerName: string;
  className: string;
  examination: string;
  isProvisional: boolean;
  results: SheetResult[];
  averagePercentage: number;
  passed: number;
  sat: number;
  /** "Position in 3B1 & 3B2": one overall position across every class at the level, or the class alone. */
  positionLabel: string;
  position: PositionState;
  rankingFailed: boolean;
  teacherComment: string;
  principalComment: string;
  /** When the class teacher / principal commented (ISO date-time), printed beside their signature. */
  teacherCommentDate: string | null;
  principalCommentDate: string | null;
  teacherName?: string | null;
  principalName?: string | null;
  teacherSignatureUrl: string | null;
  principalSignatureUrl: string | null;
  /** Link to this report in the student's portal account; printed as a QR code. */
  qrUrl?: string | null;
  /** Day the next term opens (ISO date), entered by the class teacher. */
  nextTermBegins: string | null;
  attendance: ReportAttendanceSummary;
  termAttendance: TermAttendance[];
  termAttendanceYear?: string;
  showYearToDate: boolean;
}

const percentageOf = ({ marks, scored, absent }: SheetResult) => (!absent && marks > 0 ? (scored / marks) * 100 : 0);
const clamp = (value: number) => Math.min(100, Math.max(0, value));

const longDate = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

const GRADIENT = "linear-gradient(100deg, hsl(var(--primary)) 0%, hsl(var(--primary)) 38%, hsl(var(--accent)) 100%)";
const TILE_GRADIENT = "linear-gradient(135deg, hsl(var(--primary)) 0%, hsl(var(--primary)) 45%, hsl(var(--accent)) 130%)";
const BAR_GRADIENT = "linear-gradient(90deg, hsl(var(--primary)), hsl(var(--accent)))";

/** Small uppercase caption used above every value, as on the printed card. */
const Label = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground ${className}`}>{children}</p>
);

const CHIP_BY_GRADE: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-700 ring-emerald-200",
  B: "bg-sky-100 text-sky-700 ring-sky-200",
  C: "bg-cyan-100 text-cyan-800 ring-cyan-200",
  D: "bg-amber-100 text-amber-800 ring-amber-200",
  E: "bg-orange-100 text-orange-800 ring-orange-200",
  U: "bg-red-100 text-red-700 ring-red-200",
};
const GradeChip = ({ grade }: { grade: string }) => (
  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ring-1 ${CHIP_BY_GRADE[grade] ?? "bg-secondary text-primary ring-border"}`}>{grade}</span>
);

const ordinalSuffix = (n: number) =>
  n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] || "th";

/** A comment in the card's italic serif, with who wrote it and when. */
const CommentCard = ({
  title, text, name, role, date, tinted,
}: { title: string; text: string; name?: string | null; role: string; date: string | null; tinted?: boolean }) => (
  <div className={`break-inside-avoid rounded-xl border px-4 py-3 ${tinted ? "border-accent/20 bg-secondary" : "border-border bg-card"}`}>
    <Label>{title}</Label>
    <p className="mt-1.5 min-h-12 font-heading text-[13px] italic leading-relaxed text-foreground/90">{text}</p>
    {(name || date) && (
      <p className="mt-1 text-[11px] text-muted-foreground">
        {[name ? `${role} · ${name}` : role, longDate(date)].filter(Boolean).join(" · ")}
      </p>
    )}
  </div>
);

/** A signature line: the uploaded signature (when there is one) sits on the rule, with the role beneath. */
const SignatureLine = ({ role, name, signatureUrl }: { role: string; name?: string | null; signatureUrl: string | null }) => (
  <div>
    <div className="flex h-14 items-end print:h-11">
      {signatureUrl && <img src={signatureUrl} alt={`${role} signature`} className="max-h-full max-w-[11rem] object-contain" />}
    </div>
    <div className="border-t border-foreground/40 pt-1">
      <Label>{role}</Label>
      {name && <p className="mt-0.5 text-xs font-medium text-foreground">{name}</p>}
    </div>
  </div>
);

const Stat = ({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) => (
  <div className="flex flex-col justify-center rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
    <Label>{label}</Label>
    <p className="mt-1.5 font-heading text-2xl font-bold leading-none tabular-nums text-primary">{children}</p>
    {note && <p className="mt-1.5 text-[11px] text-muted-foreground">{note}</p>}
  </div>
);

const ATTENDANCE_SEGMENTS = [
  { key: "present", label: "Present", color: "bg-emerald-500" },
  { key: "late", label: "Late", color: "bg-amber-400" },
  { key: "excused", label: "Excused", color: "bg-sky-400" },
  { key: "absent", label: "Unexcused", color: "bg-rose-500" },
] as const;

const ReportCardSheet = (props: ReportCardSheetProps) => {
  const {
    issuedDate, periodLabel, heading, learnerName, className, examination, isProvisional, results, averagePercentage, passed, sat,
    positionLabel, position, rankingFailed, teacherComment, principalComment, teacherCommentDate, principalCommentDate,
    teacherName, principalName, teacherSignatureUrl, principalSignatureUrl, qrUrl, nextTermBegins, attendance, termAttendance,
    termAttendanceYear, showYearToDate,
  } = props;
  const averageGrade = calculateGrade(averagePercentage);
  const attendanceTotal = Math.max(attendance.present + attendance.late + attendance.excused + attendance.absent, 0);
  const nextTerm = longDate(nextTermBegins);
  const sortedTerms = termAttendance
    .slice()
    .sort((first, second) => first.term_name.localeCompare(second.term_name, undefined, { numeric: true }));

  let positionValue: ReactNode;
  let positionNote: ReactNode = positionLabel;
  if (position.status === "provisional") positionValue = <span className="text-lg">Provisional</span>;
  else if (position.status === "loading") positionValue = <span className="text-lg">Calculating…</span>;
  else if (position.position == null || position.total == null) positionValue = <span className="text-lg">Not available</span>;
  else {
    positionValue = <>{position.position}<sup className="text-xs font-bold">{ordinalSuffix(position.position)}</sup></>;
    positionNote = <>{positionLabel} · out of {position.total}</>;
  }

  return (
    // Prints on one A4 page: the sheet scales down slightly so a full card (with term attendance) still fits.
    <div className="overflow-hidden border border-primary/30 bg-secondary/40 [print-color-adjust:exact] print:[zoom:0.8] [-webkit-print-color-adjust:exact]">
      <header className="relative px-5 py-6 text-white sm:px-9 print:px-5 print:py-4" style={{ background: GRADIENT }}>
        <div className="grid items-center gap-4 md:grid-cols-[auto_1fr_auto] print:grid-cols-[auto_1fr_auto]">
          <img src={logo} alt="Able God Group of Schools crest" className="mx-auto h-24 w-24 shrink-0 rounded-2xl bg-white object-contain p-2 shadow-md print:h-20 print:w-20 md:mx-0" />
          <div className="text-center md:text-left print:text-left">
            <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl print:text-3xl">{schoolContact.name}</h1>
            <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-[#f0c14b]">B&apos;Ezrat Hesham</p>
          </div>
          <address className="text-center text-xs not-italic leading-relaxed text-white/90 md:text-right print:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80">Contact</p>
            <p className="mt-1">{schoolContact.phones.map((phone) => phone.label).join(" / ")}</p>
            <p>{schoolContact.address}</p>
          </address>
        </div>
      </header>
      <div className="flex h-1" aria-hidden="true">
        <span className="w-[65%] bg-accent" />
        <span className="flex-1 bg-[#f0b429]" />
      </div>

      <div className="px-5 pb-6 pt-6 sm:px-9 print:px-5 print:pb-3 print:pt-3">
        <div className="flex items-center gap-4">
          <h2 className="font-heading text-lg font-bold uppercase tracking-wide text-primary sm:text-xl">Student Online Report Card</h2>
          <span className="hidden h-px flex-1 bg-primary/15 sm:block" aria-hidden="true" />
          <p className="ml-auto text-xs text-muted-foreground">Issued <span className="font-semibold text-foreground">{issuedDate}</span></p>
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] print:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] print:gap-3">
          <div className="rounded-xl border border-border border-l-4 border-l-accent bg-card px-5 py-4 shadow-sm">
            <Label>Learner</Label>
            <p className="mt-1 font-heading text-2xl font-bold text-primary">{learnerName}</p>
            <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2">
              <div>
                <Label>Class</Label>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{className}</p>
              </div>
              <div>
                <Label>Examination</Label>
                <p className="mt-0.5 text-sm font-semibold text-foreground">{examination}</p>
              </div>
              <div className="col-span-2">
                <Label>Period</Label>
                <p className="mt-0.5 text-sm text-foreground">
                  {periodLabel || heading}
                  {" · "}
                  <span className="text-muted-foreground">Next term begins</span> {nextTerm || <span className="text-muted-foreground">to be announced</span>}
                </p>
              </div>
            </div>
            {isProvisional && (
              <span className="mt-3 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Provisional results</span>
            )}
          </div>

          <div
            className="flex flex-col justify-center rounded-xl px-5 py-4 text-white shadow-md"
            style={{ background: TILE_GRADIENT }}
            role="img"
            aria-label={`Average ${averagePercentage.toFixed(2)} percent, overall grade ${averageGrade.grade}`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">Average</p>
            <p className="mt-1.5 font-heading text-3xl font-bold leading-none tabular-nums">{averagePercentage.toFixed(2)}%</p>
            <p className="mt-2 text-[11px] text-white/80">Overall grade {averageGrade.grade}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-1 print:grid-cols-1 print:gap-3">
            <Stat label="Passed" note="subjects">{passed} / {sat}</Stat>
            <Stat label="Position" note={positionNote}>{positionValue}</Stat>
          </div>
        </div>
        {rankingFailed && <p role="alert" className="mt-3 text-xs text-red-700">Positions could not be calculated. Please try again later.</p>}

        <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-card shadow-sm print:mt-3">
          <table className="w-full min-w-[640px] border-collapse text-sm print:text-xs">
            <caption className="sr-only">Subject results</caption>
            <thead>
              <tr className="bg-primary text-white">
                {[["Subject", "text-left"], ["Out of", "text-right"], ["Score", "text-right"], ["Percentage", "text-left"], ["Grade", "text-center"], ["Comment", "text-left"]].map(([title, align]) => (
                  <th key={title} scope="col" className={`px-3 py-3 text-[11px] font-bold uppercase tracking-[0.14em] print:py-2 ${align}`}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.map((result, index) => {
                const percentage = percentageOf(result);
                const info = calculateGrade(percentage);
                return (
                  <tr key={`${result.subject}-${index}`} className="border-b border-border/70 odd:bg-card even:bg-secondary/60">
                    <th scope="row" className="px-3 py-2.5 text-left font-semibold text-foreground print:py-1.5">{result.subject}</th>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground print:py-1.5">{result.marks}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-foreground print:py-1.5">{result.absent ? "ABS" : result.scored.toFixed(2)}</td>
                    <td className="px-3 py-2.5 print:py-1.5">
                      {result.absent ? "—" : (
                        <div className="flex items-center gap-2.5">
                          <span aria-hidden="true" className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-primary/10">
                            <span className="block h-full rounded-full" style={{ width: `${clamp(percentage)}%`, background: BAR_GRADIENT }} />
                          </span>
                          <span className="w-14 text-xs tabular-nums text-muted-foreground">{percentage.toFixed(2)}%</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center print:py-1.5">{result.absent ? "—" : <GradeChip grade={info.grade} />}</td>
                    <td className="px-3 py-2.5 text-muted-foreground print:py-1.5">{result.comment || (result.absent ? "Did not sit this paper" : info.meaning)}</td>
                  </tr>
                );
              })}
              {results.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">No records found for this term.</td></tr>
              )}
            </tbody>
            {results.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-accent bg-secondary font-bold text-primary">
                  <th scope="row" className="px-3 py-2.5 text-left print:py-1.5">Average</th>
                  <td className="px-3 py-2.5 text-right">–</td>
                  <td className="px-3 py-2.5 text-right tabular-nums print:py-1.5">{averagePercentage.toFixed(2)}</td>
                  <td className="px-3 py-2.5 print:py-1.5">
                    <div className="flex items-center gap-2.5">
                      <span aria-hidden="true" className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-primary/10">
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${clamp(averagePercentage)}%` }} />
                      </span>
                      <span className="w-14 text-xs tabular-nums">{averagePercentage.toFixed(2)}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-center print:py-1.5"><GradeChip grade={averageGrade.grade} /></td>
                  <td className="px-3 py-2.5 print:py-1.5">{averageGrade.meaning}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 print:mt-3 print:grid-cols-2 print:gap-3">
          <CommentCard title="Teacher's comment" text={teacherComment} role="Class teacher" name={teacherName} date={teacherCommentDate} />
          <CommentCard
            title="Principal's overall comment"
            text={principalComment || "Awaiting principal review."}
            role="Principal"
            name={principalName}
            date={principalCommentDate}
            tinted
          />
        </div>

        <section aria-label="Attendance" className="mt-4 break-inside-avoid rounded-xl border border-border bg-card px-5 py-4 shadow-sm print:mt-3 print:py-3">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] print:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <Label>Attendance</Label>
              <p className="mt-1.5 font-heading text-xl font-bold tabular-nums text-primary">
                {attendance.present} / {attendance.totalDays} days
              </p>
              <div
                className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${attendance.present} present, ${attendance.late} late, ${attendance.excused} excused, ${attendance.absent} unexcused absent`}
              >
                {attendanceTotal > 0 && ATTENDANCE_SEGMENTS.map((segment) => (
                  <div key={segment.key} className={segment.color} style={{ width: `${(attendance[segment.key] / attendanceTotal) * 100}%` }} />
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {attendance.calendarLabel} through {attendance.throughDate || "report period"} · {attendance.schoolDays} school days
              </p>
            </div>
            <div>
              <Label>Absent</Label>
              <p className="mt-1.5 font-heading text-xl font-bold tabular-nums text-primary">{attendance.absent} {attendance.absent === 1 ? "day" : "days"}</p>
              <p className="mt-1.5 text-[11px] text-muted-foreground">{attendance.excused} excused · {attendance.late} late</p>
            </div>
            <div>
              <Label>Other</Label>
              <p className="mt-1.5 text-sm font-semibold text-foreground">{attendance.unrecorded} unmarked</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{attendance.sickBay} sick bay · {attendance.suspended} suspended</p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Unexcused absence dates: {attendance.absentDates.length ? attendance.absentDates.join(", ") : "None recorded"}
          </p>

          {sortedTerms.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <Label>Attendance by term{termAttendanceYear ? ` · ${termAttendanceYear}` : ""}</Label>
              <ul className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-3 print:grid-cols-3">
                {sortedTerms.map((summary) => (
                  <li key={summary.id} className="text-[11px] text-muted-foreground">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-foreground">{summary.term_name}</span>
                      <span className="font-bold tabular-nums text-foreground">{Number(summary.attendance_percentage).toFixed(1)}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${clamp(Number(summary.attendance_percentage))}%` }} />
                    </div>
                    <p className="mt-0.5">{summary.days_present} present · {summary.days_absent} absent · {summary.total_school_days} school days{summary.is_out_of_date ? " · needs refresh" : ""}</p>
                  </li>
                ))}
              </ul>
              {showYearToDate && (
                <p className="mt-2 text-[11px] font-semibold text-foreground">
                  Year to date: {termAttendance.reduce((total, summary) => total + summary.days_present + summary.days_late, 0)} present/late days from {termAttendance.reduce((total, summary) => total + summary.total_school_days, 0)} scheduled school days.
                </p>
              )}
            </div>
          )}
        </section>

        <div className="mt-6 grid grid-cols-2 gap-8 print:mt-3 print:gap-6">
          <SignatureLine role="Class teacher" name={teacherName} signatureUrl={teacherSignatureUrl} />
          <SignatureLine role="Principal" name={principalName} signatureUrl={principalSignatureUrl} />
        </div>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground print:mt-3">
          <div className="flex items-center gap-3">
            {qrUrl && (
              <QrCode value={qrUrl} label="QR code linking to this report in the student's portal account" className="h-20 w-20 shrink-0 rounded border border-primary/30 bg-white print:h-16 print:w-16" />
            )}
            <p>
              This report is electronically generated.
              {qrUrl && <span className="mt-0.5 block">Scan the code to open it in the student&apos;s portal account.</span>}
            </p>
          </div>
          <p><span className="font-semibold text-foreground">{schoolContact.name}</span> · Masvingo, Zimbabwe</p>
        </footer>
      </div>
    </div>
  );
};

export default ReportCardSheet;
