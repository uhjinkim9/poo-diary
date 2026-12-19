type ApiErrorShape = {
  message?: unknown;
  response?: { data?: unknown };
};

function messageFromPayload(payload: unknown): string | null {
  if (typeof payload === "string") return payload.trim() || null;
  if (!payload || typeof payload !== "object") return null;
  const message = (payload as { message?: unknown }).message;
  if (typeof message === "string") return message.trim() || null;
  if (Array.isArray(message)) {
    const lines = message
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
    if (lines.length) return lines.join("\n");
  }
  return null;
}

/**
 * API 호출 실패(axios 에러 등)에서 서버가 돌려준 에러 메시지를 꺼낸다.
 * `message`가 배열이면 줄바꿈으로 잇고, 문자열이면 그대로 보여 준다.
 */
export function extractApiErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (typeof error === "string" && error.trim()) return error.trim();
  if (error && typeof error === "object") {
    const shape = error as ApiErrorShape;
    const fromResponse = messageFromPayload(shape.response?.data);
    if (fromResponse) return fromResponse;
    if (typeof shape.message === "string" && shape.message.trim())
      return shape.message.trim();
  }
  return fallback;
}
