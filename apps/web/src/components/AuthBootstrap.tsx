"use client";

import { apiClient } from "@/lib/apiClient";
import { useEffect } from "react";

/** Mercury 앱 세션이 만료됐어도 Keycloak SSO가 살아 있으면 조용히 복구한다. */
export function AuthBootstrap() {
  useEffect(() => {
    let active = true;
    void apiClient.get<{ authenticated: boolean; shouldAttemptSso: boolean }>("/auth/status").then(({ data }) => {
      if (!active) return;
      // 실제 앱 진입 시에만 접속 이벤트를 기록한다. refresh·일반 API 요청은 기록하지 않는다.
      if (data.authenticated) void apiClient.post("/auth/access").catch(() => undefined);
      else if (data.shouldAttemptSso) window.location.assign("/api/auth/login?silent=1&returnTo=/");
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return null;
}
