import { z } from "zod";

/** Comma- or whitespace-separated emails, normalised to lowercase. */
export const emailList = z
  .string()
  .transform((value) =>
    value
      .split(/[\s,]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  )
  .pipe(z.array(z.email()).min(1, "List at least one admin email"));

const serverSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  SITE_URL: z.url().default("http://localhost:3010"),
  DATABASE_URL: z.url(),
  UPSTASH_REDIS_REST_URL: z.url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),

  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "Use at least 32 characters (openssl rand -base64 32)"),
  /** Only these emails can create an admin account or use the admin panel. */
  ADMIN_EMAILS: emailList,

  EMAIL_FROM: z.string().min(3).default("PaperTrail <no-reply@papertrail.local>"),
  /** When set, mail goes through Resend; otherwise through SMTP_URL (Mailpit locally). */
  RESEND_API_KEY: z.string().min(1).optional(),
  SMTP_URL: z.url().default("smtp://localhost:1026"),

  /** UploadThing app token; uploads are disabled without it. */
  UPLOADTHING_TOKEN: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  const result = serverSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
