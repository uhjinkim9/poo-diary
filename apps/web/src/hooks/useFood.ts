import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { foodApi } from "@/lib/foodApi";
import type { CreateFoodEntryDto, UpdateFoodEntryDto } from "@poo-diary/shared";
const KEY = ["food"] as const;
export function useFoodEntries() { return useQuery({ queryKey: KEY, queryFn: foodApi.all, staleTime: 60_000 }); }
export function useFoodEntry(id: string) { return useQuery({ queryKey: [...KEY, id], queryFn: () => foodApi.one(id), enabled: !!id }); }
export function useFoodSuggestions(query: string) { return useQuery({ queryKey: [...KEY, "suggestions", query], queryFn: () => foodApi.suggestions(query), enabled: query.trim().length >= 2 }); }
export function useCreateFood() { const client = useQueryClient(); return useMutation({ mutationFn: (dto: CreateFoodEntryDto) => foodApi.create(dto), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
export function useUpdateFood(id: string) { const client = useQueryClient(); return useMutation({ mutationFn: (dto: UpdateFoodEntryDto) => foodApi.update(id, dto), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
export function useDeleteFood() { const client = useQueryClient(); return useMutation({ mutationFn: (id: string) => foodApi.remove(id), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
