"use client";

import { useRouter } from "next/navigation";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteUniversity } from "../actions";

export function DeleteUniversity({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      title={`Delete ${name}?`}
      description="This removes the university. It only works once its programs are deleted, so no papers are lost by accident."
      action={() => deleteUniversity({ id })}
      onDeleted={() => router.replace("/admin/universities")}
    />
  );
}
