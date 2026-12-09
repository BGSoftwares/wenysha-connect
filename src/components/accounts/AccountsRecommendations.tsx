import { useMemo } from "react";
import { ArrowRight, Banknote, CircleAlert, CreditCard, Lightbulb, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useBankDeposits, useOnlinePaymentConfig, useOnlinePayments, useStudentBalances } from "@/lib/hooks";
import { buildAccountRecommendations, type AccountRecommendation } from "@/lib/accountRecommendations";

interface AccountsRecommendationsProps {
  onNavigate: (recommendation: AccountRecommendation) => void;
}

const iconByKind = {
  "bank-deposits": Banknote,
  "online-payments": CreditCard,
  credits: Users,
  owing: CircleAlert,
  "merchant-setup": CreditCard,
} as const;

const AccountsRecommendations = ({ onNavigate }: AccountsRecommendationsProps) => {
  const deposits = useBankDeposits("unmatched");
  const onlinePayments = useOnlinePayments();
  const balances = useStudentBalances();
  const paymentConfig = useOnlinePaymentConfig();

  const recommendations = useMemo(() => buildAccountRecommendations({
    unmatchedDeposits: deposits.data?.length ?? 0,
    pendingOnlinePayments: (onlinePayments.data ?? []).filter((payment) => payment.status === "pending").length,
    creditBalances: (balances.data ?? []).filter((balance) => balance.status === "overpaid").length,
    owingBalances: (balances.data ?? []).filter((balance) => balance.status === "owing").length,
    disabledPaymentChannels: paymentConfig.data ? [
      paymentConfig.data.providers.ecocash.enabled,
      paymentConfig.data.providers.paynow?.enabled ?? false,
      paymentConfig.data.providers.zimswitch.enabled,
    ].filter((enabled) => !enabled).length : 0,
  }), [deposits.data, onlinePayments.data, balances.data, paymentConfig.data]);

  const isLoading = deposits.isLoading || onlinePayments.isLoading || balances.isLoading || paymentConfig.isLoading;
  const hasError = deposits.isError || onlinePayments.isError || balances.isError || paymentConfig.isError;

  return (
    <Card className="border-primary/20 shadow-elegant">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg"><Lightbulb className="h-5 w-5 text-primary" />Recommended next steps</CardTitle>
        <p className="text-sm text-muted-foreground">Live reminders from deposit, checkout, balance and merchant setup queues.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? <p className="text-sm text-muted-foreground" aria-live="polite">Refreshing accounting queues…</p> : recommendations.length > 0 ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {recommendations.map((recommendation) => {
              const Icon = iconByKind[recommendation.kind];
              return <div key={recommendation.kind} className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${recommendation.priority === "high" ? "border-amber-300 bg-amber-50/70 dark:bg-amber-950/20" : "border-border bg-card"}`}>
                <div className="flex gap-3">
                  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${recommendation.priority === "high" ? "text-amber-700" : "text-primary"}`} />
                  <div>
                    <p className="font-semibold">{recommendation.title}{recommendation.count !== undefined && <span className="ml-2 rounded-full bg-background px-2 py-0.5 text-xs">{recommendation.count}</span>}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{recommendation.detail}</p>
                  </div>
                </div>
                <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => onNavigate(recommendation)}>
                  {recommendation.action}<ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>;
            })}
          </div>
        ) : <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">No accounting follow-ups are currently flagged.</div>}
        {hasError && <p className="flex items-center gap-2 text-xs text-amber-800"><CircleAlert className="h-4 w-4" />Some queues could not refresh. Open the relevant section to confirm the latest status.</p>}
      </CardContent>
    </Card>
  );
};

export default AccountsRecommendations;
