import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPage } from "@/components/auth/auth-page";
import { AuthCardSkeleton, SignedOutOnly } from "@/components/auth/signed-out-only";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage crumb="Forgot password" current="forgot-password">
      <Suspense fallback={<AuthCardSkeleton />}>
        <SignedOutOnly>
          <ForgotPasswordForm />
        </SignedOutOnly>
      </Suspense>
    </AuthPage>
  );
}
