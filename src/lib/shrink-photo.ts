// Runs on the phone: shrink a photo before uploading (faster on a weak signal, and saves storage).
const MAX_SIDE = 1600; // pixels: sharp on a phone, about 200–400 KB each

/** Shrink a photo on the phone before uploading (faster, and saves storage). Keeps the right way up. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("shrink"))), "image/jpeg", 0.82));
}
