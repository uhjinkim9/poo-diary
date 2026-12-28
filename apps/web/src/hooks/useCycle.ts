import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateMenstrualCycleDto, FinishMenstrualCycleDto, UpdateMenstrualCycleDto } from "@poo-diary/shared";
import { cycleApi } from "@/lib/cycleApi";

export const CYCLE_QUERY_KEY = ["menstrual-cycles"] as const;
export function useCycles(enabled = true) { return useQuery({ queryKey: CYCLE_QUERY_KEY, queryFn: cycleApi.getAll, enabled }); }
const invalidateCycle = (client: ReturnType<typeof useQueryClient>) => { void client.invalidateQueries({ queryKey: CYCLE_QUERY_KEY }); void client.invalidateQueries({ queryKey: ["advice", "today"] }); };
export function useCreateCycle() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (dto: CreateMenstrualCycleDto) => cycleApi.create(dto), onSuccess: () => invalidateCycle(client) });
}
export function useFinishCycle() {
  const client = useQueryClient();
  return useMutation({ mutationFn: ({ id, dto }: { id: string; dto: FinishMenstrualCycleDto }) => cycleApi.finish(id, dto), onSuccess: () => invalidateCycle(client) });
}
export function useUpdateCycle() {
  const client = useQueryClient();
  return useMutation({ mutationFn: ({ id, dto }: { id: string; dto: UpdateMenstrualCycleDto }) => cycleApi.update(id, dto), onSuccess: () => invalidateCycle(client) });
}
export function useDeleteCycle() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (id: string) => cycleApi.remove(id), onSuccess: () => invalidateCycle(client) });
}
