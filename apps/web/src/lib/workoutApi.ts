import type { SaveWorkoutDayDto, WorkoutSession } from "@poo-diary/shared";
import { apiClient } from "./apiClient";
export const workoutApi = { all: async (): Promise<WorkoutSession[]> => (await apiClient.get("/workouts")).data, day: async (date: string): Promise<WorkoutSession[]> => (await apiClient.get(`/workouts/day/${date}`)).data, saveDay: async (date: string, dto: SaveWorkoutDayDto): Promise<WorkoutSession[]> => (await apiClient.put(`/workouts/day/${date}`, dto)).data, removeDay: async (date: string): Promise<void> => { await apiClient.delete(`/workouts/day/${date}`); } };
