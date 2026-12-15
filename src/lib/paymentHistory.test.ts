import { describe, expect, it } from "vitest";
import type { Payment } from "@/lib/hooks";
import { newestFirst, summarisePayments } from "./paymentHistory";

const pay = (id: number, amount: string, date: string, over: Partial<Payment> = {}): Payment => ({
  id, receipt_no: `R${id}`, invoice: 1, invoice_no: "INV-1", student_name: "A", amount, currency: "USD", method: "Cash", date, status: "posted", ...over,
});

describe("payment history summary", () => {
  it("adds up posted payments per currency without floating point drift", () => {
    const s = summarisePayments([pay(1, "0.10", "2026-01-01"), pay(2, "0.20", "2026-01-02"), pay(3, "50.00", "2026-01-03", { currency: "ZWG" })]);
    expect(s.totals).toEqual([{ currency: "USD", amount: 0.3 }, { currency: "ZWG", amount: 50 }]);
    expect(s.received).toBe(3);
  });

  it("lists a voided payment but does not count it", () => {
    const s = summarisePayments([pay(1, "100.00", "2026-01-01"), pay(2, "999.00", "2026-02-01", { status: "voided", void_reason: "Entered twice" })]);
    expect(s.totals).toEqual([{ currency: "USD", amount: 100 }]);
    expect(s.voided).toBe(1);
    expect(s.last?.id).toBe(1);
  });

  it("puts the newest payment first, breaking date ties by entry order", () => {
    expect(newestFirst([pay(1, "1", "2026-03-01"), pay(3, "1", "2026-03-01"), pay(2, "1", "2026-04-01")]).map((p) => p.id)).toEqual([2, 3, 1]);
  });

  it("handles a learner with no payments", () => {
    expect(summarisePayments([])).toEqual({ received: 0, voided: 0, totals: [], last: null });
  });
});
