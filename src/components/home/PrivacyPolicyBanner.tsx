import { Link } from "react-router-dom";
import { Download, Loader2, ShieldCheck } from "lucide-react";
import { usePrivacyPolicyDownload } from "@/hooks/usePrivacyPolicyDownload";

/** Home page strip that makes the Data Privacy Policy easy to find and download as a PDF. */
const PrivacyPolicyBanner = () => {
  const { download, downloading } = usePrivacyPolicyDownload();

  return (
    <section className="bg-white py-12 md:py-14" aria-labelledby="home-privacy-heading">
      <div className="container mx-auto max-w-5xl px-4">
        <div className="flex flex-col items-center gap-6 rounded-3xl border border-[#dedbe3] bg-[#f3f1f5] p-6 text-center shadow-sm md:flex-row md:p-8 md:text-left">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#10264f] text-white">
            <ShieldCheck className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="flex-1">
            <h2 id="home-privacy-heading" className="font-serif text-2xl font-black text-[#10264f]">
              Data Privacy Policy
            </h2>
            <p className="mt-1 text-[#575264]">
              How Able God Group of Schools collects, uses and protects the personal information of learners, parents and staff.
            </p>
          </div>
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={download}
              disabled={downloading}
              className="inline-flex items-center gap-2 rounded-full bg-[#c51f67] px-6 py-3 text-sm font-bold text-white shadow transition hover:bg-[#a8185a] disabled:opacity-70"
            >
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
              {downloading ? "Preparing PDF…" : "Download PDF"}
            </button>
            <Link to="/privacy" className="text-sm font-semibold text-[#10264f] underline-offset-4 hover:text-[#c51f67] hover:underline">
              Read online
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default PrivacyPolicyBanner;
