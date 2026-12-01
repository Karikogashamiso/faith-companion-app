# Candlelit Word

A Bible study companion. The app is a static single-page web build (TanStack Start in
SPA mode) that ships inside a Capacitor shell for iOS and Android. The backend is
Supabase: the database with row level security, Auth, Storage and the Edge Functions in
`supabase/functions`. Nothing runs on a web server of our own.

## Develop

```bash
bun install --frozen-lockfile
cp .env.example .env.local      # then fill in the values, see "Environment"
supabase start                  # local database, Auth, Storage, Edge runtime
bun run dev                     # http://localhost:8080
```

The Edge Functions are served separately; see `supabase/functions/README.md`.

## Environment

The web app reads only public values, all prefixed `VITE_` and baked into the bundle at
build time (`.env.example` lists and explains them). They are not secrets, but each set
belongs to one environment, so no environment file is committed: `.env` and every
`.env.*` except `.env.example` are git-ignored.

| Where                    | How the build gets `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local development        | `.env.local`, with the API URL and publishable (anon) key that `supabase status` prints                                                                           |
| Release build            | the hosted project's URL and publishable key (Supabase dashboard → Project Settings → API), in `.env.production.local` or as variables of the machine that builds |
| CI (`.github/workflows`) | clearly fake placeholders set in the workflow; CI only checks that the app builds and starts                                                                      |

Vite reads `.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local`, later ones
winning, and the process environment over all of them. `bun run build` stops with an
error when either Supabase value is missing. Server secrets never go here: Edge Function
secrets are in `supabase/functions/.env.example`, and the operator scripts in `scripts/`
take their own variables.

## Check and build

```bash
bun test                       # unit tests
bunx tsc --noEmit              # types
bun run lint                   # ESLint with Prettier
bun run build                  # static app in dist/client
bun run serve:static           # serves dist/client with an SPA fallback
deno check supabase/functions/*/index.ts
```

## Documents

- `docs/AUTH.md` - sign-in, return addresses and the hosted Auth settings
- `docs/NATIVE_APP_SETUP.md` - the Capacitor shell, store products and RevenueCat
- `docs/OPERATIONS.md` - filling the audio library
- `supabase/functions/README.md` - Edge Functions, AI provider, RevenueCat webhook
- `scripts/README.md` - loading the Bible text and its embeddings
