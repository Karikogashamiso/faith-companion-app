import { useBackButton } from "@/hooks/use-back-button";
import { useGroupsReturn } from "@/hooks/use-groups-return";
import { AppShell, type BackTarget } from "./app-shell";
import { Button, EmptyState } from "./ui";

/**
 * A group that was deleted, or that this person left or never joined: the server does not
 * tell these apart. Every way back goes to the groups list, past the group's other screens.
 */
export function GroupGone({ title }: { title: string }) {
  const backToGroups = useGroupsReturn();
  useBackButton(backToGroups);
  return (
    <AppShell title={title} backTo={{ to: "/groups" }} onBack={backToGroups}>
      <EmptyState
        icon="group_off"
        title="This group is no longer available"
        description="It was deleted, or you're not a member of it."
        action={
          <Button variant="secondary" onClick={backToGroups}>
            Back to groups
          </Button>
        }
      />
    </AppShell>
  );
}

/** The server could not be reached, which says nothing about what is there. */
export function LoadFailedCard({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <EmptyState
      icon="cloud_off"
      title={title}
      description="Check your connection and try again."
      action={
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}

export function LoadFailed({
  title,
  description,
  backTo,
  onRetry,
}: {
  title: string;
  description: string;
  backTo: BackTarget;
  onRetry: () => void;
}) {
  return (
    <AppShell title={title} backTo={backTo}>
      <LoadFailedCard title={description} onRetry={onRetry} />
    </AppShell>
  );
}
