import { afterEach, beforeEach, describe, expect, it, spyOn, type Mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";
import ts from "typescript";
import { sendQuery } from "../src/lib/send-query";

/** Like a Supabase query: sends only when something awaits it. */
function lazyQuery<T>(answer: () => Promise<T>) {
  let sent = 0;
  const query: PromiseLike<T> = {
    then(onOk, onError) {
      sent++;
      return answer().then(onOk, onError);
    },
  };
  return { query, sent: () => sent };
}

describe("sendQuery", () => {
  let log: Mock<typeof console.error>;
  beforeEach(() => {
    log = spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it("sends the query once and gives its data", async () => {
    const { query, sent } = lazyQuery(async () => ({ data: true, error: null }));
    expect(await sendQuery("x", query)).toBe(true);
    expect(sent()).toBe(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("logs an error answer and a thrown one, and does not reject", async () => {
    const refused = lazyQuery(async () => ({ data: null, error: { code: "42501" } }));
    const broken = lazyQuery<{ data: null; error: unknown }>(async () => {
      throw new Error("offline");
    });
    expect(await sendQuery("saving", refused.query)).toBeNull();
    expect(await sendQuery("saving", broken.query)).toBeNull();
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0][0]).toBe("saving failed");
  });
});

/** Whether `node` is a `supabase.from(...)` or `supabase.rpc(...)` chain without a `.then`. */
function isUnsentQuery(node: ts.Expression): boolean {
  const calls: string[] = [];
  let at: ts.Expression = node;
  for (;;) {
    if (ts.isParenthesizedExpression(at) || ts.isAsExpression(at) || ts.isNonNullExpression(at)) {
      at = at.expression;
    } else if (ts.isCallExpression(at)) {
      at = at.expression;
    } else if (ts.isPropertyAccessExpression(at)) {
      calls.push(at.name.text);
      at = at.expression;
    } else break;
  }
  const first = calls.at(-1);
  return (
    ts.isIdentifier(at) &&
    at.text === "supabase" &&
    (first === "from" || first === "rpc" || first === "schema") &&
    !calls.includes("then")
  );
}

function unsentQueries(name: string, source: string): string[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      (ts.isExpressionStatement(node) || ts.isVoidExpression(node)) &&
      isUnsentQuery(node.expression)
    ) {
      found.push(`${name}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe("Supabase queries", () => {
  it("are found when nothing awaits them", () => {
    const unsent = (code: string) => unsentQueries("x.tsx", code).length;
    expect(unsent('void supabase.rpc("add_xp" as any, { _amount: 10 });')).toBe(1);
    expect(unsent('supabase.from("a").update({}).eq("id", 1);')).toBe(1);
    expect(unsent('() => void (supabase as any).from("a").delete();')).toBe(1);
    expect(unsent('async () => { await supabase.from("a").delete(); };')).toBe(0);
    expect(unsent('void supabase.from("a").select().then(show);')).toBe(0);
    expect(unsent('void sendQuery("x", supabase.rpc("add_xp"));')).toBe(0);
    expect(unsent("void supabase.auth.startAutoRefresh();")).toBe(0);
  });

  it("are all sent: use sendQuery for one no screen waits for", () => {
    const src = join(import.meta.dir, "../src");
    const unsent = [...new Glob("**/*.{ts,tsx}").scanSync(src)].flatMap((path) =>
      unsentQueries(path, readFileSync(join(src, path), "utf8")),
    );
    expect(unsent).toEqual([]);
  });
});
