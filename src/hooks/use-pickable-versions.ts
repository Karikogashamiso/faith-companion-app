import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { resolveVersionId, sortVersions, type BibleVersion } from "@/lib/bible-versions";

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

/** The user's saved default resolved to a version with text (see `resolveVersionId`). */
export function useDefaultVersionId(userId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["default-version-id", userId],
    queryFn: async (): Promise<string> => {
      const [versions, { data, error }] = await Promise.all([
        queryClient.fetchQuery(pickableVersionsQuery),
        supabase.from("profiles").select("default_version_id").eq("id", userId).maybeSingle(),
      ]);
      if (error) throw error;
      const versionId = resolveVersionId(data?.default_version_id, versions);
      if (!versionId) throw new Error("No translation has verses");
      return versionId;
    },
  });
}
