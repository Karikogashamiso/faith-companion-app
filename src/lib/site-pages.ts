// Support and legal pages published on the website. Inside the app they open in the
// in-app browser (see NativeShell), in a browser in a new tab.
export type SitePage = { label: string; url: string };

export const SITE_PAGES = {
  support: { label: "Support", url: "https://candlelitwordbible.com/support" },
  privacy: { label: "Privacy Policy", url: "https://candlelitwordbible.com/privacy-policy" },
  terms: { label: "Terms of Service", url: "https://candlelitwordbible.com/terms" },
} as const satisfies Record<string, SitePage>;

/** The rows of the Settings section, in order, with their Material Symbols icon. */
export const SETTINGS_SITE_PAGES: readonly (SitePage & { icon: string })[] = [
  { ...SITE_PAGES.support, icon: "support_agent" },
  { ...SITE_PAGES.privacy, icon: "privacy_tip" },
  { ...SITE_PAGES.terms, icon: "gavel" },
];
