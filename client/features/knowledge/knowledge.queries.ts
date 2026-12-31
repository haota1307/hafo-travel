import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { knowledgeApi } from "./knowledge.api";

export function useKnowledgeList(actorId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["knowledge", actorId, "list"],
    queryFn: ({ signal }) => knowledgeApi.list(signal),
    enabled,
    staleTime: 0,
  });
}

export function useKnowledgeDetail(actorId: string, id?: string) {
  return useQuery({
    queryKey: ["knowledge", actorId, "detail", id],
    queryFn: ({ signal }) => knowledgeApi.read(id ?? "", signal),
    enabled: !!id,
    gcTime: 0,
    staleTime: 0,
  });
}

export function useKnowledgeWrite(actorId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: knowledgeApi.write,
    retry: false,
    onSettled: (_result, error, change) => {
      if (error && change.action === "save") {
        return;
      }

      return client.invalidateQueries({ queryKey: ["knowledge", actorId] });
    },
  });
}

export function useKnowledgePreview() {
  return useMutation({
    mutationFn: knowledgeApi.preview,
    retry: false,
    gcTime: 0,
  });
}
