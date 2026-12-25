/*
 * The browser's side of paid codes: a device id (random, kept in this browser; the server stores only its keyed
 * hash), the code each draft was unlocked with, and what each refusal says to the student.
 */

const deviceKey = "hh-device";
const codeKey = (draftId: string) => `hh-code:${draftId}`;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function deviceId() {
  try {
    const known = localStorage.getItem(deviceKey);
    if (known && uuid.test(known)) return known;
    const id = crypto.randomUUID();
    localStorage.setItem(deviceKey, id);
    return id;
  } catch {
    // Storage blocked (a private window in some browsers): a new id each time, which counts as a new device.
    return crypto.randomUUID();
  }
}

export function savedCode(draftId: string) {
  try {
    return localStorage.getItem(codeKey(draftId));
  } catch {
    return null;
  }
}

export function saveCode(draftId: string, code: string | null) {
  try {
    if (code) localStorage.setItem(codeKey(draftId), code);
    else localStorage.removeItem(codeKey(draftId));
  } catch {
    // Not remembered: the dialog asks again next time.
  }
}

export type Refusal =
  | "malformed"
  | "unknown"
  | "cancelled"
  | "wrongKind"
  | "needsAiPrompt"
  | "tooManyDevices"
  | "downloadsUsed"
  | "otherProject"
  | "otherText"
  | "tooManyTries";

export const refusalText: Record<Refusal, string> = {
  malformed: "That isn't a code. Codes look like HH-7K3F-9QX2-M4TD.",
  unknown: "That code doesn't exist. Check it for typos.",
  cancelled: "That code was cancelled. Write to us if you think that's a mistake.",
  wrongKind: "That code is for another kind of document.",
  needsAiPrompt: "Write with AI comes with the AI prompt code. This one is a Manual code.",
  tooManyDevices: "That code is already used on two devices. Write to us to move it to this one.",
  downloadsUsed: "That code's downloads are used up. Write to us if you need more.",
  otherProject:
    "That code belongs to another project: its title or students changed more than once. Write to us if it's yours.",
  otherText: "That code belongs to another project: this draft's text is a different one. Write to us if it's yours.",
  tooManyTries: "Too many tries. Wait a while and try again.",
};

/** These mean the saved code is no good for this draft: forget it and ask for another. */
export const forgetOn: readonly Refusal[] = ["malformed", "unknown", "cancelled", "wrongKind"];

export type CodeAnswer<T> = { ok: true; data: T } | { ok: false; reason: Refusal | null; message: string };

/** POSTs to a code route and reads its answer. */
export async function postWithCode<T>(url: string, body: object): Promise<CodeAnswer<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, reason: null, message: "Couldn't reach Hernehoraa. Check your connection and try again." };
  }
  const data = (await response.json().catch(() => ({}))) as { reason?: Refusal; error?: string };
  if (response.ok) return { ok: true, data: data as T };
  const reason = data.reason && data.reason in refusalText ? data.reason : null;
  return {
    ok: false,
    reason,
    message: reason ? refusalText[reason] : (data.error ?? "Something went wrong. Try again."),
  };
}
