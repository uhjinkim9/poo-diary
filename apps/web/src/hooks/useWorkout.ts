import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"; import type { RecordDateRange, SaveWorkoutDayDto } from "@poo-diary/shared"; import { workoutApi } from "@/lib/workoutApi";
export const WORKOUT_KEY = ["workouts"] as const;
export function useWorkouts(range?: RecordDateRange) {
  return useQuery({
    queryKey: range?.from !== undefined || range?.to !== undefined ? [...WORKOUT_KEY, "range", range] : WORKOUT_KEY,
    queryFn: ({signal}) => workoutApi.all(range, signal),
    staleTime: 60_000,
  });
}
export function useWorkoutDay(date: string) { return useQuery({ queryKey: [...WORKOUT_KEY, date], queryFn: () => workoutApi.day(date) }); }
export function useSaveWorkoutDay(date: string) { const client = useQueryClient(); return useMutation({ mutationFn: (dto: SaveWorkoutDayDto) => workoutApi.saveDay(date, dto), onSuccess: () => { client.invalidateQueries({ queryKey: WORKOUT_KEY }); } }); }
export function useDeleteWorkoutDay() { const client = useQueryClient(); return useMutation({ mutationFn: (date: string) => workoutApi.removeDay(date), onSuccess: () => { client.invalidateQueries({ queryKey: WORKOUT_KEY }); } }); }
