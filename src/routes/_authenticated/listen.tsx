import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useEntitlement } from "@/hooks/use-entitlement";
import { FEATURES } from "@/lib/features";
import { saveTrack, deleteTrack, getOfflineUrl, savedTrackIds } from "@/lib/audio-offline";
import { loadCachedCatalogue, saveCachedCatalogue } from "@/lib/audio-catalogue-cache";
import { deviceOffline } from "@/lib/auth/session-user";
import { resolveAudioUrl, type AudioMedia } from "@/lib/audio-source";
import {
  clearNowPlaying,
  setNowPlaying,
  setNowPlayingHandlers,
  setNowPlayingPosition,
  setNowPlayingState,
} from "@/lib/media-session";
import { PLAY_CHECK_INTERVAL_MS, stallStep } from "@/lib/playback-stall";
import { errorToast } from "@/lib/error-toast";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { Card, EmptyState, IconBadge, ScreenTitle, Skeleton } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/listen")({
  head: () => ({ meta: [{ title: "Listen · Candlelit Word" }] }),
  beforeLoad: () => {
    if (!FEATURES.listen) throw redirect({ to: "/home", replace: true });
  },
  component: Listen,
});

type Track = {
  id: string;
  title: string;
  subtitle: string | null;
  category: string;
  narrator: string | null;
  duration_seconds: number;
  is_premium: boolean;
  ai_voice: boolean;
  media: AudioMedia;
  // Resolved from media when the track is opened; signed URLs expire.
  audio_url: string | null;
};

const CATEGORIES: { key: string; label: string; icon: string }[] = [
  { key: "prayer", label: "Guided Prayer", icon: "self_improvement" },
  { key: "scripture", label: "Audio Scripture", icon: "menu_book" },
  { key: "sleep", label: "Sleep & Rest", icon: "bedtime" },
  { key: "worship", label: "Worship", icon: "music_note" },
];

function fmt(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function Listen() {
  const navigate = useNavigate();
  const { entitlement } = useEntitlement();
  const isCompanion = entitlement?.isCompanion ?? false;
  // Until the access is known, nothing is drawn as locked.
  const accessKnown = entitlement !== null;
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const player = useRef<PlayerHandle>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    void savedTrackIds().then((ids) => setSaved(new Set(ids)));
  }, []);

  useEffect(
    () => () => {
      void clearNowPlaying();
    },
    [],
  );

  async function toggleDownload(t: Track) {
    if (!t.media) return;
    if (saved.has(t.id)) {
      await deleteTrack(t.id);
      setSaved((s) => {
        const n = new Set(s);
        n.delete(t.id);
        return n;
      });
      toast("Removed download");
      return;
    }
    setDownloading(t.id);
    try {
      const url = await resolveAudioUrl(t.media);
      if (!url) {
        toast.error("Download failed", { description: "Audio is not available." });
        return;
      }
      await saveTrack(t.id, url);
      setSaved((s) => new Set(s).add(t.id));
      toast.success("Saved for offline");
    } catch (e) {
      errorToast("listen", "Download failed", e);
    } finally {
      setDownloading(null);
    }
  }

  const tracksQuery = useQuery({
    queryKey: ["audio-tracks"],
    // Runs without a network too, so the query can fall back to the saved catalogue.
    networkMode: "always",
    queryFn: async (): Promise<Track[]> => {
      const cached = loadCachedCatalogue<Track>();
      // Offline a request would wait for the token refresh to give up before failing.
      if (cached && deviceOffline()) return cached;
      const { data, error } = await supabase
        .from("audio_tracks")
        .select(
          "id, title, subtitle, category, narrator, duration_seconds, is_premium, ai_voice, media:audio_track_media(storage_path, external_url)",
        )
        .eq("published", true)
        .order("sort");
      if (error) {
        if (cached) return cached;
        throw error;
      }
      const rows = ((data ?? []) as Omit<Track, "audio_url">[]).map((t) => ({
        ...t,
        audio_url: null,
      }));
      saveCachedCatalogue(rows);
      return rows;
    },
  });

  async function onSelect(t: Track) {
    if (t.is_premium && !isCompanion) {
      if (!accessKnown) return;
      navigate({ to: "/companion" });
      return;
    }
    if (current?.id === t.id) {
      player.current?.toggle();
      return;
    }
    // A downloaded copy plays without a fresh URL, so it needs no network.
    if (saved.has(t.id)) {
      setCurrent({ ...t, audio_url: null });
      return;
    }
    try {
      setCurrent({ ...t, audio_url: await resolveAudioUrl(t.media) });
    } catch (e) {
      errorToast("listen", "Couldn't load this track", e);
    }
  }

  return (
    <AppShell title="Listen">
      <div className="space-y-stack-lg pb-24">
        <ScreenTitle
          title="Listen"
          subtitle="Guided prayer, Scripture and hymns — for the moments you'd rather close your eyes than read."
        />

        {(tracksQuery.data ?? []).some((t) => t.ai_voice) && (
          <p className="flex items-start gap-2 text-sm text-on-surface-variant">
            <Icon name="info" className="mt-0.5 shrink-0 text-base" />
            <span>
              The voice in the prayers and Scripture readings is AI-generated. The hymns are
              instrumental recordings.
            </span>
          </p>
        )}

        {tracksQuery.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : tracksQuery.isError ? (
          <EmptyState
            icon="error"
            title="Couldn't load the library"
            description="Please check your connection and try again."
          />
        ) : (tracksQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon="library_music"
            title="Audio coming soon"
            description="Guided prayer, Scripture & sleep sessions are on the way."
          />
        ) : (
          CATEGORIES.map((cat) => {
            const items = (tracksQuery.data ?? []).filter((t) => t.category === cat.key);
            if (items.length === 0) return null;
            return (
              <section key={cat.key} className="space-y-3">
                <div className="flex items-center gap-2">
                  <Icon name={cat.icon} className="text-wood-warm" />
                  <h2 className="font-serif text-2xl text-primary">{cat.label}</h2>
                </div>
                <ul className="space-y-2">
                  {items.map((t) => {
                    const locked = t.is_premium && accessKnown && !isCompanion;
                    const active = current?.id === t.id;
                    return (
                      <li
                        key={t.id}
                        className={`flex items-center gap-1 rounded-xl border bg-card pr-2 transition-colors hover:border-wood-warm ${
                          active ? "border-2 border-primary" : "border-divider-soft"
                        }`}
                      >
                        <button
                          onClick={() => void onSelect(t)}
                          className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left"
                        >
                          <IconBadge
                            name={locked ? "lock" : active && playing ? "pause" : "play_arrow"}
                            filled
                            tone="info"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate font-semibold text-primary">{t.title}</span>
                              {t.is_premium && (
                                <Icon
                                  name="diamond"
                                  filled
                                  className="shrink-0 text-xs text-wood-warm"
                                />
                              )}
                              {saved.has(t.id) && (
                                <Icon
                                  name="offline_pin"
                                  filled
                                  className="shrink-0 text-xs text-primary"
                                />
                              )}
                            </span>
                            {(t.subtitle || t.ai_voice) && (
                              <span className="block truncate text-sm text-on-surface-variant">
                                {[t.subtitle, t.ai_voice ? "AI voice" : null]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-xs text-on-surface-variant">
                            {fmt(t.duration_seconds)}
                          </span>
                        </button>
                        {isCompanion && t.media && (
                          <button
                            onClick={() => toggleDownload(t)}
                            disabled={downloading === t.id}
                            aria-label={
                              saved.has(t.id) ? "Remove download" : "Download for offline"
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:text-primary disabled:opacity-50"
                          >
                            <Icon
                              name={
                                downloading === t.id
                                  ? "progress_activity"
                                  : saved.has(t.id)
                                    ? "download_done"
                                    : "download"
                              }
                              filled={saved.has(t.id)}
                              className={downloading === t.id ? "animate-spin" : ""}
                            />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}

        {accessKnown && !isCompanion && (
          <Link to="/companion" className="block">
            <Card tone="ink" interactive className="flex items-center justify-between gap-4">
              <div>
                <p className="font-serif text-lg text-primary-foreground">
                  Unlock the full library
                </p>
                <p className="text-sm text-on-primary/90">
                  Every guided prayer, Scripture reading and hymn
                </p>
              </div>
              <Icon name="diamond" filled className="text-2xl text-primary-foreground" />
            </Card>
          </Link>
        )}
      </div>

      {current && (
        <Player
          key={current.id}
          ref={player}
          track={current}
          onPlayingChange={setPlaying}
          onClose={() => {
            setPlaying(false);
            setCurrent(null);
            void clearNowPlaying();
          }}
        />
      )}
    </AppShell>
  );
}

type PlayerHandle = { toggle: () => void };

const SKIP_SECONDS = 10;

type PlayStatus = "paused" | "starting" | "playing";

function Player({
  ref,
  track,
  onPlayingChange,
  onClose,
}: {
  ref: Ref<PlayerHandle>;
  track: Track;
  onPlayingChange: (playing: boolean) => void;
  onClose: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState<PlayStatus>("paused");
  const playing = status === "playing";
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(track.duration_seconds);
  // undefined until the offline lookup settles, so a downloaded track never starts from the network.
  const [srcUrl, setSrcUrl] = useState<string | null | undefined>(undefined);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const retried = useRef(false);
  const resumeAt = useRef<number | null>(null);
  const playRequest = useRef(0);
  // Where and when the current play request started; cleared once the position moves.
  const startFrom = useRef<{ time: number; at: number } | null>(null);
  const reloaded = useRef(false);

  const storagePath = track.media?.storage_path ?? null;
  const externalUrl = track.media?.external_url ?? null;

  // Prefer an offline copy if the user downloaded this track.
  useEffect(() => {
    let cancelled = false;
    let objUrl: string | null = null;
    void getOfflineUrl(track.id).then(async (url) => {
      if (cancelled) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (url) {
        objUrl = url;
        setSrcUrl(url);
        return;
      }
      // A track picked as downloaded comes without a URL; if its copy is gone, stream it.
      if (track.audio_url || !(storagePath || externalUrl) || deviceOffline()) {
        setSrcUrl(track.audio_url ?? null);
        return;
      }
      try {
        const signed = await resolveAudioUrl({
          storage_path: storagePath,
          external_url: externalUrl,
        });
        if (!cancelled) setSrcUrl(signed);
      } catch (err) {
        console.error("[listen] resolveAudioUrl failed", err);
        if (!cancelled) setSrcUrl(null);
      }
    });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [track.id, track.audio_url, storagePath, externalUrl]);

  async function onAudioError(el: HTMLAudioElement) {
    console.error("[listen] audio failed", el.error);
    if (!retried.current && track.media && srcUrl && !srcUrl.startsWith("blob:")) {
      retried.current = true;
      try {
        const url = await resolveAudioUrl(track.media);
        if (url) {
          resumeAt.current = el.currentTime;
          setSrcUrl(url);
          return;
        }
      } catch (err) {
        console.error("[listen] resolveAudioUrl failed", err);
      }
    }
    setStatus("paused");
    toast.error("Couldn't play this track", {
      description: srcUrl?.startsWith("blob:")
        ? "The downloaded copy could not be played. Remove the download and save it again."
        : "Please check your connection and try again.",
    });
  }

  function commitSeek() {
    if (dragPos === null) return;
    if (audioRef.current) audioRef.current.currentTime = dragPos;
    setPos(dragPos);
    setDragPos(null);
  }

  function resume() {
    const el = audioRef.current;
    if (!el) return;
    const request = ++playRequest.current;
    void el.play().catch((err) => {
      console.error("play failed", err);
      if (request === playRequest.current) setStatus("paused");
    });
  }

  function toggle() {
    const el = audioRef.current;
    if (!el || !srcUrl) return;
    if (el.paused) resume();
    else el.pause();
  }

  function awaitSound(el: HTMLAudioElement) {
    startFrom.current = { time: el.currentTime, at: Date.now() };
    setStatus("starting");
  }

  // The icon shows pause only once the position moves: play() can be accepted and still stay
  // silent, which iOS does with a Play queued while the app was suspended.
  useEffect(() => {
    if (status !== "starting") return;
    const timer = setInterval(() => {
      const el = audioRef.current;
      const from = startFrom.current;
      if (!el || !from) return;
      const step = stallStep(Date.now() - from.at, el.readyState, reloaded.current);
      if (step === "wait") return;
      if (step === "reload") {
        console.warn("[listen] no sound after play(), reloading the track");
        reloaded.current = true;
        resumeAt.current = el.currentTime;
        startFrom.current = { time: el.currentTime, at: Date.now() };
        el.load();
        resume();
        return;
      }
      console.warn("[listen] no sound after reloading, giving up");
      reloaded.current = false;
      startFrom.current = null;
      el.pause();
      setStatus("paused");
    }, PLAY_CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [status]);

  // Not the autoplay attribute: after the app has been in the background iOS can skip it
  // without an error, while play() still starts the track.
  useEffect(() => {
    if (srcUrl) resume();
  }, [srcUrl]);

  useImperativeHandle(ref, () => ({ toggle }));

  useEffect(() => onPlayingChange(playing), [playing, onPlayingChange]);

  const started = useRef(false);

  function reportPosition(el: HTMLAudioElement) {
    void setNowPlayingPosition(Number.isFinite(el.duration) ? el.duration : dur, el.currentTime);
  }

  useEffect(() => {
    void setNowPlaying({
      title: track.title,
      artist: track.ai_voice ? "Candlelit Word · AI voice" : "Candlelit Word",
    });
    const seekTo = (time: number) => {
      const el = audioRef.current;
      if (!el) return;
      const max = Number.isFinite(el.duration) ? el.duration : track.duration_seconds;
      el.currentTime = Math.max(0, Math.min(max, time));
      setPos(el.currentTime);
    };
    void setNowPlayingHandlers({
      play: resume,
      pause: () => audioRef.current?.pause(),
      seekbackward: () => seekTo((audioRef.current?.currentTime ?? 0) - SKIP_SECONDS),
      seekforward: () => seekTo((audioRef.current?.currentTime ?? 0) + SKIP_SECONDS),
      seekto: (time) => {
        if (time !== null) seekTo(time);
      },
    });
  }, [track.id, track.title, track.ai_voice, track.duration_seconds]);

  // The controls appear with the first play, not when the player opens.
  useEffect(() => {
    if (playing) started.current = true;
    if (started.current) void setNowPlayingState(playing ? "playing" : "paused");
  }, [playing]);

  return (
    <div className="fixed inset-x-0 bottom-[calc(4.25rem+var(--safe-bottom))] z-40 border-t border-divider-soft bg-scripture-cream/95 backdrop-blur-md">
      <div className="mx-auto w-full max-w-[720px] px-margin-mobile py-3">
        {srcUrl && (
          <audio
            ref={audioRef}
            src={srcUrl}
            onPlay={(e) => awaitSound(e.currentTarget)}
            onWaiting={(e) => {
              if (!e.currentTarget.paused) awaitSound(e.currentTarget);
            }}
            onPlaying={(e) => reportPosition(e.currentTarget)}
            onPause={(e) => {
              startFrom.current = null;
              reloaded.current = false;
              setStatus("paused");
              reportPosition(e.currentTarget);
            }}
            onSeeking={(e) => {
              if (startFrom.current) startFrom.current.time = e.currentTarget.currentTime;
            }}
            onSeeked={(e) => reportPosition(e.currentTarget)}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              setPos(el.currentTime);
              const from = startFrom.current;
              if (from && !el.paused && el.currentTime > from.time) {
                startFrom.current = null;
                reloaded.current = false;
                setStatus("playing");
              }
            }}
            onLoadedMetadata={(e) => {
              if (Number.isFinite(e.currentTarget.duration)) setDur(e.currentTarget.duration);
              if (resumeAt.current !== null) {
                e.currentTarget.currentTime = resumeAt.current;
                resumeAt.current = null;
              }
            }}
            onEnded={() => setStatus("paused")}
            onError={(e) => void onAudioError(e.currentTarget)}
          />
        )}
        <div className="flex items-center gap-3">
          <button
            onClick={toggle}
            disabled={!srcUrl}
            aria-label={status === "paused" ? "Play" : "Pause"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary disabled:opacity-40"
          >
            <Icon
              name={status === "starting" ? "progress_activity" : playing ? "pause" : "play_arrow"}
              filled
              className={status === "starting" ? "animate-spin" : ""}
            />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-primary">{track.title}</p>
            {track.ai_voice && (
              <p className="text-[11px] text-on-surface-variant">AI-generated voice</p>
            )}
            {srcUrl !== null ? (
              <div className="mt-1 flex items-center gap-2">
                <span className="w-9 text-[11px] tabular-nums text-on-surface-variant">
                  {fmt(dragPos ?? pos)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={dur || track.duration_seconds || 1}
                  value={dragPos ?? pos}
                  onChange={(e) => setDragPos(Number(e.target.value))}
                  onPointerUp={commitSeek}
                  onKeyUp={commitSeek}
                  onPointerCancel={() => setDragPos(null)}
                  onBlur={() => setDragPos(null)}
                  className="h-1 flex-1 accent-wood-warm"
                />
                <span className="w-9 text-right text-[11px] tabular-nums text-on-surface-variant">
                  {fmt(dur || track.duration_seconds)}
                </span>
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant">
                Audio coming soon — content is being added.
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close player"
            className="-mt-1 flex h-9 w-9 shrink-0 self-start items-center justify-center rounded-full text-on-surface-variant hover:text-primary"
          >
            <Icon name="close" />
          </button>
        </div>
      </div>
    </div>
  );
}
