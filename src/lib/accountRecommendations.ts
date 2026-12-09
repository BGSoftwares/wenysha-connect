export type AccountRecommendationKind = "bank-deposits" | "online-payments" | "credits" | "owing" | "merchant-setup";

export interface AccountRecommendation {
  kind: AccountRecommendationKind;
  title: string;
  detail: string;
  action: string;
  count?: number;
  priority: "high" | "review";
}

export interface AccountRecommendationCounts {
  unmatchedDeposits: number;
  pendingOnlinePayments: number;
  creditBalances: number;
  owingBalances: number;
  disabledPaymentChannels: number;
}

export function buildAccountRecommendations(counts: AccountRecommendationCounts): AccountRecommendation[] {
  const recommendations: AccountRecommendation[] = [];

  if (counts.unmatchedDeposits > 0) recommendations.push({
    kind: "bank-deposits",
    title: "Match bank deposits",
    detail: "Review statement rows that have not been matched to a learner invoice yet.",
    action: "Review deposits",
    count: counts.unmatchedDeposits,
    priority: "high",
  });
  if (counts.pendingOnlinePayments > 0) recommendations.push({
    kind: "online-payments",
    title: "Reconcile pending checkouts",
    detail: "Check provider status and confirm verified receipts so learner balances stay current.",
    action: "Review checkouts",
    count: counts.pendingOnlinePayments,
    priority: "high",
  });
  if (counts.creditBalances > 0) recommendations.push({
    kind: "credits",
    title: "Review learner credit balances",
    detail: "Check overpayments against the receipt and invoice before carrying credit forward or arranging a refund.",
    action: "Review credits",
    count: counts.creditBalances,
    priority: "review",
  });
  if (counts.owingBalances > 0) recommendations.push({
    kind: "owing",
    title: "Follow up outstanding balances",
    detail: "Review open learner accounts and follow up according to the school’s fee policy.",
    action: "Review balances",
    count: counts.owingBalances,
    priority: "review",
  });
  if (counts.disabledPaymentChannels > 0) recommendations.push({
    kind: "merchant-setup",
    title: "Complete online payment setup",
    detail: "Some online channels are not enabled, so families cannot use them for checkout yet.",
    action: "Check payment setup",
    count: counts.disabledPaymentChannels,
    priority: "review",
  });

  return recommendations;
}
