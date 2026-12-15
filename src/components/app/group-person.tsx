import { Avatar } from "./ui";

/** Who posted and when. A long name is cut, and the time goes under it when both do not fit. */
export function AuthorLine({ name, when }: { name: string; when: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <Avatar name={name} className="h-7 w-7" />
      <span className="flex min-w-0 flex-wrap gap-x-1">
        <span className="min-w-0 max-w-full truncate">{name} ·</span>
        <span className="shrink-0">{when}</span>
      </span>
    </span>
  );
}
