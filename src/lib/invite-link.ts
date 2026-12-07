/**
 * Pulls the invitation token out of whatever someone pastes on the landing page: the full link from
 * their email, a path like "/invite/<token>", or the bare token. Only the token is used, so a link
 * on another host can never send the visitor anywhere but this site's /invite page.
 * Tokens are 256-bit base64url strings (see generateToken), 43 characters.
 */
const TOKEN = /^[A-Za-z0-9_-]{20,128}$/;

/** An activation key ("FORGE-XXXXX-XXXXX-XXXXX-XXXXX") belongs on the sign-up form, not here. */
export function looksLikeActivationKey(input: string): boolean {
  return /^FORGE[-\s]*([A-Z0-9]{5}[-\s]*){4}$/i.test(input.trim());
}

export function parseInviteToken(input: string): string | null {
  const text = input.trim();
  if (!text || text.length > 2048 || looksLikeActivationKey(text)) return null;
  const fromLink = /\/invite\/([^/?#\s]+)/.exec(text)?.[1];
  let candidate = fromLink ?? text;
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    return null;
  }
  return TOKEN.test(candidate) ? candidate : null;
}
