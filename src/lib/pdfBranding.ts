import type jsPDF from "jspdf";
import logo from "/able-god-college-logo.png";
import { schoolContact } from "@/lib/schoolContact";

export type RGB = readonly [number, number, number];

const mix = (from: RGB, to: RGB, t: number): [number, number, number] => [
  Math.round(from[0] + (to[0] - from[0]) * t),
  Math.round(from[1] + (to[1] - from[1]) * t),
  Math.round(from[2] + (to[2] - from[2]) * t),
];

/**
 * jsPDF has no gradients, so a band is drawn as thin strips. The first `solidShare` of the width stays
 * the `from` colour and the remainder blends into `to`, like the on-screen report card header.
 */
export function fillGradient(doc: jsPDF, x: number, y: number, width: number, height: number, from: RGB, to: RGB, solidShare = 0, steps = 64) {
  doc.setFillColor(...from);
  doc.rect(x, y, width * solidShare + 0.2, height, "F");
  const blendWidth = width * (1 - solidShare);
  const strip = blendWidth / steps;
  for (let i = 0; i < steps; i += 1) {
    doc.setFillColor(...mix(from, to, (i + 0.5) / steps));
    doc.rect(x + width * solidShare + i * strip, y, strip + 0.25, height, "F");
  }
}

export const GOLD: RGB = [240, 180, 41];

export function getReportPalette() {
  const styles = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to load report colours.");
  const readColor = (token: string): RGB => {
    context.fillStyle = `hsl(${styles.getPropertyValue(token).trim()})`;
    context.fillRect(0, 0, 1, 1);
    const channels = context.getImageData(0, 0, 1, 1).data;
    return [channels[0], channels[1], channels[2]];
  };
  return {
    navy: readColor("--report-navy"), pink: readColor("--report-pink"),
    paper: readColor("--report-paper"), tint: readColor("--report-tint"),
    ink: readColor("--report-ink"), muted: readColor("--report-muted"),
    border: readColor("--report-border"),
  };
}

export async function loadSchoolLogoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch(logo);
    if (!response.ok) return null;
    const imageBlob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Unable to read the school crest."));
      reader.onerror = () => reject(reader.error ?? new Error("Unable to read the school crest."));
      reader.readAsDataURL(imageBlob);
    });
  } catch {
    return null;
  }
}

/** Draws the same school letterhead colors and contact block used on the report card. */
export function drawSchoolLetterhead(doc: jsPDF, logoDataUrl: string | null, title: string, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const right = pageWidth - 14;
  const palette = getReportPalette();

  fillGradient(doc, 0, 0, pageWidth, 37, palette.navy, palette.pink, 0.38);
  doc.setFillColor(...palette.paper);
  doc.roundedRect(14, 6, 20, 20, 3, 3, "F");
  if (logoDataUrl) doc.addImage(logoDataUrl, "PNG", 16, 8, 16, 16);

  doc.setTextColor(255, 255, 255);
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text(schoolContact.name, 39, 14);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...GOLD);
  doc.text("B'EZRAT HESHAM", 39, 20);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(5.8);
  doc.setTextColor(255, 255, 255);
  doc.text("CONTACT", right, 8, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.4);
  doc.text(schoolContact.phones.map((phone) => phone.label).join(" / "), right, 14, { align: "right", maxWidth: 77 });
  doc.text(schoolContact.address, right, 19, { align: "right", maxWidth: 77 });

  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text(title.toUpperCase(), pageWidth / 2, 28, { align: "center", maxWidth: pageWidth - 28 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(subtitle, pageWidth / 2, 34, { align: "center", maxWidth: pageWidth - 28 });

  drawAccentStripe(doc, 37, 1.4);
}

/** The pink and gold rule under the letterhead. */
export function drawAccentStripe(doc: jsPDF, y: number, height: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...getReportPalette().pink);
  doc.rect(0, y, pageWidth * 0.65, height, "F");
  doc.setFillColor(...GOLD);
  doc.rect(pageWidth * 0.65, y, pageWidth * 0.35, height, "F");
}
