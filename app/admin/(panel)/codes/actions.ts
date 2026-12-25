"use server";

import { z } from "zod";

import { adminAction } from "@/lib/admin/action";
import { requireAdmin } from "@/lib/auth/session";
import { createCode, resetCodeDevices, setCodeStatus } from "@/lib/codes/admin";

// Codes aren't catalog data, so none of these expire the public catalog cache or ping IndexNow.
const options = { invalidate: false };

const newCodeInput = z.object({
  documentKind: z.enum(["proposal", "report", "internship"]),
  tier: z.enum(["manual", "ai_prompt"]),
  note: z.string().trim().max(200, "Keep the note under 200 characters"),
});

export const createCodeAction = adminAction(
  newCodeInput,
  async (input) => {
    // The handler context only has the user id; the code records who made it by email.
    const session = await requireAdmin();
    const { code } = await createCode({ ...input, createdBy: session.user.email });
    return { code };
  },
  options,
);

export const setCodeStatusAction = adminAction(
  z.object({ id: z.uuid(), status: z.enum(["active", "cancelled"]) }),
  async ({ id, status }) => {
    await setCodeStatus(id, status);
    return null;
  },
  options,
);

export const resetCodeDevicesAction = adminAction(
  z.object({ id: z.uuid() }),
  async ({ id }) => {
    await resetCodeDevices(id);
    return null;
  },
  options,
);
