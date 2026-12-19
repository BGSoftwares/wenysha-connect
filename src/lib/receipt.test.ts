import { describe, expect, it } from "vitest";
import { receiptFromPayment } from "@/lib/receipt";
import type { Payment } from "@/lib/hooks";

const base = {
  id: 1, receipt_no: "AGC-RCT-0001", invoice: 4, invoice_no: "AGC-INV-0004", student_name: "Tariro Moyo",
  student_id_display: "S-014", class_name: "Form 1A", amount: "25.00", currency: "USD", method: "Cash",
  date: "2026-03-02", recorded_by_name: "Charity Chiteme", status: "posted",
} as Payment;

describe("receiptFromPayment", () => {
  it("carries class, reason and who served", () => {
    const receipt = receiptFromPayment({ ...base, kind: "other", reason: "School uniform - Blazer" });
    expect(receipt).toMatchObject({ class_name: "Form 1A", reason: "School uniform - Blazer", recorded_by: "Charity Chiteme", student_id: "S-014" });
  });

  it("falls back to the term for fee payments", () => {
    const receipt = receiptFromPayment({ ...base, term: "Term 1", academic_year: "2026" });
    expect(receipt.reason).toBe("School fees - Term 1 2026");
  });
});
