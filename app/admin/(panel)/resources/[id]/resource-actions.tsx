"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { Button } from "@/components/ui/button";
import { useActionMutation } from "@/lib/admin/use-action";
import { deleteResource, setResourceStatus } from "../actions";

export function ResourceActions({
  id,
  status,
  subjectId,
}: {
  id: string;
  status: "draft" | "published";
  subjectId: string;
}) {
  const router = useRouter();
  const toggle = useActionMutation(setResourceStatus, {
    onSuccess: (_, input) => toast.success(input.status === "published" ? "Published" : "Moved to drafts"),
    onError: (error) => toast.error(error.message),
  });

  return (
    <div className="flex gap-2">
      <ConfirmDelete
        title="Delete this paper or note?"
        description="Its files are removed from storage too. This cannot be undone."
        action={() => deleteResource({ id })}
        onDeleted={() => router.replace(`/admin/subjects/${subjectId}` as Route)}
      />
      <Button
        variant={status === "published" ? "secondary" : "primary"}
        pending={toggle.isPending}
        onClick={() => toggle.mutate({ id, status: status === "published" ? "draft" : "published" })}
      >
        {status === "published" ? "Unpublish" : "Publish"}
      </Button>
    </div>
  );
}
