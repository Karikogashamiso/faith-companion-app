type DbError = { code?: string | null } | null | undefined;

/**
 * What a read of one row says. Row level security hides a deleted group and a group the
 * person is not in the same way: no row and no error. An error says nothing about the row.
 */
export type RowState = "found" | "gone" | "failed";

/** Without a session the server answers a visitor, who sees no groups at all. */
export const NO_SESSION = { code: "no_session" };

export function rowState(row: unknown, ...errors: DbError[]): RowState {
  if (errors.some(Boolean)) return "failed";
  return row ? "found" : "gone";
}

const ROW_LEVEL_SECURITY = "42501";
const FOREIGN_KEY = "23503";

/** A refused write that a deleted group, or leaving it on another device, would explain. */
export function mayBeGone(error: DbError): boolean {
  return error?.code === ROW_LEVEL_SECURITY || error?.code === FOREIGN_KEY;
}

/** A write that the access rules block succeeds with no rows, so the rows are the answer. */
export type WriteState = "done" | "nothing" | "failed";

export function writeState(rows: ReadonlyArray<unknown> | null, error: DbError): WriteState {
  if (error) return "failed";
  return rows && rows.length > 0 ? "done" : "nothing";
}
