import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Whether the server says the signed-in user is an admin. One cache entry per user,
 * shared by Settings and the admin screens. `data` stays undefined while loading and
 * after an error, so callers show admin things only on an explicit `true`.
 */
export function useIsAdmin(userId: string) {
  return useQuery({
    queryKey: ["is-admin", userId],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_admin");
      if (error) {
        console.error("[admin] role check failed", error);
        throw error;
      }
      return Boolean(data);
    },
  });
}
