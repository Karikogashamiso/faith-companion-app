import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = join(import.meta.dir, "../src");
const tree = readFileSync(join(src, "routeTree.gen.ts"), "utf8");

/** Route files that other routes render inside, as the generated tree nests them. */
function parentRouteFiles(): string[] {
  const parents = new Set(
    [...tree.matchAll(/getParentRoute: \(\) => (\w+)/g)].map(([, route]) =>
      route === "rootRouteImport" ? route : `${route}Import`,
    ),
  );
  const files = [...tree.matchAll(/import \{ Route as (\w+) \} from '\.\/(.+)'/g)];
  return files.filter(([, name]) => parents.has(name)).map(([, , path]) => `${path}.tsx`);
}

describe("parent routes", () => {
  it("render an <Outlet />, or a tap changes the address and the screen stays", () => {
    const files = parentRouteFiles();
    expect(files).toContain("routes/_authenticated/route.tsx");
    const withoutOutlet = files.filter(
      (file) => !readFileSync(join(src, file), "utf8").includes("<Outlet />"),
    );
    expect(withoutOutlet).toEqual([]);
  });
});
