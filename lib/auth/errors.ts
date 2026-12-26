type AuthError = { code?: string; status?: number; message?: string } | null | undefined;

/** Turns a Better Auth client error into a sentence for the form. */
export function authErrorMessage(error: AuthError, fallback = "Something went wrong. Try again.") {
  if (!error) return fallback;
  if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password do not match an admin account.";
    case "EMAIL_NOT_VERIFIED":
      return "Confirm your email first. We sent a new confirmation link to your inbox.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account already uses this email. Sign in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 10 characters for the password.";
    case "PASSWORD_TOO_LONG":
      return "Use at most 128 characters for the password.";
    case "INVALID_TOKEN":
      return "This link has expired or was already used. Ask for a new one.";
    case "INVALID_PASSWORD":
      return "Your current password is not correct.";
    case "INVALID_CODE":
      return "That code isn't right. Check it and try again.";
    case "INVALID_BACKUP_CODE":
      return "That backup code isn't right, or it was already used.";
    case "OTP_HAS_EXPIRED":
      return "That code has expired. Send a new one.";
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      return "Too many wrong codes. Send a new one.";
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return "Too many wrong codes from the app. Wait a few minutes, or use the emailed code.";
    case "INVALID_TWO_FACTOR_COOKIE":
      return "This sign-in has timed out. Enter your password again.";
    case "TOTP_ALREADY_ENABLED":
      return "An authenticator app is already set up. Remove it first to add another.";
  }
  if (error.status === 403) return error.message ?? "This email cannot use the admin panel.";
  return error.message || fallback;
}
