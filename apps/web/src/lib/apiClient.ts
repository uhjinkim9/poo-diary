import axios, {type InternalAxiosRequestConfig} from "axios";
import {
  AUTH_LOGOUT_EVENT,
  AUTH_SESSION_EXPIRED_EVENT,
} from "@/lib/authEvents";

/** 모든 API 요청의 기본 제한 시간. AI 호출처럼 오래 걸리는 요청은 개별로 늘린다. */
export const API_DEFAULT_TIMEOUT_MS = 15_000;
/** AI 팁 생성·질문처럼 Gemini 호출이 끼는 요청에 쓰는 여유 시간. */
export const API_AI_TIMEOUT_MS = 40_000;

const SESSION_REDIRECT_COOLDOWN_MS = 10_000;

type AuthRetryConfig = InternalAxiosRequestConfig & {
  skipAuthSessionHandling?: boolean;
};

declare module "axios" {
  export interface AxiosRequestConfig {
    /** 401을 받아도 세션 만료 안내·이동을 하지 않는다. */
    skipAuthSessionHandling?: boolean;
  }
}

export const apiClient = axios.create({
  // 프로덕션: NEXT_PUBLIC_API_URL=/api → Next.js rewrites가 파드 내부로 프록시
  // 로컬 개발: /api를 Next.js가 INTERNAL_API_URL의 개발 API로 프록시
  baseURL: process.env.NEXT_PUBLIC_API_URL || "/api",
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
  timeout: API_DEFAULT_TIMEOUT_MS,
});

/** `/auth/login`, `/auth/status` 같은 인증 경로는 401 세션 만료 처리에서 뺀다. */
export function isAuthEndpoint(url?: string): boolean {
  if (!url) return false;
  let path = url;
  if (/^https?:\/\//i.test(url)) {
    try {
      path = new URL(url).pathname;
    } catch {
      return false;
    }
  }
  path = path.split("?")[0].split("#")[0];
  return /^\/?auth(?:\/|$)/.test(path);
}

let lastSessionExpiredAt = 0;

/**
 * OIDC 로그인 후 서버가 발급하는 비민감 안내 쿠키(HttpOnly 아님).
 * 이 쿠키가 없으면 아직 로그인한 적 없는 방문자이므로 401을 세션 만료로 취급하지 않는다.
 */
function hasSessionHint(): boolean {
  if (typeof document === "undefined") return false;
  return /(?:^|;\s*)poo_diary_sso_hint=1(?:;|$)/.test(document.cookie);
}

function handleSessionExpired() {
  if (typeof window === "undefined") return;
  const now = Date.now();
  // 한 번 처리한 뒤 짧은 시간 안에는 다시 이동하지 않아 무한 리다이렉트를 막는다.
  if (now - lastSessionExpiredAt < SESSION_REDIRECT_COOLDOWN_MS) return;
  lastSessionExpiredAt = now;
  window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
  window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));

  const {pathname, search, hash} = window.location;
  // 이미 프로필이거나 인증 화면이면 이동하지 않는다.
  if (pathname === "/profile" || pathname.startsWith("/auth")) return;
  const returnTo = encodeURIComponent(pathname + search + hash);
  window.location.assign(`/profile?session=expired&returnTo=${returnTo}`);
}

// localStorage의 userId를 모든 요청에 자동 첨부
apiClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const userId = localStorage.getItem("poo-user-id");
    if (userId) config.headers["x-user-id"] = userId;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const config = error.config as AuthRetryConfig | undefined;
      if (
        !config?.skipAuthSessionHandling &&
        !isAuthEndpoint(config?.url) &&
        hasSessionHint()
      ) {
        handleSessionExpired();
      }
    }
    return Promise.reject(error);
  },
);
