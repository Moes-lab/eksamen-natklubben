import { z } from "@hono/zod-openapi";
import { createSchemaFactory } from "drizzle-zod";

// drizzle-zod schema factory with the `z` from @hono/zod-openapi, so schemas derived from
// tables can carry .openapi() metadata (research R-03).
//
// Note: the layer rule (research R-10) forbids the controller layer from importing
// @/server/db, so the tables cannot be passed in from here. The API schemas in this folder
// are therefore explicit Zod objects that mirror contracts/openapi.yaml (and the contract
// test keeps them in step). The factory is kept for schemas built from table objects that
// a service exposes.
export const { createInsertSchema, createSelectSchema, createUpdateSchema } = createSchemaFactory({
  zodInstance: z,
});
