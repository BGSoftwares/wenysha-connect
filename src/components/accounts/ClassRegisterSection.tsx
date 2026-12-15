import { useMemo, useState } from "react";
import StudentPaymentsDialog from "@/components/finance/StudentPaymentsDialog";
import { CreditCard, FileText, Loader2, Phone, Receipt, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getErrorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/finance";
import { useStudents, type Student } from "@/lib/hooks";
import { creditText, feeAmountText, feeBucket, groupByClass, isPartPaid, owedText, primaryContact, summariseFees, type FeeBucket } from "@/lib/studentFinance";
import { cn } from "@/lib/utils";

interface Props {
  onRecordPayment: (target: { studentId: number }) => void;
  onOpenStatement: (studentName: string) => void;
}

const FILTERS: Array<{ id: FeeBucket | "all"; label: string }> = [
  { id: "all", label: "Everyone" },
  { id: "owing", label: "Owing" },
  { id: "paid", label: "Fully paid" },
  { id: "unbilled", label: "No invoice" },
];

const matches = (student: Student, q: string) => {
  if (!q) return true;
  const guardians = (student.next_of_kin ?? []).map((g) => `${g.name} ${g.phone ?? ""}`).join(" ");
  return `${student.name} ${student.student_id} ${guardians}`.toLowerCase().includes(q);
};

const ClassRegisterSection = ({ onRecordPayment, onOpenStatement }: Props) => {
  const { data: students = [], isLoading, error } = useStudents();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FeeBucket | "all">("all");
  const [historyFor, setHistoryFor] = useState<{ id: number; name: string } | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = students.filter((s) => matches(s, q) && (filter === "all" || feeBucket(s) === filter));
    return groupByClass(visible);
  }, [students, query, filter]);
  const overall = useMemo(() => summariseFees(students), [students]);

  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading learners" /></div>;
  if (error) return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">The class register could not be loaded. {getErrorMessage(error)}</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search class register" placeholder="Search learner, admission no., parent name or phone" value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 pl-9" />
        </div>
        <div role="group" aria-label="Fee standing" className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}
              className={cn("h-10 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", filter === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/50")}>{item.label}</button>
          ))}
        </div>
        <p className="w-full text-sm text-muted-foreground">
          {overall.total} enrolled · {overall.owing} owing{overall.owedByCurrency.length ? ` ${overall.owedByCurrency.map((x) => formatMoney(x.amount, x.currency)).join(" + ")}` : ""} · {overall.paid} fully paid · {overall.unbilled} not yet invoiced
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">{students.length === 0 ? "No learners have been enrolled yet." : "No learner matches this search."}</p>
      ) : groups.map((group) => (
        <details key={group.className} open className="group overflow-hidden rounded-2xl border bg-card">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 bg-muted/40 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="font-heading text-lg font-black">{group.className} <span className="text-sm font-medium text-muted-foreground">· {group.students.length} learner{group.students.length === 1 ? "" : "s"}</span></span>
            <span className={cn("text-sm font-semibold", group.owing ? "text-destructive" : "text-emerald-700")}>
              {group.owing ? `${group.owing} owing · ${group.owedByCurrency.map((x) => formatMoney(x.amount, x.currency)).join(" + ")}` : "All billed learners paid"}
            </span>
          </summary>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Learner</TableHead>
                  <TableHead>Parent / guardian</TableHead>
                  <TableHead className="text-right">Billed</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {group.students.map((student) => {
                  const bucket = feeBucket(student);
                  const { main, others } = primaryContact(student.next_of_kin);
                  return (
                    <TableRow key={student.id}>
                      <TableCell>
                        <p className="font-medium">{student.name}</p>
                        <p className="text-xs text-muted-foreground">{student.student_id}</p>
                      </TableCell>
                      <TableCell>
                        {main ? (
                          <>
                            <p className="text-sm">{main.name}{main.relationship ? <span className="text-xs text-muted-foreground"> ({main.relationship})</span> : null}</p>
                            <a href={`tel:${main.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><Phone className="h-3.5 w-3.5" />{main.phone}</a>
                            {others > 0 && <span className="ml-2 text-xs text-muted-foreground">+{others} more</span>}
                          </>
                        ) : <span className="text-sm text-muted-foreground">No parent number on file</span>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{feeAmountText(student.fees, "billed")}</TableCell>
                      <TableCell className="text-right tabular-nums">{feeAmountText(student.fees, "paid")}</TableCell>
                      <TableCell className="text-right">
                        {bucket === "owing" ? <><span className="font-semibold tabular-nums text-destructive">{owedText(student.fees)}</span><span className="block text-xs text-muted-foreground">{isPartPaid(student.fees) ? "Part paid" : "Not paid"}</span></>
                          : creditText(student.fees) ? <><span className="font-semibold tabular-nums text-emerald-700">+{creditText(student.fees)}</span><span className="block text-xs text-muted-foreground">credit for next term</span></>
                          : bucket === "paid" ? <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Fully paid</span>
                          : <span className="rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground">No invoice</span>}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {bucket === "owing" && <Button size="sm" variant="outline" className="gap-1" aria-label={`Record payment for ${student.name}`} onClick={() => onRecordPayment({ studentId: student.id })}><CreditCard className="h-4 w-4" />Record</Button>}
                          <Button size="sm" variant="ghost" className="gap-1" aria-label={`View payments by ${student.name}`} onClick={() => setHistoryFor({ id: student.id, name: student.name })}><Receipt className="h-4 w-4" />Payments</Button>
                          <Button size="sm" variant="ghost" className="gap-1" aria-label={`Open statement for ${student.name}`} onClick={() => onOpenStatement(student.name)}><FileText className="h-4 w-4" />Statement</Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </details>
      ))}
      <StudentPaymentsDialog student={historyFor} onClose={() => setHistoryFor(null)} />
    </div>
  );
};

export default ClassRegisterSection;
