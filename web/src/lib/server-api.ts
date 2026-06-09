import { cookies } from "next/headers";

const API_TARGET = process.env.API_TARGET || "http://127.0.0.1:3021";

// Server-side fetch that forwards the user's auth_token + bot_id cookies to
// the Express API and returns the parsed JSON (or null on error). Use this
// from server components to pre-fetch data and avoid the client-side flash.
export async function serverFetch<T>(path: string): Promise<T | null> {
  try {
    const cookieStore = await cookies();
    const cookieHeader = cookieStore
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");

    const res = await fetch(`${API_TARGET}${path}`, {
      headers: { Cookie: cookieHeader },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
