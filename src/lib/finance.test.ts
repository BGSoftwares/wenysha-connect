import { describe, expect, it } from "vitest";
import { calculateFeeAccountPosition } from "./finance";

describe("calculateFeeAccountPosition", () => {
  it("applies same-currency overpayment credit to the oldest open invoices", () => {
    const position = calculateFeeAccountPosition([
      { id: 1, amount: "100.00", paid: "130.00", currency: "USD", date: "2026-01-01" },
      { id: 2, amount: "80.00", paid: "0.00", currency: "USD", date: "2026-01-05" },
      { id: 3, amount: "40.00", paid: "0.00", currency: "USD", date: "2026-02-01" },
      { id: 4, amount: "50.00", paid: "0.00", currency: "ZWG", date: "2025-12-01" },
    ]);

    expect(position.perInvoice[2]).toEqual({ rawDue: 80, creditApplied: 30, payable: 50 });
    expect(position.perInvoice[3]).toEqual({ rawDue: 40, creditApplied: 0, payable: 40 });
    expect(position.byCurrency.USD).toMatchObject({ billed: 220, paid: 130, netDue: 90, creditHeld: 0 });
    expect(position.byCurrency.ZWG).toMatchObject({ netDue: 50, creditHeld: 0 });
  });

  it("keeps surplus credit visible and excludes void invoices", () => {
    const position = calculateFeeAccountPosition([
      { id: 1, amount: "100.00", paid: "120.00", currency: "USD", date: "2026-01-01" },
      { id: 2, amount: "50.00", paid: "0.00", currency: "USD", date: "2026-01-02", is_void: true },
    ]);

    expect(position.byCurrency.USD).toMatchObject({ netDue: 0, creditHeld: 20, billed: 100, paid: 120 });
    expect(position.perInvoice[2]).toEqual({ rawDue: 0, creditApplied: 0, payable: 0 });
  });
});
