"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { Button } from "@/components/ui/button";
import { useActionMutation } from "@/lib/admin/use-action";
import { deleteResource, setResourceStatus } from "../actions";

/** Publish a draft, or take a published paper back to drafts. */
export function PublishToggle({ id, status }: { id: string; status: "draft" | "published" }) {
  const toggle = useActionMutation(setResourceStatus, {
    onSuccess: (_, input) => toast.success(input.status === "published" ? "Published" : "Moved to drafts"),
    onError: (error) => toast.error(error.message),
  });
  return (
    <Button
      variant={status === "published" ? "secondary" : "primary"}
      pending={toggle.isPending}
      onClick={() => toggle.mutate({ id, status: status === "published" ? "draft" : "published" })}
    >
      {status === "published" ? "Move to drafts" : "Publish"}
    </Button>
  );
}

export function DeleteResource({ id, subjectId }: { id: string; subjectId: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      title="Delete this paper or note?"
      description="Its files are removed from storage too. This cannot be undone."
      action={() => deleteResource({ id })}
      onDeleted={() => router.replace(`/admin/subjects/${subjectId}` as Route)}
    />
  );
}
