import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPage } from "@/components/auth/auth-page";
import { AuthCardSkeleton, SignedOutOnly } from "@/components/auth/signed-out-only";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/admin/sign-in">) {
  // The form reads ?next and ?error, which only exist at request time.
  return (
    <AuthPage crumb="Sign in" current="sign-in">
      <Suspense fallback={<AuthCardSkeleton />}>
        <SignedOutOnly searchParams={searchParams}>
          <SignInForm />
        </SignedOutOnly>
      </Suspense>
    </AuthPage>
  );
}
