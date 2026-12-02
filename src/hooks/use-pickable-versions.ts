import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sortVersions, type BibleVersion } from "@/lib/bible-versions";

/** Translations a user may pick: those with verse text, in display order. */
export async function fetchPickableVersions(): Promise<BibleVersion[]> {
  const { data, error } = await supabase.rpc("versions_with_content");
  if (error) throw error;
  return sortVersions(
    (data ?? []).map(({ id, name, abbreviation }) => ({ id, name, abbreviation })),
  );
}

export const pickableVersionsQuery = queryOptions({
  queryKey: ["pickable-versions"],
  queryFn: fetchPickableVersions,
  staleTime: 60 * 60 * 1000,
});

export function usePickableVersions() {
  return useQuery(pickableVersionsQuery);
}
