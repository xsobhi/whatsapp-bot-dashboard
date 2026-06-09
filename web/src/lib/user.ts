"use client";

import useSWR from "swr";
import { fetcher } from "./api";

export type CurrentUser = {
  userId: string;
  username: string;
  role: string;
} | null;

// Auth cookie is httpOnly, so we ask the API who we are. The result is cached
// by SWR and revalidated lazily — good enough for showing/hiding admin links.
export function useCurrentUser(): CurrentUser {
  const { data } = useSWR<CurrentUser>("/api/me", fetcher, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
  });
  return data || null;
}
