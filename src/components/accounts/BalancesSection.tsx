import { DashboardTable } from "@/components/dashboard/DashboardTable";
import { useTableNavigation } from "@/hooks/useTableNavigation";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Search, DollarSign, Download, Printer, Eye, Loader2, CheckCircle, AlertTriangle } from "lucide-react";
import { exportFeeStatementPdf } from "@/lib/pdfExport";
import { useStudentBalances, useInvoices, usePayments, StudentBalance as StudentBalanceType } from "@/lib/hooks";
import { FINANCE_CURRENCIES, formatMoney, formatSchoolDate } from "@/lib/finance";

const BalancesSection = ({ initialStatus = "all", initialSearch = "" }: { initialStatus?: string; initialSearch?: string }) => {
  const { data: balances, isLoading: loadingBalances } = useStudentBalances();
  const { data: invoices = [] } = useInvoices();
  const { data: payments = [] } = usePayments();

  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [filterStatus, setFilterStatus] = useState(initialStatus);
  const [showStatementModal, setShowStatementModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentBalanceType | null>(null);

  const filteredBalances = (balances || []).filter(balance => {
    const matchesSearch =
      balance.student.toLowerCase().includes(searchTerm.toLowerCase()) ||
      balance.student_id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === "all" || balance.status === filterStatus;
    return matchesSearch && matchesStatus;
  });
  const tableNavigation = useTableNavigation(filteredBalances, `${searchTerm}|${filterStatus}`);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "cleared":
        return <Badge className="bg-primary/10 text-primary border-primary/20">All Clear</Badge>;
      case "owing":
        return <Badge className="bg-destructive/10 text-destructive border-destructive/20 border-2">Action Required</Badge>;
      case "overpaid":
        return <Badge className="bg-accent/10 text-accent border-accent/20">Credit Balance</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleViewStatement = (student: StudentBalanceType) => {
    setSelectedStudent(student);
    setShowStatementModal(true);
  };

  const studentIds = new Set((balances || []).map((balance) => balance.student_id));
  const owingStudentIds = new Set((balances || []).filter((balance) => balance.balance > 0).map((balance) => balance.student_id));
  const clearedStudentCount = Math.max(0, studentIds.size - owingStudentIds.size);
  const currencyTotals = FINANCE_CURRENCIES.map(({ value }) => ({
    currency: value,
    owing: (balances || []).filter((balance) => balance.currency === value && balance.balance > 0).reduce((sum, balance) => sum + Number(balance.balance), 0),
    credit: (balances || []).filter((balance) => balance.currency === value && balance.balance < 0).reduce((sum, balance) => sum + Math.abs(Number(balance.balance)), 0),
  }));
  const selectedInvoices = selectedStudent ? invoices.filter((invoice) => !invoice.is_void && invoice.student === selectedStudent.id && invoice.currency === selectedStudent.currency) : [];
  const selectedInvoiceIds = new Set(selectedInvoices.map((invoice) => invoice.id));
  const selectedPayments = payments.filter((payment) => payment.status === "posted" && selectedInvoiceIds.has(payment.invoice));
  const statementEntries = [
    ...selectedInvoices.map((invoice) => ({ date: invoice.date, label: `Invoice ${invoice.invoice_no} · ${invoice.term}`, debit: Number(invoice.amount), credit: 0 })),
    ...selectedPayments.map((payment) => ({ date: payment.date, label: `${payment.method} · Receipt ${payment.receipt_no}`, debit: 0, credit: Number(payment.amount) })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const downloadStatementCsv = (target: StudentBalanceType | null = selectedStudent) => {
    if (!target) return;
    const targetInvoices = invoices.filter((invoice) => !invoice.is_void && invoice.student === target.id && invoice.currency === target.currency);
    const targetInvoiceIds = new Set(targetInvoices.map((invoice) => invoice.id));
    const entries = [
      ...targetInvoices.map((invoice) => ({ date: invoice.date, label: `Invoice ${invoice.invoice_no} · ${invoice.term}`, debit: Number(invoice.amount), credit: 0 })),
      ...payments.filter((payment) => payment.status === "posted" && targetInvoiceIds.has(payment.invoice)).map((payment) => ({ date: payment.date, label: `${payment.method} · Receipt ${payment.receipt_no}`, debit: 0, credit: Number(payment.amount) })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    const rows = [
      ["Date", "Entry", "Debit", "Credit", "Currency"],
      ...entries.map((entry) => [entry.date, entry.label, entry.debit.toFixed(2), entry.credit.toFixed(2), target.currency]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `fee-statement-${target.student_id}-${target.currency}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loadingBalances) {
    return (
      <div className="h-96 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-none shadow-elegant bg-white">
          <CardContent className="p-6">
            <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Total Registry</p>
            <h3 className="text-3xl font-black text-foreground tracking-tight">{studentIds.size}</h3>
            <p className="text-xs text-muted-foreground mt-2">Active Students</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-elegant bg-primary text-primary-foreground">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-1">
              <p className="text-primary-foreground/70 text-[11px] font-bold uppercase tracking-widest">Cleared Accounts</p>
              <CheckCircle className="h-4 w-4 text-primary-foreground/40" />
            </div>
            <h3 className="text-3xl font-black tracking-tight">{clearedStudentCount}</h3>
            <p className="text-xs text-primary-foreground/70 mt-2">Full Compliance</p>
          </CardContent>
        </Card>
        {currencyTotals.map((total) => (
          <Card key={total.currency} className="border-none bg-destructive text-destructive-foreground shadow-elegant">
            <CardContent className="p-6">
              <div className="mb-1 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-widest text-destructive-foreground/70">Outstanding · {total.currency === "ZWG" ? "ZiG" : "USD"}</p>
                <AlertTriangle className="h-4 w-4 text-destructive-foreground/40" />
              </div>
              <h3 className="break-words text-2xl font-black tracking-tight">{formatMoney(total.owing, total.currency)}</h3>
              <p className="mt-2 text-xs text-destructive-foreground/70">Credits held: {formatMoney(total.credit, total.currency)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-none shadow-elegant overflow-hidden">
        <CardHeader className="bg-muted/30">
          <CardTitle className="text-2xl font-black tracking-tight flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10">
              <DollarSign className="h-6 w-6 text-primary" />
            </div>
            Financial Accountability Ledger
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="min-w-0">
            {/* Filters */}
            <div className="flex flex-wrap gap-4 mb-6">
              <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-auto">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  placeholder="Search name or student ID…" aria-label="Search name or student ID"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-11 pl-12 text-sm"
                />
              </div>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-11 w-full sm:w-[200px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Accounts</SelectItem>
                  <SelectItem value="cleared">Cleared Only</SelectItem>
                  <SelectItem value="owing">Arrears Only</SelectItem>
                  <SelectItem value="overpaid">Credits Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Table */}
            <DashboardTable navigation={tableNavigation} label="Student balances">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="py-4 font-bold uppercase text-[11px] tracking-wider">Student Profile</TableHead>
                    <TableHead className="py-4 font-bold uppercase text-[11px] tracking-wider text-right">Total Indebtedness</TableHead>
                    <TableHead className="py-4 font-bold uppercase text-[11px] tracking-wider text-right">Redemption Value</TableHead>
                    <TableHead className="py-4 font-bold uppercase text-[11px] tracking-wider text-right">Net Position</TableHead>
                    <TableHead className="py-4 font-bold uppercase text-[11px] tracking-wider text-center">Last Transaction</TableHead>
                    <TableHead className="py-4 font-bold uppercase text-[11px] tracking-wider">Status</TableHead>
                    <TableHead className="py-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBalances.length > 0 ? (
                    tableNavigation.visibleRows.map((balance) => (
                      <TableRow key={balance.id} className="hover:bg-muted/20 transition-all border-b border-border/50">
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-black text-foreground tracking-tight">{balance.student}</span>
                            <span className="text-[11px] font-bold text-muted-foreground uppercase">{balance.student_id} • {balance.class_name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium">{formatMoney(balance.totalBilled, balance.currency)}</TableCell>
                        <TableCell className="text-right font-medium text-primary">{formatMoney(balance.totalPaid, balance.currency)}</TableCell>
                        <TableCell className={`text-right font-black ${balance.balance > 0 ? "text-destructive" :
                            balance.balance < 0 ? "text-accent" : "text-primary text-xl"
                          }`}>
                          {balance.balance < 0 ? `+${formatMoney(Math.abs(balance.balance), balance.currency)}` : formatMoney(balance.balance, balance.currency)}
                        </TableCell>
                        <TableCell className="text-center text-xs font-medium text-muted-foreground">
                          {balance.lastPayment && balance.lastPayment !== "-" ? formatSchoolDate(balance.lastPayment) : "---"}
                        </TableCell>
                        <TableCell>{getStatusBadge(balance.status)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 rounded-lg hover:bg-primary/10 hover:text-primary transition-colors"
                              onClick={() => handleViewStatement(balance)}
                            >
                              <Eye className="h-5 w-5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-lg transition-colors" aria-label={`Download statement for ${balance.student}`} title="Download statement (CSV)" onClick={() => downloadStatementCsv(balance)}>
                              <Download className="h-5 w-5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="h-40 text-center text-muted-foreground">
                        No records found in the financial master ledger
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </DashboardTable>
          </div>
        </CardContent>
      </Card>

      {/* Statement Modal */}
      <Dialog open={showStatementModal} onOpenChange={setShowStatementModal}>
        <DialogContent className="max-w-3xl bg-card border-none shadow-2xl p-0 overflow-hidden">
          {selectedStudent && (
            <div className="animate-in fade-in duration-300">
              <div className="bg-primary p-8 text-primary-foreground relative">
                <div className="absolute top-0 right-0 p-8 opacity-10">
                  <DollarSign className="h-32 w-32" />
                </div>
                <div className="relative z-10">
                  <Badge className="bg-white/20 text-white border-none py-1 px-3 mb-4 uppercase text-[11px] tracking-widest font-black">Official Record</Badge>
                  <h2 className="text-3xl font-black tracking-tight mb-1">Fiscal Accountability Statement</h2>
                  <p className="text-primary-foreground/70 text-sm font-medium">Detailed financial history for current academic session</p>
                </div>
              </div>

              <div className="p-8 space-y-8">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                  <div>
                    <p className="text-[11px] font-black text-accent uppercase tracking-widest mb-1">Stakeholder</p>
                    <p className="font-black text-foreground tracking-tight leading-tight">{selectedStudent.student}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-black text-accent uppercase tracking-widest mb-1">ID Ref</p>
                    <p className="font-bold text-foreground">{selectedStudent.student_id}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-black text-accent uppercase tracking-widest mb-1">Group</p>
                    <p className="font-bold text-foreground">{selectedStudent.class_name}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-black text-accent uppercase tracking-widest mb-1">Currency</p>
                    <p className="font-bold text-foreground">{selectedStudent.currency === "ZWG" ? "ZiG" : "USD"}</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-border overflow-hidden bg-muted/10">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50 border-none">
                        <TableHead className="py-4 font-bold uppercase text-[11px] tracking-widest">Entry Date</TableHead>
                        <TableHead className="py-4 font-bold uppercase text-[11px] tracking-widest">Transaction Abstract</TableHead>
                        <TableHead className="py-4 font-bold uppercase text-[11px] tracking-widest text-right">Gross Liability</TableHead>
                        <TableHead className="py-4 font-bold uppercase text-[11px] tracking-widest text-right">Settlement</TableHead>
                        <TableHead className="py-4 font-bold uppercase text-[11px] tracking-widest text-right">Net Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {statementEntries.map((entry, index) => {
                        const runningBalance = statementEntries.slice(0, index + 1).reduce((sum, row) => sum + row.debit - row.credit, 0);
                        return <TableRow key={`${entry.date}-${entry.label}-${index}`} className={entry.credit ? "bg-primary/[0.03]" : ""}>
                          <TableCell className="text-xs font-medium">{formatSchoolDate(entry.date)}</TableCell>
                          <TableCell className="text-xs font-semibold">{entry.label}</TableCell>
                          <TableCell className="text-right text-xs font-bold">{entry.debit ? formatMoney(entry.debit, selectedStudent.currency) : "—"}</TableCell>
                          <TableCell className="text-right text-xs font-bold text-primary">{entry.credit ? formatMoney(entry.credit, selectedStudent.currency) : "—"}</TableCell>
                          <TableCell className="text-right text-xs font-black">{formatMoney(runningBalance, selectedStudent.currency)}</TableCell>
                        </TableRow>;
                      })}
                      {!statementEntries.length && <TableRow><TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">No invoice transactions found for this currency.</TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-secondary/20 p-6 rounded-2xl border border-border flex flex-col justify-center col-span-2">
                    <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest mb-1">Account Standing</p>
                    <h4 className={`text-3xl font-black tracking-tighter ${selectedStudent.balance > 0 ? "text-destructive" : "text-primary"
                      }`}>
                      {selectedStudent.balance < 0
                        ? `Active Credit: ${formatMoney(Math.abs(selectedStudent.balance), selectedStudent.currency)}`
                        : formatMoney(selectedStudent.balance, selectedStudent.currency)
                      }
                    </h4>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Button variant="gold" className="h-full rounded-2xl font-black uppercase text-[11px] tracking-widest shadow-lg shadow-accent/20" onClick={() => void exportFeeStatementPdf({
                      studentName: selectedStudent.student,
                      studentId: selectedStudent.student_id,
                      grade: selectedStudent.class_name,
                      date: formatSchoolDate(new Date()),
                      summary: { totalFees: Number(selectedStudent.totalBilled), totalPaid: Number(selectedStudent.totalPaid), balance: Math.max(0, Number(selectedStudent.balance)), arrears: Math.max(0, Number(selectedStudent.balance)) },
                      currencyBreakdown: [{ currency: selectedStudent.currency, totalFees: Number(selectedStudent.totalBilled), totalPaid: Number(selectedStudent.totalPaid), balance: Math.max(0, Number(selectedStudent.balance)) }],
                      transactions: statementEntries.map((entry) => ({
                        date: formatSchoolDate(entry.date),
                        description: entry.label,
                        amount: entry.debit || entry.credit,
                        type: entry.debit ? "invoice" : "payment",
                        reference: "",
                        currency: selectedStudent.currency,
                      })),
                    })}>
                      <Printer className="mr-3 h-5 w-5" />
                      Download Statement PDF
                    </Button>
                    <Button variant="outline" className="h-full rounded-2xl font-black uppercase text-[11px] tracking-widest border-border text-muted-foreground hover:bg-muted/50" onClick={() => downloadStatementCsv()}>
                      <Download className="mr-3 h-5 w-5" />
                      Secure Export
                    </Button>
                  </div>
                </div>
              </div>
              <div className="bg-muted p-4 text-center border-t border-border mt-4">
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-[0.2em]">© 2024 Able God Group of Schools Connect Financial Compliance Engine</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BalancesSection;
