import { describe, expect, it } from "vitest";
import { buildAccountRecommendations } from "./accountRecommendations";

describe("buildAccountRecommendations", () => {
  it("prioritizes reconciliation work and points credit and arrears reviews to the right queues", () => {
    const recommendations = buildAccountRecommendations({
      unmatchedDeposits: 2,
      pendingOnlinePayments: 1,
      creditBalances: 3,
      owingBalances: 8,
      disabledPaymentChannels: 0,
    });

    expect(recommendations.map(({ kind }) => kind)).toEqual([
      "bank-deposits",
      "online-payments",
      "credits",
      "owing",
    ]);
    expect(recommendations[0]).toMatchObject({ count: 2, priority: "high", action: "Review deposits" });
  });

  it("shows no recommendations when all accounting queues and channels are clear", () => {
    expect(buildAccountRecommendations({
      unmatchedDeposits: 0,
      pendingOnlinePayments: 0,
      creditBalances: 0,
      owingBalances: 0,
      disabledPaymentChannels: 0,
    })).toEqual([]);
  });
});
