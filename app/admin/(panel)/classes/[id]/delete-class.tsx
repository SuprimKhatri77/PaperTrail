"use client";

import { useRouter } from "next/navigation";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteSchoolClass } from "../actions";

export function DeleteClass({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      title={`Delete ${name}?`}
      description="This removes the class. It only works once its subjects are deleted, so no papers are lost by accident."
      action={() => deleteSchoolClass({ id })}
      onDeleted={() => router.replace("/admin/classes")}
    />
  );
}
