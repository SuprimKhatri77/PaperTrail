import type { Metadata } from "next";
import { Suspense } from "react";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  // The form reads ?next and ?error, which only exist at request time.
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
