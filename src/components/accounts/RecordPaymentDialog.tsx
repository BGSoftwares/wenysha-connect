import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Loader2, Printer, Search, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { getErrorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/confirm";
import { formatMoney, formatSchoolDate, schoolDateInput } from "@/lib/finance";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { fullBalanceText, groupByPayer, invoiceOutstanding, searchPayers } from "@/lib/paymentForm";
import { paymentSchema, validateFile, type PaymentFormData } from "@/lib/validations";
import { useCreatePayment, type Invoice, type Payment } from "@/lib/hooks";
import { cn } from "@/lib/utils";

const METHODS = ["Cash", "Bank Transfer", "Mobile Money", "POS", "Cheque", "Other"] as const;
const NEEDS_REFERENCE = new Set(["Bank Transfer", "Mobile Money", "POS", "Cheque"]);
const emptyForm = (): PaymentFormData => ({ invoiceId: "", date: schoolDateInput(), amount: "", method: "Cash", reference: "" });

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoices: Invoice[] | undefined;
  /** Open straight on this invoice (from a row action). */
  initialInvoiceId?: number | null;
  /** Open straight on this learner's invoices. */
  initialStudentId?: number | null;
}

const labelClass = "text-xs font-semibold text-foreground";

const RecordPaymentDialog = ({ open, onOpenChange, invoices, initialInvoiceId, initialStudentId }: Props) => {
  const createPayment = useCreatePayment();
  const payers = useMemo(() => groupByPayer(invoices), [invoices]);
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState<number | null>(null);
  const [proof, setProof] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saved, setSaved] = useState<Payment | null>(null);

  const form = useForm<PaymentFormData>({ resolver: zodResolver(paymentSchema), defaultValues: emptyForm() });
  const invoiceId = form.watch("invoiceId");
  const method = form.watch("method");
  const amountText = form.watch("amount");

  const payer = payers.find((group) => group.studentId === studentId) ?? null;
  const invoice = payer?.invoices.find((item) => String(item.id) === invoiceId) ?? null;
  const owed = invoice ? invoiceOutstanding(invoice) : 0;
  const entered = Number(amountText);
  const validEntered = Number.isFinite(entered) && entered > 0 ? entered : 0;
  const remaining = invoice ? owed - validEntered : 0;
  const matches = useMemo(() => searchPayers(payers, query).slice(0, 6), [payers, query]);

  const chooseInvoice = (item: Invoice) => {
    form.setValue("invoiceId", String(item.id), { shouldValidate: true });
    form.setValue("amount", fullBalanceText(item), { shouldValidate: true });
  };
  const choosePayer = (id: number | null) => {
    setStudentId(id);
    form.setValue("invoiceId", "");
    form.setValue("amount", "");
    const group = payers.find((item) => item.studentId === id);
    if (group?.invoices.length === 1) chooseInvoice(group.invoices[0]);
  };

  // Each time the dialog opens, start clean — or on the learner/invoice the officer came from.
  useEffect(() => {
    if (!open) return;
    setQuery(""); setProof(null); setSaved(null);
    form.reset(emptyForm());
    const byInvoice = initialInvoiceId ? payers.find((g) => g.invoices.some((i) => i.id === initialInvoiceId)) : null;
    const target = byInvoice ?? payers.find((g) => g.studentId === initialStudentId) ?? null;
    setStudentId(target?.studentId ?? null);
    if (target) {
      const wanted = target.invoices.find((i) => i.id === initialInvoiceId) ?? (target.invoices.length === 1 ? target.invoices[0] : null);
      if (wanted) { form.setValue("invoiceId", String(wanted.id)); form.setValue("amount", fullBalanceText(wanted)); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = () => { if (!savingRef.current) onOpenChange(false); };

  const submit = async (data: PaymentFormData) => {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true);
    try {
      if (!invoice) { toast.error("Choose a learner and an invoice first."); return; }
      const amount = Number(data.amount);
      if (amount > owed) {
        const ok = await confirmAction(`This payment of ${formatMoney(amount, invoice.currency)} exceeds the outstanding balance of ${formatMoney(owed, invoice.currency)}. The excess will be recorded as credit on the learner's account. Continue?`);
        if (!ok) return;
      }
      const payment = await createPayment.mutateAsync({
        invoice: invoice.id, amount, method: data.method, reference: data.reference?.trim() || "", date: data.date, receipt_file: proof || undefined,
      });
      setSaved(payment);
      toast.success(`Receipt ${payment.receipt_no} recorded for invoice ${payment.invoice_no}`);
    } catch (error) {
      toast.error(`Payment was not recorded. ${getErrorMessage(error)}`);
    } finally {
      savingRef.current = false; setSaving(false);
    }
  };

  const recordAnother = () => {
    setSaved(null); setProof(null); setQuery(""); setStudentId(null); form.reset(emptyForm());
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto border-none bg-card p-0 shadow-2xl">
        {saved ? (
          <div className="space-y-5 p-6 sm:p-8" data-testid="payment-receipt">
            <DialogHeader>
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-6 w-6" /></div>
              <DialogTitle className="font-heading text-2xl font-black">Payment recorded</DialogTitle>
              <DialogDescription>The learner’s fee status, invoice and portal balance have been updated.</DialogDescription>
            </DialogHeader>
            <dl className="grid gap-x-6 gap-y-3 rounded-xl border bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Receipt</dt><dd className="font-mono font-semibold">{saved.receipt_no}</dd></div>
              <div><dt className="text-muted-foreground">Amount</dt><dd className="font-semibold">{formatMoney(saved.amount, saved.currency)}</dd></div>
              <div><dt className="text-muted-foreground">Learner</dt><dd className="font-semibold">{saved.student_name}</dd></div>
              <div><dt className="text-muted-foreground">Invoice</dt><dd className="font-mono">{saved.invoice_no}{saved.term ? ` · ${saved.term}${saved.academic_year ? ` ${saved.academic_year}` : ""}` : ""}</dd></div>
              <div><dt className="text-muted-foreground">Method</dt><dd>{saved.method}{saved.reference ? ` · ${saved.reference}` : ""}</dd></div>
              <div><dt className="text-muted-foreground">Date</dt><dd>{formatSchoolDate(saved.date)}</dd></div>
            </dl>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="h-11 flex-1 gap-2" onClick={() => exportReceiptPdf({
                receipt_no: saved.receipt_no, invoice_no: saved.invoice_no, student_name: saved.student_name, amount: saved.amount,
                currency: saved.currency, method: saved.method, reference: saved.reference, date: formatSchoolDate(saved.date), recorded_by: saved.recorded_by_name,
              })}><Printer className="h-4 w-4" />Download receipt</Button>
              <Button type="button" variant="outline" className="h-11 flex-1" onClick={recordAnother}>Record another payment</Button>
              <Button type="button" variant="gold" className="h-11 flex-1" onClick={() => onOpenChange(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} noValidate className="space-y-6 p-6 sm:p-8">
              <DialogHeader>
                <DialogTitle className="font-heading text-2xl font-black">Record a payment</DialogTitle>
                <DialogDescription>Find the learner, pick the term being paid, then enter what was received. The receipt number is generated for you.</DialogDescription>
              </DialogHeader>

              <section aria-labelledby="rp-learner" className="space-y-2">
                <h3 id="rp-learner" className={labelClass}>Learner</h3>
                {payer ? (
                  <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-4 py-3">
                    <div>
                      <p className="font-semibold">{payer.name}</p>
                      <p className="text-xs text-muted-foreground">{[payer.admissionNo, payer.className].filter(Boolean).join(" · ")}</p>
                    </div>
                    <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={() => choosePayer(null)}><X className="h-4 w-4" />Change</Button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input aria-label="Search learner" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, admission number, class or invoice no." className="h-12 pl-9" />
                    </div>
                    {payers.length === 0 ? (
                      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">No learner has an unpaid invoice right now. Generate an invoice under Invoices, or enrol a new learner, then come back.</p>
                    ) : matches.length === 0 ? (
                      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">No learner with an unpaid invoice matches “{query}”. Learners who are fully paid are not listed.</p>
                    ) : (
                      <ul className="divide-y overflow-hidden rounded-xl border" aria-label="Matching learners">
                        {matches.map((group) => {
                          const total = group.invoices.reduce((sum, item) => sum + invoiceOutstanding(item), 0);
                          return (
                            <li key={group.studentId}>
                              <button type="button" onClick={() => choosePayer(group.studentId)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                                <span>
                                  <span className="block font-medium">{group.name}</span>
                                  <span className="block text-xs text-muted-foreground">{[group.admissionNo, group.className].filter(Boolean).join(" · ")}</span>
                                </span>
                                <span className="text-right text-sm font-semibold text-destructive">{formatMoney(total, group.invoices[0].currency)}<span className="block text-xs font-normal text-muted-foreground">{group.invoices.length} unpaid invoice{group.invoices.length === 1 ? "" : "s"}</span></span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </>
                )}
              </section>

              {payer && (
                <section aria-labelledby="rp-invoice" className="space-y-2">
                  <h3 id="rp-invoice" className={labelClass}>Which invoice is being paid?</h3>
                  <div role="radiogroup" aria-labelledby="rp-invoice" className="grid gap-2 sm:grid-cols-2">
                    {payer.invoices.map((item) => {
                      const selected = String(item.id) === invoiceId;
                      return (
                        <button key={item.id} type="button" role="radio" aria-checked={selected} onClick={() => chooseInvoice(item)}
                          className={cn("rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/40")}>
                          <span className="block font-semibold">{item.term}{item.academic_year ? ` ${item.academic_year}` : ""}</span>
                          <span className="block font-mono text-xs text-muted-foreground">{item.invoice_no}</span>
                          <span className="mt-1 block text-sm">Owes <strong>{formatMoney(invoiceOutstanding(item), item.currency)}</strong> <span className="text-muted-foreground">of {formatMoney(item.amount, item.currency)}</span></span>
                        </button>
                      );
                    })}
                  </div>
                  {form.formState.errors.invoiceId && <p role="alert" className="text-sm font-medium text-destructive">{form.formState.errors.invoiceId.message}</p>}
                </section>
              )}

              {invoice && (
                <section aria-labelledby="rp-details" className="space-y-4">
                  <h3 id="rp-details" className={labelClass}>Payment details</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="amount" render={({ field }) => (
                      <FormItem>
                        <FormLabel className={labelClass}>Amount received ({invoice.currency})</FormLabel>
                        <FormControl><Input type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" className="h-12 text-lg font-semibold" {...field} /></FormControl>
                        <button type="button" className="text-xs font-medium text-primary underline-offset-2 hover:underline" onClick={() => form.setValue("amount", fullBalanceText(invoice), { shouldValidate: true })}>Pay full balance ({formatMoney(owed, invoice.currency)})</button>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="date" render={({ field }) => (
                      <FormItem>
                        <FormLabel className={labelClass}>Date received</FormLabel>
                        <FormControl><Input type="date" className="h-12" max={schoolDateInput()} {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>

                  <FormField control={form.control} name="method" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={labelClass}>How was it paid?</FormLabel>
                      <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {METHODS.map((name) => (
                          <button key={name} type="button" role="radio" aria-checked={field.value === name} onClick={() => field.onChange(name)}
                            className={cn("h-11 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", field.value === name ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/50")}>{name}</button>
                        ))}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="reference" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={labelClass}>{NEEDS_REFERENCE.has(method) ? "Transaction reference" : "Reference (optional)"}</FormLabel>
                      <FormControl><Input placeholder={NEEDS_REFERENCE.has(method) ? "Bank, wallet, terminal or cheque number" : "Leave blank to use the receipt number"} className="h-12" maxLength={64} {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <div className="space-y-2 rounded-xl border border-dashed p-4">
                    <label htmlFor="payment-receipt" className={cn(labelClass, "flex items-center gap-2")}><Upload className="h-4 w-4 text-primary" />Attach source proof (recommended)</label>
                    <input id="payment-receipt" type="file" accept="image/*,.pdf" disabled={saving}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (!file) { setProof(null); return; }
                        const problem = validateFile(file);
                        if (problem) { setProof(null); e.target.value = ""; toast.error(problem); return; }
                        setProof(file);
                      }}
                      className="w-full cursor-pointer text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1 file:text-xs file:text-primary-foreground disabled:opacity-50" />
                    {proof && <p className="flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />{proof.name} ({Math.max(1, Math.round(proof.size / 1024))} KB)</p>}
                  </div>

                  <div className="rounded-xl bg-muted/40 p-4 text-sm" aria-live="polite" data-testid="payment-summary">
                    <div className="flex justify-between"><span className="text-muted-foreground">Balance on invoice</span><span>{formatMoney(owed, invoice.currency)}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">This payment</span><span>− {formatMoney(validEntered, invoice.currency)}</span></div>
                    <div className="mt-2 flex justify-between border-t pt-2 font-semibold">
                      {remaining >= 0 ? <><span>Balance after payment</span><span>{formatMoney(remaining, invoice.currency)}</span></> : <><span>Credit on account</span><span>{formatMoney(-remaining, invoice.currency)}</span></>}
                    </div>
                  </div>
                  {remaining < 0 && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>This is {formatMoney(-remaining, invoice.currency)} more than the invoice balance. You will be asked to confirm before the excess is kept as credit.</p>
                    </div>
                  )}
                </section>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" className="h-12 sm:min-w-28" onClick={close} disabled={saving}>Discard</Button>
                <Button type="submit" variant="gold" className="h-12 sm:min-w-40" disabled={saving || !invoice}>
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Recording...</> : "Post Payment"}
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RecordPaymentDialog;
