import { describe, expect, it } from "vitest";
import type { Invoice } from "@/lib/hooks/finance";
import { creditAppliedTo, exceedsBalance, fullBalanceText, groupByPayer, invoiceOutstanding, openInvoices, payableFor, searchPayers } from "./paymentForm";

const inv = (o: Partial<Invoice>): Invoice => ({
  id: 1, invoice_no: "INV-1", student: 1, student_name: "Tariro Moyo", student_id_display: "S001", class_name: "Form 1",
  term: "Term 1", academic_year: "2026", amount: "200.00", currency: "USD", paid: "0.00", status: "unpaid", date: "2026-01-10", ...o,
});

describe("payment form helpers", () => {
  it("never reports a negative balance for overpaid invoices", () => {
    expect(invoiceOutstanding(inv({ amount: "100", paid: "150" }))).toBe(0);
    expect(invoiceOutstanding(inv({ amount: "100", paid: "40" }))).toBe(60);
  });

  it("only offers invoices that can take a payment", () => {
    const list = [inv({ id: 1 }), inv({ id: 2, paid: "200.00" }), inv({ id: 3, is_void: true }), inv({ id: 4, paid: "250" })];
    expect(openInvoices(list).map((i) => i.id)).toEqual([1]);
    expect(openInvoices(undefined)).toEqual([]);
  });

  it("groups open invoices by learner, newest first, and finds them by name, admission no, class or invoice", () => {
    const list = [
      inv({ id: 1, date: "2026-01-10" }),
      inv({ id: 2, invoice_no: "INV-2", term: "Term 2", date: "2026-05-01" }),
      inv({ id: 3, invoice_no: "INV-3", student: 2, student_name: "Anesu Dube", student_id_display: "S002", class_name: "Form 3" }),
    ];
    const groups = groupByPayer(list);
    expect(groups.map((g) => g.name)).toEqual(["Anesu Dube", "Tariro Moyo"]);
    expect(groups[1].invoices.map((i) => i.id)).toEqual([2, 1]);
    expect(searchPayers(groups, "s002").map((g) => g.name)).toEqual(["Anesu Dube"]);
    expect(searchPayers(groups, "form 1").map((g) => g.name)).toEqual(["Tariro Moyo"]);
    expect(searchPayers(groups, "inv-3").map((g) => g.name)).toEqual(["Anesu Dube"]);
    expect(searchPayers(groups, "  ")).toHaveLength(2);
  });

  it("pre-fills the full balance with two decimals", () => {
    expect(fullBalanceText(124.5)).toBe("124.50");
    expect(fullBalanceText(0)).toBe("");
  });

  it("applies an earlier overpayment to the next term, so only the rest is collected", () => {
    const list = [
      inv({ id: 1, amount: "300.00", paid: "350.00", date: "2026-01-10" }), // Term 1 overpaid by 50
      inv({ id: 2, invoice_no: "INV-2", term: "Term 2", amount: "200.00", paid: "0.00", date: "2026-05-10" }),
    ];
    const [group] = groupByPayer(list);
    expect(group.invoices.map((i) => i.id)).toEqual([2]);
    expect(creditAppliedTo(group, list[1])).toBe(50);
    expect(payableFor(group, list[1])).toBe(150);
  });

  it("does not ask for payment when credit covers the whole new invoice", () => {
    const list = [inv({ id: 1, amount: "300.00", paid: "500.00" }), inv({ id: 2, term: "Term 2", amount: "200.00", paid: "0.00", date: "2026-05-10" })];
    expect(groupByPayer(list)).toEqual([]);
  });

  it("keeps credit in its own currency", () => {
    const list = [inv({ id: 1, amount: "100.00", paid: "150.00", currency: "ZWG" }), inv({ id: 2, term: "Term 2", amount: "200.00", paid: "0.00", date: "2026-05-10" })];
    const [group] = groupByPayer(list);
    expect(payableFor(group, list[1])).toBe(200);
  });

  it("flags an amount above the balance, ignoring floating point noise", () => {
    expect(exceedsBalance(150.01, 150)).toBe(true);
    expect(exceedsBalance(150, 150)).toBe(false);
    expect(exceedsBalance(0.1 + 0.2, 0.3)).toBe(false);
  });
});
