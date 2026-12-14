import { describe, expect, it } from "vitest";
import type { StudentFees } from "@/lib/feeStatus";
import { buildFeeReminder, byAmountOwed, creditText, feeAmountText, feeBucket, filterFeeStudents, groupByClass, isPartPaid, primaryContact, summariseFees } from "./studentFinance";

const owing = (balance: string, paid = "0.00", currency: "USD" | "ZWG" = "USD"): StudentFees => ({ status: "owing", balances: [{ currency, billed: String(Number(balance) + Number(paid)), paid, balance }] });
const cleared: StudentFees = { status: "cleared", balances: [{ currency: "USD", billed: "300.00", paid: "300.00", balance: "0.00" }] };
const unbilled: StudentFees = { status: "unbilled", balances: [] };
const roster = [
  { id: 1, name: "Anesu Dube", student_id: "S001", class_name: "Form 1", school_class: 10, fees: owing("120.00", "80.00") },
  { id: 2, name: "Bongani Ncube", student_id: "S002", class_name: "Form 1", school_class: 10, fees: cleared },
  { id: 3, name: "Chipo Moyo", student_id: "S003", class_name: "Form 2", school_class: 11, fees: unbilled },
  { id: 4, name: "Dumisani Sibanda", student_id: "S004", class_name: "Form 2", school_class: 11, fees: owing("500.00") },
  { id: 5, name: "Teacher view", school_class: 11, fees: null },
];

describe("student finance helpers", () => {
  it("puts every learner in exactly one bucket, and none when fees are hidden", () => {
    expect(roster.map(feeBucket)).toEqual(["owing", "paid", "unbilled", "owing", null]);
  });

  it("separates part-paid from nothing-paid", () => {
    expect(isPartPaid(roster[0].fees)).toBe(true);
    expect(isPartPaid(roster[3].fees)).toBe(false);
    expect(isPartPaid(cleared)).toBe(false);
  });

  it("counts buckets and totals what is owed per currency", () => {
    const s = summariseFees([...roster, { id: 6, name: "Zig payer", fees: owing("1000.00", "0.00", "ZWG") }]);
    expect(s).toMatchObject({ total: 6, owing: 3, paid: 1, unbilled: 1, partPaid: 1 });
    expect(s.owedByCurrency).toEqual([{ currency: "USD", amount: 620 }, { currency: "ZWG", amount: 1000 }]);
  });

  it("filters by bucket, class and search", () => {
    const ids = (rows: typeof roster) => rows.map((r) => r.id);
    expect(ids(filterFeeStudents(roster, { bucket: "owing", query: "", classId: "all" }))).toEqual([1, 4]);
    expect(ids(filterFeeStudents(roster, { bucket: "all", query: "", classId: "11" }))).toEqual([3, 4, 5]);
    expect(ids(filterFeeStudents(roster, { bucket: "all", query: "s002", classId: "all" }))).toEqual([2]);
    expect(ids(filterFeeStudents(roster, { bucket: "paid", query: "form 2", classId: "all" }))).toEqual([]);
  });

  it("lists the largest debts first", () => {
    expect([...roster].filter((r) => r.fees?.status === "owing").sort(byAmountOwed).map((r) => r.id)).toEqual([4, 1]);
  });

  it("writes a reminder with the exact amount owed, and none for a cleared learner", () => {
    const reminder = buildFeeReminder(roster[0], "Pay by Friday.");
    expect(reminder?.title).toBe("Fee reminder: Anesu Dube");
    expect(reminder?.content).toContain("US$ 120.00");
    expect(reminder?.content.endsWith("Pay by Friday.")).toBe(true);
    expect(buildFeeReminder(roster[1])).toBeNull();
    expect(buildFeeReminder(roster[2])).toBeNull();
  });

  it("groups learners by class in natural order with what each class owes", () => {
    const groups = groupByClass([
      { id: 1, name: "Zed", class_name: "Form 10", fees: owing("50.00") },
      { id: 2, name: "Amy", class_name: "Form 2A", fees: owing("100.00") },
      { id: 3, name: "Ben", class_name: "Form 2A", fees: cleared },
      { id: 4, name: "Kim", fees: unbilled },
    ]);
    expect(groups.map((g) => g.className)).toEqual(["Form 2A", "Form 10", "No class"]);
    expect(groups[0].students.map((s) => s.name)).toEqual(["Amy", "Ben"]);
    expect(groups[0]).toMatchObject({ owing: 1, owedByCurrency: [{ currency: "USD", amount: 100 }] });
  });

  it("picks the first guardian with a phone number and counts the rest", () => {
    expect(primaryContact(undefined)).toEqual({ main: null, others: 0 });
    const r = primaryContact([{ name: "A" }, { name: "B", phone: "0771" }, { name: "C", phone: "0772" }]);
    expect(r.main?.name).toBe("B");
    expect(r.others).toBe(2);
  });

  it("shows billed and paid money, or a dash", () => {
    expect(feeAmountText(owing("120.00", "80.00"), "billed")).toBe("US$ 200.00");
    expect(feeAmountText(owing("120.00"), "paid")).toBe("—");
    expect(feeAmountText(null, "billed")).toBe("—");
  });

  it("shows an overpayment as a positive credit balance", () => {
    const credit: StudentFees = { status: "cleared", balances: [{ currency: "USD", billed: "300.00", paid: "350.00", balance: "-50.00" }] };
    expect(creditText(credit)).toBe("US$ 50.00");
    expect(creditText(owing("10.00"))).toBe("");
    expect(summariseFees([{ id: 1, name: "A", fees: credit }, { id: 2, name: "B", fees: cleared }]).withCredit).toBe(1);
  });
});
