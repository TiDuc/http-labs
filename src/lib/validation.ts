/** Account rules shared by the forms and the API, so both show the same messages. */

export const USERNAME_RE = /^[A-Za-z0-9_-]{2,24}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function usernameError(username: string): string {
  return USERNAME_RE.test(username) ? "" : "Use 2–24 letters, digits, _ or -";
}

export function passwordError(password: string): string {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters`;
  return "";
}
