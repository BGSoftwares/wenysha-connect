import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** A loading message every screen uses, so waiting looks and sounds the same everywhere (screen readers announce it). */
export function LoadingState({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex items-center justify-center gap-3 py-10 text-sm text-muted-foreground", className)}>
      <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
