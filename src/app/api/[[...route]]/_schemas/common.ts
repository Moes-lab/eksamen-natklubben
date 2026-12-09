import { z } from "@hono/zod-openapi";

// Shared Zod schemas matching components/schemas in contracts/openapi.yaml.
// `z` comes from @hono/zod-openapi so the schemas can carry .openapi() metadata.

export const Id = z.coerce.number().int().min(1).openapi("Id", { type: "integer", minimum: 1 });

/** An id in a JSON body (no coercion from strings). */
export const IdBody = z.number().int().min(1);

export const IsoDate = z.iso.date({ error: "Datoen skal have formatet ÅÅÅÅ-MM-DD." }).openapi("IsoDate", {
  examples: ["2026-01-03"],
});

export const YearMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Måneden skal have formatet ÅÅÅÅ-MM.")
  .openapi("YearMonth", { examples: ["2026-01"] });

export const Timestamp = z.iso.datetime({ offset: true }).openapi("Timestamp");

export const AmountOre = z
  .number({ error: "Beløbet skal være et tal." })
  .int("Beløbet skal være et helt antal øre.")
  .min(0, "Beløbet skal være mindst 0.")
  .max(Number.MAX_SAFE_INTEGER)
  .openapi("AmountOre", {
    description: "Beløb i øre (heltal). 26.050,00 kr. = 2605000.",
    examples: [2605000],
  });

export const NullableAmountOre = AmountOre.nullable().openapi("NullableAmountOre", {
  description: "Beløb i øre. null = mangler.",
});

export const Weekday = z.coerce
  .number()
  .int()
  .min(1)
  .max(7)
  .openapi("Weekday", { description: "ISO-ugedag (1 = mandag … 7 = søndag)." });

/** A boolean in the query string: only "true" and "false" are accepted. */
export const BooleanQuery = z.preprocess(
  (v) => (v === "true" ? true : v === "false" ? false : v),
  z.boolean({ error: 'Brug "true" eller "false".' }),
);

export const Role = z.enum(["manager", "shift_manager", "booker"]).openapi("Role");
export const OpeningDayStatus = z.enum(["planned", "closed"]).openapi("OpeningDayStatus");
export const SpecialCondition = z
  .enum(["school_holiday", "public_holiday", "private_event", "other"])
  .openapi("SpecialCondition", { description: "Skoleferie, helligdag, firmafest eller andet." });
export const EventType = z
  .enum(["club_night", "early_event", "concert", "other"])
  .openapi("EventType");
export const DjOrigin = z.enum(["local", "international"]).openapi("DjOrigin");

export const UserRef = z
  .object({
    id: z.number().int(),
    username: z.string(),
    displayName: z.string().nullable(),
  })
  .openapi("UserRef");

export const FieldError = z
  .object({
    path: z.string().openapi({ examples: ["amountOre"] }),
    message: z.string(),
  })
  .openapi("FieldError");

export const MissingItem = z
  .object({
    code: z.enum([
      "revenue_not_registered",
      "revenue_missing",
      "guest_counts_incomplete",
      "cash_count_incomplete",
      "night_report_incomplete",
      "no_event",
      "no_staff_expense",
      "fixed_costs_not_registered",
    ]),
    label: z.string(),
    source: z.enum(["entrance", "main_bar", "backyard", "wardrobe"]).optional(),
    blocksClosing: z.boolean(),
  })
  .openapi("MissingItem");

export const ProblemDetails = z
  .object({
    type: z.string().optional(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    errors: z.array(FieldError).optional(),
    missing: z.array(MissingItem).optional(),
  })
  .openapi("ProblemDetails");

// Path and query parameters
export const DatePathParams = z.object({
  date: IsoDate.openapi({ param: { name: "date", in: "path" } }),
});

/** Reusable problem+json responses for route definitions. */
const problem = (description: string) => ({
  description,
  content: { "application/problem+json": { schema: ProblemDetails } },
});

export const responses = {
  401: problem("Ikke logget ind, eller sessionen er udløbet."),
  403: problem("Logget ind, men rollen eller data uden for rollens scope giver ikke adgang."),
  404: problem("Findes ikke."),
  409: problem("Konflikt med eksisterende data."),
  422: problem("Ugyldige værdier. errors angiver felt og fejl."),
  429: problem("For mange fejlede login. Kontoen er midlertidigt låst."),
} as const;
