import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InBodyMeasurement, InBodyRecord } from "@poo-diary/shared";
import { apiClient } from "@/lib/apiClient";

const inBodyKey = ["inbody"];

export function useInBody(enabled = true) {
  return useQuery({
    queryKey: inBodyKey,
    queryFn: async () => (await apiClient.get<InBodyRecord[]>("/inbody")).data,
    enabled,
  });
}

export function useSaveInBody() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: InBodyMeasurement | InBodyMeasurement[]) => {
      const { data } = Array.isArray(input)
        ? await apiClient.post<{ saved: number }>("/inbody/bulk", { records: input })
        : await apiClient.post<{ saved: number }>("/inbody", input);
      return data;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: inBodyKey });
      void client.invalidateQueries({ queryKey: ["advice", "today"] });
    },
  });
}

export function useDeleteInBody() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/inbody/${id}`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: inBodyKey });
      void client.invalidateQueries({ queryKey: ["advice", "today"] });
    },
  });
}
