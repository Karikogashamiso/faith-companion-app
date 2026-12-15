import { describe, expect, it } from "bun:test";
import { exitsSoFar, groupExited, onGroupExit, withoutExited } from "../src/lib/group-exits";

const rows = (...ids: string[]) => ids.map((id) => ({ id }));

describe("groups deleted or left", () => {
  it("go from a list that was read before the answer", () => {
    const read = exitsSoFar();
    expect(withoutExited(rows("a", "b"), read)).toEqual(rows("a", "b"));
    groupExited("a");
    expect(withoutExited(rows("a", "b"), read)).toEqual(rows("b"));
  });

  it("stay away when an older read finishes later", () => {
    const older = exitsSoFar();
    groupExited("c");
    const newer = exitsSoFar();
    expect(withoutExited(rows("d"), newer)).toEqual(rows("d"));
    expect(withoutExited(rows("c", "d"), older)).toEqual(rows("d"));
  });

  it("are back in a read made after joining again", () => {
    groupExited("e");
    expect(withoutExited(rows("e"), exitsSoFar())).toEqual(rows("e"));
  });

  it("tell the open list, until it is closed", () => {
    let told = 0;
    const stop = onGroupExit(() => told++);
    groupExited("f");
    stop();
    groupExited("g");
    expect(told).toBe(1);
  });
});
