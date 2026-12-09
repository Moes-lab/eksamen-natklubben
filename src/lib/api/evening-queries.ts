import type { QueryClient } from "@tanstack/react-query";

// The lists and reports that show evenings, their markings or their figures: the search, the
// period report, the comparisons and the key figures of organizers and DJs. When an evening is
// marked or deleted, they are read again the next time they are shown.
const EVENING_LISTS = [
  ["opening-days"],
  ["period-report"],
  ["compare"],
  ["before-after"],
  ["staffing"],
  ["organizer-stats"],
  ["dj-stats"],
] as const;

export async function invalidateEveningLists(queryClient: QueryClient): Promise<void> {
  await Promise.all(EVENING_LISTS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}
