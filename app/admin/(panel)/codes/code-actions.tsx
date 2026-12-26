"use client";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useActionMutation } from "@/lib/admin/use-action";
import { resetCodeDevicesAction, resetCodeProjectAction, setCodeStatusAction } from "./actions";

export function CodeActions({
  id,
  status,
  devices,
  tied,
}: {
  id: string;
  status: "active" | "cancelled";
  devices: number;
  /** Tied to a report: "Reset project" unties it (lib/codes/admin.ts resetCodeProject). */
  tied: boolean;
}) {
  const cancelled = status === "cancelled";
  const setStatus = useActionMutation(setCodeStatusAction, {
    onSuccess: (_, input) => {
      toast.success(input.status === "cancelled" ? "Code cancelled" : "Code restored");
    },
    onError: (error) => toast.error(error.message),
  });
  const reset = useActionMutation(resetCodeDevicesAction, {
    onSuccess: () => {
      toast.success("Devices reset");
    },
    onError: (error) => toast.error(error.message),
  });

  const untie = useActionMutation(resetCodeProjectAction, {
    onSuccess: () => {
      toast.success("Project reset: the next download ties the code again");
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <div className="flex justify-end gap-2">
      {tied ? (
        <Button variant="secondary" size="sm" pending={untie.isPending} onClick={() => untie.mutate({ id })}>
          Reset project
        </Button>
      ) : null}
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
