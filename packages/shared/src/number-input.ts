/**
 * 숫자 입력칸 문자열 정리 도우미.
 *
 * `type="number"` 입력칸은 "08"·"005"처럼 앞에 0이 남은 값을 그대로 보여 주기도 하고,
 * 값을 숫자로 바로 바꿔 state에 넣으면 입력 중인 "12." 같은 중간 상태가 사라진다.
 * 그래서 입력칸은 문자열 state로 두고 여기서 숫자만 남기고 선행 0을 정리한다.
 */

/**
 * 정수 입력 문자열에서 숫자만 남기고 선행 0을 제거한다.
 * "0"과 "00"은 "0"으로, "08"은 "8"로, "005"는 "5"로 정리한다.
 */
export function normalizeIntegerInput(raw: string, maxDigits = 3): string {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return "";
  const withoutLeadingZeros = digits.replace(/^0+/, "");
  if (withoutLeadingZeros === "") return "0";
  return withoutLeadingZeros.slice(0, maxDigits);
}

/**
 * 소수 입력 문자열에서 숫자와 소수점 하나만 남기고 선행 0·중복 소수점을 정리한다.
 * 소수점 이하 자릿수는 `maxDecimals`(기본 2)까지만 유지한다.
 * "" → "", "00" → "0", "08" → "8", "012.5" → "12.5", "0.50" → "0.50", "." → "0."
 */
export function normalizeDecimalInput(raw: string, maxDecimals = 2): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (cleaned === "") return "";
  const hasDot = cleaned.includes(".");
  const [integerRaw = "", ...fractionParts] = cleaned.split(".");
  const integerDigits = integerRaw.replace(/^0+/, "") || "0";
  if (!hasDot) return integerDigits;
  const fraction = fractionParts.join("").slice(0, maxDecimals);
  return `${integerDigits}.${fraction}`;
}
