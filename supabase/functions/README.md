# Edge Functions

Server code for the app runs here, as Supabase Edge Functions (Deno). The client is a
static bundle and calls them through `callFunction` in `src/lib/api.ts`.

| Function           | Access         | Does                                                                                                          |
| ------------------ | -------------- | ------------------------------------------------------------------------------------------------------------- |
| `delete-account`   | signed-in user | Deletes the caller's own account; their rows go by `ON DELETE CASCADE`. Takes no input.                       |
| `ask-study`        | signed-in user | Study assistant: retrieval, answer, reference guardrail, log. History is kept per conversation on the server. |
| `flag-answer`      | signed-in user | Reports one of the caller's own answers, by log id.                                                           |
| `daily-devotional` | signed-in user | Reflection on the verse of the day, generated once per user per day.                                          |
| `explain-chapter`  | signed-in user | Short summary of a chapter, cached for everyone.                                                              |
| `search-verses`    | signed-in user | Meaning search (hybrid retrieval); keyword matches without a provider or over the cap.                        |
| `related-verses`   | signed-in user | Verses like a given verse; uses its stored embedding when there is one.                                       |
| `embed-verses`     | admin          | Embeds the next batch of verses without an embedding; driven by `scripts/embed-verses.ts`.                    |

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
`AI_TOKEN_LIMIT_FIELD`; see `.env.example`. If any required one is missing, the AI
functions answer `503 ai_unavailable`. Every call has a timeout and every chat call an
output token cap; provider errors are logged on the server and reach the client only as
`ai_unavailable`.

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
verifies the bearer token's signature and expiry with `auth.getClaims` and requires role
`authenticated`, so a missing, malformed, forged or expired token and the bare anon key
all get `401 unauthorized`; only an unreachable or failing auth server gives `500 internal`. The gateway JWT check is off (`verify_jwt = false`) because it would
reply with its own error shape and CORS headers. A token stays valid until it expires (one
hour) even after sign-out or account deletion; a function that must know the account still
exists should check it with `adminClient().auth.admin.getUserById(user.id)`.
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
