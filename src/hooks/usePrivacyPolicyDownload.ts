import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

/** Downloads the Data Privacy Policy PDF (loaded on demand so jsPDF stays out of the main bundle). */
export function usePrivacyPolicyDownload() {
  const { toast } = useToast();
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      const { downloadPrivacyPolicyPdf } = await import("@/lib/privacyPolicyPdf");
      await downloadPrivacyPolicyPdf();
    } catch {
      toast({ title: "Download failed", description: "The policy PDF could not be created. Please try again.", variant: "destructive" });
    } finally {
      setDownloading(false);
    }
  };

  return { download, downloading };
}
