import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Printer, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/api";
import { formatMoney, schoolDateInput } from "@/lib/finance";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { receiptFromPayment } from "@/lib/receipt";
import { useCreateOtherPayment, useStudents, type OtherPaymentCategory, type Payment } from "@/lib/hooks";

const CATEGORIES: Array<{ value: OtherPaymentCategory; label: string }> = [
  { value: "uniform", label: "School uniform" },
  { value: "stationery", label: "Stationery and books" },
  { value: "trip", label: "School trip" },
  { value: "sports", label: "Sports and clubs" },
  { value: "exam", label: "Exam fees" },
  { value: "other", label: "Other" },
];
const METHODS = ["Cash", "Bank Transfer", "Mobile Money", "POS", "Cheque", "Other"];
const field = "h-11 w-full rounded-xl border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const labelClass = "mb-1 block text-xs font-semibold text-foreground";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Accounts office: take payment for something other than term fees (a blazer, books, a trip) and print the till receipt.
 * The payment joins the learner's history, so the learner, their parents and the administrator all see it.
 */
const OtherPaymentDialog = ({ open, onOpenChange }: Props) => {
  const { data: students = [] } = useStudents();
  const create = useCreateOtherPayment();
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState<number | null>(null);
  const [category, setCategory] = useState<OtherPaymentCategory>("uniform");
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [method, setMethod] = useState("Cash");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(schoolDateInput());
  const [saved, setSaved] = useState<Payment | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery(""); setStudentId(null); setCategory("uniform"); setItem(""); setAmount("");
    setCurrency("USD"); setMethod("Cash"); setReference(""); setDate(schoolDateInput()); setSaved(null);
  }, [open]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return students
      .filter((student) => `${student.name} ${student.student_id} ${student.class_name}`.toLowerCase().includes(needle))
      .slice(0, 6);
  }, [students, query]);
  const student = students.find((entry) => entry.id === studentId) ?? null;
  const amountNumber = Number(amount);
  const canSave = Boolean(student) && Number.isFinite(amountNumber) && amountNumber > 0 && !create.isPending;

  const save = async () => {
    if (!student || !canSave) return;
    try {
      const payment = await create.mutateAsync({
        student: student.id, category, item: item.trim(), amount: amountNumber, currency, method,
        reference: reference.trim(), date,
      });
      setSaved(payment);
      toast.success(`Receipt ${payment.receipt_no} recorded`);
      void exportReceiptPdf(receiptFromPayment(payment));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!create.isPending) onOpenChange(next); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Uniform and other payments</DialogTitle>
          <DialogDescription>Record money received for something that is not term fees. A receipt is printed and the payment appears in the learner's history.</DialogDescription>
        </DialogHeader>

        {saved ? (
          <div className="space-y-4" data-testid="other-payment-receipt">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="flex items-center gap-2 font-semibold text-emerald-900"><CheckCircle2 className="h-5 w-5" />Payment recorded</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-muted-foreground">Receipt no.</dt><dd className="font-mono font-semibold">{saved.receipt_no}</dd></div>
                <div><dt className="text-muted-foreground">Amount</dt><dd className="font-semibold">{formatMoney(saved.amount, saved.currency)}</dd></div>
                <div><dt className="text-muted-foreground">Learner</dt><dd>{saved.student_name}{saved.class_name ? ` · ${saved.class_name}` : ""}</dd></div>
                <div><dt className="text-muted-foreground">For</dt><dd>{saved.reason}</dd></div>
              </dl>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="h-11 flex-1 gap-2" onClick={() => void exportReceiptPdf(receiptFromPayment(saved))}><Printer className="h-4 w-4" />Print receipt again</Button>
              <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => { setSaved(null); setItem(""); setAmount(""); setReference(""); setStudentId(null); setQuery(""); }}>Record another</Button>
              <Button type="button" variant="gold" className="h-11 flex-1" onClick={() => onOpenChange(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label htmlFor="other-student" className={labelClass}>Learner</label>
              {student ? (
                <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-3 py-2 text-sm">
                  <span><strong>{student.name}</strong> · {student.class_name} · {student.student_id}</span>
                  <button type="button" className="text-xs font-semibold text-primary underline" onClick={() => { setStudentId(null); setQuery(""); }}>Change</button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input id="other-student" className="h-11 rounded-xl pl-9" placeholder="Search by name, ID or class" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" />
                  {matches.length > 0 && (
                    <ul className="mt-2 divide-y rounded-xl border bg-card" role="listbox" aria-label="Matching learners">
                      {matches.map((entry) => (
                        <li key={entry.id}>
                          <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-muted/50" onClick={() => setStudentId(entry.id)}>
                            <strong>{entry.name}</strong> <span className="text-muted-foreground">· {entry.class_name} · {entry.student_id}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="other-category" className={labelClass}>What is it for?</label>
                <select id="other-category" className={field} value={category} onChange={(event) => setCategory(event.target.value as OtherPaymentCategory)}>
                  {CATEGORIES.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="other-item" className={labelClass}>Item details (optional)</label>
                <Input id="other-item" className="h-11 rounded-xl" maxLength={100} placeholder="e.g. Blazer size 32" value={item} onChange={(event) => setItem(event.target.value)} />
              </div>
              <div>
                <label htmlFor="other-amount" className={labelClass}>Amount received</label>
                <Input id="other-amount" className="h-11 rounded-xl" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} />
              </div>
              <div>
                <label htmlFor="other-currency" className={labelClass}>Currency</label>
                <select id="other-currency" className={field} value={currency} onChange={(event) => setCurrency(event.target.value)}>
                  <option value="USD">USD</option>
                  <option value="ZWG">ZWG</option>
                </select>
              </div>
              <div>
                <label htmlFor="other-method" className={labelClass}>Paid by</label>
                <select id="other-method" className={field} value={method} onChange={(event) => setMethod(event.target.value)}>
                  {METHODS.map((entry) => <option key={entry}>{entry}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="other-date" className={labelClass}>Date</label>
                <Input id="other-date" type="date" className="h-11 rounded-xl" value={date} onChange={(event) => setDate(event.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="other-reference" className={labelClass}>Reference (optional)</label>
              <Input id="other-reference" className="h-11 rounded-xl" maxLength={64} placeholder="Leave blank to use the receipt number" value={reference} onChange={(event) => setReference(event.target.value)} />
            </div>
            <Button type="button" variant="gold" className="h-12 w-full gap-2" disabled={!canSave} onClick={() => void save()}>
              {create.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving…</> : "Save and print receipt"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default OtherPaymentDialog;
