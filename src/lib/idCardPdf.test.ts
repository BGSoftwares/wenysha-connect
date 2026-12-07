import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pdfBranding", () => ({
  fillGradient: vi.fn(),
  getReportPalette: vi.fn(),
  loadSchoolLogoDataUrl: vi.fn(),
  GOLD: [240, 180, 41],
}));
vi.mock("@/lib/loadJsPdf", () => ({ loadJsPdf: vi.fn() }));

import { drawIdCardBack, drawIdCardFront, initialsOf, type IdCardStudent } from "./idCardPdf";

const palette = {
  navy: [18, 33, 94], pink: [199, 28, 128], paper: [255, 255, 255], tint: [253, 244, 250],
  ink: [26, 38, 80], muted: [96, 108, 140], border: [217, 221, 234],
} as never;

/** A recording stand-in for jsPDF: text is 2 mm per character per 10 pt, so wrapping and fitting are predictable. */
function fakeDoc() {
  const texts: string[] = [];
  const rects: { x: number; y: number; w: number; h: number }[] = [];
  let size = 10;
  const widthOf = (text: string) => text.length * 0.2 * size;
  const doc = {
    texts, rects,
    setFillColor: vi.fn(), setDrawColor: vi.fn(), setTextColor: vi.fn(), setLineWidth: vi.fn(), setFont: vi.fn(), addImage: vi.fn(), line: vi.fn(), circle: vi.fn(), roundedRect: vi.fn(),
    setFontSize: (value: number) => { size = value; },
    getTextWidth: widthOf,
    splitTextToSize: (text: string, width: number) => {
      const lines: string[] = [];
      let line = "";
      for (const word of text.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (widthOf(next) > width && line) { lines.push(line); line = word; } else line = next;
      }
      return line ? [...lines, line] : lines;
    },
    text: (value: string | string[]) => { texts.push(...(Array.isArray(value) ? value : [value])); },
    rect: (x: number, y: number, w: number, h: number) => { rects.push({ x, y, w, h }); },
  };
  return doc;
}

const student: IdCardStudent = { student_id: "AbleGodStudent00128", name: "Prince Hanyani", class_name: "3B2" };

describe("initialsOf", () => {
  it("uses the first and last name", () => {
    expect(initialsOf("Prince Hanyani")).toBe("PH");
    expect(initialsOf("rutendo chipo mutsvairo")).toBe("RM");
  });
  it("copes with one name or none", () => {
    expect(initialsOf("Ng")).toBe("N");
    expect(initialsOf("   ")).toBe("?");
  });
});

describe("drawIdCardFront photo", () => {
  const photo = "data:image/jpeg;base64,/9j/4AAQ";

  it("places the learner's photo in the picture frame and not the initials", () => {
    const doc = fakeDoc();
    drawIdCardFront(doc as never, 10, 20, { ...student, photo }, null, palette, 2026);
    const calls = doc.addImage.mock.calls.filter((call) => call[0] === photo);
    expect(calls).toHaveLength(1);
    expect(calls[0].slice(1)).toEqual(["JPEG", 15, 40.5, 21, 26.5]);
    expect(doc.texts).not.toContain("PH");
  });

  it("prints initials when there is no photo", () => {
    const doc = fakeDoc();
    drawIdCardFront(doc as never, 0, 0, { ...student, photo: null }, null, palette, 2026);
    expect(doc.addImage.mock.calls.filter((call) => String(call[0]).startsWith("data:image"))).toHaveLength(0);
    expect(doc.texts).toContain("PH");
  });

  it("falls back to initials, without failing the print, when the photo cannot be read", () => {
    const doc = fakeDoc();
    doc.addImage.mockImplementation(() => { throw new Error("bad image"); });
    expect(() => drawIdCardFront(doc as never, 0, 0, { ...student, photo }, null, palette, 2026)).not.toThrow();
    expect(doc.texts).toContain("PH");
  });

  it("recognises a PNG photo", () => {
    const doc = fakeDoc();
    drawIdCardFront(doc as never, 0, 0, { ...student, photo: "data:image/png;base64,iVBOR" }, null, palette, 2026);
    expect(doc.addImage.mock.calls.some((call) => call[1] === "PNG")).toBe(true);
  });
});

describe("drawIdCardFront", () => {
  it("prints the name, class, student number and year", () => {
    const doc = fakeDoc();
    drawIdCardFront(doc as never, 0, 0, student, null, palette, 2026);
    expect(doc.texts).toEqual(expect.arrayContaining(["Prince Hanyani", "3B2", "AbleGodStudent00128", "Academic year 2026", "PH"]));
  });

  it("says when a class is not set instead of printing nothing", () => {
    const doc = fakeDoc();
    drawIdCardFront(doc as never, 0, 0, { ...student, class_name: "" }, null, palette, 2026);
    expect(doc.texts).toContain("Class not set");
  });
});

describe("drawIdCardBack", () => {
  it("draws a barcode of bars that stay inside the card", () => {
    const doc = fakeDoc();
    drawIdCardBack(doc as never, 10, 20, student, palette);
    const bars = doc.rects.filter((rect) => rect.h === 11);
    expect(bars.length).toBeGreaterThan(40);
    bars.forEach((bar) => {
      expect(bar.x).toBeGreaterThanOrEqual(10);
      expect(bar.x + bar.w).toBeLessThanOrEqual(10 + 85.6);
    });
    expect(doc.texts).toContain("AbleGodStudent00128");
  });

  it("shrinks the barcode to fit a very long hand-typed number", () => {
    const doc = fakeDoc();
    drawIdCardBack(doc as never, 0, 0, { ...student, student_id: "HAND-TYPED-ID-WITH-LONGER-VALUE-01" }, palette);
    const bars = doc.rects.filter((rect) => rect.h === 11);
    expect(Math.max(...bars.map((bar) => bar.x + bar.w))).toBeLessThanOrEqual(85.6 - 5);
  });

  it("still prints the number when it holds a character a barcode cannot", () => {
    const doc = fakeDoc();
    drawIdCardBack(doc as never, 0, 0, { ...student, student_id: "Ñandú-01" }, palette);
    expect(doc.rects.filter((rect) => rect.h === 11)).toHaveLength(0);
    expect(doc.texts).toContain("Ñandú-01");
  });
});
