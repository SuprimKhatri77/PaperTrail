"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";

export function ResetPasswordForm() {
  const ids = useFieldIds();
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const linkError = params.get("error");
  const [mismatch, setMismatch] = useState(false);

  const reset = useMutation({
    mutationFn: async (newPassword: string) => {
      const { error } = await authClient.resetPassword({ newPassword, token: token ?? "" });
      if (error) throw error;
    },
    onSuccess: () => router.replace("/admin/sign-in?notice=password-reset"),
  });

  if (!token || linkError) {
    return (
      <AuthCard
        title="This link no longer works"
        description="Reset links expire after an hour and work only once. Ask for a new one."
      >
        <ButtonLink href="/admin/forgot-password" size="lg" className="w-full">
          Send a new link
        </ButtonLink>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      description="You will be signed out everywhere else after the change."
      footer={
        <Link
          href="/admin/sign-in"
          className="font-medium text-ink underline decoration-ink/35 underline-offset-4 transition-colors hover:decoration-ink"
        >
          Back to sign in
        </Link>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const password = String(form.get("password"));
          const isMatch = password === String(form.get("confirm"));
          setMismatch(!isMatch);
          if (isMatch) reset.mutate(password);
        }}
      >
        {reset.error ? <Alert>{authErrorMessage(reset.error)}</Alert> : null}
        <Field label="New password" htmlFor={ids("password")} hint="At least 10 characters.">
          <PasswordInput
            id={ids("password")}
            name="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            autoFocus
          />
        </Field>
        <Field
          label="Repeat new password"
          htmlFor={ids("confirm")}
          error={mismatch ? "The two passwords do not match." : undefined}
        >
          <PasswordInput
            id={ids("confirm")}
            name="confirm"
            autoComplete="new-password"
            required
            aria-invalid={mismatch || undefined}
          />
        </Field>
        <Button type="submit" size="lg" className="mt-2 w-full" pending={reset.isPending}>
          Save new password
        </Button>
      </form>
    </AuthCard>
  );
}
