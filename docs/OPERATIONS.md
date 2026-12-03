# Operations: audio library

Reminders have no server-side delivery: the app shows them while it is open, and the
mobile app will schedule them as local notifications on the device.

## Audio library (premium content — the main paywalled asset)

The Listen tab ships with a seeded catalog but no audio files. It is switched off
(`FEATURES.listen` in `src/lib/features.ts`) until the files are in; the admin page
below still works. Fill it from the app:

1. Grant yourself the **admin** role: insert a row into `public.user_roles`
   (`user_id` = your auth id, `role` = `'admin'`).
2. Apply the migrations (they create the private `audio` Storage bucket and the
   admin write policies).
3. Go to **/admin → Manage audio library** (or `/admin/audio`).
4. **Add a track** (title, category, length, free/Companion), then **Upload
   audio** on that row — the file goes to the `audio` bucket and its object name
   is saved to `audio_track_media.storage_path`. Toggle free vs Companion per track.

Categories: `prayer`, `scripture`, `sleep`, `worship`. Free tracks act as the
hook; the rest sit behind Companion. Licensing is your responsibility — only
upload audio you have the right to distribute.

> The bucket is private. The app plays a file through a time-limited signed URL,
> which anyone can get for a free track and only subscribers (and admins) for a
> Companion track; the catalogue rows stay readable by everyone. Uploads, edits,
> and deletes are admin-only via `has_role`.
