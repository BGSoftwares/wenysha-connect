import type { Payment } from "@/lib/hooks";
import type { FinanceCurrency } from "@/lib/finance";

export interface PaymentSummary {
  received: number;
  voided: number;
  totals: Array<{ currency: FinanceCurrency; amount: number }>;
  last: Payment | null;
}

const cents = (value: string | number) => Math.round(Number(value) * 100);
const stamp = (payment: Payment) => `${payment.date}#${String(payment.id).padStart(12, "0")}`;

/** Newest first, by payment date and then by entry order. */
export const newestFirst = (payments: Payment[]) => [...payments].sort((a, b) => stamp(b).localeCompare(stamp(a)));

/** Voided payments are listed but never counted towards what has been paid. */
export function summarisePayments(payments: Payment[]): PaymentSummary {
  const posted = payments.filter((payment) => payment.status === "posted");
  const byCurrency = new Map<FinanceCurrency, number>();
  for (const payment of posted) byCurrency.set(payment.currency, (byCurrency.get(payment.currency) ?? 0) + cents(payment.amount));
  return {
    received: posted.length,
    voided: payments.length - posted.length,
    totals: [...byCurrency.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount: amount / 100 })),
    last: newestFirst(posted)[0] ?? null,
  };
}
