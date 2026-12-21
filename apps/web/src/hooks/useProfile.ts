"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GoalMode } from "@poo-diary/shared";
import { apiClient } from "@/lib/apiClient";

const profileKey = ["profile", "me"] as const;

export function useProfile(enabled = true) {
  return useQuery({
    queryKey: profileKey,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<{ goalMode: GoalMode }>("/users/me", { signal });
      return data;
    },
    enabled,
    retry: false,
  });
}

export function useUpdateGoalMode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (goalMode: GoalMode) => {
      const { data } = await apiClient.patch<{ goalMode: GoalMode }>("/users/me", { goalMode });
      return data;
    },
    onMutate: () => client.cancelQueries({ queryKey: profileKey }),
    onSuccess: (profile) => client.setQueryData(profileKey, profile),
  });
}
