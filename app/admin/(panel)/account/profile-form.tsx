"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { submitOnModEnter } from "@/components/admin/form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const ids = useFieldIds();
  const router = useRouter();
  const update = useMutation({
    mutationFn: async (nextName: string) => {
      const { error } = await authClient.updateUser({ name: nextName });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Name updated");
      router.refresh();
    },
  });

  return (
    <form
      className="grid gap-4"
      onKeyDown={submitOnModEnter}
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(String(new FormData(event.currentTarget).get("name")).trim());
      }}
    >
      {update.error ? <Alert>{authErrorMessage(update.error)}</Alert> : null}
      <div className="flex items-end gap-3">
        <Field label="Name" htmlFor={ids("name")} className="min-w-0 flex-1">
          <Input id={ids("name")} name="name" defaultValue={name} required maxLength={80} autoComplete="name" />
        </Field>
        <Button type="submit" variant="secondary" pending={update.isPending}>
          Save
        </Button>
      </div>
      {/* Plain text, not a locked input: it can't be changed here. */}
      <p className="text-[13px] text-ink-muted">
        Signed in as <span className="font-medium text-ink">{email}</span>. Admin access follows the email allowlist.
      </p>
    </form>
  );
}
