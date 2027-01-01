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
    methods: ["GET"],
    path: /^\/export$/,
    max: 10,
    timeWindow: "1 minute",
  },
  {
    methods: ["POST"],
    path: /^\/export\/import$/,
    max: 5,
    timeWindow: "1 minute",
  },
  {
    methods: ["DELETE"],
    path: /^\/users\/me$/,
    max: 5,
    timeWindow: "1 minute",
  },
  {
    // 어드민 팝업 공지 저장(썸네일 이미지 본문 포함).
    methods: ["POST", "PATCH", "DELETE"],
    path: /^\/admin\/notices(?:\/[^/]+)?$/,
    max: 30,
    timeWindow: "1 minute",
  },
];

/**
 * 기록 가져오기 요청 본문의 최대 크기(12MB).
 * 화면에서 고르는 JSON 파일 상한(10MB)보다 여유를 두어 재직렬화로 조금 커져도 받는다.
 */
export const EXPORT_IMPORT_BODY_LIMIT_BYTES = 12 * 1024 * 1024;

/**
 * 어드민 팝업 공지 저장 요청의 최대 본문 크기(2MB).
 * 썸네일 data URL 상한(700,000자, 500KB 이미지)과 공지 본문을 함께 담을 수 있다.
 */
export const NOTICE_ADMIN_BODY_LIMIT_BYTES = 2 * 1024 * 1024;

interface RouteBodyLimitRule {
  methods: string[];
  path: RegExp;
  bodyLimit: number;
}

/**
 * 다른 JSON 요청은 Fastify 기본 제한(1MB)을 그대로 두고,
 * 기록 가져오기 라우트와 어드민 팝업 공지 저장 라우트에만 큰 본문 한도를 따로 준다.
 */
const ROUTE_BODY_LIMIT_RULES: RouteBodyLimitRule[] = [
  {
    methods: ["POST"],
    path: /^\/export\/import$/,
    bodyLimit: EXPORT_IMPORT_BODY_LIMIT_BYTES,
  },
  {
    methods: ["POST", "PATCH"],
    path: /^\/admin\/notices(?:\/[^/]+)?$/,
    bodyLimit: NOTICE_ADMIN_BODY_LIMIT_BYTES,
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

/** 라우트에 별도 요청 본문 크기 제한이 있으면 그 값을 돌려준다. */
export function bodyLimitForRoute(
  method: string | string[] | undefined,
  url: string | undefined,
): number | undefined {
  const methods = (Array.isArray(method) ? method : [method ?? ""]).map((value) =>
    value.toUpperCase(),
  );
  const path = normalizePath(url);
  const rule = ROUTE_BODY_LIMIT_RULES.find(
    (candidate) =>
      candidate.path.test(path) &&
      candidate.methods.some((candidateMethod) =>
        methods.includes(candidateMethod),
      ),
  );
  return rule?.bodyLimit;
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
