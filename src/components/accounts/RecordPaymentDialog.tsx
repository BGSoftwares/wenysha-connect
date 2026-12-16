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
import { formatMoney, formatSchoolDate, schoolDateInput } from "@/lib/finance";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { creditAppliedTo, type PayerGroup, exceedsBalance, fullBalanceText, groupByPayer, payableFor, searchPayers } from "@/lib/paymentForm";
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
  const [creditKept, setCreditKept] = useState(0);
  // Set when the amount is more than the balance: the officer confirms inside this dialog.
  const [excessCheck, setExcessCheck] = useState<PaymentFormData | null>(null);

  const form = useForm<PaymentFormData>({ resolver: zodResolver(paymentSchema), defaultValues: emptyForm() });
  const invoiceId = form.watch("invoiceId");
  const method = form.watch("method");
  const amountText = form.watch("amount");

  const payer = payers.find((group) => group.studentId === studentId) ?? null;
  const invoice = payer?.invoices.find((item) => String(item.id) === invoiceId) ?? null;
  const owed = invoice && payer ? payableFor(payer, invoice) : 0;
  const creditApplied = invoice && payer ? creditAppliedTo(payer, invoice) : 0;
  const entered = Number(amountText);
  const validEntered = Number.isFinite(entered) && entered > 0 ? entered : 0;
  const remaining = invoice ? owed - validEntered : 0;
  const matches = useMemo(() => searchPayers(payers, query).slice(0, 6), [payers, query]);

  // `group` is passed when the learner was only just picked: `payer` still holds the previous render's value then.
  const chooseInvoice = (item: Invoice, group: PayerGroup | null = payer) => {
    form.setValue("invoiceId", String(item.id), { shouldValidate: true });
    form.setValue("amount", fullBalanceText(group ? payableFor(group, item) : 0), { shouldValidate: true });
  };
  const choosePayer = (id: number | null) => {
    setStudentId(id);
    form.setValue("invoiceId", "");
    form.setValue("amount", "");
    const group = payers.find((item) => item.studentId === id);
    if (group?.invoices.length === 1) chooseInvoice(group.invoices[0], group);
  };

  // Each time the dialog opens, start clean — or on the learner/invoice the officer came from.
  useEffect(() => {
    if (!open) return;
    setQuery(""); setProof(null); setSaved(null); setExcessCheck(null); setCreditKept(0);
    form.reset(emptyForm());
    const byInvoice = initialInvoiceId ? payers.find((g) => g.invoices.some((i) => i.id === initialInvoiceId)) : null;
    const target = byInvoice ?? payers.find((g) => g.studentId === initialStudentId) ?? null;
    setStudentId(target?.studentId ?? null);
    if (target) {
      const wanted = target.invoices.find((i) => i.id === initialInvoiceId) ?? (target.invoices.length === 1 ? target.invoices[0] : null);
      if (wanted) { form.setValue("invoiceId", String(wanted.id)); form.setValue("amount", fullBalanceText(payableFor(target, wanted))); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = () => { if (!savingRef.current) onOpenChange(false); };

  // Step 1: check the form. More than the balance needs a yes inside this dialog (a separate pop-up
  // cannot be clicked while this modal is open); anything else is posted straight away.
  const submit = async (data: PaymentFormData) => {
    if (savingRef.current) return;
    if (!invoice) { toast.error("Choose a learner and an invoice first."); return; }
    if (exceedsBalance(Number(data.amount), owed)) { setExcessCheck(data); return; }
    await post(data);
  };

  // Step 2: save the payment and show the receipt.
  const post = async (data: PaymentFormData) => {
    if (savingRef.current || !invoice) return;
    savingRef.current = true; setSaving(true);
    try {
      const amount = Number(data.amount);
      const payment = await createPayment.mutateAsync({
        invoice: invoice.id, amount, method: data.method, reference: data.reference?.trim() || "", date: data.date, receipt_file: proof || undefined,
      });
      setCreditKept(Math.max(0, Math.round((amount - owed) * 100) / 100));
      setExcessCheck(null);
      setSaved(payment);
      toast.success(`Receipt ${payment.receipt_no} recorded for invoice ${payment.invoice_no}`);
    } catch (error) {
      setExcessCheck(null);
      toast.error(`Payment was not recorded. ${getErrorMessage(error)}`);
    } finally {
      savingRef.current = false; setSaving(false);
    }
  };

  const recordAnother = () => {
    setSaved(null); setCreditKept(0); setExcessCheck(null); setProof(null); setQuery(""); setStudentId(null); form.reset(emptyForm());
  };

  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  const stepBadge = (n: number, done: boolean) => (
    <span aria-hidden className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", done ? "bg-emerald-600 text-white" : "bg-primary text-primary-foreground")}>{done ? <CheckCircle2 className="h-4 w-4" /> : n}</span>
  );
  const stepTitle = "flex items-center gap-2 text-sm font-semibold text-foreground";

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className={cn("max-h-[94vh] gap-0 overflow-y-auto border-none bg-card p-0 shadow-2xl", saved ? "max-w-lg" : "max-w-4xl [&>button]:text-primary-foreground")}>
        {saved ? (
          <div className="space-y-5 p-6 sm:p-8" data-testid="payment-receipt">
            <DialogHeader className="space-y-1.5 text-left">
              <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-7 w-7" /></div>
              <DialogTitle className="font-heading text-2xl font-black">Payment recorded</DialogTitle>
              <DialogDescription>The learner’s fee status, invoice and portal balance are already updated.</DialogDescription>
            </DialogHeader>
            <div className="rounded-2xl border bg-muted/30 p-5">
              <p className="text-sm text-muted-foreground">Amount received</p>
              <p className="text-3xl font-black tabular-nums">{formatMoney(saved.amount, saved.currency)}</p>
              {creditKept > 0 && (
                <p className="mt-3 rounded-lg bg-emerald-100 px-3 py-2 text-sm font-medium text-emerald-900" data-testid="credit-kept">
                  {formatMoney(creditKept, saved.currency)} is held as a positive balance on {saved.student_name}’s account and is applied automatically to the next term’s invoice.
                </p>
              )}
              <dl className="mt-4 grid gap-x-6 gap-y-3 border-t pt-4 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Receipt no.</dt><dd className="font-mono font-semibold">{saved.receipt_no}</dd></div>
                <div><dt className="text-muted-foreground">Learner</dt><dd className="font-semibold">{saved.student_name}</dd></div>
                <div><dt className="text-muted-foreground">Invoice</dt><dd className="font-mono">{saved.invoice_no}{saved.term ? ` · ${saved.term}${saved.academic_year ? ` ${saved.academic_year}` : ""}` : ""}</dd></div>
                <div><dt className="text-muted-foreground">Method</dt><dd>{saved.method}{saved.reference ? ` · ${saved.reference}` : ""}</dd></div>
                <div><dt className="text-muted-foreground">Date</dt><dd>{formatSchoolDate(saved.date)}</dd></div>
              </dl>
            </div>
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
            {excessCheck && invoice && (
              <div className="mx-auto max-w-xl space-y-5 p-6 sm:p-8" role="alertdialog" aria-labelledby="excess-title" data-testid="excess-confirm">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800"><AlertTriangle className="h-6 w-6" /></div>
                <div className="space-y-1">
                  <h3 id="excess-title" className="font-heading text-2xl font-black">Keep the extra as credit?</h3>
                  <p className="text-sm text-muted-foreground">{formatMoney(Number(excessCheck.amount), invoice.currency)} is more than the {formatMoney(owed, invoice.currency)} still due on this invoice.</p>
                </div>
                <dl className="space-y-2 rounded-xl border bg-muted/30 p-4 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Applied to {invoice.term}{invoice.academic_year ? ` ${invoice.academic_year}` : ""}</dt><dd className="tabular-nums">{formatMoney(owed, invoice.currency)}</dd></div>
                  <div className="flex justify-between font-semibold text-emerald-700"><dt>Kept as credit</dt><dd className="tabular-nums">{formatMoney(Math.round((Number(excessCheck.amount) - owed) * 100) / 100, invoice.currency)}</dd></div>
                </dl>
                <p className="text-sm">The credit stays on the learner’s account as a positive balance and is used automatically against the next term’s invoice.</p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" className="h-12" disabled={saving} onClick={() => setExcessCheck(null)}>Change the amount</Button>
                  <Button type="button" variant="gold" className="h-12" disabled={saving} onClick={() => void post(excessCheck)}>
                    {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Recording...</> : "Record payment and keep credit"}
                  </Button>
                </div>
              </div>
            )}
            <form onSubmit={form.handleSubmit(submit)} noValidate className={cn("flex flex-col", excessCheck && "hidden")}>
              <DialogHeader className="space-y-1 border-b bg-primary px-6 py-5 pr-14 text-left text-primary-foreground sm:px-8">
                <DialogTitle className="font-heading text-xl font-black sm:text-2xl">Record a payment</DialogTitle>
                <DialogDescription className="text-primary-foreground/80">Find the learner, choose the invoice being paid, then enter what was received. The receipt number is generated for you.</DialogDescription>
              </DialogHeader>

              <div className="grid md:grid-cols-5">
                <div className="space-y-7 p-6 sm:p-8 md:col-span-3">
                  <section aria-labelledby="rp-learner" className="space-y-3">
                    <h3 id="rp-learner" className={stepTitle}>{stepBadge(1, Boolean(payer))}Who is paying?</h3>
                    {payer ? (
                      <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
                        <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{initials(payer.name)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{payer.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{[payer.admissionNo, payer.className].filter(Boolean).join(" · ")}</p>
                        </div>
                        <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={() => choosePayer(null)}><X className="h-4 w-4" />Change</Button>
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input aria-label="Search learner" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, admission no., class or invoice" className="h-12 rounded-xl pl-10" />
                        </div>
                        {payers.length === 0 ? (
                          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No learner has an unpaid invoice right now. Generate an invoice under Invoices, or enrol a new learner, then come back.</p>
                        ) : matches.length === 0 ? (
                          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No learner with an unpaid invoice matches “{query}”. Fully paid learners are not listed.</p>
                        ) : (
                          <ul className="max-h-64 divide-y overflow-y-auto rounded-xl border" aria-label="Matching learners">
                            {matches.map((group) => {
                              const total = group.invoices.reduce((sum, item) => sum + payableFor(group, item), 0);
                              return (
                                <li key={group.studentId}>
                                  <button type="button" onClick={() => choosePayer(group.studentId)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary">{initials(group.name)}</span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate font-medium">{group.name}</span>
                                      <span className="block truncate text-xs text-muted-foreground">{[group.admissionNo, group.className].filter(Boolean).join(" · ")}</span>
                                    </span>
                                    <span className="shrink-0 text-right text-sm font-semibold text-destructive">{formatMoney(total, group.invoices[0].currency)}<span className="block text-xs font-normal text-muted-foreground">{group.invoices.length} unpaid</span></span>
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
                    <section aria-labelledby="rp-invoice" className="space-y-3">
                      <h3 id="rp-invoice" className={stepTitle}>{stepBadge(2, Boolean(invoice))}Which invoice is being paid?</h3>
                      <div role="radiogroup" aria-labelledby="rp-invoice" className="grid gap-2 sm:grid-cols-2">
                        {payer.invoices.map((item) => {
                          const selected = String(item.id) === invoiceId;
                          const itemOwed = payableFor(payer, item);
                          const itemCredit = creditAppliedTo(payer, item);
                          const share = Math.min(100, Math.round(((Number(item.amount) - itemOwed) / Math.max(1, Number(item.amount))) * 100));
                          return (
                            <button key={item.id} type="button" role="radio" aria-checked={selected} onClick={() => chooseInvoice(item)}
                              className={cn("rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", selected ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary" : "hover:border-primary/40 hover:bg-muted/40")}>
                              <span className="flex items-start justify-between gap-2">
                                <span className="font-semibold">{item.term}{item.academic_year ? ` ${item.academic_year}` : ""}</span>
                                <span className="font-mono text-xs text-muted-foreground">{item.invoice_no}</span>
                              </span>
                              <span className="mt-2 block text-lg font-black tabular-nums text-destructive">{formatMoney(itemOwed, item.currency)}</span>
                              <span className="block text-xs text-muted-foreground">still to pay of {formatMoney(item.amount, item.currency)}</span>
                              {itemCredit > 0 && <span className="mt-1 block text-xs font-medium text-emerald-700">{formatMoney(itemCredit, item.currency)} credit already applied</span>}
                              <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${share}%` }} /></span>
                            </button>
                          );
                        })}
                      </div>
                      {form.formState.errors.invoiceId && <p role="alert" className="text-sm font-medium text-destructive">{form.formState.errors.invoiceId.message}</p>}
                    </section>
                  )}

                  {invoice && (
                    <section aria-labelledby="rp-details" className="space-y-4">
                      <h3 id="rp-details" className={stepTitle}>{stepBadge(3, validEntered > 0)}Payment details</h3>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField control={form.control} name="amount" render={({ field }) => (
                          <FormItem className="space-y-1.5">
                            <FormLabel className={labelClass}>Amount received ({invoice.currency})</FormLabel>
                            <FormControl><Input type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" aria-label="0.00" className="h-12 rounded-xl text-lg font-bold tabular-nums" {...field} /></FormControl>
                            <button type="button" className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/20" onClick={() => form.setValue("amount", fullBalanceText(owed), { shouldValidate: true })}>Pay full balance ({formatMoney(owed, invoice.currency)})</button>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="date" render={({ field }) => (
                          <FormItem className="space-y-1.5">
                            <FormLabel className={labelClass}>Date received</FormLabel>
                            <FormControl><Input type="date" className="h-12 rounded-xl" max={schoolDateInput()} {...field} /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                      </div>

                      <FormField control={form.control} name="method" render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className={labelClass}>How was it paid?</FormLabel>
                          <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {METHODS.map((name) => (
                              <button key={name} type="button" role="radio" aria-checked={field.value === name} onClick={() => field.onChange(name)}
                                className={cn("h-11 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", field.value === name ? "border-primary bg-primary text-primary-foreground shadow-sm" : "hover:border-primary/40 hover:bg-muted/50")}>{name}</button>
                            ))}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="reference" render={({ field }) => (
                        <FormItem className="space-y-1.5">
                          <FormLabel className={labelClass}>{NEEDS_REFERENCE.has(method) ? "Transaction reference" : "Reference (optional)"}</FormLabel>
                          <FormControl><Input placeholder={NEEDS_REFERENCE.has(method) ? "Bank, wallet, terminal or cheque number" : "Leave blank to use the receipt number"} className="h-12 rounded-xl" maxLength={64} {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />

                      <div className="space-y-2 rounded-xl border border-dashed bg-muted/20 p-4">
                        <label htmlFor="payment-receipt" className={cn(labelClass, "flex items-center gap-2")}><Upload className="h-4 w-4 text-primary" />Attach source proof (recommended)</label>
                        <p className="text-xs text-muted-foreground">Photo or PDF of the deposit slip, transfer confirmation or cheque.</p>
                        <input id="payment-receipt" type="file" accept="image/*,.pdf" disabled={saving}
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            if (!file) { setProof(null); return; }
                            const problem = validateFile(file);
                            if (problem) { setProof(null); e.target.value = ""; toast.error(problem); return; }
                            setProof(file);
                          }}
                          className="w-full cursor-pointer text-xs file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary-foreground disabled:opacity-50" />
                        {proof && <p className="flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />{proof.name} ({Math.max(1, Math.round(proof.size / 1024))} KB)</p>}
                      </div>
                    </section>
                  )}
                </div>

                <aside aria-label="Payment summary" className="border-t bg-muted/40 p-6 sm:p-8 md:col-span-2 md:border-l md:border-t-0">
                  <div className="space-y-4 md:sticky md:top-6">
                    <h3 className="text-sm font-semibold">Summary</h3>
                    {invoice && payer ? (
                      <div className="space-y-4" aria-live="polite" data-testid="payment-summary">
                        <div>
                          <p className="font-semibold">{payer.name}</p>
                          <p className="text-xs text-muted-foreground">{invoice.term}{invoice.academic_year ? ` ${invoice.academic_year}` : ""} · {invoice.invoice_no}</p>
                        </div>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between"><dt className="text-muted-foreground">Invoice total</dt><dd className="tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</dd></div>
                          <div className="flex justify-between"><dt className="text-muted-foreground">Already paid</dt><dd className="tabular-nums">{formatMoney(invoice.paid, invoice.currency)}</dd></div>
                          {creditApplied > 0 && <div className="flex justify-between text-emerald-700"><dt>Credit from earlier overpayment</dt><dd className="tabular-nums">− {formatMoney(creditApplied, invoice.currency)}</dd></div>}
                          <div className="flex justify-between"><dt className="text-muted-foreground">Balance on invoice</dt><dd className="tabular-nums">{formatMoney(owed, invoice.currency)}</dd></div>
                          <div className="flex justify-between font-semibold text-emerald-700"><dt>This payment</dt><dd className="tabular-nums">− {formatMoney(validEntered, invoice.currency)}</dd></div>
                        </dl>
                        <div className={cn("rounded-xl p-4", remaining < 0 ? "bg-amber-100 text-amber-950" : remaining === 0 && validEntered > 0 ? "bg-emerald-100 text-emerald-900" : "bg-card shadow-sm")}>
                          <p className="text-xs font-medium">{remaining >= 0 ? "Balance after payment" : "Credit kept for next term"}</p>
                          <p className="text-2xl font-black tabular-nums">{formatMoney(Math.abs(remaining), invoice.currency)}</p>
                          {remaining === 0 && validEntered > 0 && <p className="mt-1 text-xs font-medium">This clears the invoice.</p>}
                        </div>
                        {remaining < 0 && (
                          <div className="flex items-start gap-2 text-xs text-amber-950">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <p>More than the balance. After you post, you will confirm that the excess stays on the account as credit for the next term.</p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{payer ? "Choose the invoice being paid to see the balance." : "Choose a learner to begin. The balance and what remains after this payment will show here."}</p>
                    )}
                    <div className="flex flex-col gap-2 pt-2">
                      <Button type="submit" variant="gold" className="h-12 w-full text-base" disabled={saving || !invoice}>
                        {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Recording...</> : "Post Payment"}
                      </Button>
                      <Button type="button" variant="ghost" className="h-11 w-full" onClick={close} disabled={saving}>Discard</Button>
                    </div>
                  </div>
                </aside>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RecordPaymentDialog;
