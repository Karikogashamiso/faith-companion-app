import { useCallback, useState } from "react";
import { loadGroupPeople, UNKNOWN_PERSON, type GroupPeople } from "@/lib/group-people";

/**
 * Names in a group. They load apart from the screen's own data: without them everyone is
 * "Member" and the screen still works. A failed reload keeps the names already shown.
 */
export function useGroupPeople(groupId: string) {
  const [people, setPeople] = useState<GroupPeople>(new Map());

  const loadPeople = useCallback(async () => {
    const loaded = await loadGroupPeople(groupId);
    if (loaded) setPeople(loaded);
  }, [groupId]);

  return { personOf: (userId: string) => people.get(userId) ?? UNKNOWN_PERSON, loadPeople };
}
