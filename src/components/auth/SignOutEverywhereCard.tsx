import { useState } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getErrorMessage, signOutEverywhere } from "@/lib/api";

/** End every session of this account, on every phone and computer. Useful after losing a device or using a shared computer. */
export function SignOutEverywhereCard() {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      await signOutEverywhere();
      window.location.assign("/auth");
    } catch (error) {
      toast.error(getErrorMessage(error));
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border bg-card p-5">
      <h3 className="flex items-center gap-2 font-semibold"><LogOut className="h-4 w-4" />Sign out on all devices</h3>
      <p className="mt-1 text-sm text-muted-foreground">Ends every signed-in session for this account, including this one. Use it if you lost a phone or used a shared computer. A device may stay open for up to 15 minutes before it is asked to sign in again.</p>
      {confirming ? (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Confirm sign out on all devices">
          <Button variant="destructive" disabled={busy} onClick={() => void run()}>{busy ? "Signing out…" : "Yes, sign out everywhere"}</Button>
          <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
        </div>
      ) : (
        <Button className="mt-4" variant="outline" onClick={() => setConfirming(true)}>Sign out on all devices</Button>
      )}
    </div>
  );
}
