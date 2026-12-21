import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { foodApi } from "@/lib/foodApi";
import type { CreateFoodEntryDto, RecordDateRange, UpdateFoodEntryDto, UpdateFoodGroupDto } from "@poo-diary/shared";
const KEY = ["food"] as const;
export function useFoodEntries(range?: RecordDateRange) {
  return useQuery({
    queryKey: range?.from !== undefined || range?.to !== undefined ? [...KEY, "range", range] : KEY,
    queryFn: ({signal}) => foodApi.all(range, signal),
    staleTime: 60_000,
  });
}
export function useFoodEntry(id: string) { return useQuery({ queryKey: [...KEY, id], queryFn: () => foodApi.one(id), enabled: !!id }); }
export function useFoodGroup(id: string) { return useQuery({ queryKey: [...KEY, "group", id], queryFn: () => foodApi.group(id), enabled: !!id }); }
export function useFoodSuggestions(query: string) { return useQuery({ queryKey: [...KEY, "suggestions", query], queryFn: () => foodApi.suggestions(query), enabled: query.trim().length >= 2 }); }
export function useCreateFood() { const client = useQueryClient(); return useMutation({ mutationFn: (dto: CreateFoodEntryDto) => foodApi.create(dto), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
export function useUpdateFood(id: string) { const client = useQueryClient(); return useMutation({ mutationFn: (dto: UpdateFoodEntryDto) => foodApi.update(id, dto), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
export function useUpdateFoodGroup(id: string) { const client = useQueryClient(); return useMutation({ mutationFn: (dto: UpdateFoodGroupDto) => foodApi.updateGroup(id, dto), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
export function useDeleteFood() { const client = useQueryClient(); return useMutation({ mutationFn: (id: string) => foodApi.remove(id), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
export function useDeleteFoodGroup() { const client = useQueryClient(); return useMutation({ mutationFn: (id: string) => foodApi.removeGroup(id), onSuccess: () => client.invalidateQueries({ queryKey: KEY }) }); }
