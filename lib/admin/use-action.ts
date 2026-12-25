"use client";

import { useMutation } from "@tanstack/react-query";

import { actionCallFailed } from "@/lib/action-errors";

import type { ActionResult } from "./action";

/** Error thrown on the client when a server action returns ok: false. */
export class ActionFailure extends Error {
  constructor(
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

/**
 * TanStack mutation around an admin server action. Failed results become
 * ActionFailure errors so forms can read `error.fieldErrors`.
 */
export function useActionMutation<Input, Output>(
  action: (input: Input) => Promise<ActionResult<Output>>,
  options: {
    onSuccess?: (data: Output, input: Input) => void;
    onError?: (error: ActionFailure) => void;
  } = {},
) {
  return useMutation<Output, ActionFailure, Input>({
    mutationFn: async (input) => {
      let result: ActionResult<Output>;
      try {
        result = await action(input);
      } catch (error) {
        // Network failures, unexpected server errors, and pages from an older deploy.
        throw new ActionFailure(actionCallFailed(error, "Could not save. Check your connection and try again."));
      }
      if (!result.ok) throw new ActionFailure(result.error, result.fieldErrors);
      return result.data;
    },
    onSuccess: options.onSuccess,
    onError: options.onError,
  });
}

/** Field error helper: `fieldError(mutation.error, "slug")`. */
export function fieldError(error: unknown, field: string) {
  return error instanceof ActionFailure ? error.fieldErrors[field] : undefined;
}

/** The message to show above a form: only when no single field explains the failure. */
export function formMessage(error: unknown) {
  if (!(error instanceof ActionFailure)) return undefined;
  return Object.keys(error.fieldErrors).length ? undefined : error.message;
}
