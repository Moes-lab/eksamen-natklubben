"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./client";

export const CURRENT_USER_KEY = ["current-user"] as const;

/** The logged-in user (GET /auth/me). Shared by the layout and the pages. */
export function useCurrentUser() {
  return useQuery({
    queryKey: CURRENT_USER_KEY,
    queryFn: () => unwrap(api.GET("/auth/me")),
    staleTime: 5 * 60_000,
  });
}
