# Native iOS & Android app (Capacitor + RevenueCat)

This ships the **existing web app** as native iOS/Android apps via **Capacitor**
— no UI rewrite. The same screens run inside a native shell that adds in-app
purchases (RevenueCat) and, later, local reminder notifications. The native bridge
(`src/lib/native.ts`, `src/lib/native-iap.ts`) loads the RevenueCat plugin only at
runtime inside the shell; in a browser it is never loaded.

> **Why Capacitor, not Expo/React Native?** The app is already a complete web
> app. Capacitor wraps it as-is; Expo would mean rebuilding every screen in
> React Native. Capacitor reuses 100% of the work.

## How billing works

Companion is sold only in the App Store and Google Play. In the native shell one
purchase block (`src/components/app/companion-purchase.tsx`), shown on the subscription
screen (`companion.tsx`) and on the last onboarding step, buys through RevenueCat
(required by the stores), states the renewal terms, links the Terms of Service and the
Privacy Policy, and offers "Restore purchases"; the `revenuecat-webhook` Edge Function records the
store's grant. In a browser nothing can be bought: the screen says Companion is bought
in the mobile app, and links the store pages listed in `src/lib/app-store-pages.ts`
once the apps are published.

An app build sells only when it carries its platform's RevenueCat key (`VITE_RC_IOS_KEY`,
`VITE_RC_ANDROID_KEY`); without it the screen says subscriptions are coming. Where the
app sells, the prices and the free trial on the subscription screen and on the last
onboarding step come from the store's own products (`src/lib/store-plans.ts`), not from
the display table in `src/lib/pricing.ts`, and the trial is not offered to a person the
App Store will not give it to again. After a purchase the screen waits for the webhook's
grant before it shows Companion. Signing out unbinds the store SDK from the user.

Access is decided by `public.entitlement_grants`: each source (store, gift, promo,
manual) keeps its own rows and the app is a subscriber while any of them is active, so
the rest of the app is billing-agnostic.

## Prerequisites (on your machine, not the cloud sandbox)

- Node 18+, and either Xcode (iOS) or Android Studio (Android).
- Apple Developer account ($99/yr) and/or Google Play Console ($25 once).
- A RevenueCat account (free tier is fine).

## 1. Install Capacitor + plugins

```bash
npm install @capacitor/core @capacitor/cli \
  @capacitor/ios @capacitor/android \
  @revenuecat/purchases-capacitor
```

`capacitor.config.json` is already committed (appId `app.faithcompanion`).
Change `appId`/`appName` if you want your own bundle id.

## 2. How the shell loads the app

The app is a static single-page build and the shell carries it inside the app; there
is no web server. `bun run build` writes it to `dist/client`, which is the `webDir` in
`capacitor.config.json`, and `npx cap sync` copies it into the native projects. The
app talks to Supabase directly: build with the hosted project's values (README,
"Environment") and set `VITE_AUTH_RETURN_BASE` to the app's return address
(`docs/AUTH.md`). The Edge Functions always accept the shell's origins
(`capacitor://localhost` on iOS, `https://localhost` on Android).

## 3. Add the platforms

```bash
bun run build
npx cap add ios
npx cap add android
npx cap sync
```

## 4. Configure RevenueCat

1. In RevenueCat, create an app for iOS and one for Android.
2. Create two auto-renewing subscriptions in App Store Connect / Play Console:
   `companion_monthly` and `companion_yearly` (`PLAN_IDS` in `src/lib/pricing.ts`), each
   with a 7-day free trial as its introductory offer. No other plans are sold.
3. Put the products in a RevenueCat **Offering** marked _current_, as its **Monthly**
   and **Annual** packages. The app finds a plan by the package type, and for a custom
   package by the product identifier.
4. Set the **public SDK keys** in `.env.native.local` or the build environment (safe in
   the client): `VITE_RC_IOS_KEY`, `VITE_RC_ANDROID_KEY`. A platform without its key
   does not sell.
5. Create the entitlement **`companion`** and attach the monthly and yearly
   products to it. The webhook grants access from the event's `entitlement_ids`,
   so a product added later only needs to be attached to this entitlement.
6. Add a **webhook** (Integrations → Webhooks) as described in
   `supabase/functions/README.md` ("RevenueCat webhook"): the function URL, the
   authorization header value, production and sandbox events, all apps.
7. Leave **Restore behavior** on the default, "Transfer to new App User ID".

Because we call `Purchases.configure({ appUserID: <supabase uid> })`, the
webhook's `app_user_id` matches `auth.users.id`; events for anonymous RevenueCat
ids are acknowledged and grant nothing.

## 5. Run / build

After every change to the web app, rebuild and copy it into the shell:

```bash
bun run build && npx cap sync
npx cap open ios       # opens Xcode → run on a device/simulator
npx cap open android   # opens Android Studio
```

Signed Android release bundles: `docs/ANDROID_SIGNING.md`.

Sandbox purchases grant nothing on a project unless the function secret
`REVENUECAT_ALLOW_SANDBOX` is `true` (see the functions README). With it on, test a
sandbox purchase and confirm a `SANDBOX/...` row appears in `entitlement_grants` and
the app shows Companion. Keep it on after the release: App Review buys in the sandbox
(see the functions README).

## 6. Google and Apple sign-in

The apps sign in with the system Google and Apple sheets (`docs/AUTH.md`, "Native Google
and Apple sign-in"). Before a build that offers Google:

- set `VITE_GOOGLE_WEB_CLIENT_ID` and `VITE_GOOGLE_IOS_CLIENT_ID` in `.env.native.local`
  or the build environment, then `bun run build:native && npx cap sync` (the build writes
  the iOS URL scheme into `ios/App/App/GoogleSignIn.generated.xcconfig`);
- Google Cloud: a Web, an iOS (bundle id `com.candlelitwordbible.app`) and one Android
  client per signing certificate (package `com.candlelitwordbible.app`, SHA-1 of the
  debug, upload and Play App Signing certificates);
- Xcode: choose the signing team and keep the Sign in with Apple capability
  (`App/App.entitlements`); the App ID needs Sign in with Apple enabled.

## 7. Reminders (later)

Reminders will be delivered as local notifications scheduled on the device from the
`reminders` table (for example with `@capacitor/local-notifications`); nothing is
pushed from a server.
While the app is open, `src/components/app/reminder-scheduler.tsx` shows due reminders
as in-app notifications.

## 8. Store submission checklist

- App icons & splash (`npx @capacitor/assets generate`).
- Privacy policy URL + data-safety / privacy-nutrition labels (you collect
  email, prayer, reading, and AI history — declare accordingly).
- Subscription metadata, screenshots, and review notes (give reviewers a test
  account; mention AI study is citation-locked).
- iOS: enable In-App Purchase capability; Android: upload to a testing track first.
- Android: sign the bundle with the upload key and check its SHA-1 (`docs/ANDROID_SIGNING.md`).
