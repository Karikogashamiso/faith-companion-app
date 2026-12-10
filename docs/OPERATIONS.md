# Operations: audio library

Reminders have no server-side delivery: the app shows them while it is open, and the
mobile app will schedule them as local notifications on the device.

## Audio library (premium content — the main paywalled asset)

The Listen tab lists the tracks of `public.audio_tracks` that are `published`. The
catalogue holds nine tracks; the recordings live outside the repository. Fill it
from the app:

1. Grant yourself the **admin** role: insert a row into `public.user_roles`
   (`user_id` = your auth id, `role` = `'admin'`).
2. Apply the migrations (they create the private `audio` Storage bucket and the
   admin write policies).
3. Go to **/admin → Manage audio library** (or `/admin/audio`).
4. **Add a track** (title, category, length, free/Companion), then **Upload
   audio** on that row — the file goes to the `audio` bucket and its object name
   is saved to `audio_track_media.storage_path`. Per track, toggle free vs
   Companion, **Shown in Listen / Hidden** (`published`) and **AI voice**
   (`ai_voice`: Listen marks the track as read by an AI voice, which OpenAI's
   usage policy requires for its voices).

Categories: `prayer`, `scripture`, `sleep`, `worship`. Free tracks act as the
hook; the rest sit behind Companion. Licensing is your responsibility — only
upload audio you have the right to distribute.

> The bucket is private. The app plays a file through a time-limited signed URL,
> which anyone can get for a free track and only subscribers (and admins) for a
> Companion track; the catalogue rows stay readable by everyone. Uploads, edits,
> and deletes are admin-only via `has_role`.

Playback goes on with the screen locked and shows title, artwork, play/pause and 10 s
skips on the lock screen. On iOS WebKit owns Now Playing for the `<audio>` element, so the
app fills it through the page's Media Session (`navigator.mediaSession`), with
`UIBackgroundModes` `audio` and the `.playback` audio session set in `AppDelegate`. On
Android `@capgo/capacitor-media-session` runs a `mediaPlayback` foreground service while
a track plays or is paused. The iOS Simulator does not draw the lock-screen player; check
it on a device. A track always starts from the beginning. Known on iOS only: WebKit drops
about a second of sound when a paused track resumes (plain Safari does the same; Android
does not). Google Play
asks for that service in **App content → Foreground service permissions**: use case
Media playback, with a link to a short video of a user starting a track.

## Reports and blocks (user content)

People can report a Prayer Wall post, a group prayer request or a group note by someone
else, and block its author. All of it is enforced in the database
(`20261203120000_report_and_block.sql`, `20261203121000_admin_report_review.sql`):

- A report hides the item for the person who made it, at once and for good.
- Once 3 different people have open reports on an item (`private.report_hide_threshold()`),
  it is hidden for everyone except its author and admins until an admin reviews it.
- A block is one-directional: the blocker stops seeing the blocked person's posts,
  requests and notes. The blocked person is not told. Settings → Blocked users lists the
  blocks (with the name shown on the item, so an anonymous author stays anonymous).

**Reviewing reports.** In the app, an admin opens **Settings → Admin → Review reports**
(`/admin/reports`); the Admin row appears in Settings only for accounts with the admin role.
The list shows items with open reports, most reported first. **Remove** hides the item for everyone except
admins (the row is kept for the record); **Keep** closes its reports and shows it again,
except to the people who reported it or blocked its author. Every decision is stored on
the report rows (`resolution`, `resolved_by`, `resolved_at`) and removals in
`content_removals`.

**Making someone an admin.** Run in the SQL editor of the project, with the person's
account id from Authentication → Users:

```sql
INSERT INTO public.user_roles (user_id, role) VALUES ('<user id>', 'admin')
  ON CONFLICT DO NOTHING;
```

Removing the row takes the role away.
