import { useState } from "react";
import { Repeat2 } from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage, getStoredUser, SECTION_LABELS, switchSection, type SchoolSection } from "@/lib/api";

/**
 * Shows which school the person is working in. People with access to both schools also get a
 * "Switch school" button; switching signs the session in again for the other school and reloads.
 */
const SectionSwitcher = ({ className = "" }: { className?: string }) => {
  const user = getStoredUser();
  const [busy, setBusy] = useState(false);
  const current: SchoolSection = user?.section ?? "secondary";
  const sections = user?.sections ?? [current];
  if (!user) return null;

  const other: SchoolSection | undefined = sections.find((item) => item !== current);

  const change = async () => {
    if (!other || busy) return;
    setBusy(true);
    try {
      await switchSection(other);
      window.location.assign("/portal");
    } catch (error) {
      toast.error(getErrorMessage(error));
      setBusy(false);
    }
  };

  return (
    <div className={`flex items-center gap-2 ${className}`} data-testid="section-switcher">
      <span
        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
          current === "primary" ? "bg-amber-400 text-amber-950" : "bg-white/15 text-current"
        }`}
      >
        {SECTION_LABELS[current]}
      </span>
      {other && (
        <button
          type="button"
          onClick={change}
          disabled={busy}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-current/30 px-2.5 py-1.5 text-xs font-semibold opacity-90 hover:opacity-100 disabled:opacity-50"
        >
          <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />
          {busy ? "Switching…" : `Switch to ${SECTION_LABELS[other]}`}
        </button>
      )}
    </div>
  );
};

export default SectionSwitcher;
