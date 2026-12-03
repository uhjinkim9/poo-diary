"use client";

import { apiClient } from "@/lib/apiClient";
import { useEffect } from "react";

/** Mercury 앱 세션이 만료됐어도 Keycloak SSO가 살아 있으면 조용히 복구한다. */
export function AuthBootstrap() {
  useEffect(() => {
    let active = true;
    void apiClient.get<{ shouldAttemptSso: boolean }>("/auth/status").then(({ data }) => {
      if (active && data.shouldAttemptSso) window.location.assign("/api/auth/login?silent=1&returnTo=/");
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return null;
}
