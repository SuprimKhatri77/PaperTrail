"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useActionMutation } from "@/lib/admin/use-action";
import { resetCodeDevicesAction, setCodeStatusAction } from "./actions";

export function CodeActions({ id, status, devices }: { id: string; status: "active" | "cancelled"; devices: number }) {
  const router = useRouter();
  const cancelled = status === "cancelled";
  const setStatus = useActionMutation(setCodeStatusAction, {
    onSuccess: (_, input) => {
      toast.success(input.status === "cancelled" ? "Code cancelled" : "Code restored");
      router.refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const reset = useActionMutation(resetCodeDevicesAction, {
    onSuccess: () => {
      toast.success("Devices reset");
      router.refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <div className="flex justify-end gap-2">
      {devices > 0 ? (
        <Button variant="secondary" size="sm" pending={reset.isPending} onClick={() => reset.mutate({ id })}>
          Reset devices
        </Button>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        pending={setStatus.isPending}
        onClick={() => setStatus.mutate({ id, status: cancelled ? "active" : "cancelled" })}
      >
        {cancelled ? "Restore" : "Cancel"}
      </Button>
    </div>
  );
}
