"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { submitOnModEnter } from "@/components/admin/form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";

export function PasswordForm() {
  const ids = useFieldIds();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [mismatch, setMismatch] = useState(false);

  const change = useMutation({
    mutationFn: async (values: { currentPassword: string; newPassword: string }) => {
      const { error } = await authClient.changePassword({ ...values, revokeOtherSessions: true });
      if (error) throw error;
    },
    onSuccess: () => {
      formRef.current?.reset();
      toast.success("Password changed. Other devices were signed out.");
      router.refresh();
    },
  });

  return (
    <form
      ref={formRef}
      className="grid gap-6 sm:grid-cols-2"
      onKeyDown={submitOnModEnter}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const newPassword = String(form.get("new"));
        const isMatch = newPassword === String(form.get("confirm"));
        setMismatch(!isMatch);
        if (isMatch) change.mutate({ currentPassword: String(form.get("current")), newPassword });
      }}
    >
      {change.error ? <Alert className="sm:col-span-2">{authErrorMessage(change.error)}</Alert> : null}
      <Field label="Current password" htmlFor={ids("current")} className="sm:col-span-2">
        <PasswordInput id={ids("current")} name="current" autoComplete="current-password" required />
      </Field>
      <Field label="New password" htmlFor={ids("new")} hint="At least 10 characters.">
        <PasswordInput id={ids("new")} name="new" autoComplete="new-password" required minLength={10} maxLength={128} />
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
      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" pending={change.isPending}>
          Change password
        </Button>
      </div>
    </form>
  );
}
