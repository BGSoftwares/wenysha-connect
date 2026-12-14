import { formatMoney, type FinanceCurrency } from "@/lib/finance";
import { creditAmounts, owedAmounts, type StudentFees } from "@/lib/feeStatus";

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
  withCredit: number;
  owedByCurrency: Array<{ currency: FinanceCurrency; amount: number }>;
}

export function summariseFees(students: FeeStudent[]): FeeSummary {
  const summary: FeeSummary = { total: students.length, owing: 0, paid: 0, unbilled: 0, partPaid: 0, withCredit: 0, owedByCurrency: [] };
  const owed = new Map<FinanceCurrency, number>();
  for (const student of students) {
    const bucket = feeBucket(student);
    if (bucket) summary[bucket] += 1;
    if (isPartPaid(student.fees)) summary.partPaid += 1;
    if (creditAmounts(student.fees).length) summary.withCredit += 1;
    for (const item of owedAmounts(student.fees)) owed.set(item.currency, (owed.get(item.currency) ?? 0) + Number(item.balance));
  }
  summary.owedByCurrency = [...owed.entries()].map(([currency, amount]) => ({ currency, amount }));
  return summary;
}

export const creditText = (fees: StudentFees | null | undefined) =>
  creditAmounts(fees).map((item) => formatMoney(item.amount, item.currency)).join(" + ");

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

export const feeAmountText = (fees: StudentFees | null | undefined, field: "billed" | "paid") =>
  (fees?.balances ?? []).filter((item) => Number(item[field]) > 0).map((item) => formatMoney(item[field], item.currency)).join(" + ") || "—";

interface Guardian { name: string; relationship?: string; phone?: string }

/** The guardian to phone first: the first one with a number, plus how many others there are. */
export function primaryContact(guardians: Guardian[] | undefined) {
  const list = guardians ?? [];
  const main = list.find((item) => item.phone?.trim()) ?? null;
  return { main, others: Math.max(0, list.length - (main ? 1 : 0)) };
}

export interface ClassGroup<T> { className: string; students: T[]; owing: number; owedByCurrency: Array<{ currency: FinanceCurrency; amount: number }> }

/** Learners grouped by class (natural order: Form 1A before Form 10), each with what the class owes. */
export function groupByClass<T extends FeeStudent>(students: T[]): ClassGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const student of students) {
    const key = student.class_name || "No class";
    groups.set(key, [...(groups.get(key) ?? []), student]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([className, list]) => {
      const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name));
      const summary = summariseFees(sorted);
      return { className, students: sorted, owing: summary.owing, owedByCurrency: summary.owedByCurrency };
    });
}
