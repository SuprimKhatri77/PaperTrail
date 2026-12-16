"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";

export function ForgotPasswordForm() {
  const ids = useFieldIds();
  const request = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await authClient.requestPasswordReset({
        email,
        redirectTo: "/admin/reset-password",
      });
      if (error) throw error;
    },
  });

  return (
    <AuthCard
      title="Reset your password"
      description="Enter your admin email and we will send you a link to choose a new password."
      footer={
        <Link
          href="/admin/sign-in"
          className="font-medium text-ink underline decoration-ink/35 underline-offset-4 transition-colors hover:decoration-ink"
        >
          Back to sign in
        </Link>
      }
    >
      {request.isSuccess ? (
        <Alert tone="success">
          If an admin account uses this email, a reset link is on its way. It works for 1 hour.
        </Alert>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            request.mutate(String(new FormData(event.currentTarget).get("email")).trim());
          }}
        >
          {request.error ? <Alert>{authErrorMessage(request.error)}</Alert> : null}
          <Field label="Email" htmlFor={ids("email")}>
            <Input id={ids("email")} name="email" type="email" autoComplete="email" required autoFocus />
          </Field>
          <Button type="submit" size="lg" className="mt-2 w-full" pending={request.isPending}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
