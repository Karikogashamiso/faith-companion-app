# Edge Functions

Server code for the app runs here, as Supabase Edge Functions (Deno). The client is a
static bundle and calls them through `callFunction` in `src/lib/api.ts`.

| Function             | Access         | Does                                                                                                          |
| -------------------- | -------------- | ------------------------------------------------------------------------------------------------------------- |
| `delete-account`     | signed-in user | Revokes the caller's Sign in with Apple tokens, then deletes the account; rows go by `ON DELETE CASCADE`.     |
| `apple-token`        | signed-in user | After a Sign in with Apple: exchanges the one-time code and stores the refresh token for the revocation.      |
| `ask-study`          | signed-in user | Study assistant: retrieval, answer, reference guardrail, log. History is kept per conversation on the server. |
| `flag-answer`        | signed-in user | Reports one of the caller's own answers, by log id.                                                           |
| `daily-devotional`   | signed-in user | Reflection on the verse of the day, generated once per user per day.                                          |
| `explain-chapter`    | signed-in user | Short summary of a chapter, cached for everyone.                                                              |
| `search-verses`      | signed-in user | Meaning search (hybrid retrieval); keyword matches with AI off, without a provider or over the cap.           |
| `related-verses`     | signed-in user | Verses like a given verse; uses its stored embedding when there is one, else keywords with AI off.            |
| `embed-verses`       | admin          | Embeds the next batch of verses without an embedding; driven by `scripts/embed-verses.ts`.                    |
| `revenuecat-webhook` | RevenueCat     | Store subscription events; records the store's grant in `entitlement_grants`. See "RevenueCat webhook".       |

## Run locally

The local Supabase stack must already be running.

```bash
cp supabase/functions/.env.example supabase/functions/.env.local   # once; git-ignored
supabase functions serve --env-file supabase/functions/.env.local
```

Functions are served at `http://127.0.0.1:54321/functions/v1/<name>` and reload on save.
`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the CLI
(and by Supabase in production). Type-check with `deno check supabase/functions/*/index.ts`.

The local gateway (Kong) answers every CORS preflight itself with `*`, so CORS cannot be
tested through port 54321. The hosted gateway passes preflights to the function.

## AI provider

The AI features call one OpenAI-compatible HTTP API through `_shared/ai-provider.ts`
(plain `fetch`, no SDK). It is chosen by secrets only: `AI_BASE_URL`, `AI_API_KEY`,
`AI_CHAT_MODEL`, `AI_EMBEDDING_MODEL` (must return 1536 dimensions), and optionally
`AI_TOKEN_LIMIT_FIELD` and `AI_REASONING_EFFORT`; see `.env.example`. If any required one
is missing or an optional one has an invalid value, the AI functions answer
`503 ai_unavailable`. Every call has a timeout and every chat call an output token cap;
provider errors are logged on the server and reach the client only as `ai_unavailable`.

`AI_REASONING_EFFORT` is for reasoning models only (for example `minimal` with
`gpt-5-mini`): their hidden reasoning counts against the output cap, and without a low
effort it can use up the whole cap and leave no answer. When it is set, every chat call
sends it as `reasoning_effort`; when it is empty, the field is not sent. Each chat call
logs `promptTokens`, `completionTokens`, `reasoningTokens` and `finishReason`; an empty
answer with `finish_reason` `length` is logged as a used-up output cap.

Without a provider account, run the local stand-in and point `.env.local` at it (the
commented block in `.env.example`):

```bash
bun scripts/ai-standin.ts   # http://127.0.0.1:4330/v1, reachable from Docker as host.docker.internal
```

It answers chat and embeddings deterministically and refuses chat calls without an
output cap. It is a development tool only: not bundled and not deployed.

**Daily caps.** Every AI call counts against a per-user, per-UTC-day cap in
`public.ai_usage`, through the service-role-only `consume_ai_quota`. The numbers, the
output token caps and the study history length live in `_shared/ai-limits.ts` (the web
app imports the same file). Over the cap a function answers `429 ai_limit_reached`;
meaning search and related verses fall back to keyword matching instead.

**AI off.** `profiles.ai_enabled` is false until the person turns AI on. While it is
off nothing about that user goes to the provider: `ask-study`, `daily-devotional` and
`explain-chapter` answer `403 ai_disabled`, and meaning search and related verses
(`meteredQueryEmbedding` in `_shared/retrieval.ts`) use keyword matching.

## RevenueCat webhook

`revenuecat-webhook` is called by RevenueCat's servers, never by the app. Access to
Companion is decided by `public.entitlement_grants`: every source (`revenuecat`,
`gift`, `promo`, `manual`) keeps its own rows, and a user is a subscriber while
any row is active and not past `expires_at` (`private.is_companion`). The app reads its
own summary through `get_my_entitlement()`. Clients cannot read or write either table.

What the function does with each event, per the RevenueCat documentation
(<https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields>):

- Grants until `expiration_at_ms`: `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`,
  `SUBSCRIPTION_EXTENDED`, `REFUND_REVERSED`; `NON_RENEWING_PURCHASE` grants with no end
  when it has no expiration. Only if `entitlement_ids` contains the Companion entitlement.
- `CANCELLATION` keeps access to the end of the period; with `cancel_reason`
  `CUSTOMER_SUPPORT` (a refund) or a negative price it ends access now. `EXPIRATION` ends
  access. `BILLING_ISSUE` keeps access until the grace period ends.
- `TRANSFER` moves the store rows from `transferred_from` to `transferred_to`.
- Everything else (`TEST`, `PRODUCT_CHANGE`, `SUBSCRIPTION_PAUSED`,
  `TEMPORARY_ENTITLEMENT_GRANT`, unknown types, ...) is acknowledged and changes nothing.

Each store row is keyed by environment, store and product, and remembers the newest event
applied to it: an event id seen before answers `duplicate`, an older event than the row's
answers `stale`. Users are found by Supabase id in `app_user_id`, `original_app_user_id`
and `aliases`; an event for an anonymous or unknown id is recorded in
`revenuecat_events` and grants nothing. RevenueCat retries anything but `200`, so the
function answers `200` with `{ ok, decision }` for every event it understood, `400`/`413`
for a body it cannot read, `401` for a wrong header or signature, and `500` only when the
database fails (worth a retry) or the secret is not set.

Secrets:

| Name                                | Required | For                                                                                                                     |
| ----------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `REVENUECAT_WEBHOOK_AUTH`           | yes      | The exact `Authorization` header value set in RevenueCat, e.g. `Bearer <random>`. Empty: every call is refused.         |
| `REVENUECAT_WEBHOOK_SIGNING_SECRET` | no       | HMAC signing secret from RevenueCat; when set, every delivery must carry a valid `X-RevenueCat-Webhook-Signature`.      |
| `REVENUECAT_ALLOW_SANDBOX`          | no       | `true` lets sandbox purchases grant access. Off by default; anything else is off. On hosted it stays `true`, see below. |
| `REVENUECAT_ENTITLEMENT_ID`         | no       | Entitlement identifier in RevenueCat that unlocks Companion; default `companion`.                                       |

In the RevenueCat dashboard (Integrations → Webhooks → Add new configuration):

- URL: `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`
- Authorization header value: the value of `REVENUECAT_WEBHOOK_AUTH`, character for character
- Environment: production and sandbox (sandbox events grant nothing while the switch is off)
- Apps: all apps of the project; events: all
- Optional: turn on HMAC signing and put the signing secret into `REVENUECAT_WEBHOOK_SIGNING_SECRET`

Sandbox purchases: on hosted `REVENUECAT_ALLOW_SANDBOX` stays `true`, also after the
release. App Review buys the subscription in the sandbox against the release build, so
with the switch off the reviewer's purchase unlocks nothing. Only TestFlight testers,
Play license testers and the reviewers can make sandbox purchases, and sandbox
subscriptions end on their own after a short time. Sandbox purchases get their own
`SANDBOX/...` rows, so a sandbox expiry never touches a production purchase. If the
switch is ever turned off, rows granted meanwhile stay until their (short, sandbox)
expiry; to end them at once run
`update public.entitlement_grants set active = false where environment = 'SANDBOX';`.

## Sign in with Apple token revocation

Apple requires apps that offer Sign in with Apple to revoke the user's tokens when the
account is deleted (<https://developer.apple.com/support/offering-account-deletion-in-your-app/>).

- After a Sign in with Apple the app sends the one-time `authorizationCode` to
  `apple-token`. The function signs a client secret (ES256 JWT from `APPLE_TEAM_ID`,
  `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `sub` = `APPLE_CLIENT_ID`), exchanges the code at
  Apple's `/auth/token`, checks that the returned token's `sub` is one of the caller's own
  Apple identities, and stores the refresh token in `public.apple_sign_in_tokens`
  (service role only, one row per user, replaced on every Apple sign-in).
- `delete-account` revokes that token at Apple's `/auth/revoke` first and then deletes
  the user; the row goes with the user by `ON DELETE CASCADE`.
- The deletion never waits on Apple: a missing token, missing secrets, Apple refusing or
  not answering within 5 s are logged (`appleRevocation` in the function log) and the
  account is deleted anyway, because the person asked for it. They can still remove the
  app under Sign in with Apple in their Apple ID settings.
- Locally, `bun scripts/apple-standin.ts` answers both endpoints on port 4331; point
  `APPLE_API_BASE_URL` at it (see `.env.example`).

## Deploy

```bash
supabase secrets set ALLOWED_WEB_ORIGINS=https://app.example.com
supabase functions deploy <name>
```

## Add a function

1. Create `supabase/functions/<name>/index.ts`:

   ```ts
   import { z } from "../_shared/deps.ts";
   import { defineFunction } from "../_shared/handler.ts";
   import { userClient } from "../_shared/supabase.ts";

   const Input = z.object({ book: z.string().min(1).max(40) }).strict();

   Deno.serve(
     defineFunction({ name: "<name>", access: "user", input: Input }, async ({ user, input }) => {
       const db = userClient(user.token); // RLS applies
       // ...
       return { result };
     }),
   );
   ```

2. Add to `supabase/config.toml`:

   ```toml
   [functions.<name>]
   verify_jwt = false
   ```

3. Add the name to `FunctionName` in `src/lib/api.ts` and call it with
   `callFunction("<name>", { book })`. Never build function URLs by hand.

Imports of third-party packages go through `_shared/deps.ts`, pinned to the versions the
web app uses.

## Conventions

**Auth.** `access: "user"` runs `requireUser` (`_shared/auth.ts`) before anything else: it
verifies the bearer token's signature and expiry with `auth.getClaims`, requires role
`authenticated`, and then asks the auth server for the user with `auth.getUser`, so a
missing, malformed, forged or expired token, the bare anon key, and the token of a deleted
account or a signed-out session all get `401 unauthorized`; only an unreachable or failing
auth server gives `500 internal`. The gateway JWT check is off (`verify_jwt = false`) because it would
reply with its own error shape and CORS headers. The user lookup costs one request to the
auth server per call.
`access: "public"` skips the check; use it only for endpoints meant for signed-out users.

**Clients** (`_shared/supabase.ts`). `userClient(user.token)` acts as the caller, so RLS
applies; use it by default. `adminClient()` bypasses RLS; use it only where RLS cannot do
the job (auth admin calls, server-only tables), and scope every call to `user.id` from the
verified token, never to an id from the request body.

**Input.** Each function declares a zod schema at the top and passes it as `input`. Use
`.strict()` so unknown fields are refused. Invalid JSON or input gets `400 invalid_input`;
bodies over 64 KiB get `413 payload_too_large` (`maxBodyBytes` to change it). GET functions
read the query string.

**Errors.** Throw `new ApiError(code, { cause })` (`_shared/errors.ts`); anything else that
is thrown becomes `internal`. `errorResponse` logs the code, the request id and the real
cause on the server, and sends the client only:

```json
{ "error": { "code": "unauthorized", "message": "Please sign in again.", "requestId": "..." } }
```

The codes are stable: `unauthorized` 401, `forbidden` 403, `origin_not_allowed` 403,
`invalid_input` 400, `payload_too_large` 413, `method_not_allowed` 405, `not_found` 404,
`rate_limited` 429, `internal` 500, `ai_unavailable` 503, `ai_limit_reached` 429,
`ai_disabled` 403. A custom `message` must be safe for the user to read:
never a database, provider or env detail. On the client, `callFunction` throws an
`ApiError` (`src/lib/api-error.ts`) with the same code and a message the UI can show; a
network failure is `network`.

**CORS** (`_shared/cors.ts`). Allowed browser origins are the Capacitor shell
(`capacitor://localhost` on iOS, `https://localhost` on Android) plus the comma-separated
exact origins in `ALLOWED_WEB_ORIGINS`. A preflight or request from any other origin gets
`403 origin_not_allowed` with no CORS headers. Requests without an `Origin` header (native
HTTP, server to server) are not browser requests and pass.

**Methods.** `POST` by default (`methods` to change it); `OPTIONS` is handled for you;
anything else gets `405`.

Webhooks that need the raw body for a signature check should not use `defineFunction`; use
`errorResponse` and `json` from `_shared/http.ts` directly so failures keep the same shape.
