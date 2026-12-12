// Runs in the browser. Phone photos are often 4 to 10 MB; we shrink each one to
// at most 1600 pixels on its longest side as a JPEG (usually 200 to 500 KB), so
// uploads are quick on mobile data and stay under the 5 MB storage limit.

export const MAX_SIDE = 1600;

/** The size to draw a photo at so its longest side is at most `max` pixels. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Returns a smaller JPEG, or throws if the browser can't read the file as an image. */
export async function resizePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = "#fff"; // transparent PNGs get a white background
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode"))), "image/jpeg", 0.82),
  );
}
