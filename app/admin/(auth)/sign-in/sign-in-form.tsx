"use client";

import type { Route } from "next";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { AuthCard } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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

export function SignInForm() {
  const ids = useFieldIds();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAdminPath(params.get("next"));
  const notice = notices[params.get("error") ?? params.get("notice") ?? ""];

  const signIn = useMutation({
    mutationFn: async (values: { email: string; password: string }) => {
      const { error } = await authClient.signIn.email({ ...values, callbackURL: next });
      if (error) throw error;
    },
    onSuccess: () => {
      router.replace(next as Route);
      router.refresh();
    },
  });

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
            <Link
              href="/admin/forgot-password"
              className="text-ink-muted underline decoration-ink/25 underline-offset-2 transition-colors hover:text-ink hover:decoration-ink"
            >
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
