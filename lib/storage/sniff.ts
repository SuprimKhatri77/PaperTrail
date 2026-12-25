/**
 * Whether a file's first bytes match its type: an upload names its type
 * itself, so a page or script dressed as a PDF is turned away before it is
 * ever served from the files domain.
 */
export function looksLike(contentType: string, start: Uint8Array): boolean {
  const ascii = (from: number, to: number) => String.fromCharCode(...start.slice(from, to));
  switch (contentType) {
    case "application/pdf":
      return ascii(0, 5) === "%PDF-";
    case "image/jpeg":
      return start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
    case "image/png":
      return start[0] === 0x89 && ascii(1, 4) === "PNG" && start[4] === 0x0d && start[5] === 0x0a;
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    default:
      return false;
  }
}
