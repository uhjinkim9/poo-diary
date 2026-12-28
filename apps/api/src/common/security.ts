export interface RateLimitRule {
  max: number;
  timeWindow: string | number;
}

/** 일반 요청 기본 한도: IP당 분당 120회. */
export const GLOBAL_RATE_LIMIT: RateLimitRule = {
  max: 120,
  timeWindow: "1 minute",
};

interface StrictRateLimitRule extends RateLimitRule {
  methods: string[];
  path: RegExp;
}

/**
 * 비용이 큰 AI 호출, 문의 접수, 로그인 시작, 전체 내보내기는
 * 일반 요청보다 엄격하게 제한한다.
 */
const STRICT_RATE_LIMIT_RULES: StrictRateLimitRule[] = [
  {
    methods: ["POST"],
    path: /^\/advice\/today\/generate$/,
    max: 10,
    timeWindow: "1 minute",
  },
  {
    methods: ["POST"],
    path: /^\/advice\/questions$/,
    max: 10,
    timeWindow: "1 minute",
  },
  {
    methods: ["POST"],
    path: /^\/feedback$/,
    max: 5,
    timeWindow: "1 minute",
  },
  {
    methods: ["POST"],
    path: /^\/auth\/device-session$/,
    max: 10,
    timeWindow: "1 minute",
  },
  {
    methods: ["GET"],
    path: /^\/auth\/(?:oidc\/)?login$/,
    max: 20,
    timeWindow: "1 minute",
  },
  {
    methods: ["GET"],
    path: /^\/auth\/callback\/keycloak$/,
    max: 30,
    timeWindow: "1 minute",
  },
  {
    methods: ["POST"],
    path: /^\/auth\/oidc\/link-account$/,
    max: 10,
    timeWindow: "1 minute",
  },
  {
    methods: ["GET"],
    path: /^\/export$/,
    max: 10,
    timeWindow: "1 minute",
  },
];

function normalizePath(url: string | undefined): string {
  if (!url) return "";
  const path = url.split("?")[0].split("#")[0];
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/** 라우트에 별도 한도를 적용해야 하면 그 규칙을 돌려준다. */
export function strictRateLimitForRoute(
  method: string | string[] | undefined,
  url: string | undefined,
): RateLimitRule | undefined {
  const methods = (Array.isArray(method) ? method : [method ?? ""]).map((value) =>
    value.toUpperCase(),
  );
  const path = normalizePath(url);
  const rule = STRICT_RATE_LIMIT_RULES.find(
    (candidate) =>
      candidate.path.test(path) &&
      candidate.methods.some((candidateMethod) =>
        methods.includes(candidateMethod),
      ),
  );
  if (!rule) return undefined;
  return {max: rule.max, timeWindow: rule.timeWindow};
}

/** 헬스체크·메트릭 스크레이프·Swagger 문서는 요청 한도에서 뺀다. */
export function isRateLimitExcludedPath(url: string | undefined): boolean {
  const path = normalizePath(url);
  if (!path) return false;
  const withoutApiPrefix = path.startsWith("/api/") ? path.slice(4) : path;
  if (withoutApiPrefix === "/health" || withoutApiPrefix === "/metrics")
    return true;
  return (
    path === "/api/docs" ||
    path.startsWith("/api/docs/") ||
    path === "/docs" ||
    path.startsWith("/docs/")
  );
}
