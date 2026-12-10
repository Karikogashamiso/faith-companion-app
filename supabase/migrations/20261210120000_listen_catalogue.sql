-- Listen catalogue for the recorded tracks.
-- ai_voice: the track is read by an AI voice; the app tells the listener so.
-- published: the track is shown in Listen; off while its recording is not made yet.
ALTER TABLE public.audio_tracks
  ADD COLUMN ai_voice boolean NOT NULL DEFAULT false,
  ADD COLUMN published boolean NOT NULL DEFAULT true;

-- Rows are matched by the seed titles: their ids are random per database.
UPDATE public.audio_tracks AS t
SET title = v.new_title,
    duration_seconds = v.duration_seconds,
    ai_voice = v.ai_voice,
    published = v.published,
    narrator = NULL
FROM (VALUES
  ('Morning Examen',          'Morning Examen',            399,  true,  true),
  ('Psalm 23 — Read Aloud',   'Psalm 23 — Read Aloud',     81,   true,  true),
  ('Evening Compline',        'Evening Compline',          486,  true,  true),
  ('Be Still — 10 min',       'Be Still',                  607,  true,  true),
  ('Sermon on the Mount',     'Sermon on the Mount',       1104, true,  true),
  ('Sleep in His Peace',      'Sleep in His Peace',        2400, true,  false),
  ('Rest — Psalms at Night',  'Rest — Psalms at Night',    1800, true,  false),
  ('Be Thou My Vision',       'Be Thou My Vision',         394,  false, true),
  ('Great Is Thy Faithfulness', 'Great Is Thy Faithfulness', 189, false, true)
) AS v (old_title, new_title, duration_seconds, ai_voice, published)
WHERE t.title = v.old_title;
