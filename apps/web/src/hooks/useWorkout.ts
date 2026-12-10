import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"; import type { SaveWorkoutDayDto } from "@poo-diary/shared"; import { workoutApi } from "@/lib/workoutApi";
export const WORKOUT_KEY = ["workouts"] as const;
export function useWorkouts() { return useQuery({ queryKey: WORKOUT_KEY, queryFn: workoutApi.all, staleTime: 60_000 }); }
export function useWorkoutDay(date: string) { return useQuery({ queryKey: [...WORKOUT_KEY, date], queryFn: () => workoutApi.day(date) }); }
export function useSaveWorkoutDay(date: string) { const client = useQueryClient(); return useMutation({ mutationFn: (dto: SaveWorkoutDayDto) => workoutApi.saveDay(date, dto), onSuccess: () => { client.invalidateQueries({ queryKey: WORKOUT_KEY }); } }); }
export function useDeleteWorkoutDay() { const client = useQueryClient(); return useMutation({ mutationFn: (date: string) => workoutApi.removeDay(date), onSuccess: () => { client.invalidateQueries({ queryKey: WORKOUT_KEY }); } }); }
