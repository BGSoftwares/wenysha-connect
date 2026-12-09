import { DashboardTable } from "@/components/dashboard/DashboardTable";
import { useTableNavigation } from "@/hooks/useTableNavigation";
import { downloadAuthenticatedFile, getErrorMessage } from "@/lib/api";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { useState, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Plus, Printer, Upload, CheckCircle2, Search, CreditCard, Receipt, Loader2, Calendar, DollarSign, TrendingUp, AlertTriangle } from "lucide-react";
import { usePayments, useCreatePayment, useVoidPayment, useInvoices, Payment as PaymentType } from "@/lib/hooks";
import { paymentSchema, type PaymentFormData, validateFile } from "@/lib/validations";
import { toast } from "sonner";
import { FINANCE_CURRENCIES, formatMoney, formatSchoolDate, schoolDateInput } from "@/lib/finance";

import { confirmAction } from "@/lib/confirm";
import { Textarea } from "@/components/ui/textarea";
interface PaymentsSectionProps {
  activeSubNav: string;
}

const PaymentsSection = ({ activeSubNav }: PaymentsSectionProps) => {
  const { data: payments, isLoading } = usePayments();
  const { data: invoices } = useInvoices();
  const createPaymentMutation = useCreatePayment();
  const voidPaymentMutation = useVoidPayment();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterMethod, setFilterMethod] = useState("all");
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const isRecordingPaymentRef = useRef(false);
  const [paymentToVoid, setPaymentToVoid] = useState<PaymentType | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const form = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { invoiceId: "", date: schoolDateInput(), amount: "", method: "Cash", reference: "" },
  });

  // When invoice is selected, show the max payable amount
  const selectedInvoiceId = form.watch("invoiceId");
  const selectedInvoice = useMemo(
    () => invoices?.find(inv => inv.id.toString() === selectedInvoiceId),
    [invoices, selectedInvoiceId]
  );
  const maxPayable = selectedInvoice
    ? Math.max(0, parseFloat(selectedInvoice.amount) - parseFloat(selectedInvoice.paid))
    : 0;
  const enteredAmount = Number(form.watch("amount"));

  const filteredPayments = (payments || []).filter(payment => {
    const matchesSearch =
      payment.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      payment.receipt_no.toLowerCase().includes(searchTerm.toLowerCase()) ||
      payment.invoice_no.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesMethod = filterMethod === "all" || payment.method === filterMethod;
    return matchesSearch && matchesMethod;
  });
  const tableNavigation = useTableNavigation(filteredPayments, `${searchTerm}|${filterMethod}`);
  const latestPostedPayment = (payments || []).find((payment) => payment.status === "posted");

  const getMethodBadge = (method: string) => {
    switch (method) {
      case "Cash":
        return <Badge className="bg-primary/10 text-primary border-primary/20">Cash</Badge>;
      case "Bank Transfer":
        return <Badge className="bg-blue-100 text-blue-700 border-blue-200">Bank Transfer</Badge>;
      case "Mobile Money":
        return <Badge className="bg-accent/10 text-accent border-accent/20">Mobile Money</Badge>;
      case "POS":
        return <Badge className="bg-purple-100 text-purple-700 border-purple-200">POS</Badge>;
      default:
        return <Badge variant="outline">{method}</Badge>;
    }
  };

  const onRecordPayment = async (data: PaymentFormData) => {
    if (isRecordingPaymentRef.current) return;
    isRecordingPaymentRef.current = true;
    setIsRecordingPayment(true);

    try {
      const invoice = invoices?.find((item) => item.id.toString() === data.invoiceId);
      if (!invoice) {
        toast.error("That invoice is no longer available. Refresh the page and select it again.");
        return;
      }

      const amount = Number(data.amount);
      const outstanding = Math.max(0, Number(invoice.amount) - Number(invoice.paid));
      if (amount > outstanding) {
        const confirmed = await confirmAction(
          `This payment of ${formatMoney(amount, invoice.currency)} exceeds the outstanding balance of ${formatMoney(outstanding, invoice.currency)}. The excess will be recorded as an overpayment. Continue?`,
        );
        if (!confirmed) return;
      }

      const payment = await createPaymentMutation.mutateAsync({
        invoice: invoice.id,
        amount,
        method: data.method,
        reference: data.reference?.trim() || "",
        date: data.date,
        receipt_file: receiptFile || undefined,
      });
      setShowRecordModal(false);
      form.reset();
      setReceiptFile(null);
      toast.success(`Receipt ${payment.receipt_no} recorded for invoice ${payment.invoice_no}`);
    } catch (error) {
      toast.error(`Payment was not recorded. ${getErrorMessage(error)}`);
    } finally {
      isRecordingPaymentRef.current = false;
      setIsRecordingPayment(false);
    }
  };

  const closeRecordModal = () => {
    if (isRecordingPaymentRef.current) return;
    setShowRecordModal(false);
    form.reset();
    setReceiptFile(null);
  };

  const voidPayment = async () => {
    if (!paymentToVoid) return;
    try {
      await voidPaymentMutation.mutateAsync({ id: paymentToVoid.id, reason: voidReason.trim() });
      toast.success(`Receipt ${paymentToVoid.receipt_no} voided. Its history remains in the ledger.`);
      setPaymentToVoid(null);
      setVoidReason("");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const currencyTotals = (currency: "USD" | "ZWG", today = false) => (payments || [])
    .filter((payment) => payment.status === "posted" && payment.currency === currency && (!today || payment.date === schoolDateInput()))
    .reduce((sum, payment) => sum + Number(payment.amount), 0);
  const totalCollections = FINANCE_CURRENCIES.map(({ value }) => `${formatMoney(currencyTotals(value), value)}`).join(" · ");
  const todayCollections = FINANCE_CURRENCIES.map(({ value }) => `${formatMoney(currencyTotals(value, true), value)}`).join(" · ");

  if (isLoading) {
    return (
      <div className="h-96 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-none shadow-elegant bg-primary text-primary-foreground relative overflow-hidden">
          <CardContent className="p-6">
            <div className="relative z-10">
              <p className="text-primary-foreground/70 text-xs font-bold uppercase tracking-widest mb-1">Total Lifetime Collections</p>
              <h3 className="break-words text-xl font-black tracking-tight">{totalCollections}</h3>
              <div className="mt-4 flex items-center gap-2 text-[10px] font-bold uppercase">
                <Receipt className="h-3 w-3" />
                {payments?.length} Successful Transactions
              </div>
            </div>
            <DollarSign className="absolute -right-4 -bottom-4 h-32 w-32 text-white/10" />
          </CardContent>
        </Card>
        <Card className="border-none shadow-elegant bg-accent text-accent-foreground relative overflow-hidden">
          <CardContent className="p-6">
            <div className="relative z-10">
              <p className="text-accent-foreground/70 text-xs font-bold uppercase tracking-widest mb-1">Today's Revenue</p>
              <h3 className="break-words text-xl font-black tracking-tight">{todayCollections}</h3>
              <div className="mt-4 flex items-center gap-2 text-[10px] font-bold uppercase">
                <Calendar className="h-3 w-3" />
                Updated just now
              </div>
            </div>
            <TrendingUp className="absolute -right-4 -bottom-4 h-32 w-32 text-black/5" />
          </CardContent>
        </Card>
        <Card className="border-none shadow-elegant bg-white border border-border flex items-center px-6">
          <div className="flex-1">
            <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-wider">Latest Payment Is For</p>
            <h4 className="font-heading font-black text-foreground">{latestPostedPayment?.term ? `${latestPostedPayment.term}${latestPostedPayment.academic_year ? `, ${latestPostedPayment.academic_year}` : ""}` : "—"}</h4>
          </div>
          <div className="p-3 rounded-xl bg-muted/50">
            <CreditCard className="h-6 w-6 text-primary" />
          </div>
        </Card>
      </div>

      <Card className="border-none shadow-elegant">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary" />
            Transaction Ledger
          </CardTitle>
          <Button onClick={() => setShowRecordModal(true)} variant="gold" className="gap-2 shadow-lg shadow-accent/20">
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by student, receipt or invoice..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 h-11"
              />
            </div>
            <Select value={filterMethod} onValueChange={setFilterMethod}>
              <SelectTrigger className="w-[180px] h-11">
                <SelectValue placeholder="All Methods" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Every Method</SelectItem>
                <SelectItem value="Cash">Physical Cash</SelectItem>
                <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                <SelectItem value="Mobile Money">Mobile Money</SelectItem>
                <SelectItem value="POS">Point of Sale (POS)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Table */}
          <DashboardTable navigation={tableNavigation} label="Payments">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead>Receipt No</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.length > 0 ? (
                  tableNavigation.visibleRows.map((payment) => (
                    <TableRow key={payment.id} className="hover:bg-muted/10 transition-colors">
                      <TableCell className="font-bold text-primary">
                        {payment.receipt_no}
                        {payment.status === "voided" && <><Badge variant="destructive" className="ml-2">Voided</Badge><span className="mt-1 block max-w-xs whitespace-normal text-xs font-normal text-muted-foreground">{payment.void_reason}</span></>}
                      </TableCell>
                      <TableCell className="font-medium">{payment.student_name}</TableCell>
                      <TableCell className="text-muted-foreground">{payment.invoice_no}{payment.term ? <span className="block text-xs">{payment.term}{payment.academic_year ? ` ${payment.academic_year}` : ""}</span> : null}</TableCell>
                      <TableCell className={`font-black ${payment.status === "voided" ? "text-muted-foreground line-through" : "text-primary"}`}>{formatMoney(payment.amount, payment.currency)}</TableCell>
                      <TableCell>{getMethodBadge(payment.method)}</TableCell>
                      <TableCell className="text-xs font-mono">{payment.reference || "---"}</TableCell>
                      <TableCell className="text-sm">{formatSchoolDate(payment.date)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="hover:text-primary" disabled={payment.status === "voided"} aria-label={`Download receipt ${payment.receipt_no} as PDF`} title="Download receipt" onClick={() => exportReceiptPdf({
                            receipt_no: payment.receipt_no,
                            invoice_no: payment.invoice_no,
                            student_name: payment.student_name,
                            amount: payment.amount,
                            currency: payment.currency,
                            method: payment.method,
                            reference: payment.reference,
                            date: formatSchoolDate(payment.date),
                            recorded_by: payment.recorded_by_name,
                          })}>
                            <Printer className="h-4 w-4" />
                          </Button>
                          {payment.receipt_url && <Button variant="ghost" size="icon" aria-label={`Download proof for ${payment.receipt_no}`} title="Download attached source proof" onClick={() => void downloadAuthenticatedFile(payment.receipt_url!, payment.receipt_filename || `proof-${payment.receipt_no}`).catch((error) => toast.error(getErrorMessage(error)))}><Upload className="h-4 w-4" /></Button>}
                          {payment.status === "posted" && <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" aria-label={`Void payment ${payment.receipt_no}`} title="Void with a reason" onClick={() => setPaymentToVoid(payment)}><AlertTriangle className="h-4 w-4" /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                      No transactions found in this view
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            </DashboardTable>
        </CardContent>
      </Card>

      {/* Record Payment Modal — Zod validated with overpayment warning */}
      <Dialog open={showRecordModal} onOpenChange={(o) => {
        if (isRecordingPaymentRef.current) return;
        if (o) setShowRecordModal(true);
        else closeRecordModal();
      }}>
        <DialogContent className="max-w-lg bg-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-heading font-black">Record a payment</DialogTitle>
            <DialogDescription>Apply received funds to one invoice. Invoice and receipt numbers are generated by the system.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onRecordPayment)} className="space-y-4 py-4" noValidate>
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
                <p className="font-semibold text-foreground">Posting checklist</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
                  <li>Match the payer and invoice before entering funds.</li>
                  <li>Choose the payment date and channel; capture the source reference for non-cash payments.</li>
                  <li>Attach bank, wallet, or POS proof when available.</li>
                  <li>The school receipt number and missing internal reference are generated on posting.</li>
                </ol>
              </div>
              <FormField
                control={form.control}
                name="invoiceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">Invoice *</FormLabel>
                    <Select value={field.value} onValueChange={(value) => {
                      field.onChange(value);
                      const invoice = invoices?.find((item) => item.id.toString() === value);
                      if (invoice) {
                        const outstanding = Math.max(0, Number(invoice.amount) - Number(invoice.paid));
                        form.setValue("amount", outstanding > 0 ? outstanding.toFixed(2) : "", { shouldValidate: true });
                      }
                    }}>
                      <FormControl>
                        <SelectTrigger className="h-12"><SelectValue placeholder="Select outstanding invoice" /></SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-64">
                        {invoices?.filter(inv => !inv.is_void).map(inv => (
                          <SelectItem key={inv.id} value={inv.id.toString()}>
                            {inv.invoice_no} - {inv.student_name} ({Number(inv.amount) > Number(inv.paid)
                              ? `${formatMoney(Number(inv.amount) - Number(inv.paid), inv.currency)} due`
                              : Number(inv.paid) > Number(inv.amount)
                                ? `credit balance · ${formatMoney(Number(inv.paid) - Number(inv.amount), inv.currency)}`
                                : "fully paid"})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {selectedInvoice && (
                <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm sm:grid-cols-2">
                  <p><span className="text-muted-foreground">Student</span><strong className="ml-2">{selectedInvoice.student_name}</strong></p>
                  <p><span className="text-muted-foreground">Invoice</span><strong className="ml-2 font-mono">{selectedInvoice.invoice_no}</strong></p>
                  <p><span className="text-muted-foreground">Term</span><strong className="ml-2">{selectedInvoice.term}{selectedInvoice.academic_year ? ` ${selectedInvoice.academic_year}` : ""}</strong></p>
                  <p><span className="text-muted-foreground">Balance due</span><strong className="ml-2">{formatMoney(maxPayable, selectedInvoice.currency)}</strong></p>
                </div>
              )}

              <FormField control={form.control} name="date" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">Payment date *</FormLabel>
                  <FormControl><Input type="date" className="h-12" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">Payment Amount ({selectedInvoice?.currency || "currency units"}) *</FormLabel>
                    <FormControl>
                      <Input type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" className="h-12" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {selectedInvoice && enteredAmount > maxPayable && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>The excess {formatMoney(enteredAmount - maxPayable, selectedInvoice.currency)} will be recorded as credit on this learner’s account. Confirm before posting.</p>
                </div>
              )}
              <FormField
                control={form.control}
                name="method"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">Payment Channel *</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="h-12"><SelectValue placeholder="Select method" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Cash">Physical Cash</SelectItem>
                        <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                        <SelectItem value="Mobile Money">Mobile Money</SelectItem>
                        <SelectItem value="POS">Point of Sale (POS)</SelectItem>
                        <SelectItem value="Cheque">Cheque</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="reference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">External reference · bank / wallet / POS / cheque</FormLabel>
                    <FormControl>
                      <Input placeholder="Statement transaction, wallet, terminal, or cheque number" className="h-12" maxLength={64} {...field} />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">Required for bank, wallet, POS, and cheque payments. Cash may use the generated payment reference.</p>
                    <FormMessage />
                  </FormItem>
                )}
              />
                            <div className="rounded-xl border border-dashed border-border p-4 bg-muted/20 space-y-2">
                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4 text-primary" />
                            <label htmlFor="payment-receipt" className="text-[10px] font-bold text-accent uppercase tracking-widest">
                            Attach source proof (recommended)
                  </label>
                </div>
                <input
                  id="payment-receipt"
                  type="file"
                  accept="image/*,.pdf"
                  disabled={isRecordingPayment}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (!file) {
                      setReceiptFile(null);
                      return;
                    }
                    const error = validateFile(file);
                    if (error) {
                      setReceiptFile(null);
                      e.target.value = "";
                      toast.error(error);
                      return;
                    }
                    setReceiptFile(file);
                  }}
                  className="w-full text-xs text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1 file:text-primary-foreground file:text-xs cursor-pointer disabled:opacity-50"
                />
                {receiptFile && (
                  <p className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Selected: {receiptFile.name} ({(receiptFile.size / 1024).toFixed(0)} KB)
                  </p>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={closeRecordModal} disabled={isRecordingPayment} className="h-12 flex-1 rounded-xl">
                  Discard
                </Button>
                <Button
                  type="submit"
                  variant="gold"
                  className="h-12 flex-1 rounded-xl shadow-lg shadow-accent/20"
                  disabled={isRecordingPayment || createPaymentMutation.isPending}
                >
                  {isRecordingPayment || createPaymentMutation.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Recording...</> : "Post Payment"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(paymentToVoid)} onOpenChange={(open) => {
        if (!open && !voidPaymentMutation.isPending) {
          setPaymentToVoid(null);
          setVoidReason("");
        }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Void payment entry</DialogTitle>
            <DialogDescription>This preserves the receipt and audit history, then recalculates the invoice balance. Voiding a ledger entry does not refund money.</DialogDescription>
          </DialogHeader>
          {paymentToVoid && <div className="rounded-lg bg-muted/50 p-3 text-sm"><p><strong>{paymentToVoid.receipt_no}</strong> · {paymentToVoid.invoice_no}</p><p className="text-muted-foreground">{formatMoney(paymentToVoid.amount, paymentToVoid.currency)} · {paymentToVoid.student_name}</p></div>}
          <label className="space-y-2 text-sm font-medium">Reason for voiding
            <Textarea value={voidReason} onChange={(event) => setVoidReason(event.target.value)} maxLength={255} rows={3} placeholder="Explain the correction, for example: duplicate receipt entered" />
          </label>
          <DialogFooter>
            <Button variant="outline" disabled={voidPaymentMutation.isPending} onClick={() => { setPaymentToVoid(null); setVoidReason(""); }}>Keep entry</Button>
            <Button variant="destructive" disabled={voidPaymentMutation.isPending || voidReason.trim().length < 5} onClick={() => void voidPayment()}>
              {voidPaymentMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Voiding…</> : "Void payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PaymentsSection;
