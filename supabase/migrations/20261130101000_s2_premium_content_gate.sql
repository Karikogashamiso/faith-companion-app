-- S2: premium audio sources, premium audio files and premium plan days are readable
-- only by subscribers. The catalogue rows (title, is_premium) stay public.

CREATE OR REPLACE FUNCTION private.is_companion(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.entitlements e
    WHERE e.user_id = _user_id
      AND e.tier IN ('companion', 'companion_gift')
      AND (e.expires_at IS NULL OR e.expires_at > now())
  )
$$;
REVOKE ALL ON FUNCTION private.is_companion(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_companion(uuid) TO authenticated, service_role;

-- Audio source moves out of the public catalogue row; RLS cannot hide a single column.
CREATE TABLE public.audio_track_media (
  track_id uuid PRIMARY KEY REFERENCES public.audio_tracks(id) ON DELETE CASCADE,
  storage_path text,   -- object name in the private 'audio' bucket
  external_url text,   -- absolute URL for audio hosted elsewhere
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audio_track_media_one_source CHECK (num_nonnulls(storage_path, external_url) = 1)
);
CREATE INDEX audio_track_media_storage_path_idx ON public.audio_track_media (storage_path);
CREATE TRIGGER audio_track_media_touch BEFORE UPDATE ON public.audio_track_media
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

REVOKE ALL ON public.audio_track_media FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audio_track_media TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.audio_track_media TO authenticated;
GRANT ALL ON public.audio_track_media TO service_role;
ALTER TABLE public.audio_track_media ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone reads free track media" ON public.audio_track_media
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.audio_tracks t WHERE t.id = track_id AND NOT t.is_premium));
CREATE POLICY "subscribers read premium track media" ON public.audio_track_media
  FOR SELECT TO authenticated
  USING (private.is_companion(auth.uid()));
CREATE POLICY "admins manage track media" ON public.audio_track_media
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'))
  WITH CHECK (private.has_role(auth.uid(), 'admin'));

-- Public bucket URLs written by the old admin page become storage paths.
INSERT INTO public.audio_track_media (track_id, storage_path, external_url)
SELECT id,
       substring(audio_url FROM '/storage/v1/object/public/audio/([^?#]+)'),
       CASE WHEN audio_url ~ '/storage/v1/object/public/audio/' THEN NULL ELSE audio_url END
FROM public.audio_tracks
WHERE audio_url IS NOT NULL AND btrim(audio_url) <> '';

ALTER TABLE public.audio_tracks DROP COLUMN audio_url;

-- Private bucket: objects are fetched with signed URLs, which Storage issues only when
-- the SELECT policy passes. The subquery is filtered by the audio_track_media policies.
UPDATE storage.buckets SET public = false WHERE id = 'audio';

DROP POLICY IF EXISTS "public reads audio bucket" ON storage.objects;
CREATE POLICY "read audio of playable tracks" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'audio'
    AND EXISTS (SELECT 1 FROM public.audio_track_media m WHERE m.storage_path = objects.name)
  );
CREATE POLICY "admins read audio" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'audio' AND private.has_role(auth.uid(), 'admin'));

-- Days of premium plans only for subscribers; admins keep access through their ALL policy.
ALTER POLICY "anyone signed in reads plan_days" ON public.plan_days
  USING (EXISTS (
    SELECT 1 FROM public.reading_plans p
    WHERE p.id = plan_id AND (NOT p.is_premium OR private.is_companion(auth.uid()))
  ));
