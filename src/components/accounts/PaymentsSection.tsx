import { DashboardTable } from "@/components/dashboard/DashboardTable";
import { useTableNavigation } from "@/hooks/useTableNavigation";
import { api } from "@/lib/api";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { useState, useMemo } from "react";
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
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Plus, Printer, Upload, CheckCircle2, Search, CreditCard, Receipt, Loader2, Calendar, DollarSign, TrendingUp, AlertTriangle } from "lucide-react";
import { usePayments, useCreatePayment, useInvoices, Payment as PaymentType } from "@/lib/hooks";
import { paymentSchema, type PaymentFormData } from "@/lib/validations";
import { toast } from "sonner";
import { FINANCE_CURRENCIES, formatMoney, formatSchoolDate, schoolDateInput } from "@/lib/finance";

import { confirmAction } from "@/lib/confirm";
interface PaymentsSectionProps {
  activeSubNav: string;
}

const PaymentsSection = ({ activeSubNav }: PaymentsSectionProps) => {
  const { data: payments, isLoading } = usePayments();
  const { data: invoices } = useInvoices();
  const createPaymentMutation = useCreatePayment();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterMethod, setFilterMethod] = useState("all");
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const form = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { invoiceId: "", amount: "", method: "Bank Transfer", reference: "" },
  });

  // When invoice is selected, show the max payable amount
  const selectedInvoiceId = form.watch("invoiceId");
  const selectedInvoice = useMemo(
    () => invoices?.find(inv => inv.id.toString() === selectedInvoiceId),
    [invoices, selectedInvoiceId]
  );
  const maxPayable = selectedInvoice
    ? parseFloat(selectedInvoice.amount) - parseFloat(selectedInvoice.paid)
    : 0;

  const filteredPayments = (payments || []).filter(payment => {
    const matchesSearch =
      payment.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      payment.receipt_no.toLowerCase().includes(searchTerm.toLowerCase()) ||
      payment.invoice_no.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesMethod = filterMethod === "all" || payment.method === filterMethod;
    return matchesSearch && matchesMethod;
  });
  const tableNavigation = useTableNavigation(filteredPayments, `${searchTerm}|${filterMethod}`);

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
    const amount = parseFloat(data.amount);

    // Edge case: warn on overpayment
    if (selectedInvoice && amount > maxPayable) {
      const confirmed = (await confirmAction(`This payment of $${amount.toLocaleString()} exceeds the outstanding balance of $${maxPayable.toLocaleString()}. The excess will be recorded as an overpayment. Continue?`));
      if (!confirmed) return;
    }

        try {
      let finalRef = data.reference || "";
      if (receiptFile) {
        try {
          const fd = new FormData();
          fd.append("file", receiptFile);
          fd.append("title", `Payment Receipt - ${selectedInvoice?.invoice_no || "Inv"} (${receiptFile.name})`);
          fd.append("subject_name", "Payment Slips");
          fd.append("class_name", "Accounts");
          fd.append("uploaded_by", "Accounts Officer");
          await api.postForm("/content/materials/", fd);
          finalRef = finalRef ? `${finalRef} [Receipt: ${receiptFile.name}]` : `Receipt: ${receiptFile.name}`;
        } catch {
          // continue saving payment
        }
      }

      await createPaymentMutation.mutateAsync({
        invoice: parseInt(data.invoiceId),
        amount,
        method: data.method,
        reference: finalRef,
        date: schoolDateInput(),
      });
      setShowRecordModal(false);
      form.reset();
      setReceiptFile(null);
      toast.success("Payment recorded successfully with invoice updated");
    } catch {
      toast.error("Failed to record payment. Please try again.");
    }
  };

  const currencyTotals = (currency: "USD" | "ZWG", today = false) => (payments || [])
    .filter((payment) => payment.currency === currency && (!today || payment.date === schoolDateInput()))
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
            <h4 className="font-heading font-black text-foreground">{payments?.[0]?.term ? `${payments[0].term}${payments[0].academic_year ? `, ${payments[0].academic_year}` : ""}` : "—"}</h4>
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
                      <TableCell className="font-bold text-primary">{payment.receipt_no}</TableCell>
                      <TableCell className="font-medium">{payment.student_name}</TableCell>
                      <TableCell className="text-muted-foreground">{payment.invoice_no}{payment.term ? <span className="block text-xs">{payment.term}{payment.academic_year ? ` ${payment.academic_year}` : ""}</span> : null}</TableCell>
                      <TableCell className="text-primary font-black">{formatMoney(payment.amount, payment.currency)}</TableCell>
                      <TableCell>{getMethodBadge(payment.method)}</TableCell>
                      <TableCell className="text-xs font-mono">{payment.reference || "---"}</TableCell>
                      <TableCell className="text-sm">{formatSchoolDate(payment.date)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="hover:text-primary" aria-label={`Download receipt ${payment.receipt_no} as PDF`} title="Download receipt" onClick={() => exportReceiptPdf({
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
      <Dialog open={showRecordModal} onOpenChange={(o) => { setShowRecordModal(o); if (!o) form.reset(); }}>
        <DialogContent className="max-w-md bg-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-heading font-black">Record Transaction</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onRecordPayment)} className="space-y-4 py-4" noValidate>
              <FormField
                control={form.control}
                name="invoiceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">Target Invoice *</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="h-12"><SelectValue placeholder="Select outstanding invoice" /></SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-64">
                        {invoices?.filter(inv => inv.status !== "paid").map(inv => (
                          <SelectItem key={inv.id} value={inv.id.toString()}>
                            {inv.invoice_no} - {inv.student_name} (${(parseFloat(inv.amount) - parseFloat(inv.paid)).toLocaleString()} pending)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {selectedInvoice && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 rounded-lg p-3">
                  <AlertTriangle className="h-4 w-4 text-accent flex-shrink-0" />
                  <span>Outstanding balance: <strong className="text-foreground">${maxPayable.toLocaleString()}</strong></span>
                </div>
              )}

              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">Payment Amount ($) *</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="0.00" className="h-12" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
                    <FormLabel className="text-[10px] font-bold text-accent uppercase tracking-widest">External Reference</FormLabel>
                    <FormControl>
                      <Input placeholder="Transaction or Reference ID" className="h-12" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
                            <div className="rounded-xl border border-dashed border-border p-4 bg-muted/20 space-y-2">
                <div className="flex items-center gap-2">
                  <Upload className="h-4 w-4 text-primary" />
                  <label className="text-[10px] font-bold text-accent uppercase tracking-widest">
                    Attach Receipt Slip / Bank Teller (from device)
                  </label>
                </div>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1 file:text-primary-foreground file:text-xs cursor-pointer"
                />
                {receiptFile && (
                  <p className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Selected: {receiptFile.name} ({(receiptFile.size / 1024).toFixed(0)} KB)
                  </p>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setShowRecordModal(false)} className="h-12 flex-1 rounded-xl">
                  Discard
                </Button>
                <Button
                  type="submit"
                  variant="gold"
                  className="h-12 flex-1 rounded-xl shadow-lg shadow-accent/20"
                  disabled={createPaymentMutation.isPending}
                >
                  {createPaymentMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Post Payment"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PaymentsSection;
