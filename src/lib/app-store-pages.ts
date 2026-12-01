// Store pages of the published app, shown where a browser user is told to get the app.
// Empty until the apps are live in the App Store and Google Play; add one entry per store,
// e.g. { label: "App Store", url: "https://apps.apple.com/app/id..." }.
export type AppStorePage = { label: string; url: string };

export const APP_STORE_PAGES: AppStorePage[] = [];
