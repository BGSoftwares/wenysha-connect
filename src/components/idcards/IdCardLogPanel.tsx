import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { getErrorMessage } from "@/lib/api";
import { idCardsService, type IdCardAction } from "@/services/idCards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/states";

const ACTIONS: { value: "" | IdCardAction; label: string }[] = [
  { value: "", label: "Every change" },
  { value: "photo_added", label: "Photo added" },
  { value: "photo_changed", label: "Photo changed" },
  { value: "photo_removed", label: "Photo removed" },
  { value: "issued", label: "Issued" },
  { value: "reissued", label: "Reissued" },
  { value: "revoked", label: "Withdrawn" },
];

const when = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Everything that has been done to any ID card: who did it, to whom, and when. Administrators only. */
const IdCardLogPanel = () => {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({
    queryKey: ["id-card-logs", { search: search.trim(), action, page }],
    queryFn: () => idCardsService.logs({ page, search: search.trim(), action }),
    placeholderData: (previous) => previous,
  });
  const pages = data ? Math.max(1, Math.ceil(data.count / 50)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search learner, number or person" className="pl-9" aria-label="Search the change log" />
        </div>
        <select value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} className="h-10 rounded-md border border-input bg-background px-3 text-sm" aria-label="Type of change">
          {ACTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>

      {isLoading && <LoadingState label="Loading the change log…" />}
      {error && <p role="alert" className="text-sm text-destructive">{getErrorMessage(error)}</p>}
      {data && data.results.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No changes recorded yet.</p>}

      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {data?.results.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-foreground">
                {entry.action_label} · {entry.student_name} <span className="font-normal text-muted-foreground">({entry.student_number}{entry.class_name ? `, ${entry.class_name}` : ""})</span>
              </p>
              <p className="text-xs text-muted-foreground">by {entry.actor_name || "unknown"}</p>
              {entry.detail && <p className="mt-1 break-words text-sm text-foreground">Reason: {entry.detail}</p>}
            </div>
            <time dateTime={entry.created_at} className="shrink-0 text-xs text-muted-foreground">{when(entry.created_at)}</time>
          </li>
        ))}
      </ul>

      {data && data.count > 50 && (
        <div className="flex items-center justify-between text-sm">
          <Button type="button" variant="outline" size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</Button>
          <span className="text-muted-foreground">Page {page} of {pages}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setPage((current) => Math.min(pages, current + 1))} disabled={page >= pages}>Next</Button>
        </div>
      )}
    </div>
  );
};

export default IdCardLogPanel;
