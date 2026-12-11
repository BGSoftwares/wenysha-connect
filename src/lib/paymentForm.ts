import type { Invoice } from "@/lib/hooks/finance";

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
}

/** Open invoices grouped by learner, newest invoice first, sorted by name. */
export function groupByPayer(invoices: Invoice[] | undefined): PayerGroup[] {
  const groups = new Map<number, PayerGroup>();
  for (const invoice of openInvoices(invoices)) {
    const group = groups.get(invoice.student) ?? {
      studentId: invoice.student,
      name: invoice.student_name,
      admissionNo: invoice.student_id_display ?? "",
      className: invoice.class_name,
      invoices: [],
    };
    group.invoices.push(invoice);
    groups.set(invoice.student, group);
  }
  const all = [...groups.values()];
  for (const group of all) group.invoices.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return all.sort((a, b) => a.name.localeCompare(b.name));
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
export const fullBalanceText = (invoice: Pick<Invoice, "amount" | "paid">) => {
  const owed = invoiceOutstanding(invoice);
  return owed > 0 ? owed.toFixed(2) : "";
};
