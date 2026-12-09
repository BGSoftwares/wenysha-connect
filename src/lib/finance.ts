export type FinanceCurrency = "USD" | "ZWG";

export const FINANCE_CURRENCIES: { value: FinanceCurrency; label: string }[] = [
  { value: "USD", label: "US Dollar (USD)" },
  { value: "ZWG", label: "Zimbabwe Gold (ZiG)" },
];

export interface InvoiceCreditInput {
  id: number;
  amount: number | string;
  paid: number | string;
  currency: FinanceCurrency;
  date: string;
  is_void?: boolean;
}

export interface InvoiceCreditPosition {
  rawDue: number;
  creditApplied: number;
  payable: number;
}

export interface FeeAccountPosition {
  perInvoice: Record<number, InvoiceCreditPosition>;
  byCurrency: Record<FinanceCurrency, {
    billed: number;
    paid: number;
    netDue: number;
    creditHeld: number;
  }>;
}

const toCents = (value: number | string) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
};

/** Applies account overpayments to the oldest open invoice in the same currency. */
export function calculateFeeAccountPosition(invoices: InvoiceCreditInput[]): FeeAccountPosition {
  const currencies: FinanceCurrency[] = ["USD", "ZWG"];
  const perInvoice: Record<number, InvoiceCreditPosition> = {};
  const byCurrency = Object.fromEntries(currencies.map((currency) => [currency, {
    billed: 0,
    paid: 0,
    netDue: 0,
    creditHeld: 0,
  }])) as FeeAccountPosition["byCurrency"];

  for (const invoice of invoices) {
    perInvoice[invoice.id] = { rawDue: 0, creditApplied: 0, payable: 0 };
  }

  for (const currency of currencies) {
    const accountInvoices = invoices
      .filter((invoice) => !invoice.is_void && invoice.currency === currency)
      .map((invoice) => {
        const amount = Math.max(0, toCents(invoice.amount));
        const paid = Math.max(0, toCents(invoice.paid));
        const rawDue = Math.max(0, amount - paid);
        return { ...invoice, amount, paid, rawDue, credit: Math.max(0, paid - amount) };
      });
    const totalDue = accountInvoices.reduce((sum, invoice) => sum + invoice.rawDue, 0);
    let availableCredit = accountInvoices.reduce((sum, invoice) => sum + invoice.credit, 0);

    byCurrency[currency] = {
      billed: accountInvoices.reduce((sum, invoice) => sum + invoice.amount, 0) / 100,
      paid: accountInvoices.reduce((sum, invoice) => sum + invoice.paid, 0) / 100,
      netDue: Math.max(0, totalDue - availableCredit) / 100,
      creditHeld: Math.max(0, availableCredit - totalDue) / 100,
    };

    accountInvoices
      .filter((invoice) => invoice.rawDue > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
      .forEach((invoice) => {
        const creditApplied = Math.min(invoice.rawDue, availableCredit);
        availableCredit -= creditApplied;
        perInvoice[invoice.id] = {
          rawDue: invoice.rawDue / 100,
          creditApplied: creditApplied / 100,
          payable: (invoice.rawDue - creditApplied) / 100,
        };
      });
  }

  return { perInvoice, byCurrency };
}

export function formatMoney(value: number | string, currency: FinanceCurrency = "USD"): string {
  const amount = Number(value);
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat("en-ZW", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);
  return `${currency === "USD" ? "US$" : "ZiG"} ${formatted}`;
}

export function formatSchoolDate(value: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-ZW", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Harare",
    ...options,
  }).format(date);
}

export function schoolDateInput(value: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Harare",
  }).formatToParts(value);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value || "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
