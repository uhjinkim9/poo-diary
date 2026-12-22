import "reflect-metadata";
import {plainToInstance} from "class-transformer";
import {validateSync} from "class-validator";
import assert from "node:assert/strict";
import test from "node:test";
import range from "../dist-test/record-range/common/record-date-range.js";
import workout from "../dist-test/record-range/workout/workout.service.js";
import {SaveWorkoutDayDto} from "../dist-test/record-range/workout/dto/save-workout-day.dto.js";

test("validates optional calendar dates and rejects invalid ranges with HTTP 400", () => {
  assert.deepEqual(range.parseRecordDateRange(undefined, undefined), {
    from: undefined, to: undefined,
  });
  assert.equal(range.parseRecordDateRange(undefined, "2024-02-29").to, "2024-02-29");
  for (const date of ["", "0000-01-01", "2026-02-29", "2026-6-01", "2026-06-01\n", ["2026-06-01"]]) {
    assert.throws(() => range.parseRecordDateRange(date, undefined), {status: 400});
  }
  assert.throws(() => range.parseRecordDateRange("2026-06-02", "2026-06-01"), {status: 400});
});

test("keeps full inclusive KST dates in timestamp filters and workout dates", () => {
  const day = "2026-06-01";
  const [start, end] = range.recordedAtRange({from: day, to: day}).value;
  assert.equal(start.type, "moreThanOrEqual");
  assert.equal(start.value.toISOString(), "2026-05-31T15:00:00.000Z");
  assert.equal(end.type, "lessThan");
  assert.equal(end.value.toISOString(), "2026-06-01T15:00:00.000Z");
  assert.deepEqual(range.recordedAtRange({from: day}), start);
  assert.deepEqual(range.recordedAtRange({to: day}), end);
  assert.equal(range.recordedAtRange({}), undefined);
  assert.equal(range.workoutDateRange({to: day}).type, "lessThanOrEqual");
  assert.equal(range.workoutDateRange({from: day}).value, day);
});

test("groups workout details in repository order with one IN lookup per detail type", async () => {
  const calls = [];
  const repository = (name, records) => ({
    find: async (options) => { calls.push({name, options}); return records; },
  });
  const row = {kind: "strength", bodyParts: [], createdAt: new Date(0), updatedAt: new Date(0)};
  const service = new workout.WorkoutService(
    repository("sessions", [{...row, id: "b"}, {...row, id: "a"}, {...row, id: "c"}]),
    repository("sets", [
      {id: "a1", sessionId: "a", setNumber: 1, weightKg: "10.5"},
      {id: "b1", sessionId: "b", setNumber: 1, weightKg: null},
      {id: "a2", sessionId: "a", setNumber: 2, weightKg: "20"},
    ]),
    repository("climbs", [{id: "b-climb", sessionId: "b"}]),
    repository("cardios", [{id: "a-cardio", sessionId: "a"}]),
  );
  const today = "2026-06-01";
  const result = await service.all({kind: "mercury", mercuryUserId: "owner"}, {from: today});
  assert.equal(calls.length, 4);
  assert.equal(calls[0].options.where.mercuryUserId, "owner");
  assert.equal(calls[0].options.where.workoutDate.value, today);
  for (const {options} of calls.slice(1)) {
    assert.equal(options.where.sessionId.type, "in");
    assert.deepEqual(options.where.sessionId.value, ["b", "a", "c"]);
  }
  assert.deepEqual(result.map((item) => item.id), ["b", "a", "c"]);
  assert.deepEqual(result.map((item) => item.strengthSets.map((set) => set.weightKg)), [[null], [10.5, 20], []]);
  assert.deepEqual(result.map((item) => item.climbingResults.map((climb) => climb.id)), [["b-climb"], [], []]);
  assert.deepEqual(result.map((item) => item.cardioRecords.map((cardio) => cardio.id)), [[], ["a-cardio"], []]);
});
test("validates, saves and reloads optional volleyball details", async () => {
  const payload = (volleyball) => plainToInstance(SaveWorkoutDayDto, {
    sessions: [{kind: "volleyball", volleyball}],
  });
  const dto = payload({durationMinutes: 60, score: " 2:1 ", position: " 세터 "});
  assert.deepEqual(validateSync(dto), []);
  assert.ok(validateSync(payload({durationMinutes: -1})).length);
  assert.ok(validateSync(payload([])).length);
  assert.deepEqual(validateSync(payload(undefined)), []);

  const rows = [];
  const manager = {
    find: async () => [],
    create: (_, values) => values,
    save: async (_, values) => {
      const row = {...values, id: "volleyball", createdAt: new Date(0), updatedAt: new Date(0)};
      rows.push(row);
      return row;
    },
  };
  const sessions = {
    manager: {transaction: (write) => write(manager)},
    find: async () => rows,
  };
  const empty = {find: async () => []};
  const service = new workout.WorkoutService(sessions, empty, empty, empty);
  const [saved] = await service.saveDay(
    {kind: "mercury", mercuryUserId: "owner"}, "2026-06-01", dto,
  );
  assert.equal(saved.kind, "volleyball");
  assert.deepEqual(saved.volleyball, {durationMinutes: 60, score: "2:1", position: "세터"});
});
