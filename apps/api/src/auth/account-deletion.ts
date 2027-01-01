import type {EntityManager} from "typeorm";

interface DeletionStatement {
  sql: string;
  params: unknown[];
}

/**
 * 푸 다이어리 내부 계정(mercury_user)과 그 계정에 연결된 모든 기록을
 * 호출자의 DB 트랜잭션 안에서 삭제한다.
 *
 * - 삭제 대상은 푸 다이어리 앱 데이터뿐이다. Keycloak/Mercury Lab 통합계정은
 *   건드리지 않으므로 다른 Mercury Lab 서비스에는 영향이 없다.
 * - 마이그레이션 이전 기기 사용자(legacy_device_user)와 연결된 계정이면
 *   그 레거시 ID로 남은 기록도 함께 정리한다.
 * - account_link는 mercury_user와 legacy_device_user를 ON DELETE RESTRICT로
 *   참조하므로 mercury_user와 legacy_device_user를 지우기 전에 삭제한다.
 */
export async function deletePooDiaryAccountData(
  manager: EntityManager,
  mercuryUserId: string,
  legacyDeviceUserIds: string[] = [],
): Promise<void> {
  const legacyIds = [
    ...new Set(
      legacyDeviceUserIds.map((id) => id.trim()).filter((id) => id.length > 0),
    ),
  ];
  const ownerParams = [mercuryUserId, legacyIds];
  const ownerWhere = `("mercuryUserId" = $1 OR "userId" = ANY($2::text[]))`;

  const statements: DeletionStatement[] = [
    // workout_session 하위 기록. FK ON DELETE CASCADE지만 누락 여부가 드러나도록 명시적으로 지운다.
    {
      sql: `DELETE FROM "strength_set" WHERE "sessionId" IN (SELECT "id" FROM "workout_session" WHERE ${ownerWhere})`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "climbing_result" WHERE "sessionId" IN (SELECT "id" FROM "workout_session" WHERE ${ownerWhere})`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "cardio_record" WHERE "sessionId" IN (SELECT "id" FROM "workout_session" WHERE ${ownerWhere})`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "diary_entry" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "daily_bowel_status" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "food_entry" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "workout_session" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "menstrual_cycle" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    // inbody_record·daily_advice·advice_questions·advice_question_gate의 "userId"는
    // 레거시 기기 ID가 아니라 mercury_user.mercury_user_id를 가리킨다.
    {
      sql: `DELETE FROM "inbody_record" WHERE "userId" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "daily_advice" WHERE "userId" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "advice_questions" WHERE "userId" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "advice_question_gate" WHERE "userId" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "suggestion_hide" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    // 팝업 공지 닫기 기록의 "userId"도 mercury_user_id를 가리킨다.
    {
      sql: `DELETE FROM "popup_notice_dismissal" WHERE "userId" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "discord_reminder_delivery" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "discord_reminder_setting" WHERE ${ownerWhere}`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "account_link" WHERE "mercury_user_id" = $1 OR "legacy_device_user_id" = ANY($2::uuid[])`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "app_session" WHERE "mercury_user_id" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "account_access_log" WHERE "mercury_user_id" = $1`,
      params: [mercuryUserId],
    },
    {
      sql: `DELETE FROM "account_audit_log" WHERE "mercury_user_id" = $1 OR "legacy_device_user_id" = ANY($2::uuid[])`,
      params: ownerParams,
    },
    {
      sql: `DELETE FROM "oidc_auth_transaction" WHERE "legacyDeviceUserId" = ANY($1::uuid[])`,
      params: [legacyIds],
    },
    {
      sql: `DELETE FROM "legacy_device_user" WHERE "id" = ANY($1::uuid[])`,
      params: [legacyIds],
    },
    {
      sql: `DELETE FROM "mercury_user" WHERE "mercury_user_id" = $1`,
      params: [mercuryUserId],
    },
  ];

  for (const statement of statements) {
    await manager.query(statement.sql, statement.params);
  }
}
