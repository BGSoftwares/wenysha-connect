import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatMoney } from "@/lib/finance";
import { owedAmounts, type StudentFees } from "@/lib/feeStatus";

/** One-glance fee standing for a learner: what is still owed, cleared, or not yet invoiced. Renders nothing when the viewer may not see fees. */
const FeeStatusBadge = ({ fees }: { fees: StudentFees | null | undefined }) => {
  if (!fees) return null;
  if (fees.status === "owing") {
    const owed = owedAmounts(fees).map((item) => formatMoney(item.balance, item.currency)).join(" + ");
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />Fees owing: {owed}
      </span>
    );
  }
  if (fees.status === "cleared") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Fees paid
      </span>
    );
  }
  return <span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">No invoice yet</span>;
};

export default FeeStatusBadge;
