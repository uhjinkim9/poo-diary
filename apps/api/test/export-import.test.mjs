import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import {parseExportImportPayload} from "../dist-test/export-import/export/import-payload.js";
import {ImportService} from "../dist-test/export-import/export/import.service.js";

const T1 = "2026-12-27T23:30:00.000Z";
const T2 = "2026-12-28T01:15:00.000Z";

function sampleExport() {
  return {
    formatVersion: 1,
    exportedAt: "2026-12-28T12:00:00.000Z",
    profile: {
      id: "mercury-1",
      email: "tester@example.com",
      displayName: "테스터",
      goalMode: "balanced",
      cycleEnabled: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    diaryEntries: [
      {
        id: "d1",
        bristolType: 4,
        color: "brown",
        hasPain: false,
        painLevel: null,
        foods: ["meat", "rice"],
        mealNote: "김치찌개",
        menstrualDay: null,
        hadEnoughSleep: true,
        overate: false,
        hadUrgency: false,
        wasHardToHold: false,
        hadToStrain: false,
        feltIncomplete: false,
        feltRelieved: true,
        spentLongInToilet: false,
        memo: null,
        recordedAt: T1,
        createdAt: "2026-12-27T23:31:00.000Z",
        updatedAt: "2026-12-27T23:31:00.000Z",
      },
    ],
    dailyBowelStatuses: [
      {
        id: "b1",
        statusDate: "2026-12-27",
        noBowelMovement: false,
        createdAt: "2026-12-27T23:31:00.000Z",
        updatedAt: "2026-12-27T23:31:00.000Z",
      },
    ],
    foodEntries: [
      {
        id: "f1",
        mealGroupId: "11111111-1111-4111-8111-111111111111",
        menu: "김치찌개",
        tags: ["soup", "spicy"],
        sourceDiaryEntryId: null,
        recordedAt: "2026-12-27T12:00:00.000Z",
        createdAt: "2026-12-27T12:01:00.000Z",
        updatedAt: "2026-12-27T12:01:00.000Z",
      },
    ],
    workoutSessions: [
      {
        id: "w1",
        workoutDate: "2026-12-27",
        kind: "strength",
        bodyParts: ["가슴"],
        note: "가슴날",
        gymName: null,
        runningDistanceKm: null,
        runningPace: null,
        runningCadence: null,
        volleyballDurationMinutes: null,
        volleyballScore: null,
        volleyballPosition: null,
        createdAt: "2026-12-27T10:00:00.000Z",
        updatedAt: "2026-12-27T10:00:00.000Z",
        strengthSets: [
          {id: "s1", exercise: "벤치프레스", setNumber: 1, weightKg: "40.00", reps: 10},
        ],
        climbingResults: [],
        cardioRecords: [
          {
            id: "c1",
            position: 0,
            machine: "treadmill",
            durationMinutes: 20,
            durationSeconds: 0,
            calories: 200,
            speedKmh: "8.00",
            inclinePercent: "1.00",
            distanceKm: "2.50",
            level: null,
            cadenceRpm: null,
            steps: null,
          },
        ],
      },
    ],
    inBodyRecords: [
      {
        id: "i1",
        measuredAt: "2026-12-27T22:00:00.000Z",
        device: "InBody 970",
        weightKg: 60.5,
        skeletalMuscleKg: null,
        bodyFatKg: null,
        bmi: null,
        bodyFatPercent: 25.2,
        bmrKcal: null,
        score: null,
        waistHipRatio: null,
        visceralFatLevel: null,
        totalBodyWaterL: null,
        proteinKg: null,
        mineralKg: null,
      },
    ],
    menstrualCycles: [
      {
        id: "m1",
        startedAt: "2026-12-01",
        endedAt: "2026-12-05",
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-05T00:00:00.000Z",
      },
    ],
  };
}

const clone = (value) => JSON.parse(JSON.stringify(value));

test("parses the GET /export JSON structure into importable records", () => {
  const parsed = parseExportImportPayload(sampleExport());
  assert.equal(parsed.formatVersion, 1);
  assert.equal(parsed.diaryEntries.length, 1);
  assert.equal(parsed.diaryEntries[0].recordedAt.toISOString(), T1);
  assert.deepEqual(parsed.diaryEntries[0].foods, ["meat", "rice"]);
  assert.equal(parsed.dailyBowelStatuses[0].statusDate, "2026-12-27");
  assert.equal(parsed.foodEntries[0].mealGroupId, "11111111-1111-4111-8111-111111111111");
  assert.deepEqual(parsed.foodEntries[0].tags, ["soup", "spicy"]);
  assert.equal(parsed.workoutSessions[0].strengthSets[0].weightKg, "40.00");
  assert.equal(parsed.workoutSessions[0].cardioRecords[0].speedKmh, "8.00");
  assert.equal(parsed.inBodyRecords[0].measuredAt.toISOString(), "2026-12-27T22:00:00.000Z");
  assert.equal(parsed.inBodyRecords[0].weightKg, 60.5);
  assert.deepEqual(parsed.menstrualCycles[0], {startedAt: "2026-12-01", endedAt: "2026-12-05"});

  // 월경 주기 비활성 계정의 내보내기처럼 menstrualCycles가 빠져 있어도 받는다.
  const withoutCycles = clone(sampleExport());
  delete withoutCycles.menstrualCycles;
  assert.deepEqual(parseExportImportPayload(withoutCycles).menstrualCycles, []);
});

test("rejects invalid export payloads with HTTP 400 and a field path", () => {
  const cases = [
    ["root array", (s) => s, /파일 최상위/, () => []],
    ["root null", (s) => s, /파일 최상위/, () => null],
    ["missing formatVersion", (s) => delete s.formatVersion, /formatVersion/],
    ["string formatVersion", (s) => (s.formatVersion = "1"), /formatVersion/],
    ["unsupported formatVersion", (s) => (s.formatVersion = 2), /지원하지 않는 버전/],
    ["unknown top-level key", (s) => (s.unknown = true), /unknown/],
    ["missing diaryEntries", (s) => delete s.diaryEntries, /diaryEntries/],
    ["non-array foodEntries", (s) => (s.foodEntries = {}), /foodEntries/],
    ["invalid exportedAt", (s) => (s.exportedAt = "2026-12-28"), /exportedAt/],
    ["non-object profile", (s) => (s.profile = "me"), /profile/],
    ["diary bristolType below range", (s) => (s.diaryEntries[0].bristolType = 0), /diaryEntries\[0\]\.bristolType/],
    ["diary bristolType above range", (s) => (s.diaryEntries[0].bristolType = 8), /diaryEntries\[0\]\.bristolType/],
    ["diary bristolType not integer", (s) => (s.diaryEntries[0].bristolType = 3.5), /diaryEntries\[0\]\.bristolType/],
    ["diary bristolType string", (s) => (s.diaryEntries[0].bristolType = "4"), /diaryEntries\[0\]\.bristolType/],
    ["diary color", (s) => (s.diaryEntries[0].color = "purple"), /diaryEntries\[0\]\.color/],
    ["diary hasPain", (s) => (s.diaryEntries[0].hasPain = "no"), /diaryEntries\[0\]\.hasPain/],
    ["diary painLevel", (s) => (s.diaryEntries[0].painLevel = 6), /diaryEntries\[0\]\.painLevel/],
    ["diary food tag", (s) => (s.diaryEntries[0].foods = ["unknown"]), /diaryEntries\[0\]\.foods\[0\]/],
    ["diary mealNote length", (s) => (s.diaryEntries[0].mealNote = "가".repeat(201)), /diaryEntries\[0\]\.mealNote/],
    ["diary menstrualDay", (s) => (s.diaryEntries[0].menstrualDay = 8), /diaryEntries\[0\]\.menstrualDay/],
    ["diary memo length", (s) => (s.diaryEntries[0].memo = "가".repeat(301)), /diaryEntries\[0\]\.memo/],
    ["diary unknown field", (s) => (s.diaryEntries[0].extra = 1), /diaryEntries\[0\]\.extra/],
    ["diary impossible recordedAt", (s) => (s.diaryEntries[0].recordedAt = "2026-02-30T00:00:00Z"), /diaryEntries\[0\]\.recordedAt/],
    ["diary recordedAt without timezone", (s) => (s.diaryEntries[0].recordedAt = "2026-12-27T10:00:00"), /diaryEntries\[0\]\.recordedAt/],
    ["bowel statusDate invalid", (s) => (s.dailyBowelStatuses[0].statusDate = "2026-02-29"), /dailyBowelStatuses\[0\]\.statusDate/],
    ["bowel noBowelMovement type", (s) => (s.dailyBowelStatuses[0].noBowelMovement = 1), /dailyBowelStatuses\[0\]\.noBowelMovement/],
    ["food menu empty", (s) => (s.foodEntries[0].menu = ""), /foodEntries\[0\]\.menu/],
    ["food menu too long", (s) => (s.foodEntries[0].menu = "가".repeat(201)), /foodEntries\[0\]\.menu/],
    ["food tag invalid", (s) => (s.foodEntries[0].tags = ["nope"]), /foodEntries\[0\]\.tags\[0\]/],
    ["food mealGroupId not uuid", (s) => (s.foodEntries[0].mealGroupId = "group-1"), /foodEntries\[0\]\.mealGroupId/],
    ["workout kind", (s) => (s.workoutSessions[0].kind = "dance"), /workoutSessions\[0\]\.kind/],
    ["workout bodyPart", (s) => (s.workoutSessions[0].bodyParts = ["복근"]), /workoutSessions\[0\]\.bodyParts\[0\]/],
    ["workout date", (s) => (s.workoutSessions[0].workoutDate = "2026-13-01"), /workoutSessions\[0\]\.workoutDate/],
    ["workout strengthSets type", (s) => (s.workoutSessions[0].strengthSets = {}), /workoutSessions\[0\]\.strengthSets/],
    ["strength exercise empty", (s) => (s.workoutSessions[0].strengthSets[0].exercise = ""), /strengthSets\[0\]\.exercise/],
    ["strength setNumber", (s) => (s.workoutSessions[0].strengthSets[0].setNumber = 0), /strengthSets\[0\]\.setNumber/],
    ["strength weightKg negative", (s) => (s.workoutSessions[0].strengthSets[0].weightKg = "-1"), /strengthSets\[0\]\.weightKg/],
    ["strength weightKg decimals", (s) => (s.workoutSessions[0].strengthSets[0].weightKg = "12.345"), /strengthSets\[0\]\.weightKg/],
    ["strength reps", (s) => (s.workoutSessions[0].strengthSets[0].reps = 0), /strengthSets\[0\]\.reps/],
    ["climbing level", (s) => (s.workoutSessions[0].climbingResults = [{level: 11, successCount: 1}]), /climbingResults\[0\]\.level/],
    ["cardio machine", (s) => (s.workoutSessions[0].cardioRecords[0].machine = "rower"), /cardioRecords\[0\]\.machine/],
    ["cardio durationSeconds", (s) => (s.workoutSessions[0].cardioRecords[0].durationSeconds = 60), /cardioRecords\[0\]\.durationSeconds/],
    ["cardio steps negative", (s) => (s.workoutSessions[0].cardioRecords[0].steps = -1), /cardioRecords\[0\]\.steps/],
    ["inbody measuredAt", (s) => (s.inBodyRecords[0].measuredAt = "2026-12-27"), /inBodyRecords\[0\]\.measuredAt/],
    ["inbody negative weight", (s) => (s.inBodyRecords[0].weightKg = -1), /inBodyRecords\[0\]\.weightKg/],
    ["inbody weight string", (s) => (s.inBodyRecords[0].weightKg = "60.5"), /inBodyRecords\[0\]\.weightKg/],
    ["inbody bodyFatPercent", (s) => (s.inBodyRecords[0].bodyFatPercent = 100.1), /inBodyRecords\[0\]\.bodyFatPercent/],
    ["inbody unknown metric", (s) => (s.inBodyRecords[0].muscleKg = 1), /inBodyRecords\[0\]\.muscleKg/],
    ["cycle startedAt", (s) => (s.menstrualCycles[0].startedAt = "2026-02-30"), /menstrualCycles\[0\]\.startedAt/],
    ["cycle endedAt before start", (s) => (s.menstrualCycles[0].endedAt = "2026-11-30"), /menstrualCycles\[0\]\.endedAt/],
    ["cycle endedAt invalid", (s) => (s.menstrualCycles[0].endedAt = "2026-12-99"), /menstrualCycles\[0\]\.endedAt/],
  ];
  for (const [name, mutate, pattern, make] of cases) {
    const input = make ? make() : clone(sampleExport());
    if (!make) mutate(input);
    assert.throws(
      () => parseExportImportPayload(input),
      (error) => error.status === 400 && pattern.test(error.message),
      name,
    );
  }
});

function sampleImportPayload() {
  const payload = sampleExport();
  // 일지: 기존 T1, 새 T2, 같은 파일 안의 T2 중복
  payload.diaryEntries.push(
    {...clone(payload.diaryEntries[0]), id: "d2", recordedAt: T2, memo: "new"},
    {...clone(payload.diaryEntries[0]), id: "d3", recordedAt: T2, memo: "new"},
  );
  // 배변 상태: 기존 12-27, 새 12-28
  payload.dailyBowelStatuses.push({
    ...clone(payload.dailyBowelStatuses[0]),
    id: "b2",
    statusDate: "2026-12-28",
    noBowelMovement: true,
  });
  // 식단: 기존 항목, 새 항목, 같은 파일 안의 새 항목 중복
  payload.foodEntries.push(
    {...clone(payload.foodEntries[0]), id: "f2", menu: "연어덮밥", recordedAt: "2026-12-28T02:00:00.000Z"},
    {...clone(payload.foodEntries[0]), id: "f3", menu: "연어덮밥", recordedAt: "2026-12-28T02:00:00.000Z"},
  );
  // 운동: 기존 근력(12-27, gymName null), 새 근력(12-26, 세트 2개),
  // 새 클라이밍(12-27, 암장 이름, 클라이밍 결과·유산소 1개)
  payload.workoutSessions.push(
    {
      ...clone(payload.workoutSessions[0]),
      id: "w2",
      workoutDate: "2026-12-26",
      note: "새 근력",
      strengthSets: [
        {id: "s2", exercise: "스쿼트", setNumber: 1, weightKg: "60.00", reps: 8},
        {id: "s3", exercise: "스쿼트", setNumber: 2, weightKg: "60.00", reps: 8},
      ],
      cardioRecords: [],
    },
    {
      ...clone(payload.workoutSessions[0]),
      id: "w3",
      workoutDate: "2026-12-27",
      kind: "climbing",
      bodyParts: [],
      note: null,
      gymName: "더클라임 봉천점",
      strengthSets: [],
      climbingResults: [{id: "cl1", level: 5, successCount: 3}],
      cardioRecords: [{...clone(payload.workoutSessions[0].cardioRecords[0]), id: "c2", position: 1}],
    },
  );
  // 인바디: 기존 measuredAt, 새 measuredAt
  payload.inBodyRecords.push({
    ...clone(payload.inBodyRecords[0]),
    id: "i2",
    measuredAt: "2026-12-28T22:00:00.000Z",
    weightKg: 59.8,
  });
  // 월경 주기: 기존 startedAt, 새 startedAt
  payload.menstrualCycles.push({
    ...clone(payload.menstrualCycles[0]),
    id: "m2",
    startedAt: "2026-11-01",
    endedAt: null,
  });
  return payload;
}

function createFakeDataSource({
  user = {id: "user-1", cycleEnabled: true},
  existing = {},
} = {}) {
  const saves = [];
  const finds = [];
  const stats = {transactionCalls: 0};
  let sessionCounter = 0;
  const manager = {
    findOne: async (entity, options) => {
      finds.push({entity: entity.name, options});
      if (entity.name === "MercuryUserEntity") return user;
      return null;
    },
    find: async (entity, options) => {
      finds.push({entity: entity.name, options});
      return existing[entity.name] ?? [];
    },
    create: (_entity, values) => ({...values}),
    save: async (entity, values) => {
      const list = Array.isArray(values) ? values : [values];
      const result = list.map((row) => {
        if (entity.name === "WorkoutSessionEntity") {
          sessionCounter += 1;
          return {...row, id: `new-session-${sessionCounter}`};
        }
        return row;
      });
      saves.push({entity: entity.name, rows: result});
      return Array.isArray(values) ? result : result[0];
    },
  };
  const dataSource = {
    transaction: async (run) => {
      stats.transactionCalls += 1;
      return run(manager);
    },
  };
  return {dataSource, saves, finds, stats};
}

function existingRecords() {
  return {
    DiaryEntryEntity: [{recordedAt: new Date(T1)}],
    DailyBowelStatusEntity: [{statusDate: "2026-12-27"}],
    FoodEntryEntity: [
      {
        recordedAt: new Date("2026-12-27T12:00:00.000Z"),
        menu: "김치찌개",
        tags: ["spicy", "soup"],
      },
    ],
    WorkoutSessionEntity: [
      {workoutDate: "2026-12-27", kind: "strength", gymName: null},
    ],
    InBodyRecordEntity: [{measuredAt: new Date("2026-12-27T22:00:00.000Z")}],
    MenstrualCycleEntity: [{startedAt: "2026-12-01"}],
  };
}

const savedRows = (saves, entityName) =>
  saves.filter((save) => save.entity === entityName).flatMap((save) => save.rows);

test("skips records already in the DB or repeated in the file and adds only new ones", async () => {
  const {dataSource, saves, stats} = createFakeDataSource({
    existing: existingRecords(),
  });
  const service = new ImportService(dataSource);
  const result = await service.importUser("user-1", sampleImportPayload());

  assert.equal(stats.transactionCalls, 1);
  assert.equal(result.formatVersion, 1);
  assert.deepEqual(result.results, {
    diaryEntries: {added: 1, skipped: 2},
    dailyBowelStatuses: {added: 1, skipped: 1},
    foodEntries: {added: 1, skipped: 2},
    workoutSessions: {added: 2, skipped: 1},
    inBodyRecords: {added: 1, skipped: 1},
    menstrualCycles: {added: 1, skipped: 1},
  });
  assert.deepEqual(result.summary, {added: 7, skipped: 8});

  const diaries = savedRows(saves, "DiaryEntryEntity");
  assert.equal(diaries.length, 1);
  assert.equal(diaries[0].mercuryUserId, "user-1");
  assert.equal(diaries[0].userId, null);
  assert.equal(diaries[0].recordedAt.toISOString(), T2);
  assert.equal(diaries[0].memo, "new");

  const bowel = savedRows(saves, "DailyBowelStatusEntity");
  assert.equal(bowel.length, 1);
  assert.equal(bowel[0].statusDate, "2026-12-28");
  assert.equal(bowel[0].noBowelMovement, true);
  assert.equal(bowel[0].mercuryUserId, "user-1");

  const foods = savedRows(saves, "FoodEntryEntity");
  assert.equal(foods.length, 1);
  assert.equal(foods[0].menu, "연어덮밥");
  assert.equal(foods[0].mealGroupId, "11111111-1111-4111-8111-111111111111");
  assert.equal(foods[0].mercuryUserId, "user-1");

  const sessions = savedRows(saves, "WorkoutSessionEntity");
  assert.equal(sessions.length, 2);
  assert.deepEqual(sessions.map((row) => row.id), ["new-session-1", "new-session-2"]);
  assert.equal(sessions[0].workoutDate, "2026-12-26");
  assert.equal(sessions[0].mercuryUserId, "user-1");
  assert.equal(sessions[1].kind, "climbing");
  assert.equal(sessions[1].gymName, "더클라임 봉천점");

  // 하위 기록은 새로 저장된 세션의 id와 연결된다.
  const sets = savedRows(saves, "StrengthSetEntity");
  assert.equal(sets.length, 2);
  assert.ok(sets.every((row) => row.sessionId === "new-session-1"));
  assert.deepEqual(sets.map((row) => row.exercise), ["스쿼트", "스쿼트"]);
  const climbs = savedRows(saves, "ClimbingResultEntity");
  assert.deepEqual(climbs, [{level: 5, successCount: 3, sessionId: "new-session-2"}]);
  const cardios = savedRows(saves, "CardioRecordEntity");
  assert.equal(cardios.length, 1);
  assert.equal(cardios[0].sessionId, "new-session-2");
  assert.equal(cardios[0].position, 1);

  const inbody = savedRows(saves, "InBodyRecordEntity");
  assert.equal(inbody.length, 1);
  assert.equal(inbody[0].userId, "user-1");
  assert.equal(inbody[0].measuredAt.toISOString(), "2026-12-28T22:00:00.000Z");
  assert.equal(inbody[0].weightKg, 59.8);

  const cycles = savedRows(saves, "MenstrualCycleEntity");
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].mercuryUserId, "user-1");
  assert.equal(cycles[0].startedAt, "2026-11-01");
  assert.equal(cycles[0].endedAt, null);
});

test("does not import menstrual cycles when the user has cycle tracking disabled", async () => {
  const {dataSource, saves, finds} = createFakeDataSource({
    user: {id: "user-1", cycleEnabled: false},
    existing: {},
  });
  const service = new ImportService(dataSource);
  const result = await service.importUser("user-1", sampleImportPayload());

  assert.deepEqual(result.results.menstrualCycles, {added: 0, skipped: 2});
  assert.equal(
    finds.some((find) => find.entity === "MenstrualCycleEntity"),
    false,
  );
  assert.equal(savedRows(saves, "MenstrualCycleEntity").length, 0);
  // 다른 기록은 그대로 가져온다.
  assert.equal(result.results.diaryEntries.added, 2);
  assert.equal(result.results.diaryEntries.skipped, 1);
  assert.equal(result.summary.added, 11);
});

test("rejects an invalid payload before opening a transaction", async () => {
  const {dataSource, saves, stats} = createFakeDataSource();
  const service = new ImportService(dataSource);
  const broken = sampleImportPayload();
  broken.diaryEntries[0].bristolType = 99;

  await assert.rejects(
    () => service.importUser("user-1", broken),
    (error) => error.status === 400 && /bristolType/.test(error.message),
  );
  assert.equal(stats.transactionCalls, 0);
  assert.equal(saves.length, 0);
});

test("fails with 404 when the signed-in user no longer exists", async () => {
  const {dataSource, saves} = createFakeDataSource({user: null});
  const service = new ImportService(dataSource);
  await assert.rejects(
    () => service.importUser("user-1", sampleImportPayload()),
    (error) => error.status === 404,
  );
  assert.equal(saves.length, 0);
});
