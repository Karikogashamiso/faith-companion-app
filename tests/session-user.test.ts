import { describe, expect, it } from "bun:test";
import { userFromStoredSession } from "../src/lib/auth/session-user";

const stored = (session: unknown) => JSON.stringify(session);

describe("userFromStoredSession", () => {
  it("gives the user of a stored session, expired access token or not", () => {
    const user = userFromStoredSession(
      stored({
        access_token: "a",
        refresh_token: "r",
        expires_at: 1,
        user: { id: "u1", email: "one@example.test" },
      }),
    );
    expect(user?.id).toBe("u1");
  });

  it("gives nothing without a stored session", () => {
    expect(userFromStoredSession(null)).toBeNull();
    expect(userFromStoredSession("")).toBeNull();
    expect(userFromStoredSession("null")).toBeNull();
  });

  it("gives nothing for something that is not a session", () => {
    expect(userFromStoredSession("{not json")).toBeNull();
    expect(userFromStoredSession(stored({ user: { id: "u1" } }))).toBeNull();
    expect(userFromStoredSession(stored({ refresh_token: "", user: { id: "u1" } }))).toBeNull();
    expect(userFromStoredSession(stored({ refresh_token: "r" }))).toBeNull();
    expect(userFromStoredSession(stored({ refresh_token: "r", user: { id: 7 } }))).toBeNull();
  });
});
