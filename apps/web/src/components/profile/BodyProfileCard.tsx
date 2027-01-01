"use client";

import {
  GENDERS,
  GENDER_LABELS,
  HEIGHT_CM_MAX,
  HEIGHT_CM_MIN,
  type Gender,
} from "@poo-diary/shared";
import { useEffect, useState } from "react";
import { useProfile, useUpdateProfile } from "@/hooks/useProfile";

const GENDER_OPTIONS: {value: Gender | null; label: string}[] = [
  ...GENDERS.map((value) => ({value, label: GENDER_LABELS[value]})),
  {value: null, label: "미입력"},
];

export function BodyProfileCard() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const [height, setHeight] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);

  const savedHeight = profile.data?.heightCm ?? null;
  const savedGender = profile.data?.gender ?? null;

  useEffect(() => {
    if (!profile.data) return;
    setHeight(
      profile.data.heightCm === null || profile.data.heightCm === undefined
        ? ""
        : String(profile.data.heightCm),
    );
    setGender(profile.data.gender ?? null);
  }, [profile.data?.heightCm, profile.data?.gender]);

  const trimmed = height.trim();
  const parsedHeight = trimmed === "" ? null : Number(trimmed);
  const heightValid =
    parsedHeight === null ||
    (Number.isFinite(parsedHeight) &&
      parsedHeight >= HEIGHT_CM_MIN &&
      parsedHeight <= HEIGHT_CM_MAX);
  const dirty = parsedHeight !== savedHeight || gender !== savedGender;

  return (
    <section
      className="card mb-4 border border-amber-100 p-5"
      aria-labelledby="body-profile-title"
    >
      <h2
        id="body-profile-title"
        className="text-lg font-black text-amber-900"
      >
        키 · 성별
      </h2>
      <p className="mt-1 text-xs text-gray-600">
        입력하면 인바디와 AI 팁·질문이 체지방률과 골격근량 밸런스를 키·성별
        맥락에서 해석해요. 비워 두어도 괜찮아요.
      </p>
      <label className="mt-3 block">
        <span className="text-xs font-bold text-amber-900">키 (cm)</span>
        <input
          type="number"
          inputMode="decimal"
          min={HEIGHT_CM_MIN}
          max={HEIGHT_CM_MAX}
          step="0.1"
          value={height}
          disabled={!profile.data || update.isPending}
          placeholder={`예: 165 (${HEIGHT_CM_MIN}~${HEIGHT_CM_MAX})`}
          aria-invalid={!heightValid}
          onChange={(event) => setHeight(event.target.value)}
          className="mt-1 w-full rounded-xl border border-amber-100 bg-amber-50/50 px-3 py-2 text-sm text-amber-950 outline-none placeholder:text-amber-900/40 focus:border-amber-400 disabled:opacity-60"
        />
      </label>
      {!heightValid && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          키는 {HEIGHT_CM_MIN}~{HEIGHT_CM_MAX}cm 사이 숫자로 입력해 주세요.
        </p>
      )}
      <div className="mt-3">
        <span className="text-xs font-bold text-amber-900">성별</span>
        <div
          className="mt-1 grid grid-cols-4 gap-1.5"
          role="group"
          aria-label="성별"
        >
          {GENDER_OPTIONS.map(({value, label}) => {
            const selected = gender === value;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={selected}
                disabled={!profile.data || update.isPending}
                onClick={() => setGender(value)}
                className={`rounded-xl border px-1.5 py-2 text-center text-sm font-bold disabled:opacity-60 ${selected ? "border-amber-700 bg-amber-100 text-amber-950" : "border-amber-100 bg-amber-50/50 text-amber-900"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <button
        type="button"
        disabled={!profile.data || !dirty || !heightValid || update.isPending}
        onClick={() =>
          update.mutate({heightCm: parsedHeight, gender})
        }
        className="mt-3 w-full rounded-xl bg-amber-800 py-2.5 text-xs font-bold text-white disabled:opacity-40"
      >
        {update.isPending ? "저장 중…" : "키·성별 저장"}
      </button>
      {profile.isPending && (
        <p role="status" className="mt-2 text-xs text-gray-600">
          키·성별을 불러오는 중이에요.
        </p>
      )}
      {profile.isError && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          키·성별을 불러오지 못했어요.{" "}
          <button
            type="button"
            className="font-bold underline"
            onClick={() => void profile.refetch()}
          >
            다시 시도
          </button>
        </p>
      )}
      {update.isSuccess && !dirty && (
        <p role="status" className="mt-2 text-xs text-emerald-800">
          키·성별을 저장했어요.
        </p>
      )}
      {update.isError && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          키·성별을 저장하지 못했어요. 값을 확인하고 다시 시도해 주세요.
        </p>
      )}
    </section>
  );
}
