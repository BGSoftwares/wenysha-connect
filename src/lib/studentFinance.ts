import { formatMoney, type FinanceCurrency } from "@/lib/finance";
import { owedAmounts, type StudentFees } from "@/lib/feeStatus";

export type FeeBucket = "owing" | "paid" | "unbilled";

interface FeeStudent {
  id: number;
  name: string;
  student_id?: string;
  class_name?: string;
  school_class?: number;
  fees?: StudentFees | null;
}

export const feeBucket = (student: Pick<FeeStudent, "fees">): FeeBucket | null => {
  const status = student.fees?.status;
  if (status === "owing") return "owing";
  if (status === "cleared") return "paid";
  if (status === "unbilled") return "unbilled";
  return null; // the viewer may not see fees
};

/** Owing, and something has already been paid towards it. */
export const isPartPaid = (fees: StudentFees | null | undefined) =>
  fees?.status === "owing" && fees.balances.some((item) => Number(item.balance) > 0 && Number(item.paid) > 0);

export interface FeeSummary {
  total: number;
  owing: number;
  paid: number;
  unbilled: number;
  partPaid: number;
  owedByCurrency: Array<{ currency: FinanceCurrency; amount: number }>;
}

export function summariseFees(students: FeeStudent[]): FeeSummary {
  const summary: FeeSummary = { total: students.length, owing: 0, paid: 0, unbilled: 0, partPaid: 0, owedByCurrency: [] };
  const owed = new Map<FinanceCurrency, number>();
  for (const student of students) {
    const bucket = feeBucket(student);
    if (bucket) summary[bucket] += 1;
    if (isPartPaid(student.fees)) summary.partPaid += 1;
    for (const item of owedAmounts(student.fees)) owed.set(item.currency, (owed.get(item.currency) ?? 0) + Number(item.balance));
  }
  summary.owedByCurrency = [...owed.entries()].map(([currency, amount]) => ({ currency, amount }));
  return summary;
}

export const owedText = (fees: StudentFees | null | undefined) =>
  owedAmounts(fees).map((item) => formatMoney(item.balance, item.currency)).join(" + ");

export function filterFeeStudents<T extends FeeStudent>(students: T[], opts: { bucket: FeeBucket | "all"; query: string; classId: string }): T[] {
  const q = opts.query.trim().toLowerCase();
  return students.filter((student) => {
    if (opts.bucket !== "all" && feeBucket(student) !== opts.bucket) return false;
    if (opts.classId !== "all" && String(student.school_class) !== opts.classId) return false;
    if (!q) return true;
    return student.name.toLowerCase().includes(q) || (student.student_id ?? "").toLowerCase().includes(q) || (student.class_name ?? "").toLowerCase().includes(q);
  });
}

/** Biggest debts first, so the officer chases the largest balances before the small ones. */
export const byAmountOwed = <T extends FeeStudent>(a: T, b: T) => {
  const total = (s: T) => owedAmounts(s.fees).reduce((sum, item) => sum + Number(item.balance), 0);
  return total(b) - total(a) || a.name.localeCompare(b.name);
};

export function buildFeeReminder(student: Pick<FeeStudent, "name" | "fees">, note = "") {
  const owed = owedText(student.fees);
  if (!owed) return null;
  const extra = note.trim();
  return {
    title: `Fee reminder: ${student.name}`,
    content: `School fees for ${student.name} are not yet fully paid. The outstanding balance is ${owed}. Please pay at the accounts office or through the portal, or contact the accounts office if you have already paid.${extra ? `\n\n${extra}` : ""}`,
  };
}
