import { afterEach, describe, expect, it } from "vitest";
import { calculateGrade, getGradeComment, getGradingScale, setGradingSection } from "@/lib/grading";

describe("Primary School grading", () => {
  afterEach(() => setGradingSection("secondary"));

  it("keeps the ZIMSEC bands for Secondary", () => {
    expect(calculateGrade(72).grade).toBe("A");
    expect(calculateGrade(10).grade).toBe("U");
    expect(getGradingScale()).toHaveLength(6);
  });

  it("uses friendly bands for Primary", () => {
    setGradingSection("primary");
    expect(calculateGrade(80)).toMatchObject({ grade: "A", meaning: "Excellent" });
    expect(calculateGrade(79.9).grade).toBe("B");
    expect(calculateGrade(50).grade).toBe("C");
    expect(calculateGrade(40).meaning).toBe("Satisfactory");
    expect(calculateGrade(39).meaning).toBe("Needs Support");
    expect(getGradingScale().map((band) => band.grade)).toEqual(["A", "B", "C", "D", "E"]);
    expect(getGradeComment("E", "Maths")).toContain("Needs extra help");
  });
});
