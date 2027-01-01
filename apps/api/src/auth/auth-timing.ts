export interface AuthTiming {
  didRefresh: boolean;
  sessionLookupMs?: number;
  refreshMs?: number;
  refreshUserLockMs?: number;
  refreshSessionLockMs?: number;
  exchangeTokenMs?: number;
  lockAndConfirmMs?: number;
  userLockMs?: number;
  sessionLockMs?: number;
  saveMs?: number;
}

export function elapsedMs(start: number) {
  return Math.round((performance.now() - start) * 100) / 100;
}

export async function measureAuth<T>(
  timing: AuthTiming | undefined,
  field: Exclude<keyof AuthTiming, "didRefresh">,
  operation: () => Promise<T>,
): Promise<T> {
  if (!timing) return operation();
  const start = performance.now();
  try {
    return await operation();
  } finally {
    timing[field] = elapsedMs(start);
  }
}
