/**
 * Client-side image → WebP conversion before upload.
 * - Skips non-image files, SVG, GIF and already-WebP
 * - Resizes max-side to `maxDimension` to keep payload small
 * - Falls back to the original file if conversion fails
 */
export async function convertImageToWebP(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<File> {
  const { maxDimension = 1600, quality = 0.85 } = options;

  if (!file || !file.type.startsWith("image/")) return file;
  // Skip vectors, animated formats, and already-webp
  if (
    file.type === "image/svg+xml" ||
    file.type === "image/gif" ||
    file.type === "image/webp"
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch (err) {
    console.warn("WebP conversion failed, using original file:", err);
    return file;
  }
}
