import type { DocKind } from "@/lib/project-docs/model";

/*
 * What a code costs, per document type and tier, in Nepali rupees: the pricing page and the code dialog read these.
 * Codes are made by hand in the admin for now, so changing a price here changes only what the site shows.
 */

export type Tier = "manual" | "ai_prompt";

export const prices: Record<DocKind, Record<Tier, number>> = {
  proposal: { manual: 199, ai_prompt: 299 },
  report: { manual: 349, ai_prompt: 499 },
  internship: { manual: 249, ai_prompt: 399 },
};

export const tierNames: Record<Tier, string> = { manual: "Manual", ai_prompt: "AI prompt" };

export const documentNames: Record<DocKind, string> = {
  proposal: "Proposal",
  report: "Report",
  internship: "Internship report",
};

/**
 * Where students message us for a code. WhatsApp by username (@suprim77): wa.me/<username> opens a chat with it, the
 * way wa.me/<number> does for a number.
 */
export const payment = {
  whatsapp: "@suprim77",
  whatsappLink: "https://wa.me/suprim77",
  email: "hello@hernehoraa.com",
} as const;

/** A WhatsApp chat with us, the message box already holding `text`. */
export function whatsappHref(text: string) {
  return `${payment.whatsappLink}?text=${encodeURIComponent(text)}`;
}

/** The message a pricing card's "Get this code" starts: the document, the tier and its price, so we can reply. */
export function codeRequestMessage(kind: DocKind, tier: Tier) {
  return `Hi Hernehoraa! I'd like a code for the ${tierNames[tier]} plan for my ${documentNames[kind].toLowerCase()} (Rs ${prices[kind][tier]}). How do I pay?`;
}

/** The message the WhatsApp button and the pricing page's number start. */
export const contactMessage = "Hi Hernehoraa! I have a question.";
