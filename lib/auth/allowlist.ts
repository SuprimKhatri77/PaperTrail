/** Whether an email is on the admin allowlist (case-insensitive). */
export function isAllowedAdminEmail(
  email: string | null | undefined,
  allowlist: readonly string[],
) {
  if (!email) return false;
  return allowlist.includes(email.trim().toLowerCase());
}
