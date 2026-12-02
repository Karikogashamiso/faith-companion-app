import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { callFunction } from "@/lib/api";
import { useDefaultVersionId, usePickableVersions } from "@/hooks/use-pickable-versions";
import { addRecentSearch, clearRecentSearches, loadRecentSearches } from "@/lib/recent-searches";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { Button, Card, Chip, ScreenTitle, Skeleton } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/search")({
  head: () => ({ meta: [{ title: "Search · Candlelit Word" }] }),
  component: SearchPage,
});

type Hit = {
  id: number;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  version_id?: string;
};
type Mode = "keyword" | "meaning";
type MeaningResult = {
  results: Hit[];
  mode: Mode;
  fallback: "unavailable" | "limit" | null;
};

const FALLBACK_NOTES = {
  unavailable: "Meaning search isn't available right now, so these are keyword matches.",
  limit: "You've used today's meaning searches, so these are keyword matches. It resets tomorrow.",
} as const;

async function keywordSearch(term: string, versionId: string): Promise<Hit[]> {
  const { data, error } = await supabase
    .from("verses")
    .select("id, book, chapter, verse, text, version_id")
    .eq("version_id", versionId)
    .textSearch("text", term, { config: "english", type: "websearch" })
    .limit(50);
  if (error) {
    // Fall back to a simple ILIKE; if that also fails, surface the error so the
    // UI shows "Search failed" rather than a misleading "No matches".
    const { data: d2, error: e2 } = await supabase
      .from("verses")
      .select("id, book, chapter, verse, text, version_id")
      .eq("version_id", versionId)
      .ilike("text", `%${term}%`)
      .limit(50);
    if (e2) throw e2;
    return (d2 ?? []) as Hit[];
  }
  return (data ?? []) as Hit[];
}

function SearchPage() {
  const { user } = Route.useRouteContext();
  const defaultVersion = useDefaultVersionId(user.id);
  const [q, setQ] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [mode, setMode] = useState<Mode>("keyword");
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    setRecents(loadRecentSearches());
  }, []);

  function runSearch(term: string) {
    setQ(term);
    setSubmitted(term);
    setRecents(addRecentSearch(term));
  }

  const query = useQuery({
    queryKey: ["verse-search", mode, submitted, mode === "keyword" ? defaultVersion.data : null],
    enabled:
      submitted.trim().length > 0 && (mode === "meaning" || defaultVersion.data !== undefined),
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<{ hits: Hit[]; note: string | null }> => {
      const term = submitted.trim();
      if (mode === "meaning") {
        const r = await callFunction<MeaningResult>("search-verses", { query: term });
        return { hits: r.results ?? [], note: r.fallback ? FALLBACK_NOTES[r.fallback] : null };
      }
      const versionId = defaultVersion.data;
      if (!versionId) throw new Error("No translation to search");
      return { hits: await keywordSearch(term, versionId), note: null };
    },
  });
  const hits = query.data?.hits ?? [];
  const waitsForVersion = mode === "keyword" && submitted.trim().length > 0;
  const loading = query.isFetching || (waitsForVersion && defaultVersion.isPending);
  const failed = query.isError || (waitsForVersion && defaultVersion.isError);
  const { data: versions } = usePickableVersions();
  const abbreviationById = new Map((versions ?? []).map((v) => [v.id, v.abbreviation]));

  return (
    <AppShell title="Search">
      <div className="space-y-stack-md">
        <ScreenTitle title="Search Scripture" />

        {/* Mode toggle */}
        <div
          role="radiogroup"
          aria-label="Search mode"
          className="grid grid-cols-2 gap-1 rounded-lg border border-divider-soft bg-card p-1"
        >
          {(["keyword", "meaning"] as Mode[]).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-md text-sm font-semibold transition-gentle ${
                mode === m
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <Icon name={m === "keyword" ? "search" : "auto_awesome"} className="text-base" />
              {m === "keyword" ? "Keyword" : "Meaning"}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) runSearch(q.trim());
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                mode === "keyword" ? "anxiety, love, beginning…" : "How do I deal with fear?"
              }
              className="h-12 w-full rounded-lg border border-divider-soft bg-card pl-10 pr-3 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <Button type="submit" className="h-12" loading={loading} disabled={q.trim().length === 0}>
            Search
          </Button>
        </form>

        {recents.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Recent
            </span>
            {recents.map((r) => (
              <button
                key={r}
                onClick={() => runSearch(r)}
                className="flex items-center gap-1 rounded-full border border-divider-soft bg-card px-3 py-1 text-xs text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
              >
                <Icon name="history" className="text-sm" />
                {r}
              </button>
            ))}
            <button
              onClick={() => {
                clearRecentSearches();
                setRecents([]);
              }}
              className="text-xs text-on-surface-variant underline-offset-2 hover:underline"
            >
              Clear
            </button>
          </div>
        )}

        {mode === "meaning" && (
          <p className="text-xs text-on-surface-variant">
            Meaning search finds verses that <em>express</em> your idea — even if they don't use
            your exact words.
          </p>
        )}

        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : failed ? (
          <Card className="text-center text-sm text-destructive">
            Search failed — please try again.
          </Card>
        ) : (
          <ul className="space-y-2">
            {query.data?.note && (
              <li className="text-xs text-on-surface-variant">{query.data.note}</li>
            )}
            {hits.map((h) => (
              <li key={h.id}>
                <Card padding="sm">
                  <div className="flex items-center gap-2">
                    <Chip tone="info">
                      {h.book} {h.chapter}:{h.verse}
                    </Chip>
                    {h.version_id && abbreviationById.has(h.version_id) && (
                      <span className="text-xs font-bold tracking-wider text-on-surface-variant">
                        {abbreviationById.get(h.version_id)}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-serif text-[17px] leading-relaxed text-on-surface">
                    {h.text}
                  </p>
                </Card>
              </li>
            ))}
            {submitted && hits.length === 0 && (
              <Card className="text-center text-sm text-on-surface-variant">No matches.</Card>
            )}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
