import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// The two-factor client keeps the sign-in page in charge: after the password it says a code is needed
// (twoFactorRedirect), and the page shows the code step instead of being sent somewhere.
export const authClient = createAuthClient({ basePath: "/api/auth", plugins: [twoFactorClient()] });
