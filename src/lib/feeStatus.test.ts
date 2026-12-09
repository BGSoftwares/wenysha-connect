import { describe, expect, it } from "vitest";
import { isOwing, owedAmounts, type StudentFees } from "./feeStatus";

const fees = (status: StudentFees["status"], balances: StudentFees["balances"]): StudentFees => ({ status, balances });

describe("feeStatus", () => {
  it("flags a learner who still owes in any currency", () => {
    const owing = fees("owing", [
      { currency: "USD", billed: "300.00", paid: "100.00", balance: "200.00" },
      { currency: "ZWG", billed: "50.00", paid: "50.00", balance: "0.00" },
    ]);
    expect(isOwing(owing)).toBe(true);
    expect(owedAmounts(owing)).toEqual([{ currency: "USD", billed: "300.00", paid: "100.00", balance: "200.00" }]);
  });

  it("does not flag cleared, overpaid, unbilled or hidden fee standing", () => {
    expect(isOwing(fees("cleared", [{ currency: "USD", billed: "300.00", paid: "300.00", balance: "0.00" }]))).toBe(false);
    expect(owedAmounts(fees("cleared", [{ currency: "USD", billed: "300.00", paid: "320.00", balance: "-20.00" }]))).toEqual([]);
    expect(isOwing(fees("unbilled", []))).toBe(false);
    expect(isOwing(null)).toBe(false);
    expect(isOwing(undefined)).toBe(false);
    expect(owedAmounts(null)).toEqual([]);
  });
});
