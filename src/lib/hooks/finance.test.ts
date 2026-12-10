import { describe, expect, it, vi } from "vitest";
import { refreshFeeViews } from "./finance";

describe("finance cache invalidation", () => {
  it("refreshes recommendation and ledger queues after posted or voided money changes", () => {
    const queryClient = { invalidateQueries: vi.fn() };

    refreshFeeViews(queryClient as never);

    const invalidated = queryClient.invalidateQueries.mock.calls.map(([filter]) => filter.queryKey[0]);
    expect(invalidated).toContain("payments");
    expect(invalidated).toContain("invoices");
    expect(invalidated).toContain("student-balances");
    expect(invalidated).toContain("account-recommendation-summary");
    expect(invalidated).toContain("online-payments");
    expect(invalidated).toContain("bank-deposits");
  });
});
