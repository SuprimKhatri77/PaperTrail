import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPage } from "@/components/auth/auth-page";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthPage crumb="New password">
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthPage>
  );
}
