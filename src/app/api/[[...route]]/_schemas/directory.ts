import { z } from "@hono/zod-openapi";
import { DjOrigin, Id } from "./common";

const Name = z
  .string()
  .trim()
  .min(1, "Navnet skal udfyldes.")
  .max(120, "Navnet må højst være 120 tegn.");

export const NameInput = z.strictObject({ name: Name }).openapi("NameInput");

export const Organizer = z
  .object({ id: z.number().int(), name: z.string(), createdAt: z.string() })
  .openapi("Organizer");

export const Dj = z
  .object({
    id: z.number().int(),
    name: z.string(),
    origin: DjOrigin.nullable(),
    createdAt: z.string(),
  })
  .openapi("Dj");

export const DjInput = z
  .strictObject({ name: Name, origin: DjOrigin.nullable().optional() })
  .openapi("DjInput");

export const DjUpdate = z
  .strictObject({ name: Name.optional(), origin: DjOrigin.nullable().optional() })
  .refine((v) => Object.keys(v).length > 0, "Angiv mindst ét felt.")
  .openapi("DjUpdate");

export const NameQuery = z.object({
  q: z
    .string()
    .min(1)
    .max(120)
    .optional()
    .openapi({ param: { name: "q", in: "query" }, description: "Søg i navn." }),
});

export const OrganizerIdParams = z.object({
  organizerId: Id.openapi({ param: { name: "organizerId", in: "path" } }),
});
export const DjIdParams = z.object({
  djId: Id.openapi({ param: { name: "djId", in: "path" } }),
});

export function toOrganizerJson(o: { id: number; name: string; createdAt: Date }) {
  return { id: o.id, name: o.name, createdAt: o.createdAt.toISOString() };
}

export function toDjJson(d: {
  id: number;
  name: string;
  origin: "local" | "international" | null;
  createdAt: Date;
}) {
  return { id: d.id, name: d.name, origin: d.origin, createdAt: d.createdAt.toISOString() };
}
