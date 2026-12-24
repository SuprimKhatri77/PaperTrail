import { z } from "zod";

/*
 * Picture search for the Slides tool, straight from the browser to Openverse (openverse.org), which lists pictures
 * free to use with credit. There is no key and no server route of ours: both its search and its thumbnails allow
 * calls from any site. Anonymous use gets 10 searches a day per network, so a search runs only when asked for.
 */
const origin = "https://api.openverse.org";

const pictureSchema = z.object({
  id: z.string(),
  title: z.string().catch(""),
  thumbnail: z.string(),
  width: z.number().nullish(),
  height: z.number().nullish(),
  creator: z.string().nullish(),
  license: z.string(),
  license_version: z.string().nullish(),
  foreign_landing_url: z.string().nullish(),
  mature: z.boolean().nullish(),
});

export type OpenversePicture = z.infer<typeof pictureSchema>;

const responseSchema = z.object({ results: z.array(z.unknown()) });

/** `limit`: the day's searches are used up (HTTP 429); `failed`: anything else (offline, a server error, a bad reply). */
export class OpenverseError extends Error {
  constructor(
    readonly kind: "limit" | "failed",
    message: string,
  ) {
    super(message);
    this.name = "OpenverseError";
  }
}

/** The pictures in a search reply: the ones that don't parse and the ones marked mature are left out. */
export function parseResults(body: unknown): OpenversePicture[] {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) throw new OpenverseError("failed", "Openverse sent something unexpected.");
  const pictures: OpenversePicture[] = [];
  for (const result of parsed.data.results) {
    const picture = pictureSchema.safeParse(result);
    if (picture.success && !picture.data.mature) pictures.push(picture.data);
  }
  return pictures;
}

export async function searchOpenverse(query: string, signal?: AbortSignal): Promise<{ results: OpenversePicture[] }> {
  let response: Response;
  try {
    response = await fetch(`${origin}/v1/images/?q=${encodeURIComponent(query)}&page_size=20`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new OpenverseError("failed", "Couldn't reach Openverse.");
  }
  if (response.status === 429) throw new OpenverseError("limit", "Openverse's searches for today are used up.");
  if (!response.ok) throw new OpenverseError("failed", "Openverse couldn't search just now.");
  return { results: parseResults(await response.json().catch(() => null)) };
}

/** "CC BY-SA 4.0", "public domain": a licence code (by-sa) as people write it. */
function licenceName(license: string, version?: string | null): string {
  const code = license.toLowerCase();
  if (code === "pdm" || code === "cc0") return "public domain";
  const name = `CC ${code.toUpperCase()}`;
  return version ? `${name} ${version}` : name;
}

/** A short credit line: “Water Filter” by HomeSpot HQ, CC BY 2.0. */
export function creditOf(picture: OpenversePicture): string {
  const title = picture.title.trim();
  const creator = picture.creator?.trim();
  const licence = licenceName(picture.license, picture.license_version);
  const work = title ? `\u201C${title}\u201D` : "Picture";
  return `${work}${creator ? ` by ${creator}` : ""}, ${licence}`;
}

/** Whether a URL is one of Openverse's own, the only place a picture is fetched from. */
export const isOpenverseUrl = (url: string) => {
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
};

/** The picture's thumbnail (a JPEG about 600px wide) as a file, ready for the slide's own picture path. */
export async function pictureFile(picture: OpenversePicture, signal?: AbortSignal): Promise<File> {
  if (!isOpenverseUrl(picture.thumbnail)) throw new OpenverseError("failed", "That picture isn't from Openverse.");
  let response: Response;
  try {
    response = await fetch(picture.thumbnail, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new OpenverseError("failed", "Couldn't get that picture.");
  }
  if (!response.ok) throw new OpenverseError("failed", "Couldn't get that picture.");
  const blob = await response.blob();
  const type = blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  return new File([blob], `${picture.id}.${type === "image/png" ? "png" : "jpg"}`, { type });
}
