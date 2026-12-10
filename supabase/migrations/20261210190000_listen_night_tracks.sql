-- The two night tracks are recorded and shown in Listen; lengths as measured on the final files.
UPDATE public.audio_tracks AS t
SET duration_seconds = v.duration_seconds,
    published = true
FROM (VALUES
  ('Sleep in His Peace',     1993),
  ('Rest — Psalms at Night', 1282),
  ('Sermon on the Mount',    1102)
) AS v (title, duration_seconds)
WHERE t.title = v.title;
