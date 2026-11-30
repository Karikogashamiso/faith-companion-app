import { supabase } from "@/integrations/supabase/client";

// Row of public.audio_track_media. RLS returns it only for free tracks, subscribers
// and admins, so a null here means "no audio yet" or "locked".
export type AudioMedia = {
  storage_path: string | null;
  external_url: string | null;
} | null;

// Long enough for a full sleep session started right after the tap.
const SIGNED_URL_TTL_SECONDS = 4 * 60 * 60;

/** Playable URL for a track's media: a signed URL for the private bucket, or the external URL. */
export async function resolveAudioUrl(media: AudioMedia): Promise<string | null> {
  if (!media) return null;
  if (media.external_url) return media.external_url;
  if (!media.storage_path) return null;
  const { data, error } = await supabase.storage
    .from("audio")
    .createSignedUrl(media.storage_path, SIGNED_URL_TTL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}
