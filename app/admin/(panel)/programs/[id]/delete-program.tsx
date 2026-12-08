"use client";

import { useRouter } from "next/navigation";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteProgram } from "../actions";

export function DeleteProgram({ id, name, universityId }: { id: string; name: string; universityId: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      title={`Delete ${name}?`}
      description="This removes the program. It only works once its subjects are deleted, so no papers are lost by accident."
      action={() => deleteProgram({ id })}
      onDeleted={() => router.replace(`/admin/universities/${universityId}`)}
    />
  );
}
