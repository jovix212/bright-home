/** One rule for every place a password is set: 10+ characters with letters and numbers. */
export const PASSWORD_HINT = "Use at least 10 characters, including letters and numbers.";
export function passwordProblem(password: string): string | null {
  if (password.length < 10 || password.length > 200 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return PASSWORD_HINT;
  return null;
}
