# Sign-in

Everything goes through Supabase Auth with the PKCE flow. The flows live in
`src/lib/auth/flows.ts`; screens call them and never the Supabase auth API directly.

| Route            | Does                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------- |
| `/`              | App entry: a signed-in user goes on as after a sign-in (below), anyone else to `/auth` |
| `/auth`          | Sign in, create an account, reset a password, enter emailed codes; Google and Apple    |
| `/auth/callback` | Return address of Google and Apple: exchanges the code, or shows why it failed         |
| `/auth/confirm`  | Opens a link with a token hash (for Universal / App Links later), after a click        |

## After a sign-in

Every way in (password, Google or Apple, an email link, a reset, the app opening with a
session) ends in `pathAfterSignIn()` (`src/lib/auth/after-sign-in.ts`): a user whose
onboarding is finished or skipped (`onboarding_answers.completed_at`) goes to `/home`,
anyone else to `/onboarding`, which resumes at the first question without a saved answer.

## Return addresses

`authReturnUrl()` in `src/lib/auth/return-url.ts` builds the address Supabase Auth
returns to after the web Google and Apple sign-in. On the web it is the site's own
origin; the native build sets `VITE_AUTH_RETURN_BASE` (default `candlelitword://app`,
which the app opens through `src/lib/native-links.ts`). The apps do not start that
redirect today (see below), so no app address is on the redirect allow list.

## Email codes

The confirmation and reset emails carry a 6-digit code and no link
(`supabase/templates`): the app is iOS and Android only, so there is no website for a
link to open. The code is typed on `/auth` (`src/components/auth/email-code-form.tsx`,
`src/lib/auth/email-code.ts`):

- Sign-up: `signUp`, then the code, checked with `verifyOtp({ email, token, type: "email" })`,
  which signs the user in. A sign-in with the right password for an unconfirmed email
  goes to the same code screen.
- Reset: `resetPasswordForEmail(email)`, then the code with `type: "recovery"`, then the
  new password. The session a reset code opens may set a password without the old one,
  with "Secure password change" and "Require current password" on; a normal session
  gets `current_password_required`.
- The Auth server answers a wrong and an expired code the same way (`otp_expired`), so
  the screen says "wrong or has expired". "Send again" waits 60 seconds between codes,
  the hosted minimum interval, and a refused resend reads like a sent one, so the screen
  never tells whether the email has an account. "Change email" and the Android back
  button go back to the form with the address kept (`src/hooks/use-back-button.ts`).
- Android back on the create-account and reset forms returns to sign in. On the
  new-password step it cancels the reset: the reset session is signed out and sign in
  opens with the address kept. On the sign-in form it sends the app to the background
  (`src/lib/native-back.ts`).
- The app uses no other email the Auth server sends: no magic link, email change,
  invite or reauthentication.

`/auth/confirm` still verifies a `token_hash` link after a click, and a link opened while
the screen is up takes the place of the one before; Universal / App Links on
the site's domain will open it when they exist.

## Google and Apple buttons

`src/components/auth/provider-buttons.tsx`; which buttons show is decided in
`src/lib/auth/providers.ts`: on iOS Apple first, then Google; on Android Google only. A
build without the Google client id its platform needs shows no Google button and logs
why. In the apps the buttons open the system sheets (see "Native Google and Apple
sign-in" below); on the web they start the OAuth redirect. Both are white, 44px high,
full width, 12px corner radius; titles "Sign in with ..." on the sign-in screen and "Sign up with ..." on the
create-account screen.

- Apple: title in the system font at 19px (Apple: "the title's font size would be 43% of the
  button's height"), Apple's left-aligned black logo, large size, at the full 44px height.
  White on the dark themes; white with a black outline on the light theme.
- Google: light theme colours, Google Sans Medium. Google's 40px design (14/20 text, 20px "G",
  padding 12 / 10 / 12) is scaled as a whole by 1.36: 19px text on a 27px line, 27px "G",
  padding 16.3 / 13.6 / 16.3. Google: "You can scale the button as needed for different devices and
  screen sizes, but you must preserve the aspect ratio so that the Google logo is not stretched."
- Why these numbers: Google Sans has lower, lighter letters than Apple's system font, so at
  1.36 (title about 171px wide vs Apple's 154px) the two titles read as the same size on a
  phone (at 1.3 Google's still looked smaller on a real iPhone), and the 27px "G" sits next
  to Apple's large logo (about 24pt); the pair has "similar visual weight"
  (Google) and Apple's button is "no smaller than other sign-in buttons" (Apple); Apple offers
  logo sizes "so you can match logo sizes in all the sign-up buttons you display".

## Native Google and Apple sign-in

`src/lib/auth/native-sign-in.ts`, with `@capgo/capacitor-social-login`. The system sheet
returns an ID token and `supabase.auth.signInWithIdToken` opens the session; then the app
goes on as after an email sign-in (`pathAfterSignIn`). Every attempt has a new random
nonce (`src/lib/auth/nonce.ts`): Google and Apple get its SHA-256 (lowercase hex) and put
it into the token, Supabase gets the raw value, hashes it and compares, so "Skip nonce
check" stays off. Closing the sheet shows nothing; a failure shows one message from
`messages.ts`.

- Apple sends the name only on the first authorization and never in the token. The app
  saves it as `full_name`, `given_name`, `family_name` in the user metadata and as the
  profile name if the profile has none. With "Hide My Email" the account gets Apple's
  relay address; the profile then starts without a name and onboarding asks for it.
- Accounts with the same verified email are linked by Supabase automatically, so a person
  who signed up with email and later taps Google or Apple with that address reaches the
  same account. With a relay address Apple sign-in creates a separate account.
- Build environment (`.env.example`): `VITE_GOOGLE_WEB_CLIENT_ID` (Android, and the server
  client id on iOS) and `VITE_GOOGLE_IOS_CLIENT_ID`. `bun run build:native` writes the
  reversed iOS client id to `ios/App/App/GoogleSignIn.generated.xcconfig`, which
  `GoogleSignIn.xcconfig` includes and `Info.plist` registers as a URL scheme.
- iOS target: the Sign in with Apple entitlement is in `ios/App/App/App.entitlements`; the
  signing team is chosen in Xcode and not committed.
- `capacitor.config.ts` builds only the Google and Apple providers into the apps; the
  plugin's sync hook rewrites its own native package files, so run `cap sync` after every
  `bun install` (the `ios` / `android` scripts do).

## Hosted project settings

Authentication > URL Configuration

- Site URL: the production web origin, e.g. `https://app.example.com`
- Redirect URLs: `https://app.example.com/auth/callback` and `https://app.example.com/auth/confirm`.
  The apps need no `candlelitword://` entry: emails carry codes, and native Google and
  Apple sign-in use `signInWithIdToken`, which has no return address.

Authentication > Sign In / Providers > Email

- Confirm email: on
- Secure email change: on
- Secure password change: on
- Require current password when updating: on (a reset link skips it)
- Minimum password length: 8, same as `PASSWORD_MIN_LENGTH` in `src/lib/auth/password.ts`

Authentication > Sign In / Providers > Phone

- Phone provider stays off, but phone confirmations must be on (`sms_autoconfirm` off):
  only when both email and phone confirmations are on does the Auth server answer a
  sign-up for a registered email with 200 instead of "User already registered". The
  screens answer the same either way; the API itself still differs in details (an
  empty `identities` list, the per-email send limit), which only CAPTCHA protection
  on the Auth endpoints would slow down.

Authentication > Emails > Templates: "Confirm signup" and "Reset password" take the
subjects and bodies of `supabase/templates/confirmation.html` and `recovery.html`
(subjects in `supabase/config.toml`). Both show `{{ .Token }}` and no link.

Authentication > Sign In / Providers > Email: "Email OTP Length" 6 and "Email OTP
Expiration" 3600 seconds, as `otp_length` and `otp_expiry` in `supabase/config.toml`
(the screen and the emails say 6 digits and one hour). Authentication > Rate Limits:
keep the minimum interval between emails per user at 60 seconds, which "Send again"
waits for.

Authentication > Emails > SMTP: a custom SMTP server. The built-in one sends 2 emails
an hour and only to project members.

Authentication > Sign In / Providers > Apple (the apps): Client IDs
`com.candlelitwordbible.app`, no OAuth secret (native only).

Authentication > Sign In / Providers > Google (the apps): Client IDs = the Web client
id first, then the iOS client id, comma-separated; the Android clients are not listed
(their tokens carry the Web client id). "Skip nonce check" off. The client secret of the
Web client is needed only for the web redirect.

## Local

`supabase/config.toml` holds the same settings for the local stack, with email
confirmation on; mail lands in Mailpit at http://127.0.0.1:54324. Google and Apple are
off there; to try their redirect, set `enabled = true` and export the
`SUPABASE_AUTH_EXTERNAL_*` variables named there before `supabase start`.

The email templates reach the Auth server through the local Kong container, which mounts
each file. An editor that saves a template as a new file leaves Kong with the old, now
missing one, and Auth falls back to its built-in emails (its log says
`templatemailer_template_body_http_error`); `docker restart` of the Kong container picks
the files up again.
