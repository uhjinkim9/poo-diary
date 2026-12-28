import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateDiaryDto, RecordDateRange, UpdateDiaryDto } from "@poo-diary/shared";
import { diaryApi } from "@/lib/diaryApi";

export const DIARY_QUERY_KEYS = {
  all: ["diary"] as const,
  detail: (id: string) => ["diary", id] as const,
  foodCorrelation: ["diary", "stats", "food-correlation"] as const,
  dailyStatus: ["diary", "daily-status"] as const,
};

/** 배변 일지 목록 조회 */
export function useDiaryList(range?: RecordDateRange) {
  return useQuery({
    queryKey: range?.from !== undefined || range?.to !== undefined
      ? [...DIARY_QUERY_KEYS.all, "range", range]
      : DIARY_QUERY_KEYS.all,
    queryFn: ({signal}) => diaryApi.getAll(range, signal),
    staleTime: 60_000,
  });
}

/** 단건 배변 일지 조회 */
export function useDiaryDetail(id: string) {
  return useQuery({
    queryKey: DIARY_QUERY_KEYS.detail(id),
    queryFn: () => diaryApi.getById(id),
    enabled: !!id,
  });
}

/** 배변 일지 생성 */
export function useCreateDiary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateDiaryDto) => diaryApi.create(dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.all });
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.dailyStatus });
      queryClient.invalidateQueries({ queryKey: ["advice", "today"] });
    },
  });
}

/** 배변 일지 수정 */
export function useUpdateDiary(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateDiaryDto) => diaryApi.update(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.all });
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.detail(id) });
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.dailyStatus });
      queryClient.invalidateQueries({ queryKey: ["advice", "today"] });
    },
  });
}

/** 배변 일지 삭제 */
export function useDeleteDiary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => diaryApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.all });
      queryClient.invalidateQueries({ queryKey: ["advice", "today"] });
    },
  });
}

/** 날짜별 ‘배변 없음’ 상태 조회 */
export function useDailyBowelStatuses() {
  return useQuery({
    queryKey: DIARY_QUERY_KEYS.dailyStatus,
    queryFn: diaryApi.getDailyStatuses,
  });
}

/** 날짜별 ‘배변 없음’ 상태 기록 또는 해제 */
export function useSetNoBowelMovement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ date, noBowelMovement }: { date: string; noBowelMovement: boolean }) =>
      diaryApi.setNoBowelMovement(date, noBowelMovement),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DIARY_QUERY_KEYS.dailyStatus });
      queryClient.invalidateQueries({ queryKey: ["advice", "today"] });
    },
  });
}

/** 식품별 배변 상관관계 통계 */
export function useFoodCorrelation() {
  return useQuery({
    queryKey: DIARY_QUERY_KEYS.foodCorrelation,
    queryFn: diaryApi.getFoodCorrelation,
  });
}
