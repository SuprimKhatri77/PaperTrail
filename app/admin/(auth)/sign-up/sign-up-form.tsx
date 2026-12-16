"use client";

import { EnvelopeSimple } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";

type Values = { name: string; email: string; password: string };

export function SignUpForm() {
  const ids = useFieldIds();
  const signUp = useMutation({
    mutationFn: async (values: Values) => {
      const { error } = await authClient.signUp.email({ ...values, callbackURL: "/admin" });
      if (error) throw error;
      return values.email;
    },
  });

  if (signUp.isSuccess) {
    return (
      <AuthCard
        title="Check your inbox"
        description={
          <>
            If <span className="font-medium text-ink">{signUp.data}</span> is on the admin list, a confirmation link is
            on its way. Open it to finish setting up your account.
          </>
        }
        footer={
          <Link
            href="/admin/sign-in"
            className="font-medium text-ink underline decoration-ink/35 underline-offset-4 transition-colors hover:decoration-ink"
          >
            Back to sign in
          </Link>
        }
      >
        <div className="flex items-start gap-3 border-l-2 border-line-strong py-1 pl-3 text-[13px] leading-relaxed text-ink-soft">
          <EnvelopeSimple size={18} className="shrink-0 text-ink-muted" aria-hidden />
          The link works for 24 hours. Check spam if it does not arrive in a minute.
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create your admin account"
      description="Only emails on the admin list can create an account."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/admin/sign-in"
            className="font-medium text-ink underline decoration-ink/35 underline-offset-4 transition-colors hover:decoration-ink"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          signUp.mutate({
            name: String(form.get("name")).trim(),
            email: String(form.get("email")).trim(),
            password: String(form.get("password")),
          });
        }}
      >
        {signUp.error ? <Alert>{authErrorMessage(signUp.error)}</Alert> : null}

        <Field label="Name" htmlFor={ids("name")}>
          <Input id={ids("name")} name="name" autoComplete="name" required maxLength={80} autoFocus />
        </Field>
        <Field label="Email" htmlFor={ids("email")}>
          <Input id={ids("email")} name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password" htmlFor={ids("password")} hint="At least 10 characters.">
          <PasswordInput
            id={ids("password")}
            name="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            aria-describedby={`${ids("password")}-hint`}
          />
        </Field>

        <Button type="submit" size="lg" className="mt-2 w-full" pending={signUp.isPending}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
