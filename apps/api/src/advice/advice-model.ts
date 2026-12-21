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

export function parseAdvice(text: string, includeCycle: boolean): DailyAdviceContent {
  const result = record(JSON.parse(text));
  const nutrition = record(result.nutritionAndMeals);
  const workout = record(result.workoutAndRest);
  const notes = record(result.gutAndCycleNote);
  if (!Array.isArray(nutrition.menuExamples) || nutrition.menuExamples.length < 2 || nutrition.menuExamples.length > 3) {
    throw new Error("Invalid advice menus");
  }
  return {
    summary: line(result.summary, 240).replace(/\s+/g, " "),
    nutritionAndMeals: {
      macroDirection: line(nutrition.macroDirection),
      energyDirection: line(nutrition.energyDirection),
      portionGuide: line(nutrition.portionGuide),
      menuExamples: nutrition.menuExamples.map((menu) => line(menu, 120)),
    },
    workoutAndRest: {
      weeklyFrequency: line(workout.weeklyFrequency),
      todayIntensity: line(workout.todayIntensity),
      restTiming: line(workout.restTiming),
    },
    gutAndCycleNote: {
      gutNote: line(notes.gutNote),
      cycleNote: includeCycle && notes.cycleNote !== null ? line(notes.cycleNote) : null,
    },
  };
}
