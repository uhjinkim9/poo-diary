"use client";

import {apiClient} from "@/lib/apiClient";
import {AUTH_LOGOUT_EVENT} from "@/lib/authEvents";
import {useEffect} from "react";

export {AUTH_LOGOUT_EVENT} from "@/lib/authEvents";
const PRESENCE_INTERVAL_MS = 3 * 60 * 1000;

/** Mercury 앱 세션이 만료됐어도 Keycloak SSO가 살아 있으면 조용히 복구한다. */
export function AuthBootstrap() {
  useEffect(() => {
    // 관리자 콘솔은 /admin 페이지가 직접 로그인 이동과 권한 확인을 처리한다.
    // 일반 앱의 자동 SSO 복구·presence 보고·접속 기록을 여기서는 수행하지 않는다.
    if (
      window.location.pathname === "/admin" ||
      window.location.pathname.startsWith("/admin/")
    )
      return;
    let active = true;
    let presenceEnabled = false;
    let timer: number | undefined;
    let pending: AbortController | undefined;

    function pausePresence() {
      window.clearInterval(timer);
      timer = undefined;
      pending?.abort();
      pending = undefined;
    }

    async function heartbeat() {
      if (!presenceEnabled || document.visibilityState !== "visible" || pending)
        return;

      const request = new AbortController();
      pending = request;
      try {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await apiClient.post(
          "/auth/presence",
          {timeZone},
          {
            signal: request.signal,
            timeout: 12_000,
          },
        );
      } catch {
        // Presence does not block app use.
      } finally {
        if (pending === request) pending = undefined;
      }
    }

    function resumePresence() {
      if (!presenceEnabled || document.visibilityState !== "visible") return;
      void heartbeat();
      window.clearInterval(timer);
      timer = window.setInterval(() => void heartbeat(), PRESENCE_INTERVAL_MS);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") resumePresence();
      else pausePresence();
    }

    function stopPresence() {
      active = false;
      presenceEnabled = false;
      pausePresence();
    }

    window.addEventListener("focus", resumePresence);
    window.addEventListener("pagehide", pausePresence);
    window.addEventListener("pageshow", resumePresence);
    window.addEventListener(AUTH_LOGOUT_EVENT, stopPresence);
    document.addEventListener("visibilitychange", onVisibilityChange);

    void apiClient
      .get<{authenticated: boolean; shouldAttemptSso: boolean}>("/auth/status")
      .then(({data}) => {
        if (!active) return;
        // 실제 앱 진입 시에만 접속 이벤트를 기록한다. refresh·일반 API 요청은 기록하지 않는다.
        if (data.authenticated) {
          void apiClient.post("/auth/access").catch(() => undefined);
          // The OIDC completion page immediately loads the actual app page.
          presenceEnabled = window.location.pathname !== "/auth/oidc/complete";
          resumePresence();
        } else if (data.shouldAttemptSso)
          window.location.assign("/api/auth/login?silent=1&returnTo=/");
      })
      .catch(() => undefined);
    return () => {
      stopPresence();
      window.removeEventListener("focus", resumePresence);
      window.removeEventListener("pagehide", pausePresence);
      window.removeEventListener("pageshow", resumePresence);
      window.removeEventListener(AUTH_LOGOUT_EVENT, stopPresence);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  return null;
}
