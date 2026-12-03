import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { foodApi } from "@/lib/foodApi";
import type { CreateFoodEntryDto } from "@poo-diary/shared";
const KEY = ["food"] as const;
export function useFoodEntries() { return useQuery({ queryKey: KEY, queryFn: foodApi.all, staleTime: 60_000 }); }
export function useFoodSuggestions(query: string) { return useQuery({ queryKey: [...KEY, "suggestions", query], queryFn: () => foodApi.suggestions(query), enabled: query.trim().length >= 2 }); }
export function useCreateFood() { const client = useQueryClient(); return useMutation({ mutationFn: (dto: CreateFoodEntryDto) => foodApi.create(dto), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
