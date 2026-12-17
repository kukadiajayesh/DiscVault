import { QueryClient } from "@tanstack/react-query";

/**
 * Module-level singleton so app-level background work (e.g. the bulk AI-analyze queue in
 * ai/bulk-analyze.ts) can invalidate query caches without depending on a live component tree.
 */
export const queryClient = new QueryClient();

/**
 * Every view derived from AI-identified disc items: per-disc item lists, the Titles page counts and
 * groups, and the Discs screen's "analyzed" markers. Call after items are added, changed or removed.
 */
export function invalidateDiscItemQueries(client: QueryClient = queryClient): Promise<void> {
  return client.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey[0];
      return typeof key === "string" && (key.startsWith("disc-item") || key === "disc-nos-with-ai-items");
    },
  });
}
