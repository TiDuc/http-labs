/** Messages for the ?error= codes the Google sign-in routes redirect back with. */
const MESSAGES: Record<string, string> = {
  google_off: "Google sign-in is not set up yet.",
  google_cancelled: "Google sign-in was cancelled.",
  google_expired: "Sign-in took too long. Try again.",
  google_failed: "Google sign-in failed. Try again.",
  google_rate: "Too many attempts. Wait a few minutes.",
};

export function authErrorMessage(code: string | string[] | undefined): string {
  const c = Array.isArray(code) ? code[0] : code;
  return (c && MESSAGES[c]) || "";
}
