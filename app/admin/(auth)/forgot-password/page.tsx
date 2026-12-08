import type { Metadata } from "next";

import { AuthPage } from "@/components/auth/auth-page";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage crumb="Forgot password" current="forgot-password">
      <ForgotPasswordForm />
    </AuthPage>
  );
}
