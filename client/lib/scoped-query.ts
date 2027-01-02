import { hashKey, type QueryKey } from "@tanstack/react-query";

export function scopedQuery(scope: QueryKey, ...params: unknown[]) {
  return {
    queryKey: [...scope, ...params],
    placeholderData<T>(data: T | undefined, previous?: { queryKey: QueryKey }) {
      if (!previous) {
        return undefined;
      }

      const previousScope = previous.queryKey.slice(0, scope.length);

      return hashKey(previousScope) === hashKey(scope) ? data : undefined;
    },
  };
}
