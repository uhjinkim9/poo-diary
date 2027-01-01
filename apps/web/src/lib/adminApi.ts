/**
 * 푸 다이어리 관리자 콘솔 API 클라이언트.
 * 모든 요청은 HttpOnly 앱 세션 쿠키를 사용하며, 서버가 Keycloak realm 역할
 * mercury-admin을 확인한 뒤에만 데이터를 돌려준다.
 */

import type {NoticeDraftInput} from "@/lib/noticeFormat";

export type AdminMe = {
  admin: true;
  mercuryUserId: string;
  email: string | null;
  displayName: string | null;
};

export type AdminActivity = {
  generatedAt: string;
  timezone: string;
  range: {startDate: string; endDate: string; days: number};
  totals: {registeredUsers: number; activeUsers: number};
  daily: {date: string; newUsers: number; activeUsers: number}[];
};

export type AdminAccount = {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string | null;
};

export type AdminAccounts = {
  date: string | null;
  accounts: AdminAccount[];
  nextCursor: string | null;
};

export type AdminAccessLog = {
  id: string;
  mercuryUserId: string;
  eventType: string;
  createdAt: string;
  email: string | null;
  displayName: string | null;
};

export type AdminAccessLogs = {
  logs: AdminAccessLog[];
  nextCursor: string | null;
};

export type AdminInactiveAccount = {
  id: string;
  email: string | null;
  displayName: string | null;
  lastAccessedAt: string;
  inactiveForDays: number;
  status: "ACTIVE" | "DORMANT";
  dormantAt: string | null;
};

export type AdminInactive = {
  generatedAt: string;
  inactiveDays: number;
  cutoff: string;
  accounts: AdminInactiveAccount[];
  nextCursor: string | null;
};

export type AdminPresence =
  | {
      status: "ready";
      refreshedAt: string;
      observedAt: string;
      activeWithinMinutes: number;
      activeUsers: number;
      activeAppSessions: number;
      byService: {
        serviceCode: string;
        activeUsers: number;
        timeZones: Record<string, number>;
      }[];
    }
  | {status: "forbidden" | "unauthorized" | "unavailable"};

/** 어드민 콘솔에서 보는 팝업 공지. */
export type AdminNotice = {
  id: string;
  title: string;
  body: string;
  thumbnailUrl: string | null;
  startsAt: string;
  endsAt: string;
  allowHideDay: boolean;
  allowHideWeek: boolean;
  isActive: boolean;
  priority: number;
  ctaLabel: string | null;
  ctaUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminNotices = {notices: AdminNotice[]};

export class AdminRequestError extends Error {
  constructor(
    readonly status: number,
    message = "관리자 요청을 처리하지 못했어요.",
  ) {
    super(message);
    this.name = "AdminRequestError";
  }
}

export const ADMIN_LOGIN_URL = `/api/auth/oidc/login?returnTo=${encodeURIComponent(
  "/admin",
)}`;
/** 일반 계정으로 로그인된 브라우저에서 Keycloak 로그인 화면을 다시 띄운다. */
export const ADMIN_RELOGIN_URL = `${ADMIN_LOGIN_URL}&prompt=login`;

/** 서버 검증 오류(Nest ValidationPipe의 message)를 사람이 읽을 문장 하나로 꺼낸다. */
async function adminErrorMessage(response: Response): Promise<string> {
  const fallback = "관리자 요청을 처리하지 못했어요.";
  try {
    const body = (await response.json()) as {message?: unknown};
    if (typeof body?.message === "string" && body.message) return body.message;
    if (Array.isArray(body?.message) && typeof body.message[0] === "string")
      return body.message[0];
  } catch {
    // 본문이 JSON이 아니면 기본 문구를 쓴다.
  }
  return fallback;
}

async function adminRequest<T>(
  path: string,
  {
    params,
    signal,
    method = "GET",
    body,
  }: {
    params?: Record<string, string | undefined>;
    signal?: AbortSignal;
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
  } = {},
): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== "") query.set(key, value);
  }
  const search = query.toString();
  const suffix = search ? `?${search}` : "";
  const hasBody = body !== undefined;
  const response = await fetch(`/api/admin${path}${suffix}`, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: hasBody
      ? {Accept: "application/json", "Content-Type": "application/json"}
      : {Accept: "application/json"},
    body: hasBody ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!response.ok) {
    throw new AdminRequestError(response.status, await adminErrorMessage(response));
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const adminApi = {
  me(signal?: AbortSignal) {
    return adminRequest<AdminMe>("/me", {signal});
  },
  activity(days = 30, signal?: AbortSignal) {
    return adminRequest<AdminActivity>("/metrics/activity", {
      params: {days: String(days)},
      signal,
    });
  },
  accounts(
    {after, date}: {after?: string | null; date?: string | null},
    signal?: AbortSignal,
  ) {
    return adminRequest<AdminAccounts>("/metrics/accounts", {
      params: {after: after ?? undefined, date: date ?? undefined},
      signal,
    });
  },
  accessLogs(after: string | null | undefined, signal?: AbortSignal) {
    return adminRequest<AdminAccessLogs>("/metrics/access", {
      params: {after: after ?? undefined},
      signal,
    });
  },
  inactive({days = 30, after}: {days?: number; after?: string | null}, signal?: AbortSignal) {
    return adminRequest<AdminInactive>("/metrics/inactive", {
      params: {days: String(days), after: after ?? undefined},
      signal,
    });
  },
  presence(signal?: AbortSignal) {
    return adminRequest<AdminPresence>("/presence/summary", {signal});
  },
  /** 팝업 공지: 관리자만 조회·생성·수정·삭제할 수 있다. */
  notices(signal?: AbortSignal) {
    return adminRequest<AdminNotices>("/notices", {signal});
  },
  createNotice(input: NoticeDraftInput, signal?: AbortSignal) {
    return adminRequest<AdminNotice>("/notices", {
      method: "POST",
      body: input,
      signal,
    });
  },
  updateNotice(
    id: string,
    input: Partial<NoticeDraftInput>,
    signal?: AbortSignal,
  ) {
    return adminRequest<AdminNotice>(`/notices/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: input,
      signal,
    });
  },
  deleteNotice(id: string, signal?: AbortSignal) {
    return adminRequest<void>(`/notices/${encodeURIComponent(id)}`, {
      method: "DELETE",
      signal,
    });
  },
};
