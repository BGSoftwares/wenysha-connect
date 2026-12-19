import { DashboardTable } from "@/components/dashboard/DashboardTable";
import { useTableNavigation } from "@/hooks/useTableNavigation";
import { downloadAuthenticatedFile, getErrorMessage } from "@/lib/api";
import { exportReceiptPdf } from "@/lib/pdfExport";
import { receiptFromPayment } from "@/lib/receipt";
import { useEffect, useState } from "react";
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
import { Plus, Printer, Upload, Search, CreditCard, Receipt, Loader2, Calendar, DollarSign, TrendingUp, AlertTriangle, ShoppingBag } from "lucide-react";
import { usePayments, useVoidPayment, useInvoices, Payment as PaymentType } from "@/lib/hooks";
import RecordPaymentDialog from "@/components/accounts/RecordPaymentDialog";
import OtherPaymentDialog from "@/components/accounts/OtherPaymentDialog";
import { toast } from "sonner";
import { FINANCE_CURRENCIES, formatMoney, formatSchoolDate, schoolDateInput } from "@/lib/finance";

import { Textarea } from "@/components/ui/textarea";
interface PaymentsSectionProps {
  activeSubNav: string;
}

const PaymentsSection = ({ activeSubNav }: PaymentsSectionProps) => {
  const { data: payments, isLoading } = usePayments();
  const { data: invoices } = useInvoices();
  const voidPaymentMutation = useVoidPayment();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterMethod, setFilterMethod] = useState("all");
  // The sidebar's "Record Payment" entry opens the form straight away.
  const [showOtherModal, setShowOtherModal] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(activeSubNav === "record-payment");
  useEffect(() => { if (activeSubNav === "record-payment") setShowRecordModal(true); }, [activeSubNav]);
  const [paymentToVoid, setPaymentToVoid] = useState<PaymentType | null>(null);
  const [voidReason, setVoidReason] = useState("");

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
              <div className="mt-4 flex items-center gap-2 text-[11px] font-bold uppercase">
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
              <div className="mt-4 flex items-center gap-2 text-[11px] font-bold uppercase">
                <Calendar className="h-3 w-3" />
                Updated just now
              </div>
            </div>
            <TrendingUp className="absolute -right-4 -bottom-4 h-32 w-32 text-black/5" />
          </CardContent>
        </Card>
        <Card className="border-none shadow-elegant bg-white border border-border flex items-center px-6">
          <div className="flex-1">
            <p className="text-muted-foreground text-[11px] font-bold uppercase tracking-wider">Latest Payment Is For</p>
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
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setShowOtherModal(true)} variant="outline" className="gap-2">
              <ShoppingBag className="h-4 w-4" />
              Uniform &amp; other payment
            </Button>
            <Button onClick={() => setShowRecordModal(true)} variant="gold" className="gap-2 shadow-lg shadow-accent/20">
              <Plus className="h-4 w-4" />
              Record Payment
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by student, receipt or invoice..." aria-label="Search by student, receipt or invoice"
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
                <SelectItem value="Cheque">Cheque</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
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
                          <Button variant="ghost" size="icon" className="hover:text-primary" disabled={payment.status === "voided"} aria-label={`Download receipt ${payment.receipt_no} as PDF`} title="Download receipt" onClick={() => exportReceiptPdf(receiptFromPayment(payment))}>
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

      <OtherPaymentDialog open={showOtherModal} onOpenChange={setShowOtherModal} />
      <RecordPaymentDialog open={showRecordModal} onOpenChange={setShowRecordModal} invoices={invoices} />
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
