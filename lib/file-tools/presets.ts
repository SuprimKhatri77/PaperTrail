import type { ImageType, Size } from "./files";

/*
 * Upload rules of Nepali online forms, for the image compressor's presets. Each one is what the form's own official
 * page or PDF says, quoted in `source`, as checked on 2026-12-26. Forms whose limits only appear on coaching or
 * news sites (Lok Sewa, the driving licence, the national ID, MECEE) are left out until an official page states
 * them. A form can change its rules: the tool says to check the form's own notice too.
 */

export type FormPreset = {
  id: string;
  /** "IOE entrance photo" */
  label: string;
  /** Under the label: "200 KB · 300 × 350 px · JPG" is built from the fields; this is extra. */
  note?: string;
  maxBytes: number;
  /** Exact pixels, when the form fixes them. */
  size?: Size;
  type: ImageType;
  source: { url: string; quote: string };
};

const KB = 1024;

export const formPresets: FormPreset[] = [
  {
    id: "ioe-photo",
    label: "IOE entrance photo",
    note: "Plain light background, head 30–50% of the photo",
    maxBytes: 200 * KB,
    size: { width: 300, height: 350 },
    type: "image/jpeg",
    source: {
      url: "https://entrance.ioe.edu.np/Home/RegistrationImageInstructions",
      quote: "The maximum image file size is 200 kilobytes (200 KB). … 350 pixels high by 300 pixels wide.",
    },
  },
  {
    id: "tsc",
    label: "Teacher Service Commission photo or document",
    maxBytes: 200 * KB,
    type: "image/jpeg",
    source: {
      url: "https://online.tsc.gov.np/docs/TSC-User-Guide.pdf",
      quote: "Photo size should not be more than 200KB.",
    },
  },
  {
    id: "pu-services",
    label: "Pokhara University services photo or citizenship",
    maxBytes: 200 * KB,
    type: "image/jpeg",
    source: {
      url: "https://services.pu.edu.np/Identity/Account/Register",
      quote: "Upload Your Profle Picture(Less than 200KB)",
    },
  },
  {
    id: "passport-documents",
    label: "Passport application documents",
    note: "Scans of your documents, not the photo",
    maxBytes: 300 * KB,
    type: "image/jpeg",
    source: {
      url: "https://nepalpassport.gov.np/en/process/process-23",
      quote: "scan the original documents and ensure that the file size is 300 KB or less.",
    },
  },
  {
    id: "kucat",
    label: "KU entrance (KUCAT) photo or ID",
    note: "Colour, light plain background",
    maxBytes: 500 * KB,
    type: "image/jpeg",
    source: {
      url: "https://apply.ku.edu.np/syllabi/2026/Application_Procedure_2026.pdf",
      quote: "The size of the photo must not be larger than 500 KB.",
    },
  },
  {
    id: "ku-exam",
    label: "KU exam and certificate portal photo",
    maxBytes: 1024 * KB,
    type: "image/jpeg",
    source: { url: "https://olf.exam.ku.edu.np/User/register_submit", quote: "Size: MAX 1MB" },
  },
];

/**
 * Plain size targets. Each aims a little under the round number (a form that says "200 KB" may count 1000s, or
 * add a few bytes of its own), so the file passes either way.
 */
export const sizeTargets = [
  { id: "50", label: "50 KB", bytes: 50 * KB },
  { id: "100", label: "100 KB", bytes: 100 * KB },
  { id: "200", label: "200 KB", bytes: 200 * KB },
  { id: "500", label: "500 KB", bytes: 500 * KB },
  { id: "1000", label: "1 MB", bytes: 1024 * KB },
] as const;

/** What to aim for to be under `limit` whether the form counts in 1000s or 1024s. */
export function safeTarget(limit: number) {
  return Math.floor(Math.min(limit, (limit / 1024) * 1000) * 0.98);
}
