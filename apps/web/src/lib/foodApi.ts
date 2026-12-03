import { apiClient } from "./apiClient";
import type { CreateFoodEntryDto, FoodEntry } from "@poo-diary/shared";
export const foodApi = { all: async (): Promise<FoodEntry[]> => (await apiClient.get("/food")).data, suggestions: async (q: string): Promise<string[]> => (await apiClient.get("/food/suggestions", { params: { q } })).data, create: async (dto: CreateFoodEntryDto): Promise<FoodEntry> => (await apiClient.post("/food", dto)).data };
