import type { HiddenSuggestions, SuggestionScope } from "@poo-diary/shared";
import { apiClient } from "./apiClient";

export const suggestionApi = {
  hidden: async (): Promise<HiddenSuggestions> =>
    (await apiClient.get("/suggestions")).data,
  hide: async (scope: SuggestionScope, label: string): Promise<void> => {
    await apiClient.post("/suggestions/hide", { scope, label });
  },
  restore: async (scope: SuggestionScope, label: string): Promise<void> => {
    await apiClient.delete("/suggestions/hide", { data: { scope, label } });
  },
};
