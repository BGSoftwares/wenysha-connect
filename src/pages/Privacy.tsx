import { useState } from "react";
import { Download, Loader2, Shield } from "lucide-react";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { dataPrivacyPolicy, itemLabels } from "@/lib/privacyPolicy";

const Privacy = () => {
  const { toast } = useToast();
  const [downloading, setDownloading] = useState(false);
  const policy = dataPrivacyPolicy;
  const { contacts } = policy;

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

  return (
    <Layout>
      <div className="min-h-screen bg-background py-16">
        <div className="container mx-auto px-4 max-w-4xl">
          <header className="text-center mb-10">
            <Shield className="h-16 w-16 text-primary mx-auto mb-4" aria-hidden="true" />
            <h1 className="font-heading text-4xl font-bold text-foreground mb-3">{policy.title}</h1>
            <p className="text-muted-foreground text-lg">{policy.subtitle}</p>
            <p className="text-sm text-muted-foreground mt-3">
              Policy {policy.reference} · Version 1.0 · Effective 1 December 2026
            </p>
            <Button onClick={download} disabled={downloading} className="mt-6" size="lg">
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {downloading ? "Preparing PDF…" : "Download policy (PDF)"}
            </Button>
          </header>

          <Card className="mb-8">
            <CardContent className="p-0">
              <dl className="divide-y">
                {policy.details.map(([label, value]) => (
                  <div key={label} className="grid gap-1 px-5 py-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
                    <dt className="font-semibold text-primary">{label}</dt>
                    <dd className="text-muted-foreground">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <nav aria-label="Policy contents" className="mb-8 rounded-xl bg-secondary/50 p-5">
            <h2 className="font-heading text-lg font-semibold text-foreground mb-3">Table of Contents</h2>
            <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {[...policy.sections.map((section) => section.title), "Contact Us"].map((title, index) => (
                <li key={title}>
                  <a href={`#section-${index + 1}`} className="text-muted-foreground hover:text-primary transition-colors">
                    {index + 1}. {title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="space-y-6">
            {policy.sections.map((section, sectionIndex) => {
              const number = sectionIndex + 1;
              const labels = section.items ? itemLabels(number, section.items) : [];
              return (
                <Card key={section.title} id={`section-${number}`} className="scroll-mt-24">
                  <CardContent className="p-6">
                    <h2 className="font-heading text-xl font-semibold text-primary mb-3">
                      {number}. {section.title}
                    </h2>
                    {section.intro && <p className="text-muted-foreground leading-relaxed">{section.intro}</p>}
                    {section.items && (
                      <ul className="mt-3 space-y-2">
                        {section.items.map((item, index) => (
                          <li
                            key={labels[index]}
                            className={`flex gap-3 text-muted-foreground leading-relaxed ${item.sub ? "ml-8" : ""}`}
                          >
                            <span className="w-12 shrink-0 font-semibold text-foreground tabular-nums">{labels[index]}</span>
                            <span>
                              {item.term && <strong className="text-foreground">{item.term} </strong>}
                              {item.text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {section.outro && <p className="mt-3 text-muted-foreground leading-relaxed">{section.outro}</p>}
                  </CardContent>
                </Card>
              );
            })}

            <Card id={`section-${policy.sections.length + 1}`} className="scroll-mt-24">
              <CardContent className="p-6">
                <h2 className="font-heading text-xl font-semibold text-primary mb-3">
                  {policy.sections.length + 1}. Contact Us
                </h2>
                <p className="text-muted-foreground">
                  For data privacy-related inquiries or to exercise data subject rights, please contact:
                </p>
                <address className="mt-3 not-italic space-y-1 text-muted-foreground">
                  <p className="font-semibold text-foreground">{contacts.officer}</p>
                  <p>
                    Email: <a className="text-primary hover:underline" href={`mailto:${contacts.email}`}>{contacts.email}</a>
                  </p>
                  <p>Website: {contacts.website}</p>
                  <p>Phone: {contacts.phones.join(" / ")}</p>
                  <p>Address: {contacts.address}</p>
                </address>
              </CardContent>
            </Card>
          </div>

          <div className="mt-12 p-6 bg-secondary/50 rounded-xl text-center">
            <p className="text-muted-foreground">
              By using Able God College's portal and services, you acknowledge the collection and use of information in
              accordance with this policy.
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Privacy;
