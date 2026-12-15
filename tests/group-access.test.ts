import { describe, expect, it } from "bun:test";
import { mayBeGone, NO_SESSION, rowState, writeState } from "../src/lib/group-access";
import { oneFurtherFromGroups } from "../src/hooks/use-groups-return";

const RLS = { code: "42501", message: "new row violates row-level security policy" };
const NETWORK = { code: "", message: "TypeError: Failed to fetch" };

describe("rowState", () => {
  it("finds a row that was read", () => {
    expect(rowState({ id: "g1" }, null, null)).toBe("found");
  });
  it("says gone only when there is no row and no error", () => {
    expect(rowState(null, null, null)).toBe("gone");
  });
  it("does not take a failed read for a deleted group", () => {
    expect(rowState(null, NETWORK)).toBe("failed");
    expect(rowState(null, null, NETWORK)).toBe("failed");
    expect(rowState({ id: "g1" }, null, NETWORK)).toBe("failed");
  });
  it("does not take a read without a session for a deleted group", () => {
    expect(rowState(null, NO_SESSION, null)).toBe("failed");
  });
});

describe("mayBeGone", () => {
  it("is a refusal by the access rules or a missing parent row", () => {
    expect(mayBeGone(RLS)).toBe(true);
    expect(mayBeGone({ code: "23503" })).toBe(true);
  });
  it("is not a network or any other error", () => {
    expect(mayBeGone(NETWORK)).toBe(false);
    expect(mayBeGone({ code: "23514" })).toBe(false);
    expect(mayBeGone(null)).toBe(false);
  });
});

describe("writeState", () => {
  it("is done only when rows came back", () => {
    expect(writeState([{ id: "g1" }], null)).toBe("done");
  });
  it("does not claim a blocked write that changed no rows", () => {
    expect(writeState([], null)).toBe("nothing");
    expect(writeState(null, null)).toBe("nothing");
  });
  it("is failed on an error", () => {
    expect(writeState(null, NETWORK)).toBe("failed");
  });
});

describe("oneFurtherFromGroups", () => {
  it("counts one more screen between the groups list and the next one", () => {
    expect(oneFurtherFromGroups({ groupsBack: 1 })).toEqual({ groupsBack: 2 });
  });
  it("stays unknown for a group that was not opened from the list", () => {
    expect(oneFurtherFromGroups({})).toEqual({});
  });
});
