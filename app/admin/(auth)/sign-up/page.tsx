import type { Metadata } from "next";

import { AuthPage } from "@/components/auth/auth-page";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create admin account" };

export default function SignUpPage() {
  return (
    <AuthPage crumb="Create account" current="sign-up">
      <SignUpForm />
    </AuthPage>
  );
}
