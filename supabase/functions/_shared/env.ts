import { ApiError } from "./errors.ts";

/** Read a required env variable. A missing one is logged by name and surfaces as `internal`. */
export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new ApiError("internal", { cause: new Error(`Missing env variable ${name}`) });
  }
  return value;
}
