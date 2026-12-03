/**
 * What happened to the user's Sign in with Apple authorization during the deletion:
 * - `revoked`: Apple confirmed the revocation;
 * - `none`: no stored token (the account never signed in with Apple, or the exchange
 *   at sign-in failed);
 * - `not_configured`: a token is stored but the Apple secrets are not set;
 * - `failed`: the token could not be read, or Apple refused or could not be reached.
 */
export type AppleRevocation = "revoked" | "none" | "not_configured" | "failed";

export type DeletionSteps = {
  loadAppleToken: (userId: string) => Promise<string | null>;
  /** `null` while the Apple secrets are not set. */
  revokeAppleToken: ((refreshToken: string) => Promise<void>) | null;
  deleteUser: (userId: string) => Promise<void>;
};

/**
 * Deletes an account: first the Sign in with Apple tokens are revoked, then the user is
 * deleted (their rows, the stored token included, go by ON DELETE CASCADE).
 *
 * The person asked to be deleted, so a revocation problem never stops the deletion: it is
 * logged for the operator and the deletion goes on. The person can still remove the app
 * in their Apple ID settings ("Sign in with Apple"). A failure to delete the user is
 * thrown as before.
 */
export async function deleteAccount(
  userId: string,
  steps: DeletionSteps,
): Promise<{ apple: AppleRevocation }> {
  const apple = await revokeApple(userId, steps);
  if (apple === "failed" || apple === "not_configured") {
    console.error(JSON.stringify({ fn: "delete-account", userId, appleRevocation: apple }));
  }
  await steps.deleteUser(userId);
  return { apple };
}

async function revokeApple(userId: string, steps: DeletionSteps): Promise<AppleRevocation> {
  let token: string | null;
  try {
    token = await steps.loadAppleToken(userId);
  } catch (err) {
    console.error("[delete-account] reading the Apple token failed", err);
    return "failed";
  }
  if (!token) return "none";
  if (!steps.revokeAppleToken) return "not_configured";
  try {
    await steps.revokeAppleToken(token);
    return "revoked";
  } catch (err) {
    console.error("[delete-account] revoking the Apple token failed", err);
    return "failed";
  }
}
