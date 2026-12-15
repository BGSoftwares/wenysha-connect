import { useMemo, useState } from "react";
import StudentPaymentsDialog from "@/components/finance/StudentPaymentsDialog";
import { toast } from "sonner";
import { AlertTriangle, BellRing, CheckCircle2, CreditCard, FileText, Loader2, Receipt, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DashboardTable } from "@/components/dashboard/DashboardTable";
import { useTableNavigation } from "@/hooks/useTableNavigation";
import { getErrorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/finance";
import { useClasses, useInvoices, useSendLearnerNotice, useStudents, type Student } from "@/lib/hooks";
import {
  buildFeeReminder, byAmountOwed, creditText, feeBucket, filterFeeStudents, isPartPaid, owedText, summariseFees, type FeeBucket,
} from "@/lib/studentFinance";
import { cn } from "@/lib/utils";

type Tab = FeeBucket | "all";

interface Props {
  initialTab?: Tab;
  onRecordPayment: (target: { studentId: number }) => void;
  onOpenStatement: (studentName: string) => void;
}

const StudentFeesSection = ({ initialTab = "owing", onRecordPayment, onOpenStatement }: Props) => {
  const { data: students = [], isLoading, error } = useStudents();
  const { data: classes = [] } = useClasses();
  const { data: invoices = [] } = useInvoices();
  const sendNotice = useSendLearnerNotice();

  const [tab, setTab] = useState<Tab>(initialTab);
  const [historyFor, setHistoryFor] = useState<{ id: number; name: string } | null>(null);
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState("all");
  const [reminderFor, setReminderFor] = useState<Student[] | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<{ sent: number; failed: Array<{ name: string; reason: string }> } | null>(null);

  const summary = useMemo(() => summariseFees(students), [students]);
  const rows = useMemo(
    () => filterFeeStudents(students, { bucket: tab, query, classId }).sort(tab === "owing" ? byAmountOwed : (a, b) => a.name.localeCompare(b.name)),
    [students, tab, query, classId],
  );
  const navigation = useTableNavigation(rows, `${tab}|${query}|${classId}`);
  const owingRows = rows.filter((student) => feeBucket(student) === "owing");
  // The invoice term each learner is being chased for, so the officer sees what the debt is for.
  const termsOwed = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const invoice of invoices) {
      if (invoice.is_void || Number(invoice.amount) <= Number(invoice.paid)) continue;
      const label = `${invoice.term}${invoice.academic_year ? ` ${invoice.academic_year}` : ""}`;
      map.set(invoice.student, [...(map.get(invoice.student) ?? []), label]);
    }
    return map;
  }, [invoices]);

  const tabs: Array<{ id: Tab; label: string; count: number; hint: string }> = [
    { id: "owing", label: "Not yet paid", count: summary.owing, hint: summary.owedByCurrency.map((x) => formatMoney(x.amount, x.currency)).join(" + ") || "Nothing owed" },
    { id: "paid", label: "Fully paid", count: summary.paid, hint: summary.withCredit ? `${summary.withCredit} with credit for next term` : "Cleared all invoices" },
    { id: "unbilled", label: "No invoice yet", count: summary.unbilled, hint: "Not billed for a term" },
    { id: "all", label: "Everyone", count: summary.total, hint: "All learners" },
  ];

  const openReminder = (targets: Student[]) => { setNote(""); setOutcome(null); setReminderFor(targets); };
  const closeReminder = () => { if (!sending) { setReminderFor(null); setOutcome(null); } };

  const sendReminders = async () => {
    if (!reminderFor) return;
    setSending(true);
    const failed: Array<{ name: string; reason: string }> = [];
    let sent = 0;
    for (const student of reminderFor) {
      const message = buildFeeReminder(student, note);
      if (!message) { failed.push({ name: student.name, reason: "Nothing is owed." }); continue; }
      try {
        await sendNotice.mutateAsync({ student: student.id, ...message });
        sent += 1;
      } catch (err) {
        failed.push({ name: student.name, reason: getErrorMessage(err) });
      }
    }
    setSending(false);
    setOutcome({ sent, failed });
    if (sent) toast.success(`Reminder sent to ${sent} learner${sent === 1 ? "" : "s"} and their parents.`);
    if (failed.length) toast.error(`${failed.length} reminder${failed.length === 1 ? " was" : "s were"} not sent.`);
  };

  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading learners" /></div>;
  if (error) return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Learner fees could not be loaded. {getErrorMessage(error)}</div>;

  const preview = reminderFor?.[0] ? buildFeeReminder(reminderFor[0], note) : null;

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Fee standing" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            className={cn("rounded-2xl border bg-card p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tab === item.id ? "border-primary ring-1 ring-primary" : "hover:bg-muted/40")}>
            <span className="flex items-center justify-between text-sm font-medium">{item.label}
              {item.id === "owing" ? <AlertTriangle className="h-4 w-4 text-destructive" /> : item.id === "paid" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : null}
            </span>
            <span className="mt-1 block text-3xl font-black tabular-nums">{item.count}</span>
            <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border bg-card p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search learners" placeholder="Search by name, admission number or class" value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 pl-9" />
          </div>
          <select aria-label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} className="h-11 rounded-md border border-input bg-background px-3 text-sm">
            <option value="all">All classes</option>
            {classes.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
          </select>
          <Button type="button" variant="gold" className="h-11 gap-2" disabled={owingRows.length === 0} onClick={() => openReminder(owingRows)}>
            <BellRing className="h-4 w-4" />Remind all shown ({owingRows.length})
          </Button>
        </div>

        <DashboardTable navigation={navigation} label="Learner fees">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Learner</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Standing</TableHead>
                <TableHead className="text-right">Billed</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Owes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  {students.length === 0 ? "No learners have been enrolled yet." : query || classId !== "all" ? "No learner matches this search." : tab === "owing" ? "Every billed learner has paid in full." : "Nobody is in this group."}
                </TableCell></TableRow>
              ) : navigation.visibleRows.map((student) => {
                const owing = feeBucket(student) === "owing";
                const money = (field: "billed" | "paid") => (student.fees?.balances ?? []).filter((b) => Number(b[field]) > 0).map((b) => formatMoney(b[field], b.currency)).join(" + ") || "—";
                return (
                  <TableRow key={student.id}>
                    <TableCell>
                      <p className="font-medium">{student.name}</p>
                      <p className="text-xs text-muted-foreground">{student.student_id}{termsOwed.get(student.id)?.length ? ` · ${[...new Set(termsOwed.get(student.id))].join(", ")}` : ""}</p>
                    </TableCell>
                    <TableCell>{student.class_name}</TableCell>
                    <TableCell>
                      {owing ? <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">{isPartPaid(student.fees) ? "Part paid" : "Not paid"}</span>
                        : feeBucket(student) === "paid" ? <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Fully paid</span>
                        : <span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">No invoice</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{money("billed")}</TableCell>
                    <TableCell className="text-right tabular-nums">{money("paid")}</TableCell>
                    <TableCell className={cn("text-right font-semibold tabular-nums", owing && "text-destructive")}>{owing ? owedText(student.fees) : creditText(student.fees) ? <span className="font-semibold text-emerald-700">+{creditText(student.fees)}<span className="block text-xs font-normal text-muted-foreground">credit for next term</span></span> : "—"}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {owing && <Button size="sm" variant="outline" className="gap-1" onClick={() => onRecordPayment({ studentId: student.id })} aria-label={`Record payment for ${student.name}`}><CreditCard className="h-4 w-4" />Record</Button>}
                        {owing && <Button size="sm" variant="outline" className="gap-1" onClick={() => openReminder([student])} aria-label={`Send fee reminder to ${student.name}`}><Send className="h-4 w-4" />Remind</Button>}
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => setHistoryFor({ id: student.id, name: student.name })} aria-label={`View payments by ${student.name}`}><Receipt className="h-4 w-4" />Payments</Button>
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => onOpenStatement(student.name)} aria-label={`Open statement for ${student.name}`}><FileText className="h-4 w-4" />Statement</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </DashboardTable>
      </div>

      <Dialog open={Boolean(reminderFor)} onOpenChange={(open) => { if (!open) closeReminder(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{reminderFor && reminderFor.length > 1 ? `Remind ${reminderFor.length} learners` : "Send a fee reminder"}</DialogTitle>
            <DialogDescription>The message appears in the learner’s portal and in their parents’ portal. Each one states the exact amount that learner owes.</DialogDescription>
          </DialogHeader>
          {outcome ? (
            <div className="space-y-3 text-sm" aria-live="polite">
              <p className="font-semibold">{outcome.sent} sent{outcome.failed.length ? `, ${outcome.failed.length} not sent` : ""}.</p>
              {outcome.failed.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive">
                  {outcome.failed.map((item) => <li key={item.name}><strong>{item.name}</strong>: {item.reason}</li>)}
                </ul>
              )}
              <DialogFooter><Button onClick={closeReminder}>Close</Button></DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              {preview && (
                <div className="rounded-xl border bg-muted/30 p-3 text-sm">
                  <p className="font-semibold">{preview.title}</p>
                  <p className="mt-1 whitespace-pre-line text-muted-foreground">{preview.content}</p>
                  {reminderFor && reminderFor.length > 1 && <p className="mt-2 text-xs text-muted-foreground">Preview for the first learner. Names and amounts change for each one.</p>}
                </div>
              )}
              <div className="space-y-1">
                <label htmlFor="reminder-note" className="text-xs font-semibold">Add a note (optional)</label>
                <Textarea id="reminder-note" rows={3} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: please pay before the end of the month." />
              </div>
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={closeReminder} disabled={sending}>Cancel</Button>
                <Button type="button" variant="gold" onClick={() => void sendReminders()} disabled={sending} className="gap-2">
                  {sending ? <><Loader2 className="h-4 w-4 animate-spin" />Sending…</> : <><Send className="h-4 w-4" />Send reminder{reminderFor && reminderFor.length > 1 ? `s (${reminderFor.length})` : ""}</>}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <StudentPaymentsDialog student={historyFor} onClose={() => setHistoryFor(null)} />
    </div>
  );
};

export default StudentFeesSection;
