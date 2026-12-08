"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";

import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { deleteSubject } from "../actions";

export function DeleteSubject({ id, name, backHref }: { id: string; name: string; backHref: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      title={`Delete ${name}?`}
      description="This removes the subject. It only works once its papers and notes are deleted, so nothing is lost by accident."
      action={() => deleteSubject({ id })}
      onDeleted={() => router.replace(backHref as Route)}
    />
  );
}
