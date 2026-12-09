import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPage } from "@/components/auth/auth-page";
import { AuthCardSkeleton, SignedOutOnly } from "@/components/auth/signed-out-only";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create admin account" };

export default function SignUpPage() {
  return (
    <AuthPage crumb="Create account" current="sign-up">
      <Suspense fallback={<AuthCardSkeleton />}>
        <SignedOutOnly>
          <SignUpForm />
        </SignedOutOnly>
      </Suspense>
    </AuthPage>
  );
}
