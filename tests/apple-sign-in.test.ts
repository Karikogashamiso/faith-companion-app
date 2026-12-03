import { afterAll, beforeAll, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  APPLE_DEFAULT_BASE_URL,
  AppleApiError,
  appleClientSecret,
  appleSubjects,
  exchangeAppleCode,
  readAppleConfig,
  revokeAppleToken,
  type AppleConfig,
} from "../supabase/functions/_shared/apple.ts";
import {
  deleteAccount,
  type DeletionSteps,
} from "../supabase/functions/delete-account/deletion.ts";
import { createAppleStandin, newStandinKey } from "../scripts/apple-standin.ts";

const CLIENT_ID = "com.candlelitwordbible.app";
const standin = createAppleStandin();
let server: ReturnType<typeof Bun.serve>;
let config: AppleConfig;

beforeAll(async () => {
  server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: standin.fetch });
  config = {
    teamId: "TEAM123456",
    keyId: "KEY1234567",
    privateKey: await newStandinKey(),
    clientId: CLIENT_ID,
    baseUrl: `http://127.0.0.1:${server.port}`,
  };
});

afterAll(() => {
  server.stop(true);
});

beforeEach(() => {
  standin.stats.exchanged.length = 0;
  standin.stats.revoked.length = 0;
  standin.stats.failing = false;
});

function decode(segment: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

describe("readAppleConfig", () => {
  const env: Record<string, string> = {
    APPLE_TEAM_ID: "TEAM123456",
    APPLE_KEY_ID: "KEY1234567",
    APPLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----",
    APPLE_CLIENT_ID: CLIENT_ID,
  };

  it("reads the secrets, restores line breaks and defaults to Apple's server", () => {
    const read = readAppleConfig((name) => env[name]);
    expect(read).toEqual({
      teamId: "TEAM123456",
      keyId: "KEY1234567",
      privateKey: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
      clientId: CLIENT_ID,
      baseUrl: APPLE_DEFAULT_BASE_URL,
    });
  });

  it("takes a stand-in address without its trailing slash", () => {
    const read = readAppleConfig(
      (name) => ({ ...env, APPLE_API_BASE_URL: "http://host.docker.internal:4331/" })[name],
    );
    expect(read?.baseUrl).toBe("http://host.docker.internal:4331");
  });

  it("is null while any required secret is missing", () => {
    for (const name of Object.keys(env)) {
      expect(readAppleConfig((n) => (n === name ? " " : env[n]))).toBeNull();
    }
  });
});

describe("appleClientSecret", () => {
  it("is an ES256 JWT with the claims Apple asks for, valid for a few minutes", async () => {
    const secret = await appleClientSecret(config, 1_800_000_000);
    const [header, claims] = secret.split(".").slice(0, 2).map(decode);
    expect(header).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(claims).toEqual({
      iss: "TEAM123456",
      iat: 1_800_000_000,
      exp: 1_800_000_300,
      aud: "https://appleid.apple.com",
      sub: CLIENT_ID,
    });
  });

  it("is signed by the configured key", async () => {
    const secret = await appleClientSecret(config);
    const [h, c, s] = secret.split(".");
    const der = Buffer.from(config.privateKey.replace(/-----[A-Z ]+-----|\s/g, ""), "base64");
    const privateKey = await crypto.subtle.importKey(
      "pkcs8",
      der,
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign"],
    );
    const jwk = await crypto.subtle.exportKey("jwk", privateKey);
    const publicKey = await crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      Buffer.from(s, "base64url"),
      new TextEncoder().encode(`${h}.${c}`),
    );
    expect(valid).toBe(true);
  });
});

describe("exchangeAppleCode", () => {
  it("returns the refresh token and the Apple user id", async () => {
    const tokens = await exchangeAppleCode(config, "standin-code:001234.abcd.5678");
    expect(tokens.subject).toBe("001234.abcd.5678");
    expect(tokens.refreshToken).toStartWith("standin-refresh-");
    expect(standin.stats.exchanged).toEqual(["standin-code:001234.abcd.5678"]);
  });

  it("sends the form Apple documents, without a redirect_uri", async () => {
    let sent: URLSearchParams | undefined;
    const capture: typeof fetch = async (input, init) => {
      sent = new URLSearchParams(String(init?.body));
      return standin.fetch(new Request(String(input), init));
    };
    await exchangeAppleCode(config, "standin-code:sub-1", capture);
    expect([...(sent?.keys() ?? [])].sort()).toEqual([
      "client_id",
      "client_secret",
      "code",
      "grant_type",
    ]);
    expect(sent?.get("grant_type")).toBe("authorization_code");
  });

  it("names Apple's error for a used or expired code", async () => {
    const error = await exchangeAppleCode(config, "standin-expired").catch((e) => e);
    expect(error).toBeInstanceOf(AppleApiError);
    expect(error).toMatchObject({ status: 400, appleError: "invalid_grant" });
  });

  it("is refused with a secret for another client", async () => {
    const error = await exchangeAppleCode(
      { ...config, clientId: "com.example.other" },
      "standin-code:sub-1",
      (input, init) => {
        const body = new URLSearchParams(String(init?.body));
        body.set("client_id", CLIENT_ID);
        return standin.fetch(new Request(String(input), { ...init, body }));
      },
    ).catch((e) => e);
    expect(error).toMatchObject({ status: 400, appleError: "invalid_client" });
  });
});

describe("revokeAppleToken", () => {
  it("revokes the refresh token", async () => {
    await revokeAppleToken(config, "standin-refresh-1");
    expect(standin.stats.revoked).toEqual(["standin-refresh-1"]);
  });

  it("fails when Apple refuses or cannot be reached", async () => {
    standin.stats.failing = true;
    const refused = await revokeAppleToken(config, "standin-refresh-2").catch((e) => e);
    expect(refused).toMatchObject({ name: "AppleApiError", status: 503 });

    const closed = Bun.serve({ port: 0, fetch: () => new Response() });
    const deadUrl = `http://127.0.0.1:${closed.port}`;
    closed.stop(true);
    const unreachable = await revokeAppleToken({ ...config, baseUrl: deadUrl }, "t").catch(
      (e) => e,
    );
    expect(unreachable).toMatchObject({ name: "AppleApiError", status: 0 });
  });
});

describe("appleSubjects", () => {
  it("reads the Apple user ids of the account's Apple identities only", () => {
    expect(
      appleSubjects([
        { provider: "email", id: "u-1", identity_data: { sub: "u-1" } },
        { provider: "apple", id: "001.a.2", identity_data: { sub: "001.a.2" } },
        { provider: "apple", provider_id: "003.b.4" },
      ]),
    ).toEqual(["001.a.2", "003.b.4"]);
    expect(appleSubjects(undefined)).toEqual([]);
  });
});

describe("deleteAccount", () => {
  function steps(overrides: Partial<DeletionSteps> = {}) {
    const calls: string[] = [];
    const all: DeletionSteps = {
      loadAppleToken: async (id) => {
        calls.push(`load ${id}`);
        return "refresh-1";
      },
      revokeAppleToken: async (token) => {
        calls.push(`revoke ${token}`);
      },
      deleteUser: async (id) => {
        calls.push(`delete ${id}`);
      },
      ...overrides,
    };
    return { calls, all };
  }

  it("revokes the Apple token before deleting the user", async () => {
    const { calls, all } = steps();
    expect(await deleteAccount("u-1", all)).toEqual({ apple: "revoked" });
    expect(calls).toEqual(["load u-1", "revoke refresh-1", "delete u-1"]);
  });

  it("revokes through the stand-in and then deletes", async () => {
    const { calls, all } = steps({
      revokeAppleToken: async (token) => {
        await revokeAppleToken(config, token);
        calls.push(`revoked at Apple: ${standin.stats.revoked.join()}`);
      },
    });
    await deleteAccount("u-1", all);
    expect(calls).toEqual(["load u-1", "revoked at Apple: refresh-1", "delete u-1"]);
  });

  it("deletes without a revocation when there is no token", async () => {
    const { calls, all } = steps({ loadAppleToken: async () => null });
    expect(await deleteAccount("u-1", all)).toEqual({ apple: "none" });
    expect(calls).toEqual(["delete u-1"]);
  });

  it("still deletes when Apple fails, the secrets are missing or the token cannot be read", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const failing = steps({
        revokeAppleToken: async () => {
          throw new AppleApiError("Apple /auth/revoke answered 503", 503);
        },
      });
      expect(await deleteAccount("u-1", failing.all)).toEqual({ apple: "failed" });
      expect(failing.calls).toEqual(["load u-1", "delete u-1"]);

      const unconfigured = steps({ revokeAppleToken: null });
      expect(await deleteAccount("u-1", unconfigured.all)).toEqual({ apple: "not_configured" });
      expect(unconfigured.calls).toEqual(["load u-1", "delete u-1"]);

      const unreadable = steps({
        loadAppleToken: async () => {
          throw new Error("database down");
        },
      });
      expect(await deleteAccount("u-1", unreadable.all)).toEqual({ apple: "failed" });
      expect(unreadable.calls).toEqual(["delete u-1"]);
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("reports a failed user deletion", async () => {
    const { all } = steps({
      deleteUser: async () => {
        throw new Error("auth down");
      },
    });
    await expect(deleteAccount("u-1", all)).rejects.toThrow("auth down");
  });
});
