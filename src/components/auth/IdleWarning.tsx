import { Button } from "@/components/ui/button";
import { SESSION_ACTIVITY_KEY, signOutAndLeave } from "@/lib/api";

/** Shown for the last minute before an idle session is signed out, so unsaved work is not lost by surprise. */
export function IdleWarning({ seconds }: { seconds: number | null }) {
  if (seconds === null) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby="idle-title" aria-describedby="idle-body" className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-6 shadow-xl">
        <h2 id="idle-title" className="font-heading text-lg font-bold">Still there?</h2>
        <p id="idle-body" className="text-sm text-muted-foreground">
          For your security you will be signed out in <strong data-testid="idle-seconds" className="tabular-nums text-foreground">{seconds}</strong> second{seconds === 1 ? "" : "s"} because there has been no activity. Save any open work now.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => signOutAndLeave()}>Sign out now</Button>
          <Button autoFocus onClick={() => localStorage.setItem(SESSION_ACTIVITY_KEY, String(Date.now()))}>Stay signed in</Button>
        </div>
      </div>
    </div>
  );
}
