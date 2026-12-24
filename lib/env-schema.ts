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

const serverSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    SITE_URL: z.url().default("http://localhost:3010"),
    DATABASE_URL: z.url(),
    UPSTASH_REDIS_REST_URL: z.url(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1),

    BETTER_AUTH_SECRET: z.string().min(32, "Use at least 32 characters (openssl rand -base64 32)"),
    /** Only these emails can create an admin account or use the admin panel. */
    ADMIN_EMAILS: emailList,

    /** With Gmail, the Gmail address itself, e.g. "Hernehoraa <you@gmail.com>". */
    EMAIL_FROM: z.string().min(3).default("Hernehoraa <no-reply@hernehoraa.local>"),
    /**
     * How mail goes out: "smtp" (Mailpit locally, or any SMTP server such as
     * Gmail) or "resend" (needs RESEND_API_KEY and a verified domain).
     */
    EMAIL_PROVIDER: z.enum(["smtp", "resend"]).default("smtp"),
    RESEND_API_KEY: z.string().min(1).optional(),
    /** Defaults reach Mailpit locally. Gmail: smtp.gmail.com, 465, your address, an app password. */
    SMTP_HOST: z.string().min(1).default("localhost"),
    /** 465 connects over TLS; other ports (587, Mailpit's 1026) upgrade with STARTTLS when offered. */
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1026),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),

    /** UploadThing app token; uploads are disabled without it. */
    UPLOADTHING_TOKEN: z.string().min(1).optional(),

    /** Vercel sends it as a bearer token to the cron routes; without it they refuse every call. */
    CRON_SECRET: z.string().min(16, "Use at least 16 characters (openssl rand -hex 32)").optional(),

    /**
     * The admin MCP server's bearer token (app/api/mcp); the route answers 404 without it. It can write paper
     * text and draft questions and edit live papers' and subjects' details, so keep it out of chats and files.
     * Changing it cuts off the old one.
     */
    ADMIN_MCP_TOKEN: z.string().min(32, "Use at least 32 characters (openssl rand -hex 32)").optional(),

    /** Set by Vercel; IndexNow runs only in production. */
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),

    /** Put before every Redis key, so local e2e runs sharing one Redis don't share limits and counters. */
    REDIS_KEY_PREFIX: z
      .string()
      .regex(/^[\w-]+$/)
      .optional(),
  })
  .superRefine((env, context) => {
    if (env.EMAIL_PROVIDER === "resend" && !env.RESEND_API_KEY) {
      context.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: 'Required when EMAIL_PROVIDER is "resend"',
      });
    }
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      context.addIssue({
        code: "custom",
        path: ["SMTP_PASSWORD"],
        message: "Set SMTP_USER and SMTP_PASSWORD together",
      });
    }
  });

export type ServerEnv = z.infer<typeof serverSchema>;

export function parseServerEnv(source: Record<string, string | undefined>) {
  const result = serverSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`).join("\n");
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
