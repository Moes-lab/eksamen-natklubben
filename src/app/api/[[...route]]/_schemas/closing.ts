import { z } from "@hono/zod-openapi";
import type { CompletenessView } from "@/server/services/closing.service";
import { IsoDate, MissingItem } from "./common";

// "Hvad mangler" before an evening can be closed (contracts/openapi.yaml: Completeness).

export const Completeness = z
  .object({
    date: IsoDate,
    canClose: z.boolean(),
    missing: z.array(MissingItem),
  })
  .openapi("Completeness");

export function toCompletenessJson(c: CompletenessView): z.infer<typeof Completeness> {
  return { date: c.date, canClose: c.canClose, missing: c.missing };
}
