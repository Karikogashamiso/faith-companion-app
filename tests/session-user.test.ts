import { describe, expect, it, spyOn } from "bun:test";
import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  createClient,
  type User,
} from "@supabase/supabase-js";
import {
  sessionStorageKey,
  sessionUsers,
  userFromStoredSession,
  type SessionSource,
} from "../src/lib/auth/session-user";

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

const serverUser = { id: "server-user" } as User;
const storedRaw = stored({ refresh_token: "r", user: { id: "stored-user" } });

type Answer = { user?: User | null; session?: { user: User } | null; error?: Error | null };

function source(
  answer: Answer | "never",
  options: { offline?: boolean; session?: Answer | "never" } = {},
) {
  const calls = { getUser: 0, getSession: 0 };
  const reply = (a: Answer | "never", data: object) =>
    a === "never" ? new Promise(() => {}) : Promise.resolve({ data, error: a.error ?? null });
  const sessionAnswer = options.session ?? { session: null, error: null };
  const src: SessionSource = {
    auth: () =>
      ({
        getUser: () => {
          calls.getUser++;
          return reply(answer, { user: answer === "never" ? null : (answer.user ?? null) });
        },
        getSession: () => {
          calls.getSession++;
          return reply(sessionAnswer, {
            session: sessionAnswer === "never" ? null : (sessionAnswer.session ?? null),
          });
        },
      }) as unknown as ReturnType<SessionSource["auth"]>,
    readStored: () => storedRaw,
    offline: () => options.offline ?? false,
    timeoutMs: 20,
  };
  return { users: sessionUsers(src), calls };
}

describe("signedInUser", () => {
  it("gives the user the server confirms", async () => {
    const { users } = source({ user: serverUser });
    expect((await users.signedInUser())?.id).toBe("server-user");
  });

  it("gives the stored user on a network error", async () => {
    const { users } = source(
      { error: new AuthRetryableFetchError("Failed to fetch", 0) },
      { session: { error: new AuthRetryableFetchError("Failed to fetch", 0) } },
    );
    expect((await users.signedInUser())?.id).toBe("stored-user");
  });

  it("gives nothing when the server refuses the session", async () => {
    const { users } = source({ error: new AuthApiError("invalid JWT", 403, "bad_jwt") });
    expect(await users.signedInUser()).toBeNull();
  });

  it("gives nothing when the session was removed", async () => {
    const { users } = source({ error: new AuthSessionMissingError() });
    expect(await users.signedInUser()).toBeNull();
  });

  it("gives the stored user without asking the server when the device is offline", async () => {
    const { users, calls } = source({ user: serverUser }, { offline: true });
    expect((await users.signedInUser())?.id).toBe("stored-user");
    expect(calls).toEqual({ getUser: 0, getSession: 0 });
  });

  it("gives the stored user when the server does not answer in time", async () => {
    const { users } = source("never");
    expect((await users.signedInUser())?.id).toBe("stored-user");
  });
});

describe("storedSessionUser", () => {
  it("gives the user of the current session", async () => {
    const { users } = source({}, { session: { session: { user: serverUser } } });
    expect((await users.storedSessionUser())?.id).toBe("server-user");
  });

  it("gives the stored user when reading the session does not finish in time", async () => {
    const { users } = source({}, { session: "never" });
    expect((await users.storedSessionUser())?.id).toBe("stored-user");
  });

  it("gives nothing without a session", async () => {
    const { users } = source({});
    expect(await users.storedSessionUser()).toBeNull();
  });
});

describe("sessionStorageKey", () => {
  it("reads the key supabase-js stores the session under", () => {
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const hosted = createClient("https://abcdefghijklmnop.supabase.co", "key", options);
    const local = createClient("http://127.0.0.1:54321", "key", options);
    expect(sessionStorageKey(hosted.auth)).toBe("sb-abcdefghijklmnop-auth-token");
    expect(sessionStorageKey(local.auth)).toBe("sb-127-auth-token");
  });

  it("logs and gives nothing when the key is missing", () => {
    const logged = spyOn(console, "error").mockImplementation(() => {});
    expect(sessionStorageKey({})).toBeNull();
    expect(sessionStorageKey({ storageKey: 1 })).toBeNull();
    expect(logged).toHaveBeenCalledTimes(2);
    logged.mockRestore();
  });
});
