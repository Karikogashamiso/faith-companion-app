/**
 * Sends a query no screen waits for and logs a failure; never rejects. A Supabase query
 * goes out only once it is awaited: `void supabase.rpc(...)` never reaches the server.
 */
export async function sendQuery<T>(
  what: string,
  query: PromiseLike<{ data: T; error: unknown }>,
): Promise<T | null> {
  try {
    const { data, error } = await query;
    if (!error) return data;
    console.error(`${what} failed`, error);
  } catch (err) {
    console.error(`${what} failed`, err);
  }
  return null;
}
