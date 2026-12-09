import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney, type FinanceCurrency } from "@/lib/finance";
import { useStudents } from "@/lib/hooks";
import { isOwing, owedAmounts, type StudentFees } from "@/lib/feeStatus";

/** For Accounts and Admin: a standing flag with the number of learners who have not paid and the total they owe. Hidden when nobody owes. */
export const UnpaidFeesAlert = ({ onReview }: { onReview: () => void }) => {
  const { data: students = [] } = useStudents();
  const owing = students.filter((student) => isOwing(student.fees));
  if (owing.length === 0) return null;
  const totals = new Map<FinanceCurrency, number>();
  for (const student of owing) for (const item of owedAmounts(student.fees)) totals.set(item.currency, (totals.get(item.currency) ?? 0) + Number(item.balance));
  const total = [...totals].map(([currency, amount]) => formatMoney(amount, currency)).join(" + ");
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
        <p className="text-sm">
          <span className="font-semibold text-destructive">{owing.length} {owing.length === 1 ? "student has" : "students have"} not paid their fees.</span>{" "}
          <span className="text-muted-foreground">{total} outstanding.</span>
        </p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onReview}>Review who owes</Button>
    </div>
  );
};

/** For a learner or a parent: their own (or their child's) balance, with a button to the fees page. */
export const OwnFeesBanner = ({ fees, who, onOpen }: { fees: StudentFees | null | undefined; who: string; onOpen: () => void }) => {
  if (!isOwing(fees)) return null;
  const owed = owedAmounts(fees).map((item) => formatMoney(item.balance, item.currency)).join(" + ");
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
        <p className="text-sm"><span className="font-semibold text-destructive">{who} {who === "You" ? "have" : "has"} fees to pay: {owed}.</span> <span className="text-muted-foreground">Payments recorded by the school office show here straight away.</span></p>
      </div>
      <Button type="button" size="sm" onClick={onOpen}>View fees</Button>
    </div>
  );
};
