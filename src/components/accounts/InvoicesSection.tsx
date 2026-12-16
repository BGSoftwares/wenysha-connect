import { DashboardTable } from "@/components/dashboard/DashboardTable";
import { useTableNavigation } from "@/hooks/useTableNavigation";
import { useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Plus, Eye, Printer, Search, FileText, Loader2, AlertTriangle, CircleX } from "lucide-react";
import { useInvoices, useCreateInvoice, useVoidInvoice, useStudents, Invoice as InvoiceType } from "@/lib/hooks";
import { invoiceSchema, type InvoiceFormData } from "@/lib/validations";
import { toast } from "sonner";
import { exportInvoicePdf } from "@/lib/pdfExport";
import { FINANCE_CURRENCIES, formatMoney, formatSchoolDate, schoolDateInput } from "@/lib/finance";

interface InvoicesSectionProps {
  activeSubNav: string;
}

const InvoicesSection = ({ activeSubNav }: InvoicesSectionProps) => {
  const { data: invoices, isLoading } = useInvoices();
  const { data: students } = useStudents();
  const createInvoiceMutation = useCreateInvoice();
  const voidInvoiceMutation = useVoidInvoice();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceType | null>(null);
  const [invoiceToVoid, setInvoiceToVoid] = useState<InvoiceType | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const form = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { term: "Term 1", studentId: "", amount: "", currency: "USD" },
  });

  const filteredInvoices = (invoices || []).filter(inv => {
    const matchesSearch =
      inv.student_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.invoice_no.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === "all" || inv.status === filterStatus;
    return matchesSearch && matchesStatus;
  });
  const tableNavigation = useTableNavigation(filteredInvoices, `${searchTerm}|${filterStatus}`);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return <Badge className="bg-primary/10 text-primary border-primary/20">Paid</Badge>;
      case "partial":
        return <Badge className="bg-accent/10 text-accent border-accent/20">Partial</Badge>;
      case "unpaid":
        return <Badge className="bg-destructive/10 text-destructive border-destructive/20">Unpaid</Badge>;
      default:
        return null;
    }
  };

  const onGenerateInvoice = async (data: InvoiceFormData) => {
    try {
      const invoice = await createInvoiceMutation.mutateAsync({
        student: parseInt(data.studentId),
        term: data.term,
        currency: data.currency,
        amount: parseFloat(data.amount),
        date: schoolDateInput(),
      });
      setShowGenerateModal(false);
      toast.success(`Invoice ${invoice.invoice_no} generated successfully`);
      form.reset();
    } catch {
      toast.error("Failed to generate invoice. Please try again.");
    }
  };

  const downloadInvoice = (invoice: InvoiceType) => {
    exportInvoicePdf({
      invoice_no: invoice.invoice_no,
      student_name: invoice.student_name,
      student_id: invoice.student_id_display,
      class_name: invoice.class_name,
      term: invoice.term,
      amount: invoice.amount,
      paid: invoice.paid,
      currency: invoice.currency,
      status: invoice.is_void ? "voided" : invoice.status,
      date: formatSchoolDate(invoice.date),
    });
  };

  const voidInvoice = async () => {
    if (!invoiceToVoid) return;
    try {
      await voidInvoiceMutation.mutateAsync({ id: invoiceToVoid.id, reason: voidReason.trim() });
      toast.success(`Invoice ${invoiceToVoid.invoice_no} voided and kept in the audit history`);
      setInvoiceToVoid(null);
      setVoidReason("");
    } catch {
      toast.error("Invoice was not voided. Resolve payment or checkout activity, then try again.");
    }
  };

  const handleViewInvoice = (invoice: InvoiceType) => {
    setSelectedInvoice(invoice);
    setShowViewModal(true);
  };

  if (isLoading) {
    return (
      <div className="h-96 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <Card className="border-none shadow-elegant">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Invoices Registry
          </CardTitle>
          <Button onClick={() => setShowGenerateModal(true)} variant="gold" className="gap-2 shadow-lg shadow-accent/20">
            <Plus className="h-4 w-4" />
            New Invoice
          </Button>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search student or invoice..." aria-label="Search student or invoice"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 h-11"
              />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[180px] h-11">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Payments</SelectItem>
                <SelectItem value="paid">Fully Paid</SelectItem>
                <SelectItem value="partial">Partial Payment</SelectItem>
                <SelectItem value="unpaid">Unpaid</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Table */}
          <DashboardTable navigation={tableNavigation} label="Invoices">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead>Invoice No</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead>Term</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.length > 0 ? (
                  tableNavigation.visibleRows.map((invoice) => (
                    <TableRow key={invoice.id} className="hover:bg-muted/10 transition-colors">
                      <TableCell className={`font-bold ${invoice.is_void ? "text-muted-foreground" : "text-primary"}`}>
                        {invoice.invoice_no}{invoice.is_void && <Badge variant="destructive" className="ml-2">Voided</Badge>}
                        {invoice.is_void && <span className="mt-1 block max-w-xs whitespace-normal text-xs font-normal">{invoice.void_reason}</span>}
                      </TableCell>
                      <TableCell className="font-medium">{invoice.student_name}</TableCell>
                      <TableCell>{invoice.class_name}</TableCell>
                      <TableCell>{invoice.term}{invoice.academic_year ? ` ${invoice.academic_year}` : ""}</TableCell>
                      <TableCell className={`font-semibold ${invoice.is_void ? "text-muted-foreground line-through" : ""}`}>{formatMoney(invoice.amount, invoice.currency)}</TableCell>
                      <TableCell className="text-primary">{formatMoney(invoice.paid, invoice.currency)}</TableCell>
                      <TableCell className={invoice.is_void ? "text-muted-foreground" : parseFloat(invoice.amount) - parseFloat(invoice.paid) > 0 ? "text-destructive font-bold" : "text-primary font-bold"}>
                        {invoice.is_void ? "—" : formatMoney(parseFloat(invoice.amount) - parseFloat(invoice.paid), invoice.currency)}
                      </TableCell>
                      <TableCell>{invoice.is_void ? <Badge variant="destructive">Voided</Badge> : getStatusBadge(invoice.status)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => handleViewInvoice(invoice)} aria-label={`View invoice ${invoice.invoice_no}`}>
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={`Download invoice ${invoice.invoice_no} as PDF`} title="Download PDF" onClick={() => downloadInvoice(invoice)}>
                            <Printer className="h-4 w-4" />
                          </Button>
                          {!invoice.is_void && Number(invoice.paid) === 0 && <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" aria-label={`Void invoice ${invoice.invoice_no}`} title="Void with a reason" onClick={() => setInvoiceToVoid(invoice)}><CircleX className="h-4 w-4" /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                      No invoices matching your search criteria
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            </DashboardTable>
        </CardContent>
      </Card>

      {/* Generate Invoice Modal — Zod validated */}
      <Dialog open={showGenerateModal} onOpenChange={(o) => { setShowGenerateModal(o); if (!o) form.reset(); }}>
        <DialogContent className="max-w-md bg-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-heading font-black">Generate New Invoice</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onGenerateInvoice)} className="space-y-5 py-4" noValidate>
              <FormField
                control={form.control}
                name="term"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold text-accent uppercase tracking-widest">Academic Term</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="h-12"><SelectValue placeholder="Select term" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Term 1">Term 1</SelectItem>
                        <SelectItem value="Term 2">Term 2</SelectItem>
                        <SelectItem value="Term 3">Term 3</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="studentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold text-accent uppercase tracking-widest">Student</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="h-12"><SelectValue placeholder="Select student" /></SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-64">
                        {students?.map(s => (
                          <SelectItem key={s.id} value={s.id.toString()}>{s.name} ({s.class_name})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold text-accent uppercase tracking-widest">Fee Amount</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="0.00" aria-label="0.00" className="h-12" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold text-accent uppercase tracking-widest">Currency</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger className="h-12"><SelectValue placeholder="Select currency" /></SelectTrigger></FormControl>
                      <SelectContent>
                        {FINANCE_CURRENCIES.map((currency) => <SelectItem key={currency.value} value={currency.value}>{currency.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setShowGenerateModal(false)} className="h-12 flex-1 rounded-xl">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="gold"
                  className="h-12 flex-1 rounded-xl shadow-lg shadow-accent/20"
                  disabled={createInvoiceMutation.isPending}
                >
                  {createInvoiceMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Commit Invoice"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* View Invoice Modal */}
      <Dialog open={showViewModal} onOpenChange={setShowViewModal}>
        <DialogContent className="max-w-lg bg-card border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-heading font-black">Financial Document</DialogTitle>
          </DialogHeader>
          {selectedInvoice && (
            <div className="space-y-6 py-4">
              <div className="bg-muted/50 p-6 rounded-2xl space-y-3 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4">
                  <Badge className="bg-primary/20 text-primary border-primary/30 uppercase text-[11px] tracking-widest py-1 px-3">School invoice</Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-sm font-medium">Invoice No:</span>
                  <span className="font-black text-primary tracking-tight">{selectedInvoice.invoice_no}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-sm font-medium">Issued Date:</span>
                  <span className="font-semibold">{formatSchoolDate(selectedInvoice.date, { weekday: "short", month: "long" })}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-sm font-medium">Payment Status:</span>
                  {selectedInvoice.is_void ? <Badge variant="destructive">Voided</Badge> : getStatusBadge(selectedInvoice.status)}
                </div>
                {selectedInvoice.is_void && <p className="rounded-lg bg-destructive/5 p-3 text-xs text-destructive">Voided: {selectedInvoice.void_reason}</p>}
              </div>

              <div className="space-y-3 px-2">
                <h4 className="text-[11px] font-bold text-accent uppercase tracking-widest">Student Information</h4>
                <div className="grid grid-cols-2 gap-y-4 gap-x-8">
                  <div>
                    <p className="text-[11px] text-muted-foreground font-bold uppercase mb-1">Full Name</p>
                    <p className="font-black text-foreground">{selectedInvoice.student_name}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground font-bold uppercase mb-1">Academic Group</p>
                    <p className="font-bold text-foreground">{selectedInvoice.class_name}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 px-2">
                <h4 className="text-[11px] font-bold text-accent uppercase tracking-widest">Financial Summary</h4>
                <div className="bg-secondary/30 rounded-2xl p-6 space-y-4 border border-border">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total Billed:</span>
                    <span className="font-bold">{formatMoney(selectedInvoice.amount, selectedInvoice.currency)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-primary">
                    <span className="text-muted-foreground font-medium">Total Paid:</span>
                    <span className="font-bold">-{formatMoney(selectedInvoice.paid, selectedInvoice.currency)}</span>
                  </div>
                  {parseFloat(selectedInvoice.amount) - parseFloat(selectedInvoice.paid) > 0 && (
                    <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/5 rounded-lg p-3">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                      <span>Outstanding balance requires attention</span>
                    </div>
                  )}
                  <div className="pt-4 border-t border-border/50 flex justify-between items-end">
                    <div>
                      <p className="text-[11px] text-muted-foreground font-bold uppercase">Balance Due</p>
                      <p className="font-black text-2xl text-destructive tracking-tighter">
                        {formatMoney(parseFloat(selectedInvoice.amount) - parseFloat(selectedInvoice.paid), selectedInvoice.currency)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-3">
            <Button variant="outline" className="flex-1 h-14 rounded-xl font-bold uppercase tracking-widest text-[11px]" onClick={() => selectedInvoice && downloadInvoice(selectedInvoice)}>
              <Printer className="mr-2 h-4 w-4" />
              Generate PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(invoiceToVoid)} onOpenChange={(open) => {
        if (!open && !voidInvoiceMutation.isPending) { setInvoiceToVoid(null); setVoidReason(""); }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Void invoice</DialogTitle>
            <DialogDescription>The invoice remains in the audit history. Invoices with posted or pending payments must be resolved first.</DialogDescription>
          </DialogHeader>
          {invoiceToVoid && <p className="rounded-lg bg-muted/50 p-3 text-sm"><strong>{invoiceToVoid.invoice_no}</strong> · {invoiceToVoid.student_name} · {formatMoney(invoiceToVoid.amount, invoiceToVoid.currency)}</p>}
          <label className="space-y-2 text-sm font-medium">Reason for voiding
            <Textarea value={voidReason} onChange={(event) => setVoidReason(event.target.value)} maxLength={255} rows={3} placeholder="Explain the correction" />
          </label>
          <DialogFooter>
            <Button variant="outline" disabled={voidInvoiceMutation.isPending} onClick={() => { setInvoiceToVoid(null); setVoidReason(""); }}>Keep invoice</Button>
            <Button variant="destructive" disabled={voidInvoiceMutation.isPending || voidReason.trim().length < 5} onClick={() => void voidInvoice()}>
              {voidInvoiceMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Voiding…</> : <><AlertTriangle className="mr-2 h-4 w-4" />Void invoice</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default InvoicesSection;
