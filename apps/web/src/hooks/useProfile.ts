"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProfilePreferences } from "@poo-diary/shared";
import { apiClient } from "@/lib/apiClient";

const profileKey = ["profile", "me"] as const;

export function useProfile(enabled = true) {
  return useQuery({
    queryKey: profileKey,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<ProfilePreferences>("/users/me", { signal });
      return data;
    },
    enabled,
    retry: false,
  });
}

export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    scope: { id: "profile-preferences" },
    mutationFn: async (preferences: Partial<ProfilePreferences>) => {
      const { data } = await apiClient.patch<ProfilePreferences>("/users/me", preferences);
      return data;
    },
    onMutate: () => client.cancelQueries({ queryKey: profileKey }),
    onSuccess: (profile) => {
      client.setQueryData(profileKey, profile);
      void client.invalidateQueries({queryKey: ["advice", "today"]});
    },
  });
}
