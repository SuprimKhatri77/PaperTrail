/**
 * Each image's pixel size, by storage key, so the public page can reserve
 * the right space before the scan loads. An image the browser can't decode
 * is left out (the page falls back to an A4-shaped box).
 */
export async function measureImages(files: File[], keys: string[]) {
  const sizes: Record<string, { width: number; height: number }> = {};
  await Promise.all(
    files.map(async (file, index) => {
      if (!file.type.startsWith("image/")) return;
      try {
        const bitmap = await createImageBitmap(file);
        sizes[keys[index]] = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
      } catch {
        // Unreadable here; the server still accepts the file.
      }
    }),
  );
  return sizes;
}
