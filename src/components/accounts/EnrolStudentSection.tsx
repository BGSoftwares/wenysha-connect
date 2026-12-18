import { useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudentPortalCredentialsDialog } from "@/components/admin/StudentPortalCredentials";
import { getErrorMessage } from "@/lib/api";
import { formatMoney, type FinanceCurrency } from "@/lib/finance";
import { useClasses, useEnrolStudent, useFeeStructures, type EnrolStudentRequest, type EnrolStudentResult } from "@/lib/hooks";

const TERMS = ["Term 1", "Term 2", "Term 3"];
const METHODS = [
  { value: "Cash", label: "Physical cash" },
  { value: "Bank Transfer", label: "Bank transfer" },
  { value: "Mobile Money", label: "Mobile money" },
  { value: "POS", label: "Point of sale (POS)" },
];
const NEW_CLASS = "__new__";
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const today = () => new Date().toISOString().slice(0, 10);

const blank = () => ({
  name: "", gender: "", date_of_birth: "", address: "",
  kinName: "", kinRelationship: "", kinPhone: "", kinEmail: "", kinAddress: "",
  classChoice: "", newClassName: "", newClassCapacity: "45",
  year: String(new Date().getFullYear()), term: "Term 1", currency: "USD" as FinanceCurrency,
  invoiceAmount: "", amountEdited: false,
  recordPayment: true, payAmount: "", method: "Cash", reference: "", payDate: today(),
});

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <legend className="px-2 font-heading text-base font-bold">{title}</legend>
      {note && <p className="-mt-2 text-sm text-muted-foreground">{note}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

const formLabelOf = (className: string) => {
  const form = className.match(/^\s*form\s*(\d+)/i);
  if (form) return `Form ${form[1]}`;
  const grade = className.match(/^\s*grade\s*(\d+)/i);
  if (grade) return `Grade ${grade[1]}`;
  const ecd = className.match(/^\s*ecd\s*([a-z])\b/i);
  return ecd ? `ECD ${ecd[1].toUpperCase()}` : "";
};

/** Accounts office: add a learner, place them in a class, open the fee invoice for a term and year, and record the first payment. */
const EnrolStudentSection = () => {
  const { data: classes = [] } = useClasses();
  const { data: structures = [] } = useFeeStructures();
  const enrol = useEnrolStudent();
  const [f, setF] = useState(blank);
  const [done, setDone] = useState<EnrolStudentResult | null>(null);
  const [showCredentials, setShowCredentials] = useState(false);
  const set = <K extends keyof ReturnType<typeof blank>>(key: K, value: ReturnType<typeof blank>[K]) => setF((current) => ({ ...current, [key]: value }));

  const chosenClass = classes.find((c) => String(c.id) === f.classChoice);
  const className = f.classChoice === NEW_CLASS ? f.newClassName : chosenClass?.name ?? "";

  // The same rule the server uses: active structures for this term, currency and form (plus "All Forms").
  const suggested = useMemo(() => {
    if (!className) return null;
    const form = formLabelOf(className);
    const matches = structures.filter((s) => s.active && s.currency === f.currency && s.term.toLowerCase() === f.term.toLowerCase()
      && (["all forms", "all", "all grades"].includes(s.form.toLowerCase()) || (form && s.form.toLowerCase() === form.toLowerCase())));
    return matches.length ? matches.reduce((sum, s) => sum + Number(s.amount), 0) : null;
  }, [structures, className, f.term, f.currency]);

  const amount = f.amountEdited ? f.invoiceAmount : suggested != null ? suggested.toFixed(2) : "";
  const balanceAfter = amount && f.recordPayment && f.payAmount ? Number(amount) - Number(f.payAmount) : null;

  const submit = async () => {
    const problems: string[] = [];
    if (!f.name.trim()) problems.push("the student's name");
    if (!f.classChoice) problems.push("a class");
    if (f.classChoice === NEW_CLASS && !f.newClassName.trim()) problems.push("the new class name");
    if (!f.kinName.trim() || !f.kinRelationship.trim() || !f.kinPhone.trim()) problems.push("the next of kin's name, relationship and phone");
    if (!/^\d{4}$/.test(f.year)) problems.push("the year (four digits)");
    if (!amount) problems.push("the invoice amount");
    if (f.recordPayment && (!f.payAmount || Number(f.payAmount) <= 0)) problems.push("the payment amount, or untick Record a payment now");
    if (problems.length) { toast.error(`Please enter ${problems.join(", ")}.`); return; }

    const request: EnrolStudentRequest = {
      student: {
        name: f.name.trim(), gender: f.gender, address: f.address.trim(),
        ...(f.date_of_birth ? { date_of_birth: f.date_of_birth } : {}),
        ...(f.classChoice !== NEW_CLASS ? { school_class: Number(f.classChoice) } : {}),
        next_of_kin_details: { name: f.kinName.trim(), relationship: f.kinRelationship.trim(), phone: f.kinPhone.trim(), email: f.kinEmail.trim(), address: f.kinAddress.trim() },
      },
      ...(f.classChoice === NEW_CLASS ? { new_class: { name: f.newClassName.trim(), capacity: Number(f.newClassCapacity) || 45 } } : {}),
      fee: { academic_year: f.year, term: f.term, currency: f.currency, invoice_amount: Number(amount).toFixed(2) },
      ...(f.recordPayment ? { payment: { amount: Number(f.payAmount).toFixed(2), method: f.method, reference: f.reference.trim(), date: f.payDate } } : {}),
    };
    try {
      const result = await enrol.mutateAsync(request);
      setDone(result);
      setShowCredentials(Boolean(result.portal_credentials));
      toast.success(`${result.student.name} enrolled in ${result.class.name}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  if (done) {
    const { invoice, payment } = done;
    const balance = Number(invoice.amount) - Number(invoice.paid);
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
            <div>
              <h2 className="font-heading text-xl font-bold">{done.student.name} is enrolled</h2>
              <p className="text-sm text-muted-foreground">Student number {done.student.student_id} · {done.class.name}. They now appear in the class register, the fee ledger and the portals.</p>
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Invoice</dt><dd className="font-medium">{invoice.invoice_no} · {invoice.term} {invoice.academic_year}</dd></div>
            <div><dt className="text-muted-foreground">Billed</dt><dd className="font-medium">{formatMoney(Number(invoice.amount), invoice.currency)}</dd></div>
            <div><dt className="text-muted-foreground">Paid</dt><dd className="font-medium">{formatMoney(Number(invoice.paid), invoice.currency)}{payment ? ` · receipt ${payment.receipt_no}` : ""}</dd></div>
            <div><dt className="text-muted-foreground">Balance</dt><dd className="font-medium">{balance > 0 ? formatMoney(balance, invoice.currency) : "Cleared"}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2">
            {done.portal_credentials && <Button type="button" variant="outline" onClick={() => setShowCredentials(true)}>Show sign-in details</Button>}
            <Button type="button" onClick={() => { setDone(null); setF(blank()); }}><UserPlus className="mr-2 h-4 w-4" />Enrol another student</Button>
          </div>
        </div>
        {showCredentials && done.portal_credentials && <StudentPortalCredentialsDialog credentials={done.portal_credentials} onClose={() => setShowCredentials(false)} />}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="font-heading text-xl font-bold">Enrol a new student</h2>
        <p className="text-sm text-muted-foreground">The student, class, fee invoice and first payment are saved together, and show up across the system straight away.</p>
      </div>

      <Group title="Student">
        <Field label="Full name *"><Input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" /></Field>
        <Field label="Gender">
          <select className={selectClass} value={f.gender} onChange={(e) => set("gender", e.target.value)}>
            <option value="">Not stated</option><option>Male</option><option>Female</option>
          </select>
        </Field>
        <Field label="Date of birth"><Input type="date" value={f.date_of_birth} max={today()} onChange={(e) => set("date_of_birth", e.target.value)} /></Field>
        <Field label="Home address"><Input value={f.address} onChange={(e) => set("address", e.target.value)} /></Field>
      </Group>

      <Group title="Next of kin" note="Linked to the student as a guardian, so they can sign in to the parent portal.">
        <Field label="Name *"><Input value={f.kinName} onChange={(e) => set("kinName", e.target.value)} /></Field>
        <Field label="Relationship *"><Input value={f.kinRelationship} onChange={(e) => set("kinRelationship", e.target.value)} placeholder="Mother, father, guardian…" aria-label="Mother, father, guardian" /></Field>
        <Field label="Phone *"><Input type="tel" value={f.kinPhone} onChange={(e) => set("kinPhone", e.target.value)} /></Field>
        <Field label="Email"><Input type="email" value={f.kinEmail} onChange={(e) => set("kinEmail", e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Address"><Input value={f.kinAddress} onChange={(e) => set("kinAddress", e.target.value)} /></Field></div>
      </Group>

      <Group title="Class">
        <Field label="Class *" hint={chosenClass ? `${chosenClass.enrolled} of ${chosenClass.capacity} places taken` : undefined}>
          <select className={selectClass} value={f.classChoice} onChange={(e) => set("classChoice", e.target.value)}>
            <option value="">Choose a class</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value={NEW_CLASS}>Add a new class…</option>
          </select>
        </Field>
        {f.classChoice === NEW_CLASS && (
          <>
            <Field label="New class name *" hint="For example Form 5 Sciences"><Input value={f.newClassName} onChange={(e) => set("newClassName", e.target.value)} /></Field>
            <Field label="Places in the class"><Input type="number" min={1} max={500} value={f.newClassCapacity} onChange={(e) => set("newClassCapacity", e.target.value)} /></Field>
          </>
        )}
      </Group>

      <Group title="Fees" note="Choose the term and year the student is paying for.">
        <Field label="Year *"><Input inputMode="numeric" maxLength={4} value={f.year} onChange={(e) => set("year", e.target.value.replace(/\D/g, ""))} /></Field>
        <Field label="Term *">
          <select className={selectClass} value={f.term} onChange={(e) => set("term", e.target.value)}>{TERMS.map((t) => <option key={t}>{t}</option>)}</select>
        </Field>
        <Field label="Currency">
          <select className={selectClass} value={f.currency} onChange={(e) => set("currency", e.target.value as FinanceCurrency)}>
            <option value="USD">US dollar (USD)</option><option value="ZWG">Zimbabwe Gold (ZWG)</option>
          </select>
        </Field>
        <Field
          label="Amount to pay for the term *"
          hint={suggested != null ? `${f.amountEdited ? "Fee structures total" : "From the fee structures"}: ${formatMoney(suggested, f.currency)}` : className ? "No fee structure matches this class and term. Enter the amount." : "Choose a class to see the standard fee."}
        >
          <Input inputMode="decimal" value={amount} onChange={(e) => { set("invoiceAmount", e.target.value.replace(/[^\d.]/g, "")); set("amountEdited", true); }} />
        </Field>
      </Group>

      <Group title="Payment">
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={f.recordPayment} onChange={(e) => set("recordPayment", e.target.checked)} className="h-4 w-4" />
          Record a payment now
        </label>
        {f.recordPayment && (
          <>
            <Field label="Amount paid *" hint={balanceAfter != null && balanceAfter >= 0 ? `Balance after this payment: ${balanceAfter > 0 ? formatMoney(balanceAfter, f.currency) : "cleared"}` : undefined}>
              <Input inputMode="decimal" value={f.payAmount} onChange={(e) => set("payAmount", e.target.value.replace(/[^\d.]/g, ""))} />
            </Field>
            <Field label="Payment method">
              <select className={selectClass} value={f.method} onChange={(e) => set("method", e.target.value)}>{METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
            </Field>
            <Field label="Reference" hint="Bank slip, EcoCash or receipt book number"><Input value={f.reference} onChange={(e) => set("reference", e.target.value)} maxLength={64} /></Field>
            <Field label="Date paid"><Input type="date" value={f.payDate} max={today()} onChange={(e) => set("payDate", e.target.value)} /></Field>
          </>
        )}
      </Group>

      <div className="flex justify-end">
        <Button type="button" size="lg" onClick={() => void submit()} disabled={enrol.isPending}>
          <UserPlus className="mr-2 h-4 w-4" />{enrol.isPending ? "Saving…" : f.recordPayment ? "Enrol and record payment" : "Enrol student"}
        </Button>
      </div>
    </div>
  );
};

export default EnrolStudentSection;
