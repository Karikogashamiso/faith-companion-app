/**
 * The groups this person deleted or left, so that a list read before the server's answer
 * does not show them. A read that starts after the answer is right by itself, so a group
 * joined again is back in the list.
 */
let exits = 0;
const exitOf = new Map<string, number>();
const listeners = new Set<() => void>();

export function groupExited(groupId: string): void {
  exitOf.set(groupId, ++exits);
  listeners.forEach((listener) => listener());
}

/** Taken when a read of the groups starts, and given to `withoutExited` with its rows. */
export function exitsSoFar(): number {
  return exits;
}

export function withoutExited<T extends { id: string }>(rows: T[], exitsAtRead: number): T[] {
  return rows.filter((row) => (exitOf.get(row.id) ?? 0) <= exitsAtRead);
}

export function onGroupExit(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
