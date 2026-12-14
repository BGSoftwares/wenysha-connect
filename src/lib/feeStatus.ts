import type { FinanceCurrency } from "@/lib/finance";

export interface StudentFees {
  status: "owing" | "cleared" | "unbilled";
  balances: Array<{ currency: FinanceCurrency; billed: string; paid: string; balance: string }>;
}

/** Amounts still owed, one per currency (cleared and overpaid currencies are left out). */
export function owedAmounts(fees: StudentFees | null | undefined) {
  return (fees?.balances ?? []).filter((item) => Number(item.balance) > 0);
}

/** Money held on the account in excess of what was billed, one per currency (shown as a positive balance). */
export function creditAmounts(fees: StudentFees | null | undefined) {
  return (fees?.balances ?? []).filter((item) => Number(item.balance) < 0).map((item) => ({ currency: item.currency, amount: Math.abs(Number(item.balance)) }));
}

export const isOwing = (fees: StudentFees | null | undefined) => fees?.status === "owing";
