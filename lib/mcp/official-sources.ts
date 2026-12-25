import "server-only";

import { uploadLimits } from "@/lib/catalog/upload-limits";
import { ToolError } from "./protocol";

/*
 * Where the admin's agent may take papers from: the universities', their
 * faculties' and exam offices', NEB's and CDC's own sites. The admin's rule:
 * official sources only, never a student or coaching site. A host matches
 * its domain or any subdomain of it. Add a domain here when a university
 * publishes on a new one.
 */
export const officialDomains = [
  // Tribhuvan University and its institutes and faculties
  "tu.edu.np",
  "tribhuvan-university.edu.np",
  "ioe.edu.np",
  "tuiost.edu.np",
  "iost.edu.np",
  "fomecd.edu.np",
  "tufohss.edu.np",
  // Kathmandu University
  "ku.edu.np",
  // Pokhara University
  "pu.edu.np",
  "pusob.edu.np",
  // Purbanchal University
  "purbanchaluniversity.edu.np",
  "puexam.edu.np",
  "pufom.edu.np",
  "pufost.edu.np",
  "pufoe.edu.np",
  // National Examinations Board and the Curriculum Development Centre
  "neb.gov.np",
  "moecdc.gov.np",
] as const;

export function isOfficialUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  return officialDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function assertOfficial(value: string, what: string) {
  if (!isOfficialUrl(value)) {
    throw new ToolError(
      `${what} must be on an official site (${officialDomains.join(", ")}); ${new URL(value).hostname} is not one. ` +
        "Papers come only from the university, its exam office, NEB or CDC.",
    );
  }
}

/**
 * Downloads a PDF from an official site: redirects must stay on official
 * sites, the body must be a real PDF (it starts with "%PDF-") and at most the
 * admin's upload limit.
 */
export async function fetchOfficialPdf(url: string, fetcher: typeof fetch = fetch): Promise<Uint8Array<ArrayBuffer>> {
  assertOfficial(url, "The PDF");
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetcher(current, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      if (!next) throw new ToolError(`${current} redirects nowhere.`);
      current = new URL(next, current).toString();
      assertOfficial(current, "The PDF's redirect");
      continue;
    }
    if (!response.ok) throw new ToolError(`${current} answered ${response.status}.`);
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > uploadLimits.pdfMaxBytes) throw new ToolError("The PDF is larger than 20 MB.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > uploadLimits.pdfMaxBytes) throw new ToolError("The PDF is larger than 20 MB.");
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
      throw new ToolError(`${current} is not a PDF (it may be a web page that shows one: give the PDF's own link).`);
    }
    return bytes;
  }
  throw new ToolError(`${url} redirects too many times.`);
}
