import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { sendQuery } from "./send-query";
import { NAMELESS } from "./shown-name";

export type GroupPerson = { name: string; sharesProgress: boolean };
export type GroupPeople = ReadonlyMap<string, GroupPerson>;

type Row = Database["public"]["Functions"]["list_group_people"]["Returns"][number];

export const UNKNOWN_PERSON: GroupPerson = { name: NAMELESS, sharesProgress: false };

export function groupPeople(rows: ReadonlyArray<Row>): GroupPeople {
  return new Map(
    rows.map((r) => [
      r.user_id,
      { name: r.display_name?.trim() || NAMELESS, sharesProgress: r.share_progress },
    ]),
  );
}

/** The people of a group the caller may see by name, or `null` when they could not be read. */
export async function loadGroupPeople(groupId: string): Promise<GroupPeople | null> {
  const rows = await sendQuery(
    "[group] loading names",
    supabase.rpc("list_group_people", { _group_id: groupId }),
  );
  return rows && groupPeople(rows);
}
