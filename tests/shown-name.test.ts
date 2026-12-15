import { describe, expect, it } from "bun:test";
import { groupPeople } from "../src/lib/group-people";
import { nameInitial, NAMELESS } from "../src/lib/shown-name";

describe("nameInitial", () => {
  it("is the first letter, in upper case", () => {
    expect(nameInitial("anna")).toBe("A");
    expect(nameInitial("  ruth")).toBe("R");
    expect(nameInitial("емма")).toBe("Е");
    expect(nameInitial("éva")).toBe("É");
    expect(nameInitial("éva")).toBe("É");
    expect(nameInitial("אנה")).toBe("א");
    expect(nameInitial("美香")).toBe("美");
  });
  it("keeps an emoji whole", () => {
    expect(nameInitial("🕊️ Grace")).toBe("🕊️");
    expect(nameInitial("👩‍👧‍👦 Family")).toBe("👩‍👧‍👦");
    expect(nameInitial("🇺🇦 Olena")).toBe("🇺🇦");
  });
  it("has something to show for an empty name", () => {
    expect(nameInitial("")).toBe("?");
    expect(nameInitial("   ")).toBe("?");
  });
});

describe("groupPeople", () => {
  const row = (user_id: string, display_name: string | null, share_progress = false) =>
    ({ user_id, display_name, share_progress }) as Parameters<typeof groupPeople>[0][number];

  it("finds a person by id", () => {
    const people = groupPeople([row("a", "Anna", true), row("b", "Ben")]);
    expect(people.get("a")).toEqual({ name: "Anna", sharesProgress: true });
    expect(people.get("b")).toEqual({ name: "Ben", sharesProgress: false });
    expect(people.get("c")).toBeUndefined();
  });
  it("calls a person without a name a member", () => {
    expect(groupPeople([row("a", null)]).get("a")?.name).toBe(NAMELESS);
    expect(groupPeople([row("a", " ")]).get("a")?.name).toBe(NAMELESS);
  });
});
