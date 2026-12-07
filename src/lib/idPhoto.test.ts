import { describe, expect, it } from "vitest";
import { PHOTO_ASPECT, PHOTO_HEIGHT, PHOTO_WIDTH, portraitCrop } from "@/lib/idPhoto";

describe("portraitCrop", () => {
  it("trims the sides of a wide landscape photo and keeps the full height", () => {
    const crop = portraitCrop(1600, 1200);
    expect(crop.sh).toBe(1200);
    expect(Math.abs(crop.sx + crop.sw / 2 - 800)).toBeLessThanOrEqual(1);
    expect(crop.sw / crop.sh).toBeCloseTo(PHOTO_ASPECT, 2);
  });

  it("trims the bottom more than the top of a tall photo so the face stays in", () => {
    const crop = portraitCrop(1200, 1600);
    expect(crop.sw).toBe(1200);
    expect(crop.sw / crop.sh).toBeCloseTo(PHOTO_ASPECT, 2);
    const top = crop.sy;
    const bottom = 1600 - (crop.sy + crop.sh);
    expect(top).toBeLessThan(bottom);
    expect(crop.sy + crop.sh).toBeLessThanOrEqual(1600);
  });

  it("returns the whole image when it already has the card's shape", () => {
    const crop = portraitCrop(420, 530);
    expect(crop.sw).toBeLessThanOrEqual(420);
    expect(crop.sh).toBeLessThanOrEqual(530);
    expect(Math.abs(crop.sw / crop.sh - PHOTO_ASPECT)).toBeLessThan(0.01);
  });

  it("copes with an empty source", () => {
    expect(portraitCrop(0, 0)).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 });
  });

  it("stores photos at a size that prints sharply on a 21 mm frame", () => {
    expect(PHOTO_WIDTH).toBe(600);
    expect(PHOTO_HEIGHT).toBe(757);
  });
});
