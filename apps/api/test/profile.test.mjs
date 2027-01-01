import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import {plainToInstance} from "class-transformer";
import {validate} from "class-validator";
import {UpdateProfileDto} from "../dist-test/profile/auth/dto/update-profile.dto.js";
import {AddUserBodyProfile1792195200000} from "../dist-test/profile/migrations/1792195200000-add-user-body-profile.js";

async function invalidProperties(body) {
  const dto = plainToInstance(UpdateProfileDto, body);
  const errors = await validate(dto);
  return errors.map((error) => error.property).sort();
}

test("profile update accepts optional height and gender, including clearing them with null", async () => {
  assert.deepEqual(await invalidProperties({goalMode: "loss"}), []);
  assert.deepEqual(await invalidProperties({heightCm: 165, gender: "female"}), []);
  assert.deepEqual(await invalidProperties({heightCm: 165.5, gender: "male"}), []);
  assert.deepEqual(await invalidProperties({heightCm: 100, gender: "other"}), []);
  assert.deepEqual(await invalidProperties({heightCm: 250}), []);
  assert.deepEqual(await invalidProperties({heightCm: null, gender: null}), []);
  assert.deepEqual(await invalidProperties({heightCm: 172, gender: null}), []);
});

test("profile update rejects unreasonable heights, unknown genders, and non-numeric heights", async () => {
  assert.deepEqual(await invalidProperties({heightCm: 99.9}), ["heightCm"]);
  assert.deepEqual(await invalidProperties({heightCm: 250.1}), ["heightCm"]);
  assert.deepEqual(await invalidProperties({heightCm: 0}), ["heightCm"]);
  assert.deepEqual(await invalidProperties({heightCm: -165}), ["heightCm"]);
  assert.deepEqual(await invalidProperties({heightCm: Number.NaN}), ["heightCm"]);
  assert.deepEqual(await invalidProperties({heightCm: "165"}), ["heightCm"]);
  assert.deepEqual(await invalidProperties({gender: "unknown"}), ["gender"]);
  assert.deepEqual(await invalidProperties({gender: "FEMALE"}), ["gender"]);
  assert.deepEqual(await invalidProperties({heightCm: 300, gender: "x"}), ["gender", "heightCm"]);
});

test("body profile migration adds nullable height and gender columns with range and value checks", async () => {
  const statements = [];
  const runner = {query: async (sql) => statements.push(sql)};
  const migration = new AddUserBodyProfile1792195200000();
  assert.equal(migration.name, "AddUserBodyProfile1792195200000");
  await migration.up(runner);
  assert.equal(statements.length, 1);
  assert.match(statements[0], /ALTER TABLE "mercury_user"/);
  assert.match(statements[0], /ADD COLUMN "heightCm" double precision/);
  assert.match(statements[0], /ADD COLUMN "gender" varchar\(8\)/);
  assert.match(statements[0], /"heightCm" IS NULL OR \("heightCm" >= 100 AND "heightCm" <= 250\)/);
  assert.match(statements[0], /"gender" IS NULL OR "gender" IN \('female', 'male', 'other'\)/);
  assert.doesNotMatch(statements[0], /NOT NULL/);

  await migration.down(runner);
  assert.equal(statements.length, 2);
  assert.match(statements[1], /DROP COLUMN "gender"/);
  assert.match(statements[1], /DROP COLUMN "heightCm"/);
});
