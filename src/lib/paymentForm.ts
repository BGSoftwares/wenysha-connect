import type { Invoice } from "@/lib/hooks/finance";
import { calculateFeeAccountPosition, type FeeAccountPosition } from "@/lib/finance";

/** What is still owed on an invoice (never negative). */
export const invoiceOutstanding = (invoice: Pick<Invoice, "amount" | "paid">) =>
  Math.max(0, Number(invoice.amount) - Number(invoice.paid));

/** Invoices that can still take a payment: not voided and with a balance. */
export const openInvoices = (invoices: Invoice[] | undefined) =>
  (invoices ?? []).filter((invoice) => !invoice.is_void && invoiceOutstanding(invoice) > 0);

export interface PayerGroup {
  studentId: number;
  name: string;
  admissionNo: string;
  className: string;
  invoices: Invoice[];
  /** Per invoice: what is due, how much earlier overpayment already covers, and what is left to collect. */
  position: FeeAccountPosition["perInvoice"];
}

/** What still has to be collected on an invoice after the learner's account credit is applied. */
export const payableFor = (group: Pick<PayerGroup, "position">, invoice: Pick<Invoice, "id">) => group.position[invoice.id]?.payable ?? 0;
export const creditAppliedTo = (group: Pick<PayerGroup, "position">, invoice: Pick<Invoice, "id">) => group.position[invoice.id]?.creditApplied ?? 0;

/**
 * Learners with something left to collect, newest invoice first, sorted by name.
 * Overpayments held on one invoice are applied to the learner's oldest open invoice (the next term),
 * so a learner whose credit covers a new invoice is not asked to pay it again.
 */
export function groupByPayer(invoices: Invoice[] | undefined): PayerGroup[] {
  const byStudent = new Map<number, Invoice[]>();
  for (const invoice of invoices ?? []) {
    if (invoice.is_void) continue;
    byStudent.set(invoice.student, [...(byStudent.get(invoice.student) ?? []), invoice]);
  }
  const result: PayerGroup[] = [];
  for (const [studentId, list] of byStudent) {
    const position = calculateFeeAccountPosition(list).perInvoice;
    const open = list.filter((invoice) => (position[invoice.id]?.payable ?? 0) > 0);
    if (open.length === 0) continue;
    open.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    result.push({ studentId, name: open[0].student_name, admissionNo: open[0].student_id_display ?? "", className: open[0].class_name, invoices: open, position });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

/** Search by name, admission number, class or invoice number. */
export function searchPayers(groups: PayerGroup[], query: string): PayerGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  return groups.filter((group) =>
    group.name.toLowerCase().includes(q) ||
    group.admissionNo.toLowerCase().includes(q) ||
    group.className.toLowerCase().includes(q) ||
    group.invoices.some((invoice) => invoice.invoice_no.toLowerCase().includes(q)),
  );
}

/** Two-decimal string for a form field; "" when nothing is owed. */
export const fullBalanceText = (payable: number) => (payable > 0 ? payable.toFixed(2) : "");

/** True when the amount is more than what is left to collect (compared in cents). */
export const exceedsBalance = (amount: number, payable: number) => Math.round(amount * 100) > Math.round(payable * 100);
