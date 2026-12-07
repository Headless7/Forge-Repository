/** Facts shown on the public pages (landing, privacy, terms, contact, security.txt). */
export const SITE = {
  name: "Forge",
  /** Forwarded to the operator's inbox (Cloudflare Email Routing); keep in sync with that rule. */
  contactEmail: "support@forgedev.app",
  /** Last edit of the privacy policy and terms. */
  legalUpdated: "26 October 2026",
} as const;
