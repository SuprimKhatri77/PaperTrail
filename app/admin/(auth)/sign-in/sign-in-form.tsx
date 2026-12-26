"use client";

import type { Route } from "next";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { OtpInput } from "@/components/ui/otp-input";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";
import { safeAdminPath } from "@/lib/auth/redirect";

const notices: Record<string, { tone: "danger" | "success"; text: string }> = {
  "not-allowed": {
    tone: "danger",
    text: "This account no longer has admin access. Sign in with an allowed email.",
  },
  "password-reset": { tone: "success", text: "Password changed. Sign in with your new password." },
};

/** The second step's ways in: the emailed code, the authenticator app, or a backup code. */
type Method = "otp" | "totp" | "backup";

const linkClasses =
  "text-ink-muted underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink hover:decoration-ink";

export function SignInForm() {
  const ids = useFieldIds();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAdminPath(params.get("next"));
  const notice = notices[params.get("error") ?? params.get("notice") ?? ""];
  // After the password: the email it was for, and whether an authenticator app is set up.
  const [second, setSecond] = useState<{ email: string; hasApp: boolean } | null>(null);

  const done = () => {
    router.replace(next as Route);
    router.refresh();
  };

  const signIn = useMutation({
    mutationFn: async (values: { email: string; password: string }) => {
      const { data, error } = await authClient.signIn.email({ ...values, callbackURL: next });
      if (error) throw error;
      if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
        const methods = ("twoFactorMethods" in data ? data.twoFactorMethods : []) as string[];
        return { email: values.email, hasApp: methods.includes("totp") };
      }
      return null;
    },
    onSuccess: (pending) => (pending ? setSecond(pending) : done()),
  });

  if (second) {
    return (
      <SecondStep
        email={second.email}
        hasApp={second.hasApp}
        onDone={done}
        onBack={() => {
          setSecond(null);
          signIn.reset();
        }}
      />
    );
  }

  return (
    <AuthCard
      title="Sign in to the admin panel"
      description="Manage universities, subjects, question papers and notes."
      footer={
        <>
          New admin?{" "}
          <Link
            href="/admin/sign-up"
            className="font-medium text-ink underline decoration-ink/35 underline-offset-4 transition-colors hover:decoration-ink"
          >
            Create your account
          </Link>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          signIn.mutate({
            email: String(form.get("email")),
            password: String(form.get("password")),
          });
        }}
      >
        {notice && !signIn.error ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
        {signIn.error ? <Alert>{authErrorMessage(signIn.error)}</Alert> : null}

        <Field label="Email" htmlFor={ids("email")}>
          <Input id={ids("email")} name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field
          label="Password"
          htmlFor={ids("password")}
          action={
            <Link href="/admin/forgot-password" className={linkClasses}>
              Forgot password?
            </Link>
          }
        >
          <PasswordInput id={ids("password")} name="password" autoComplete="current-password" required />
        </Field>

        <Button type="submit" size="lg" className="mt-2 w-full" pending={signIn.isPending}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}

/** Seconds before another code can be emailed. */
const RESEND_AFTER = 30;

/**
 * The second step: a code from the email (sent as this step opens, unless an app is set up), from the app, or a
 * backup code. A full code is checked straight away.
 */
function SecondStep({
  email,
  hasApp,
  onDone,
  onBack,
}: {
  email: string;
  hasApp: boolean;
  onDone: () => void;
  onBack: () => void;
}) {
  const ids = useFieldIds();
  const [method, setMethod] = useState<Method>(hasApp ? "totp" : "otp");
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const sentOnce = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  const send = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.twoFactor.sendOtp();
      if (error) throw error;
    },
    onSuccess: () => setWait(RESEND_AFTER),
  });

  const verify = useMutation({
    mutationFn: async (value: string) => {
      const { error } =
        method === "otp"
          ? await authClient.twoFactor.verifyOtp({ code: value })
          : method === "totp"
            ? await authClient.twoFactor.verifyTotp({ code: value })
            : await authClient.twoFactor.verifyBackupCode({ code: value.trim() });
      if (error) throw error;
    },
    onSuccess: onDone,
    onError: () => {
      setCode("");
      input.current?.focus();
    },
  });

  // The emailed code goes out once, when it's the way in shown first or picked later.
  useEffect(() => {
    if (method !== "otp" || sentOnce.current) return;
    sentOnce.current = true;
    send.mutate();
  }, [method, send]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((left) => left - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const choose = (to: Method) => {
    setMethod(to);
    setCode("");
    verify.reset();
    window.setTimeout(() => input.current?.focus(), 0);
  };

  const copy: Record<Method, { title: string; description: React.ReactNode }> = {
    otp: {
      title: "Check your email",
      description: (
        <>
          We sent a 6-digit code to <b className="font-medium text-ink">{email}</b>. Type or paste it here. It works for
          5 minutes.
        </>
      ),
    },
    totp: { title: "Open your authenticator app", description: "Type the 6-digit code it shows for Hernehoraa." },
    backup: {
      title: "Use a backup code",
      description: "One of the codes you saved when you set up the app. Each works once.",
    },
  };
  const others = (["otp", "totp", "backup"] as const).filter((each) => each !== method && (each === "otp" || hasApp));
  const otherLabels: Record<Method, string> = {
    otp: "Email me a code",
    totp: "Use the authenticator app",
    backup: "Use a backup code",
  };
  const error = verify.error ?? (method === "otp" ? send.error : null);

  return (
    <AuthCard title={copy[method].title} description={copy[method].description}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (code) verify.mutate(code);
        }}
      >
        {error ? <Alert>{authErrorMessage(error)}</Alert> : null}

        {method === "backup" ? (
          <Field label="Backup code" htmlFor={ids("backup")}>
            <Input
              ref={input}
              id={ids("backup")}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              required
              className="font-mono"
            />
          </Field>
        ) : (
          <OtpInput
            ref={input}
            label={method === "otp" ? "Code from the email" : "Code from the app"}
            value={code}
            onChange={setCode}
            onComplete={(full) => verify.mutate(full)}
            disabled={verify.isPending}
            invalid={Boolean(verify.error)}
            autoFocus
          />
        )}

        <Button type="submit" size="lg" className="mt-2 w-full" pending={verify.isPending} disabled={!code}>
          Continue
        </Button>

        {method === "otp" ? (
          <p className="text-sm text-ink-muted">
            No email?{" "}
            {wait > 0 ? (
              <span>You can send another in {wait} s.</span>
            ) : (
              <button type="button" className={linkClasses} disabled={send.isPending} onClick={() => send.mutate()}>
                Send a new code
              </button>
            )}
          </p>
        ) : null}

        <div className="grid gap-1.5 border-t border-line pt-4 text-sm">
          {others.map((each) => (
            <button key={each} type="button" className={`w-fit ${linkClasses}`} onClick={() => choose(each)}>
              {otherLabels[each]}
            </button>
          ))}
          <button type="button" className={`w-fit ${linkClasses}`} onClick={onBack}>
            Back to email and password
          </button>
        </div>
      </form>
    </AuthCard>
  );
}
