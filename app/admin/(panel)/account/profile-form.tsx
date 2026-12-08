"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";

export function ProfileForm({ name, email }: { name: string; email: string }) {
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
      className="grid max-w-md gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(String(new FormData(event.currentTarget).get("name")).trim());
      }}
    >
      {update.error ? <Alert>{authErrorMessage(update.error)}</Alert> : null}
      <Field label="Name" htmlFor="name">
        <Input id="name" name="name" defaultValue={name} required maxLength={80} autoComplete="name" />
      </Field>
      <Field label="Email" htmlFor="email" hint="Admin access follows the email allowlist.">
        <Input id="email" value={email} readOnly disabled aria-describedby="email-hint" />
      </Field>
      <div>
        <Button type="submit" variant="secondary" pending={update.isPending}>
          Save name
        </Button>
      </div>
    </form>
  );
}
