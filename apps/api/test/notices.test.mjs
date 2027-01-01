import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {ValidationPipe} from "@nestjs/common";
import {Test} from "@nestjs/testing";
import {FastifyAdapter} from "@nestjs/platform-fastify";
import {getRepositoryToken} from "@nestjs/typeorm";
import {plainToInstance} from "class-transformer";
import {validate} from "class-validator";
import {AdminNoticesController} from "../dist-test/notices/notices/admin-notices.controller.js";
import {NoticesController} from "../dist-test/notices/notices/notices.controller.js";
import {NoticesService} from "../dist-test/notices/notices/notices.service.js";
import {
  isAllowedCtaUrl,
  isAllowedThumbnailUrl,
  isNoticeTimestamp,
  NOTICE_HIDE_DAY_MS,
  NOTICE_HIDE_WEEK_MS,
  NOTICE_THUMBNAIL_DATA_URL_MAX,
} from "../dist-test/notices/notices/notice-validation.js";
import {PopupNoticeEntity} from "../dist-test/notices/notices/popup-notice.entity.js";
import {PopupNoticeDismissalEntity} from "../dist-test/notices/notices/popup-notice-dismissal.entity.js";
import {CreateNoticeDto} from "../dist-test/notices/notices/dto/create-notice.dto.js";
import {DismissNoticeDto} from "../dist-test/notices/notices/dto/dismiss-notice.dto.js";
import {AuthGuard} from "../dist-test/notices/auth/auth.guard.js";
import {AdminGuard} from "../dist-test/notices/admin/admin.guard.js";
import {AuthService} from "../dist-test/notices/auth/auth.service.js";
import {
  NOTICE_ADMIN_BODY_LIMIT_BYTES,
  bodyLimitForRoute,
  strictRateLimitForRoute,
} from "../dist-test/notices/common/security.js";
import {AddPopupNotices1792281600000} from "../dist-test/notices/migrations/1792281600000-add-popup-notices.js";

const HOUR = 60 * 60 * 1000;
const DAY = NOTICE_HIDE_DAY_MS;

const adminAccess = {
  authenticated: true,
  admin: true,
  principal: {
    mercuryUserId: "admin-sub",
    email: "admin@example.com",
    displayName: "관리자",
  },
  accessToken: "admin-access-token",
};

const nonAdminAccess = {
  authenticated: true,
  admin: false,
  principal: {
    mercuryUserId: "user-1",
    email: "user@example.com",
    displayName: null,
  },
};

const loggedOutAccess = {authenticated: false, admin: false};

function matchesWhere(row, where) {
  if (!where) return true;
  return Object.entries(where).every(([key, value]) => row[key] === value);
}

/** TypeORM Repository의 find/findOne/create/save/delete만 흉내 내는 메모리 저장소. */
function createRepo() {
  const rows = [];
  return {
    rows,
    async find(options = {}) {
      return rows.filter((row) => matchesWhere(row, options.where));
    },
    async findOne(options = {}) {
      return rows.find((row) => matchesWhere(row, options.where)) ?? null;
    },
    create(data) {
      return {...data};
    },
    async save(entity) {
      const now = new Date();
      if (!entity.id) entity.id = randomUUID();
      if (!entity.createdAt) entity.createdAt = now;
      entity.updatedAt = now;
      const index = rows.findIndex((row) => row.id === entity.id);
      if (index >= 0) rows[index] = entity;
      else rows.push(entity);
      return entity;
    },
    async delete(criteria) {
      const index = rows.findIndex((row) => matchesWhere(row, criteria));
      if (index < 0) return {affected: 0};
      rows.splice(index, 1);
      return {affected: 1};
    },
  };
}

function noticeRow(overrides = {}) {
  const now = Date.now();
  return {
    id: randomUUID(),
    title: "팝업 공지",
    body: "첫 줄\n둘째 줄",
    thumbnailUrl: null,
    startsAt: new Date(now - HOUR),
    endsAt: new Date(now + HOUR),
    allowHideDay: true,
    allowHideWeek: true,
    isActive: true,
    priority: 0,
    ctaLabel: null,
    ctaUrl: null,
    createdAt: new Date(now - 60_000),
    updatedAt: new Date(now - 60_000),
    ...overrides,
  };
}

async function createNoticesApp({
  principal = {mercuryUserId: "user-1"},
  admin = adminAccess,
  notices = [],
  dismissals = [],
} = {}) {
  const noticeRepo = createRepo();
  noticeRepo.rows.push(...notices);
  const dismissalRepo = createRepo();
  dismissalRepo.rows.push(...dismissals);

  const moduleRef = await Test.createTestingModule({
    controllers: [NoticesController, AdminNoticesController],
    providers: [
      NoticesService,
      AuthGuard,
      AdminGuard,
      {
        provide: AuthService,
        useValue: {
          resolvePrincipal: async () => principal,
          resolveAdmin: async () => admin,
        },
      },
      {provide: getRepositoryToken(PopupNoticeEntity), useValue: noticeRepo},
      {
        provide: getRepositoryToken(PopupNoticeDismissalEntity),
        useValue: dismissalRepo,
      },
    ],
  }).compile();

  const app = moduleRef.createNestApplication(new FastifyAdapter());
  app.useGlobalPipes(
    new ValidationPipe({whitelist: true, forbidNonWhitelisted: true, transform: true}),
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {app, noticeRepo, dismissalRepo, service: moduleRef.get(NoticesService)};
}

const validCreateBody = () => {
  const now = Date.now();
  return {
    title: "  새 소식이에요  ",
    body: "첫 줄\n둘째 줄",
    startsAt: new Date(now - HOUR).toISOString(),
    endsAt: new Date(now + DAY).toISOString(),
    allowHideDay: true,
    allowHideWeek: false,
    isActive: true,
    priority: 5,
    thumbnailUrl: "https://cdn.example.com/notice.png",
    ctaLabel: "자세히 보기",
    ctaUrl: "/stats",
  };
};

test("공지 검증 규칙은 시간대가 있는 시각, https/data 썸네일, 내부 경로·https CTA만 허용한다", () => {
  assert.equal(isNoticeTimestamp("2027-01-01T09:00:00.000Z"), true);
  assert.equal(isNoticeTimestamp("2027-01-01T18:00:00+09:00"), true);
  assert.equal(isNoticeTimestamp("2027-01-01T18:00:00"), false);
  assert.equal(isNoticeTimestamp("2027-01-01"), false);
  assert.equal(isNoticeTimestamp("2027-02-30T10:00:00Z"), false);
  assert.equal(isNoticeTimestamp(""), false);
  assert.equal(isNoticeTimestamp(null), false);

  const tinyPng = "data:image/png;base64,iVBORw0KGgo=";
  assert.equal(isAllowedThumbnailUrl("https://cdn.example.com/a.webp"), true);
  assert.equal(isAllowedThumbnailUrl(tinyPng), true);
  assert.equal(isAllowedThumbnailUrl("data:image/gif;base64,R0lGODlhAQABAAAAACw="), true);
  assert.equal(isAllowedThumbnailUrl("http://cdn.example.com/a.png"), false);
  assert.equal(isAllowedThumbnailUrl("javascript:alert(1)"), false);
  assert.equal(isAllowedThumbnailUrl("//cdn.example.com/a.png"), false);
  assert.equal(isAllowedThumbnailUrl("data:text/html;base64,PHNjcmlwdD4="), false);
  assert.equal(isAllowedThumbnailUrl("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(isAllowedThumbnailUrl("https://user:pass@cdn.example.com/a.png"), false);
  // 500KB(512,000바이트) 이하는 통과, 넘으면 거부한다.
  assert.equal(
    isAllowedThumbnailUrl(`data:image/jpeg;base64,${"A".repeat(682667)}=`),
    true,
  );
  assert.equal(
    isAllowedThumbnailUrl(`data:image/jpeg;base64,${"A".repeat(682668)}`),
    false,
  );
  assert.equal(
    isAllowedThumbnailUrl(`data:image/jpeg;base64,${"A".repeat(NOTICE_THUMBNAIL_DATA_URL_MAX)}`),
    false,
  );

  assert.equal(isAllowedCtaUrl("/profile"), true);
  assert.equal(isAllowedCtaUrl("/day/2027-01-01?focus=workout#log"), true);
  assert.equal(isAllowedCtaUrl("https://example.com/notice?id=1"), true);
  assert.equal(isAllowedCtaUrl("//evil.example.com"), false);
  assert.equal(isAllowedCtaUrl("/\\evil.example.com"), false);
  assert.equal(isAllowedCtaUrl("javascript:alert(1)"), false);
  assert.equal(isAllowedCtaUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isAllowedCtaUrl("http://example.com"), false);
  assert.equal(isAllowedCtaUrl("https://user:pass@example.com"), false);
  assert.equal(isAllowedCtaUrl(""), false);
});

test("공지 DTO는 잘못된 썸네일·CTA·정렬 값과 알 수 없는 닫기 모드를 거부한다", async () => {
  const valid = new CreateNoticeDto();
  Object.assign(valid, validCreateBody());
  assert.deepEqual(await validate(valid), []);

  const propertyErrors = async (patch) => {
    const dto = plainToInstance(CreateNoticeDto, {...validCreateBody(), ...patch});
    const errors = await validate(dto, {whitelist: true, forbidNonWhitelisted: true});
    return errors.map((error) => error.property).sort();
  };
  assert.deepEqual(await propertyErrors({thumbnailUrl: "javascript:alert(1)"}), [
    "thumbnailUrl",
  ]);
  assert.deepEqual(await propertyErrors({ctaUrl: "javascript:alert(1)"}), ["ctaUrl"]);
  assert.deepEqual(await propertyErrors({startsAt: "2027-01-01T09:00:00"}), ["startsAt"]);
  assert.deepEqual(await propertyErrors({priority: 1001}), ["priority"]);
  assert.deepEqual(await propertyErrors({unknown: true}), ["unknown"]);

  for (const mode of ["once", "day", "week"]) {
    const dto = plainToInstance(DismissNoticeDto, {mode});
    assert.deepEqual(await validate(dto), [], mode);
  }
  for (const mode of ["forever", "session", "", undefined]) {
    const dto = plainToInstance(DismissNoticeDto, {mode});
    assert.equal((await validate(dto)).length, 1, String(mode));
  }
});

test("어드민 공지 API는 로그인하지 않으면 401, 관리자가 아니면 403으로 막는다", async () => {
  const notice = noticeRow();
  const loggedOut = await createNoticesApp({admin: loggedOutAccess, notices: [notice]});
  try {
    for (const [method, url] of [
      ["GET", "/admin/notices"],
      ["POST", "/admin/notices"],
      ["PATCH", `/admin/notices/${notice.id}`],
      ["DELETE", `/admin/notices/${notice.id}`],
    ]) {
      const response = await loggedOut.app.inject({
        method,
        url,
        payload: method === "POST" || method === "PATCH" ? validCreateBody() : undefined,
      });
      assert.equal(response.statusCode, 401, `${method} ${url}`);
    }
  } finally {
    await loggedOut.app.close();
  }

  const forbidden = await createNoticesApp({admin: nonAdminAccess, notices: [notice]});
  try {
    for (const [method, url] of [
      ["GET", "/admin/notices"],
      ["POST", "/admin/notices"],
      ["PATCH", `/admin/notices/${notice.id}`],
      ["DELETE", `/admin/notices/${notice.id}`],
    ]) {
      const response = await forbidden.app.inject({
        method,
        url,
        payload: method === "POST" || method === "PATCH" ? validCreateBody() : undefined,
      });
      assert.equal(response.statusCode, 403, `${method} ${url}`);
    }
    // 공지는 그대로 남아 있다.
    const list = await forbidden.app.inject({method: "GET", url: "/admin/notices"});
    assert.equal(list.statusCode, 403);
  } finally {
    await forbidden.app.close();
  }
});

test("어드민은 공지를 만들고, 우선순위 순으로 보고, 고치고, 지울 수 있다", async () => {
  const first = noticeRow({title: "먼저 등록한 공지", priority: 1});
  const second = noticeRow({title: "나중 공지", priority: 9});
  const {app} = await createNoticesApp({notices: [first, second]});
  try {
    const list = await app.inject({method: "GET", url: "/admin/notices"});
    assert.equal(list.statusCode, 200);
    assert.equal(list.headers["cache-control"], "no-store");
    assert.deepEqual(
      list.json().notices.map((notice) => notice.id),
      [second.id, first.id],
    );
    const listed = list.json().notices[0];
    assert.equal(listed.isActive, true);
    assert.equal(typeof listed.createdAt, "string");

    const created = await app.inject({
      method: "POST",
      url: "/admin/notices",
      payload: validCreateBody(),
    });
    assert.equal(created.statusCode, 201);
    assert.equal(created.headers["cache-control"], "no-store");
    const notice = created.json();
    assert.equal(notice.title, "새 소식이에요");
    assert.equal(notice.body, "첫 줄\n둘째 줄");
    assert.equal(notice.allowHideDay, true);
    assert.equal(notice.allowHideWeek, false);
    assert.equal(notice.isActive, true);
    assert.equal(notice.priority, 5);
    assert.equal(notice.thumbnailUrl, "https://cdn.example.com/notice.png");
    assert.equal(notice.ctaLabel, "자세히 보기");
    assert.equal(notice.ctaUrl, "/stats");
    assert.equal(notice.dismissedUntil, undefined);
    assert.match(notice.id, /^[0-9a-f-]{36}$/);

    // 기본값: 숨김 옵션 둘 다 허용, 활성, 우선순위 0.
    const minimal = await app.inject({
      method: "POST",
      url: "/admin/notices",
      payload: {
        title: "기본값 공지",
        body: "본문",
        startsAt: new Date(Date.now() - HOUR).toISOString(),
        endsAt: new Date(Date.now() + HOUR).toISOString(),
      },
    });
    assert.equal(minimal.statusCode, 201);
    assert.equal(minimal.json().allowHideDay, true);
    assert.equal(minimal.json().allowHideWeek, true);
    assert.equal(minimal.json().isActive, true);
    assert.equal(minimal.json().priority, 0);
    assert.equal(minimal.json().thumbnailUrl, null);
    assert.equal(minimal.json().ctaUrl, null);

    const patched = await app.inject({
      method: "PATCH",
      url: `/admin/notices/${notice.id}`,
      payload: {isActive: false, priority: 20, ctaLabel: null, ctaUrl: null},
    });
    assert.equal(patched.statusCode, 200);
    assert.equal(patched.headers["cache-control"], "no-store");
    assert.equal(patched.json().isActive, false);
    assert.equal(patched.json().priority, 20);
    assert.equal(patched.json().ctaLabel, null);
    assert.equal(patched.json().ctaUrl, null);
    assert.equal(patched.json().title, "새 소식이에요");

    // 썸네일은 null로 지울 수 있다.
    const cleared = await app.inject({
      method: "PATCH",
      url: `/admin/notices/${notice.id}`,
      payload: {thumbnailUrl: null},
    });
    assert.equal(cleared.statusCode, 200);
    assert.equal(cleared.json().thumbnailUrl, null);

    const empty = await app.inject({
      method: "PATCH",
      url: `/admin/notices/${notice.id}`,
      payload: {},
    });
    assert.equal(empty.statusCode, 400);

    const removed = await app.inject({
      method: "DELETE",
      url: `/admin/notices/${notice.id}`,
    });
    assert.equal(removed.statusCode, 204);
    const again = await app.inject({
      method: "DELETE",
      url: `/admin/notices/${notice.id}`,
    });
    assert.equal(again.statusCode, 404);
    const missing = await app.inject({
      method: "PATCH",
      url: `/admin/notices/${randomUUID()}`,
      payload: {title: "없는 공지"},
    });
    assert.equal(missing.statusCode, 404);
    const badId = await app.inject({
      method: "DELETE",
      url: "/admin/notices/not-a-uuid",
    });
    assert.equal(badId.statusCode, 400);

    const finalList = await app.inject({method: "GET", url: "/admin/notices"});
    assert.equal(
      finalList.json().notices.some((row) => row.id === notice.id),
      false,
    );
  } finally {
    await app.close();
  }
});

test("어드민 공지 저장은 기간·CTA·제목·썸네일 규칙을 어기면 400으로 거부한다", async () => {
  const {app} = await createNoticesApp({notices: [noticeRow()]});
  try {
    const now = Date.now();
    const invalidBodies = [
      // 종료 시각이 시작 시각보다 빠름
      {...validCreateBody(), startsAt: new Date(now + HOUR).toISOString(), endsAt: new Date(now).toISOString()},
      // 시작·종료가 같음
      {...validCreateBody(), startsAt: new Date(now).toISOString(), endsAt: new Date(now).toISOString()},
      // 시간대 없는 시각
      {...validCreateBody(), startsAt: "2027-01-01T09:00:00"},
      // 허용하지 않는 CTA 주소
      {...validCreateBody(), ctaUrl: "javascript:alert(1)"},
      {...validCreateBody(), ctaUrl: "http://example.com"},
      {...validCreateBody(), ctaUrl: "//evil.example.com"},
      // CTA 라벨만 있고 주소 없음
      {...validCreateBody(), ctaUrl: null},
      // CTA 주소만 있고 라벨 없음
      {...validCreateBody(), ctaLabel: null},
      // 공백뿐인 제목
      {...validCreateBody(), title: "   "},
      // 허용하지 않는 썸네일
      {...validCreateBody(), thumbnailUrl: "http://cdn.example.com/a.png"},
      {...validCreateBody(), thumbnailUrl: "data:text/html;base64,PHNjcmlwdD4="},
      {...validCreateBody(), thumbnailUrl: `data:image/png;base64,${"A".repeat(NOTICE_THUMBNAIL_DATA_URL_MAX)}`},
      // 정렬 범위 밖
      {...validCreateBody(), priority: -1001},
      // 모르는 필드
      {...validCreateBody(), isPinned: true},
    ];
    for (const [index, payload] of invalidBodies.entries()) {
      const response = await app.inject({
        method: "POST",
        url: "/admin/notices",
        payload,
      });
      assert.equal(response.statusCode, 400, `case ${index}: ${JSON.stringify(payload).slice(0, 120)}`);
    }

    // 수정 시에도 기존 값과 합친 결과가 유효해야 한다(기간 역전).
    const existing = noticeRow();
    const second = await createNoticesApp({notices: [existing]});
    try {
      const reversed = await second.app.inject({
        method: "PATCH",
        url: `/admin/notices/${existing.id}`,
        payload: {endsAt: new Date(existing.startsAt.getTime() - 1).toISOString()},
      });
      assert.equal(reversed.statusCode, 400);

      const halfCta = await second.app.inject({
        method: "PATCH",
        url: `/admin/notices/${existing.id}`,
        payload: {ctaLabel: "이동"},
      });
      assert.equal(halfCta.statusCode, 400);
    } finally {
      await second.app.close();
    }

    // 500KB 이하 이미지 data URL 썸네일은 저장된다.
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    const accepted = await app.inject({
      method: "POST",
      url: "/admin/notices",
      payload: {...validCreateBody(), thumbnailUrl: dataUrl, ctaLabel: null, ctaUrl: null},
    });
    assert.equal(accepted.statusCode, 201);
    assert.equal(accepted.json().thumbnailUrl, dataUrl);
  } finally {
    await app.close();
  }
});

test("활성 공지 API는 기간·활성·우선순위와 사용자별 닫기 기록을 반영한다", async () => {
  const now = Date.now();
  const high = noticeRow({title: "우선순위 높음", priority: 10, createdAt: new Date(now - 5 * DAY)});
  const low = noticeRow({title: "우선순위 낮음", priority: 5, createdAt: new Date(now - DAY)});
  const samePriorityOld = noticeRow({title: "동률-먼저", priority: 1, createdAt: new Date(now - 2 * DAY)});
  const samePriorityNew = noticeRow({title: "동률-나중", priority: 1, createdAt: new Date(now - HOUR)});
  const scheduled = noticeRow({startsAt: new Date(now + HOUR), endsAt: new Date(now + DAY)});
  const ended = noticeRow({startsAt: new Date(now - DAY), endsAt: new Date(now - 1)});
  const startsExactlyNow = noticeRow({startsAt: new Date(now), endsAt: new Date(now + HOUR)});
  const endsExactlyNow = noticeRow({startsAt: new Date(now - HOUR), endsAt: new Date(now)});
  const inactive = noticeRow({isActive: false});
  const permanentlyClosed = noticeRow({title: "영구 닫음", priority: 50});
  const dayHidden = noticeRow({title: "하루 숨김", priority: 60});
  const expiredHide = noticeRow({title: "숨김 만료", priority: 70});

  const {app, service} = await createNoticesApp({
    notices: [
      low,
      scheduled,
      high,
      ended,
      startsExactlyNow,
      endsExactlyNow,
      inactive,
      samePriorityOld,
      samePriorityNew,
      permanentlyClosed,
      dayHidden,
      expiredHide,
    ],
    dismissals: [
      {id: randomUUID(), noticeId: permanentlyClosed.id, userId: "user-1", mode: "once", dismissedUntil: null, dismissedAt: new Date(now - DAY)},
      {id: randomUUID(), noticeId: dayHidden.id, userId: "user-1", mode: "day", dismissedUntil: new Date(now + HOUR), dismissedAt: new Date(now)},
      {id: randomUUID(), noticeId: expiredHide.id, userId: "user-1", mode: "week", dismissedUntil: new Date(now - 1), dismissedAt: new Date(now - 8 * DAY)},
    ],
  });
  try {
    const response = await app.inject({method: "GET", url: "/notices/active"});
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "no-store");
    const ids = response.json().notices.map((notice) => notice.id);
    assert.deepEqual(ids, [
      expiredHide.id,
      high.id,
      low.id,
      samePriorityNew.id,
      samePriorityOld.id,
      startsExactlyNow.id,
    ]);
    assert.equal(response.json().notices.some((notice) => notice.id === dayHidden.id), false);
    assert.equal(response.json().notices.some((notice) => notice.id === permanentlyClosed.id), false);
    assert.equal(response.json().notices.some((notice) => notice.id === inactive.id), false);
    assert.equal(response.json().notices.some((notice) => notice.id === scheduled.id), false);
    assert.equal(response.json().notices.some((notice) => notice.id === ended.id), false);
    assert.equal(response.json().notices.some((notice) => notice.id === endsExactlyNow.id), false);

    const view = response.json().notices.find((notice) => notice.id === high.id);
    assert.deepEqual(Object.keys(view).sort(), [
      "allowHideDay",
      "allowHideWeek",
      "body",
      "ctaLabel",
      "ctaUrl",
      "endsAt",
      "id",
      "priority",
      "startsAt",
      "thumbnailUrl",
      "title",
    ]);
    assert.equal(view.isActive, undefined);

    // 숨김 만료 시각이 지나면 다시 보인다(서비스에 기준 시각을 넘겨 정확히 확인).
    const justBeforeExpiry = new Date(now - 2);
    const notYet = await service.listActive("user-1", justBeforeExpiry);
    assert.equal(notYet.some((notice) => notice.id === expiredHide.id), false);
    const rightAfterExpiry = await service.listActive("user-1", new Date(now));
    assert.equal(rightAfterExpiry.some((notice) => notice.id === expiredHide.id), true);

    // 다른 사용자에게는 영구 닫은 공지도 그대로 보인다.
    const {app: otherUserApp} = await createNoticesApp({
      principal: {mercuryUserId: "user-2"},
      notices: [permanentlyClosed],
      dismissals: [],
    });
    try {
      const other = await otherUserApp.inject({method: "GET", url: "/notices/active"});
      assert.deepEqual(
        other.json().notices.map((notice) => notice.id),
        [permanentlyClosed.id],
      );
    } finally {
      await otherUserApp.close();
    }
  } finally {
    await app.close();
  }
});

test("활성 공지 조회와 닫기는 로그인하지 않으면 401이다", async () => {
  const notice = noticeRow();
  const {app} = await createNoticesApp({principal: null, notices: [notice]});
  try {
    const active = await app.inject({method: "GET", url: "/notices/active"});
    assert.equal(active.statusCode, 401);
    const dismiss = await app.inject({
      method: "POST",
      url: `/notices/${notice.id}/dismiss`,
      payload: {mode: "day"},
    });
    assert.equal(dismiss.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("일회용 공지는 닫으면 그 사용자에게 영구히 다시 안 뜬다", async () => {
  const oneTime = noticeRow({
    title: "일회용 공지",
    allowHideDay: false,
    allowHideWeek: false,
  });
  const {app, dismissalRepo} = await createNoticesApp({notices: [oneTime]});
  try {
    const dismissed = await app.inject({
      method: "POST",
      url: `/notices/${oneTime.id}/dismiss`,
      payload: {mode: "once"},
    });
    assert.equal(dismissed.statusCode, 200);
    assert.equal(dismissed.headers["cache-control"], "no-store");
    assert.deepEqual(dismissed.json(), {
      noticeId: oneTime.id,
      mode: "once",
      dismissedUntil: null,
    });
    assert.equal(dismissalRepo.rows.length, 1);
    assert.equal(dismissalRepo.rows[0].userId, "user-1");
    assert.equal(dismissalRepo.rows[0].dismissedUntil, null);

    const active = await app.inject({method: "GET", url: "/notices/active"});
    assert.deepEqual(active.json().notices, []);
  } finally {
    await app.close();
  }
});

test("하루·일주일 숨김은 그 기간 동안만 공지를 숨기고, 허용하지 않은 방식은 400이다", async () => {
  const dayOnly = noticeRow({
    title: "하루만 허용",
    allowHideDay: true,
    allowHideWeek: false,
    endsAt: new Date(Date.now() + 30 * DAY),
  });
  const weekOnly = noticeRow({
    title: "일주일만 허용",
    allowHideDay: false,
    allowHideWeek: true,
    endsAt: new Date(Date.now() + 30 * DAY),
  });
  const {app, dismissalRepo, service} = await createNoticesApp({
    notices: [dayOnly, weekOnly],
  });
  try {
    const before = Date.now();
    const day = await app.inject({
      method: "POST",
      url: `/notices/${dayOnly.id}/dismiss`,
      payload: {mode: "day"},
    });
    assert.equal(day.statusCode, 200);
    const dayUntil = Date.parse(day.json().dismissedUntil);
    assert.ok(dayUntil >= before + DAY - 5000 && dayUntil <= Date.now() + DAY + 5000);
    assert.equal(dismissalRepo.rows.length, 1);
    assert.equal(dismissalRepo.rows[0].mode, "day");

    const week = await app.inject({
      method: "POST",
      url: `/notices/${weekOnly.id}/dismiss`,
      payload: {mode: "week"},
    });
    assert.equal(week.statusCode, 200);
    const weekUntil = Date.parse(week.json().dismissedUntil);
    assert.ok(
      weekUntil >= before + NOTICE_HIDE_WEEK_MS - 5000 &&
        weekUntil <= Date.now() + NOTICE_HIDE_WEEK_MS + 5000,
    );

    // 기간이 지나면 다시 뜬다.
    const hiding = await app.inject({method: "GET", url: "/notices/active"});
    assert.deepEqual(hiding.json().notices, []);
    const afterDay = await service.listActive("user-1", new Date(dayUntil + 1));
    assert.deepEqual(afterDay.map((notice) => notice.id), [dayOnly.id]);
    const exactlyAtEnd = await service.listActive("user-1", new Date(dayUntil));
    assert.equal(exactlyAtEnd.some((notice) => notice.id === dayOnly.id), true);
    const oneMsBefore = await service.listActive("user-1", new Date(dayUntil - 1));
    assert.equal(oneMsBefore.some((notice) => notice.id === dayOnly.id), false);

    // 허용하지 않은 모드는 거절한다.
    const weekOnDayOnly = await app.inject({
      method: "POST",
      url: `/notices/${dayOnly.id}/dismiss`,
      payload: {mode: "week"},
    });
    assert.equal(weekOnDayOnly.statusCode, 400);
    const dayOnWeekOnly = await app.inject({
      method: "POST",
      url: `/notices/${weekOnly.id}/dismiss`,
      payload: {mode: "day"},
    });
    assert.equal(dayOnWeekOnly.statusCode, 400);
    const onceOnRegular = await app.inject({
      method: "POST",
      url: `/notices/${dayOnly.id}/dismiss`,
      payload: {mode: "once"},
    });
    assert.equal(onceOnRegular.statusCode, 400);
    // 거절된 요청은 기존 닫기 기록을 바꾸지 않는다.
    assert.equal(dismissalRepo.rows.length, 2);
    assert.equal(dismissalRepo.rows.find((row) => row.noticeId === dayOnly.id).mode, "day");

    // 같은 공지를 다시 닫으면 새 행이 아니라 기존 기록을 갱신한다.
    const beforeAgain = Date.now();
    const again = await app.inject({
      method: "POST",
      url: `/notices/${dayOnly.id}/dismiss`,
      payload: {mode: "day"},
    });
    assert.equal(again.statusCode, 200);
    assert.equal(dismissalRepo.rows.length, 2);
    assert.ok(Date.parse(again.json().dismissedUntil) >= beforeAgain + DAY - 5000);

    // 잘못된 입력
    for (const [url, payload, expected] of [
      [`/notices/${randomUUID()}/dismiss`, {mode: "day"}, 404],
      ["/notices/not-a-uuid/dismiss", {mode: "day"}, 400],
      [`/notices/${dayOnly.id}/dismiss`, {mode: "forever"}, 400],
      [`/notices/${dayOnly.id}/dismiss`, {}, 400],
    ]) {
      const response = await app.inject({method: "POST", url, payload});
      assert.equal(response.statusCode, expected, `${url} ${JSON.stringify(payload)}`);
    }
  } finally {
    await app.close();
  }
});

test("서비스는 기준 시각으로 24시간·7일을 정확히 계산하고 영구 닫기를 덮어쓰지 않는다", async () => {
  const now = new Date("2027-01-01T09:00:00.000Z");
  const widePeriod = {
    startsAt: new Date(now.getTime() - DAY),
    endsAt: new Date(now.getTime() + 400 * DAY),
  };
  const dayNotice = noticeRow({allowHideDay: true, allowHideWeek: false, ...widePeriod});
  const weekNotice = noticeRow({allowHideDay: true, allowHideWeek: true, ...widePeriod});
  const oneTime = noticeRow({allowHideDay: false, allowHideWeek: false, ...widePeriod});
  const {app, service, noticeRepo} = await createNoticesApp({
    notices: [dayNotice, weekNotice, oneTime],
  });
  try {
    const day = await service.dismiss("user-1", dayNotice.id, "day", now);
    assert.equal(day.dismissedUntil, new Date(now.getTime() + DAY).toISOString());
    const week = await service.dismiss("user-1", weekNotice.id, "week", now);
    assert.equal(
      week.dismissedUntil,
      new Date(now.getTime() + NOTICE_HIDE_WEEK_MS).toISOString(),
    );
    const once = await service.dismiss("user-1", oneTime.id, "once", now);
    assert.equal(once.dismissedUntil, null);
    assert.equal(once.mode, "once");

    // 일회용 공지를 관리자가 나중에 기간 숨김 가능으로 바꿔도, 이미 영구히 닫은 사용자에게는 그대로다.
    noticeRepo.rows.find((row) => row.id === oneTime.id).allowHideDay = true;
    const kept = await service.dismiss("user-1", oneTime.id, "day", now);
    assert.equal(kept.dismissedUntil, null);
    const active = await service.listActive("user-1", new Date(now.getTime() + 365 * DAY));
    assert.equal(active.some((notice) => notice.id === oneTime.id), false);
    assert.equal(active.some((notice) => notice.id === dayNotice.id), true);
    assert.equal(active.some((notice) => notice.id === weekNotice.id), true);

    // 다른 사용자·다른 기준 시각에는 영향이 없다.
    const otherUser = await service.listActive("user-2", new Date(now.getTime() + 1));
    assert.equal(otherUser.length, 3);

    await assert.rejects(
      () => service.dismiss("user-1", randomUUID(), "day", now),
      (error) => error.status === 404,
    );
  } finally {
    await app.close();
  }
});

test("공지 테이블 마이그레이션은 기간·숨김 옵션·우선순위와 계정별 닫기 기록을 만든다", async () => {
  const statements = [];
  const runner = {query: async (sql) => statements.push(sql)};
  const migration = new AddPopupNotices1792281600000();
  assert.equal(migration.name, "AddPopupNotices1792281600000");
  await migration.up(runner);

  const upSql = statements.join("\n");
  assert.match(upSql, /CREATE TABLE IF NOT EXISTS "popup_notice"/);
  assert.match(upSql, /"startsAt" timestamptz NOT NULL/);
  assert.match(upSql, /"endsAt" timestamptz NOT NULL/);
  assert.match(upSql, /"allowHideDay" boolean NOT NULL DEFAULT true/);
  assert.match(upSql, /"allowHideWeek" boolean NOT NULL DEFAULT true/);
  assert.match(upSql, /"isActive" boolean NOT NULL DEFAULT true/);
  assert.match(upSql, /"priority" integer NOT NULL DEFAULT 0/);
  assert.match(upSql, /"thumbnailUrl" text NULL/);
  assert.match(upSql, /CHECK \("endsAt" > "startsAt"\)/);
  assert.match(upSql, /CREATE TABLE IF NOT EXISTS "popup_notice_dismissal"/);
  assert.match(upSql, /"noticeId" uuid NOT NULL REFERENCES "popup_notice"\("id"\) ON DELETE CASCADE/);
  assert.match(upSql, /"userId" varchar\(255\) NOT NULL/);
  assert.match(upSql, /"dismissedUntil" timestamptz NULL/);
  assert.match(
    upSql,
    /CREATE UNIQUE INDEX IF NOT EXISTS "uq_popup_notice_dismissal_notice_user"/,
  );
  assert.equal(statements.length, 5);

  await migration.down(runner);
  assert.equal(statements.length, 7);
  assert.match(statements[5], /DROP TABLE IF EXISTS "popup_notice_dismissal"/);
  assert.match(statements[6], /DROP TABLE IF EXISTS "popup_notice"/);
});

test("어드민 공지 저장 라우트만 큰 본문 한도와 별도 요청 한도를 쓴다", () => {
  assert.equal(NOTICE_ADMIN_BODY_LIMIT_BYTES, 2 * 1024 * 1024);
  assert.equal(bodyLimitForRoute("POST", "/admin/notices"), NOTICE_ADMIN_BODY_LIMIT_BYTES);
  assert.equal(
    bodyLimitForRoute("PATCH", `/admin/notices/${randomUUID()}`),
    NOTICE_ADMIN_BODY_LIMIT_BYTES,
  );
  assert.equal(bodyLimitForRoute("PATCH", "/admin/notices/"), NOTICE_ADMIN_BODY_LIMIT_BYTES);
  assert.equal(bodyLimitForRoute("GET", "/admin/notices"), undefined);
  assert.equal(bodyLimitForRoute("POST", `/notices/${randomUUID()}/dismiss`), undefined);
  assert.equal(bodyLimitForRoute("POST", "/admin/notices-other"), undefined);

  assert.deepEqual(strictRateLimitForRoute("POST", "/admin/notices"), {
    max: 30,
    timeWindow: "1 minute",
  });
  assert.equal(strictRateLimitForRoute("PATCH", `/admin/notices/${randomUUID()}`).max, 30);
  assert.equal(strictRateLimitForRoute("DELETE", `/admin/notices/${randomUUID()}`).max, 30);
  assert.equal(strictRateLimitForRoute("GET", "/admin/notices"), undefined);
  assert.equal(strictRateLimitForRoute("POST", "/admin/metrics/activity"), undefined);
  assert.equal(strictRateLimitForRoute("POST", "/admin/notices-other"), undefined);
});
