import { useMemo } from "react";
import { ArrowRight, Banknote, CircleAlert, CreditCard, Lightbulb, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAccountRecommendationSummary, useOnlinePaymentConfig } from "@/lib/hooks";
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
  const summary = useAccountRecommendationSummary();
  const paymentConfig = useOnlinePaymentConfig();

  const recommendations = useMemo(() => buildAccountRecommendations({
    unmatchedDeposits: summary.data?.unmatched_deposits.count ?? 0,
    pendingOnlinePayments: summary.data?.pending_online_payments.count ?? 0,
    creditBalances: summary.data?.credit_balances ?? 0,
    owingBalances: summary.data?.owing_balances ?? 0,
    disabledPaymentChannels: paymentConfig.data ? [
      paymentConfig.data.providers.ecocash.enabled,
      paymentConfig.data.providers.paynow?.enabled ?? false,
      paymentConfig.data.providers.zimswitch.enabled,
    ].filter((enabled) => !enabled).length : 0,
  }), [summary.data, paymentConfig.data]);

  const isLoading = summary.isLoading || paymentConfig.isLoading;
  const hasError = summary.isError || paymentConfig.isError;

  return (
    <Card className="border-primary/20 shadow-elegant">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg"><Lightbulb className="h-5 w-5 text-primary" />Recommended next steps</CardTitle>
        <p className="text-sm text-muted-foreground">Live reminders from deposit, checkout, balance and merchant setup queues.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {(summary.data?.by_currency.length ?? 0) > 0 && <div className="flex flex-wrap gap-2 text-xs text-muted-foreground" aria-label="Open balance totals by currency">
          <span className="font-medium text-foreground">Balances by currency:</span>
          {summary.data?.by_currency.map((item) => <span key={item.currency} className="rounded-full bg-muted px-2.5 py-1">
            {item.currency}: {item.owing_total} due · {item.credit_total} credit
          </span>)}
        </div>}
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
