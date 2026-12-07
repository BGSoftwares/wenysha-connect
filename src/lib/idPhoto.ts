/** The picture frame on the printed card is 21 x 26.5 mm. Photos are cropped to that shape before they are stored. */
export const PHOTO_ASPECT = 21 / 26.5;
export const PHOTO_WIDTH = 600;
export const PHOTO_HEIGHT = Math.round(PHOTO_WIDTH / PHOTO_ASPECT); // 757

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * The largest region of the source with the card's shape, centred horizontally and placed a little above the middle
 * vertically, because in a head-and-shoulders photo the face sits in the upper half.
 */
export function portraitCrop(width: number, height: number, aspect = PHOTO_ASPECT): CropRect {
  if (width <= 0 || height <= 0) return { sx: 0, sy: 0, sw: 0, sh: 0 };
  if (width / height > aspect) {
    const sw = Math.round(height * aspect);
    return { sx: Math.round((width - sw) / 2), sy: 0, sw, sh: height };
  }
  const sh = Math.round(width / aspect);
  const sy = Math.round((height - sh) * 0.35);
  return { sx: 0, sy, sw: width, sh };
}

type Drawable = CanvasImageSource & { width: number; height: number };

/** Crops to the card's shape and shrinks to a small JPEG (about 60 to 150 KB) so it uploads quickly on a weak connection. */
export async function toCardPhoto(source: Drawable, mirror = false): Promise<Blob> {
  const width = "videoWidth" in source ? (source as HTMLVideoElement).videoWidth : source.width;
  const height = "videoHeight" in source ? (source as HTMLVideoElement).videoHeight : source.height;
  const { sx, sy, sw, sh } = portraitCrop(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(PHOTO_WIDTH, sw);
  canvas.height = Math.round(canvas.width / PHOTO_ASPECT);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare the photo.");
  if (mirror) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The photo could not be prepared."))), "image/jpeg", 0.85),
  );
}

/** Reads a chosen file (a phone photo can be rotated by its metadata) into a card-shaped JPEG. */
export async function fileToCardPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file (a photo).");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    return await toCardPhoto(bitmap);
  } finally {
    bitmap.close();
  }
}
