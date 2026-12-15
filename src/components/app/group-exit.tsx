import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useBackButton } from "@/hooks/use-back-button";
import { useGroupsReturn } from "@/hooks/use-groups-return";
import { writeState, type RowState } from "@/lib/group-access";
import { groupExited } from "@/lib/group-exits";
import { Button, Card } from "./ui";

const COPY = {
  delete: {
    open: "Delete group",
    question: (name: string) => `Delete “${name}”?`,
    detail:
      "Every prayer request and response goes with it, for everyone in the group. This cannot be undone.",
    confirm: "Delete permanently",
    keep: "Keep the group",
    done: "Group deleted.",
    failed: "Couldn't delete the group",
  },
  leave: {
    open: "Leave group",
    question: (name: string) => `Leave “${name}”?`,
    detail:
      "You can come back with the join code. What you posted stays with the group, and you won't see it unless you rejoin.",
    confirm: "Leave group",
    keep: "Stay",
    done: "You left the group.",
    failed: "Couldn't leave the group",
  },
};

function deleteGroup(groupId: string) {
  return supabase.from("groups").delete().eq("id", groupId).select("id");
}

// Both filters matter: an owner may remove any member, and a person may be in many groups.
function leaveGroup(groupId: string, userId: string) {
  return supabase
    .from("group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .select("user_id");
}

/**
 * The owner's "Delete group" or a member's "Leave group", with its confirmation in place.
 * `onStale` reloads the group when nothing was deleted: it is already gone, or this person
 * may not delete it.
 */
export function GroupExit({
  group,
  userId,
  onStale,
}: {
  group: { id: string; name: string; owner_id: string };
  userId: string;
  onStale: () => Promise<RowState>;
}) {
  const backToGroups = useGroupsReturn();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  const onScreen = useRef(false);
  const isOwner = group.owner_id === userId;
  const copy = COPY[isOwner ? "delete" : "leave"];

  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  // Android back on the confirmation does what "Keep the group" or "Stay" does.
  useBackButton(() => {
    if (!busy) setConfirming(false);
  }, confirming);

  useEffect(() => {
    if (confirming) confirmRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [confirming]);

  async function exit() {
    setBusy(true);
    const { data, error } = await (isOwner ? deleteGroup(group.id) : leaveGroup(group.id, userId));
    const result = writeState(data, error);
    if (result === "done") {
      groupExited(group.id);
      toast(copy.done);
      if (onScreen.current) backToGroups();
      return;
    }
    if (result === "failed") console.error("[group] delete or leave failed", error);
    if (result === "nothing" && (await onStale()) === "gone") {
      groupExited(group.id);
    } else {
      toast.error(copy.failed, {
        description: error ? "Check your connection and try again." : "Please try again.",
      });
    }
    setBusy(false);
  }

  if (!confirming) {
    return (
      <Button
        variant={isOwner ? "destructive" : "secondary"}
        block
        onClick={() => setConfirming(true)}
      >
        {copy.open}
      </Button>
    );
  }

  return (
    <div ref={confirmRef} className="scroll-mb-[calc(8rem+var(--safe-bottom))]">
      <Card tone="sunken" className="space-y-3" role="alertdialog" aria-label={copy.open}>
        <p className="break-words text-sm font-semibold text-on-surface">
          {copy.question(group.name)}
        </p>
        <p className="text-sm text-on-surface-variant">{copy.detail}</p>
        <Button variant="destructive" block loading={busy} onClick={exit}>
          {copy.confirm}
        </Button>
        <Button variant="secondary" block disabled={busy} onClick={() => setConfirming(false)}>
          {copy.keep}
        </Button>
      </Card>
    </div>
  );
}
