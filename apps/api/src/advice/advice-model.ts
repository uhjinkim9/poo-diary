import type {DailyAdviceContent} from "@poo-diary/shared";

const text = {type: "string"};
const object = <T extends Record<string, unknown>>(properties: T) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const ADVICE_SCHEMA = object({
  summary: text,
  nutritionAndMeals: object({
    macroDirection: text,
    energyDirection: text,
    portionGuide: text,
    menuExamples: {type: "array", items: text, minItems: 2, maxItems: 3},
  }),
  workoutAndRest: object({weeklyFrequency: text, todayIntensity: text, restTiming: text}),
  gutAndCycleNote: object({gutNote: text, cycleNote: {type: ["string", "null"]}}),
});

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid advice object");
  }
  return value as Record<string, unknown>;
}

function line(value: unknown, maxLength = 500): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Invalid advice text");
  }
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) return trimmed;

  const prefix = trimmed.slice(0, maxLength);
  const sentence = /[\s\S]*[.!?。！？](?=\s|$)/u.exec(prefix)?.[0];
  if (sentence && sentence.length >= maxLength * 0.6) return sentence;

  const clipped = trimmed.slice(0, maxLength - 1).replace(/[\uD800-\uDBFF]$/u, "");
  const word = /[\s\S]*(?=\s)/u.exec(clipped)?.[0];
  return (word && word.length >= maxLength * 0.6 ? word : clipped).trimEnd() + "…";
}

const SENTENCE_BOUNDARY = /(?<=[.!?。！？])(?!\d)\s+/u;

function dedupeSentences(value: string, seen: Set<string>): string {
  const parts = value.split(SENTENCE_BOUNDARY).map((part) => part.trim()).filter(Boolean);
  const kept = parts.filter((part) => !seen.has(part));
  for (const part of kept) seen.add(part);
  return kept.join(" ");
}

export function parseAdvice(text: string, includeCycle: boolean): DailyAdviceContent {
  const result = record(JSON.parse(text));
  const nutrition = record(result.nutritionAndMeals);
  const workout = record(result.workoutAndRest);
  const notes = record(result.gutAndCycleNote);
  if (!Array.isArray(nutrition.menuExamples) || nutrition.menuExamples.length < 2 || nutrition.menuExamples.length > 3) {
    throw new Error("Invalid advice menus");
  }
  const seen = new Set<string>();
  const dedupe = (value: string) => dedupeSentences(value, seen);
  const summary = dedupe(line(result.summary, 240).replace(/\s+/g, " "));
  const nutritionAndMeals = {
    macroDirection: dedupe(line(nutrition.macroDirection)),
    energyDirection: dedupe(line(nutrition.energyDirection)),
    portionGuide: dedupe(line(nutrition.portionGuide)),
    menuExamples: nutrition.menuExamples.map((menu) => line(menu, 120)),
  };
  const workoutAndRest = {
    weeklyFrequency: dedupe(line(workout.weeklyFrequency)),
    todayIntensity: dedupe(line(workout.todayIntensity)),
    restTiming: dedupe(line(workout.restTiming)),
  };
  const gutNote = dedupe(line(notes.gutNote));
  const cycleNote = includeCycle && notes.cycleNote !== null ? dedupe(line(notes.cycleNote)) : null;
  return {
    summary,
    nutritionAndMeals,
    workoutAndRest,
    gutAndCycleNote: {gutNote, cycleNote},
  };
}
