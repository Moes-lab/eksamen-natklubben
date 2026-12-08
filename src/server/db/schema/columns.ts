import "server-only";
import { bigint, timestamp } from "drizzle-orm/pg-core";

// Shared column helpers (data-model.md, Konventioner).

export const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Amount in øre stored as bigint. Read as a JS number (safe up to 2^53). */
export const ore = (name: string) => bigint(name, { mode: "number" });
