import { useMemo } from "react";
import { Ban, CheckCircle2, Loader2, Printer, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadAuthenticatedFile, getErrorMessage } from "@/lib/api";
import { formatMoney, formatSchoolDate } from "@/lib/finance";
import { usePayments, type Payment } from "@/lib/hooks";
import { newestFirst, summarisePayments } from "@/lib/paymentHistory";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { cn } from "@/lib/utils";

interface Props {
  studentId: number;
  /** Shown in the empty state, e.g. "your child". */
  who?: string;
}

const printReceipt = (payment: Payment) => exportReceiptPdf({
  receipt_no: payment.receipt_no, invoice_no: payment.invoice_no, student_name: payment.student_name, amount: payment.amount,
  currency: payment.currency, method: payment.method, reference: payment.reference, date: formatSchoolDate(payment.date), recorded_by: payment.recorded_by_name,
});

/**
 * Every payment made on one learner's account. The learner, their parents, the accounts office and the administrator
 * all read this from the same ledger, so a payment recorded by Accounts appears here for everyone.
 */
const PaymentHistory = ({ studentId, who = "this learner" }: Props) => {
  const { data: payments = [], isLoading, error, isFetching } = usePayments({ student: studentId });
  const rows = useMemo(() => newestFirst(payments), [payments]);
  const summary = useMemo(() => summarisePayments(payments), [payments]);

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-7 w-7 animate-spin text-primary" aria-label="Loading payments" /></div>;
  if (error) return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Payments could not be loaded. {getErrorMessage(error)}</div>;

  return (
    <section aria-label="Payment history" className="space-y-4" aria-busy={isFetching}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total paid</p>
          {summary.totals.length ? summary.totals.map((item) => <p key={item.currency} data-testid="paid-total" className="text-xl font-bold tabular-nums text-emerald-700">{formatMoney(item.amount, item.currency)}</p>) : <p className="text-xl font-bold text-muted-foreground">Nothing yet</p>}
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Receipts</p>
          <p className="text-xl font-bold tabular-nums">{summary.received}</p>
          {summary.voided > 0 && <p className="text-xs text-muted-foreground">{summary.voided} cancelled, not counted</p>}
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Last payment</p>
          {summary.last ? <><p className="text-xl font-bold tabular-nums">{formatMoney(summary.last.amount, summary.last.currency)}</p><p className="text-xs text-muted-foreground">{formatSchoolDate(summary.last.date)}</p></> : <p className="text-xl font-bold text-muted-foreground">None</p>}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No payments have been recorded for {who} yet. They appear here as soon as the accounts office records them.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
          {rows.map((payment) => {
            const posted = payment.status === "posted";
            return (
              <li key={payment.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className={cn("rounded-full p-2", posted ? "bg-emerald-100 text-emerald-700" : "bg-destructive/10 text-destructive")} aria-hidden="true">{posted ? <CheckCircle2 className="h-4 w-4" /> : <Ban className="h-4 w-4" />}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{payment.method} · {payment.invoice_no}{payment.term ? ` · ${payment.term}${payment.academic_year ? ` ${payment.academic_year}` : ""}` : ""}{posted ? "" : " · Cancelled"}</p>
                  <p className="text-xs text-muted-foreground">{formatSchoolDate(payment.date)} · Receipt {payment.receipt_no}{payment.reference ? ` · Ref ${payment.reference}` : ""}{payment.recorded_by_name ? ` · Recorded by ${payment.recorded_by_name}` : ""}</p>
                  {!posted && payment.void_reason && <p className="text-xs text-destructive">Reason: {payment.void_reason}</p>}
                </div>
                <p className={cn("font-semibold tabular-nums", posted ? "text-emerald-700" : "text-muted-foreground line-through")}>{formatMoney(payment.amount, payment.currency)}</p>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" disabled={!posted} aria-label={`Download receipt ${payment.receipt_no} as PDF`} title="Download receipt" onClick={() => void printReceipt(payment)}><Printer className="h-4 w-4" /></Button>
                  {payment.receipt_url && <Button variant="ghost" size="icon" aria-label={`Download proof for ${payment.receipt_no}`} title="Download the attached proof of payment" onClick={() => void downloadAuthenticatedFile(payment.receipt_url!, payment.receipt_filename || `proof-${payment.receipt_no}`).catch((e) => toast.error(getErrorMessage(e)))}><Upload className="h-4 w-4" /></Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default PaymentHistory;
