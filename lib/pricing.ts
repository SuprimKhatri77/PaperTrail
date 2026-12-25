import type { DocKind } from "@/lib/project-docs/model";

/*
 * What a code costs, per document type and tier, in Nepali rupees: the pricing page and the code dialog read these.
 * Codes are made by hand in the admin for now, so changing a price here changes only what the site shows.
 */

export type Tier = "manual" | "ai_prompt";

export const prices: Record<DocKind, Record<Tier, number>> = {
  proposal: { manual: 150, ai_prompt: 250 },
  report: { manual: 250, ai_prompt: 350 },
  internship: { manual: 200, ai_prompt: 300 },
};

export const tierNames: Record<Tier, string> = { manual: "Manual", ai_prompt: "AI prompt" };

export const documentNames: Record<DocKind, string> = {
  proposal: "Proposal",
  report: "Report",
  internship: "Internship report",
};

/**
 * Where students send their payment screenshot. Placeholder until the real number is given (the user asked for a
 * mock one for now): it isn't a real number.
 */
export const payment = {
  whatsapp: "+977 98XX-XXXXXX",
  whatsappPlaceholder: true,
  email: "hello@hernehoraa.com",
} as const;
