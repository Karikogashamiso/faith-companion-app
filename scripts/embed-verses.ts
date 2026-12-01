/**
 * Fill `verses.embedding` by calling the admin Edge Function `embed-verses` in a loop
 * until it reports `done`. Safe to stop and start again: each call embeds the next
 * verses that have none yet. Run one copy at a time.
 *
 *   SUPABASE_URL=https://<project>.supabase.co SUPABASE_PUBLISHABLE_KEY=... \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... \
 *   bun scripts/embed-verses.ts [--version <bible_versions.id>] [--batch 100] [--max-batches N]
 *
 * The account must have the admin role. The session is refreshed as the run goes.
 */
import { createClient } from "@supabase/supabase-js";

const MAX_CONSECUTIVE_FAILURES = 5;
const RETRY_BASE_MS = 2_000;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

const versionId = arg("version");
const batchSize = Number(arg("batch") ?? 100);
const maxBatches = Number(arg("max-batches") ?? Infinity);

const supabase = createClient(need("SUPABASE_URL"), need("SUPABASE_PUBLISHABLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: true },
});
const { error: signInError } = await supabase.auth.signInWithPassword({
  email: need("ADMIN_EMAIL"),
  password: need("ADMIN_PASSWORD"),
});
if (signInError) throw new Error(`Sign-in failed: ${signInError.message}`);

type Batch = { embedded: number; remaining: number; done: boolean };

const started = Date.now();
let total = 0;
let failures = 0;
let batches = 0;

while (batches < maxBatches) {
  const { data, error } = await supabase.functions.invoke<Batch>("embed-verses", {
    body: { batchSize, ...(versionId ? { versionId } : {}) },
  });
  if (error || !data) {
    failures++;
    const body = await (error as { context?: Response })?.context?.text?.().catch(() => "");
    console.error(`batch failed (${failures}/${MAX_CONSECUTIVE_FAILURES}):`, error?.message, body);
    if (failures >= MAX_CONSECUTIVE_FAILURES) process.exit(1);
    await Bun.sleep(RETRY_BASE_MS * 2 ** (failures - 1));
    continue;
  }
  failures = 0;
  batches++;
  total += data.embedded;
  const minutes = (Date.now() - started) / 60_000;
  const rate = total / Math.max(minutes, 1 / 60);
  const eta = data.remaining / Math.max(rate, 1);
  console.log(
    `embedded ${total} (${rate.toFixed(0)}/min), remaining ${data.remaining}, ` +
      `about ${eta.toFixed(0)} min left`,
  );
  if (data.done) break;
}

const minutes = ((Date.now() - started) / 60_000).toFixed(1);
console.log(
  `Embedded ${total} verses in ${minutes} min${batches >= maxBatches ? " (batch limit)" : ""}.`,
);
await supabase.auth.signOut();
