import { describe, expect, test } from "bun:test";

import { fetchOfficialPdf, isOfficialUrl } from "./official-sources";

const pdf = () => new Response(new TextEncoder().encode("%PDF-1.7\nrest"), { status: 200 });

describe("official sources", () => {
  test("a university's, NEB's or CDC's site and its subdomains, nothing else", () => {
    expect(isOfficialUrl("https://portal.tu.edu.np/downloads/bca.pdf")).toBe(true);
    expect(isOfficialUrl("https://neb.gov.np/model-questions")).toBe(true);
    expect(isOfficialUrl("https://ku.edu.np/x.pdf")).toBe(true);
    expect(isOfficialUrl("https://collegenote.net/tu.edu.np.pdf")).toBe(false);
    expect(isOfficialUrl("https://faketu.edu.np/x.pdf")).toBe(false);
    expect(isOfficialUrl("https://tu.edu.np.evil.com/x.pdf")).toBe(false);
    expect(isOfficialUrl("ftp://tu.edu.np/x.pdf")).toBe(false);
    expect(isOfficialUrl("not a url")).toBe(false);
  });

  test("follows redirects only on official sites, and takes only a real PDF", async () => {
    const hops: string[] = [];
    const fetcher = (async (input: string | URL | Request) => {
      const url = String(input);
      hops.push(url);
      if (url.endsWith("/old.pdf")) return new Response(null, { status: 302, headers: { location: "/new.pdf" } });
      if (url.endsWith("/away.pdf")) {
        return new Response(null, { status: 301, headers: { location: "https://notes.example.com/x.pdf" } });
      }
      if (url.endsWith("/page.pdf")) return new Response("<html>viewer</html>", { status: 200 });
      return pdf();
    }) as typeof fetch;

    const bytes = await fetchOfficialPdf("https://exam.pu.edu.np/old.pdf", fetcher);
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
    expect(hops).toEqual(["https://exam.pu.edu.np/old.pdf", "https://exam.pu.edu.np/new.pdf"]);

    await expect(fetchOfficialPdf("https://pu.edu.np/away.pdf", fetcher)).rejects.toThrow(
      "must be on an official site",
    );
    await expect(fetchOfficialPdf("https://pu.edu.np/page.pdf", fetcher)).rejects.toThrow("is not a PDF");
    await expect(fetchOfficialPdf("https://example.com/x.pdf", fetcher)).rejects.toThrow("must be on an official site");
  });
});
