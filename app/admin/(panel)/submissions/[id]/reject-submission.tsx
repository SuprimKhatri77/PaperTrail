"use client";

import { useRouter } from "next/navigation";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { rejectSubmission } from "../actions";

export function RejectSubmission({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      title="Reject this submission?"
      description="It's deleted, and its files are removed from storage. This cannot be undone."
      label="Reject"
      action={() => rejectSubmission({ id })}
      onDeleted={() => router.replace("/admin/submissions")}
    />
  );
}
