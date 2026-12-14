import { describe, expect, it } from "vitest";
import { detailGaps, filterDirectory } from "./studentDirectory";

const kin = (over: Partial<{ name: string; phone: string; email: string; address: string }> = {}) => ({ id: 1, name: "Mrs Moyo", relationship: "Mother", phone: "0772 000 111", email: "", address: "12 Mucheke, Masvingo", ...over });
const rows = [
  { id: 1, name: "Anesu Dube", student_id: "S001", class_name: "Form 1", school_class: 10, address: "4 Rujeko, Masvingo", next_of_kin: [kin()] },
  { id: 2, name: "Bongani Ncube", student_id: "S002", class_name: "Form 1", school_class: 10, address: "", next_of_kin: [kin({ name: "Mr Ncube", phone: "", address: "" })] },
  { id: 3, name: "Chipo Moyo", student_id: "S003", class_name: "Form 2", school_class: 11, address: "9 Eastvale", next_of_kin: [] },
];

describe("student directory", () => {
  it("reports what is still missing for each learner", () => {
    expect(rows.map((r) => detailGaps(r))).toEqual([[], ["no-address", "no-kin-phone"], ["no-kin"]]);
  });

  it("treats a blank-spaces address as missing", () => {
    expect(detailGaps({ address: "   ", next_of_kin: [kin()] })).toEqual(["no-address"]);
  });

  it("finds a learner by next of kin phone, kin address or home address", () => {
    expect(filterDirectory(rows, "0772", "all", "all").map((r) => r.id)).toEqual([1]);
    expect(filterDirectory(rows, "mucheke", "all", "all").map((r) => r.id)).toEqual([1]);
    expect(filterDirectory(rows, "eastvale", "all", "all").map((r) => r.id)).toEqual([3]);
  });

  it("narrows by class and by missing details together", () => {
    expect(filterDirectory(rows, "", "10", "all").map((r) => r.id)).toEqual([1, 2]);
    expect(filterDirectory(rows, "", "10", "no-address").map((r) => r.id)).toEqual([2]);
    expect(filterDirectory(rows, "", "all", "no-kin").map((r) => r.id)).toEqual([3]);
  });
});
