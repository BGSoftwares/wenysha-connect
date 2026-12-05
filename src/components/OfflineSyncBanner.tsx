import { useCallback, useEffect, useState } from "react";
import { CloudOff, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, getStoredUser } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { discard, flushOutbox, retryFailed } from "@/lib/offlineOutbox";
import { useOutboxItems } from "@/hooks/useOutbox";

const RETRY_MS = 20_000;

/**
 * Sends entries saved while offline as soon as the server can be reached (when the signal returns, when the app is
 * opened again, and every 20 seconds while something is waiting), and tells the teacher what is still waiting.
 */
const OfflineSyncBanner = () => {
  const userId = getStoredUser()?.id;
  const items = useOutboxItems(userId);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [sending, setSending] = useState(false);
  const pending = items.filter((item) => item.status === "pending");
  const failed = items.filter((item) => item.status === "failed");

  const sync = useCallback(async () => {
    if (userId === undefined || sending) return;
    setSending(true);
    try {
      const result = await flushOutbox(userId, (item) => api.post(item.path, item.body));
      if (result.sent > 0) {
        toast.success(`Sent ${result.sent} ${result.sent === 1 ? "entry" : "entries"} that were saved on this device.`);
        await queryClient.invalidateQueries();
      }
      if (result.failed > 0) toast.error(`${result.failed} saved ${result.failed === 1 ? "entry was" : "entries were"} not accepted. See the list at the top of the page.`);
    } finally {
      setSending(false);
    }
  }, [sending, userId]);

  useEffect(() => {
    const goOnline = () => { setOnline(true); void sync(); };
    const goOffline = () => setOnline(false);
    const onVisible = () => { if (document.visibilityState === "visible") void sync(); };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    document.addEventListener("visibilitychange", onVisible);
    void sync();
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!pending.length) return;
    const timer = window.setInterval(() => void sync(), RETRY_MS);
    return () => window.clearInterval(timer);
  }, [pending.length, sync]);

  if (!pending.length && !failed.length && online) return null;

  return (
    <div className="mb-4 space-y-2" role="status" aria-live="polite">
      {!online && (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          <p>You are offline. You can keep marking attendance and entering marks. They are saved on this phone and sent when the connection returns.</p>
        </div>
      )}
      {pending.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-foreground">
            <span className="font-semibold">{pending.length}</span> {pending.length === 1 ? "entry is" : "entries are"} saved on this device and waiting to be sent.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void sync()} disabled={sending || !online}>
            <RefreshCw className={`mr-2 h-4 w-4 ${sending ? "animate-spin" : ""}`} />
            {sending ? "Sending…" : "Send now"}
          </Button>
        </div>
      )}
      {failed.length > 0 && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-semibold text-destructive">{failed.length} saved {failed.length === 1 ? "entry was" : "entries were"} not accepted by the server</p>
            {userId !== undefined && (
              <Button type="button" size="sm" variant="outline" onClick={() => { retryFailed(userId); void sync(); }}>Try again</Button>
            )}
          </div>
          <ul className="mt-2 divide-y divide-border">
            {failed.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{item.label}</p>
                  <p className="break-words text-xs text-muted-foreground">{item.error}</p>
                </div>
                <Button type="button" size="icon" variant="ghost" aria-label={`Discard ${item.label}`} onClick={() => discard(item.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default OfflineSyncBanner;
