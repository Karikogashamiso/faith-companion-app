# Operations: audio library

Reminders have no server-side delivery: the app shows them while it is open, and the
mobile app will schedule them as local notifications on the device.

## Audio library (premium content — the main paywalled asset)

The Listen tab ships with a seeded catalog but no audio files. Fill it from the
app:

1. Grant yourself the **admin** role: insert a row into `public.user_roles`
   (`user_id` = your auth id, `role` = `'admin'`).
2. Apply the migrations (the bundle creates the public `audio` Storage bucket
   and admin write policies).
3. Go to **/admin → Manage audio library** (or `/admin/audio`).
4. **Add a track** (title, category, length, free/Companion), then **Upload
   audio** on that row — the file goes to the `audio` bucket and its public URL
   is saved to `audio_tracks.audio_url`. Toggle free vs Companion per track.

Categories: `prayer`, `scripture`, `sleep`, `worship`. Free tracks act as the
hook; the rest sit behind Companion. Licensing is your responsibility — only
upload audio you have the right to distribute.

> Files are public (so they stream without per-request auth), but uploads,
> edits, and deletes are admin-only via `has_role`.
