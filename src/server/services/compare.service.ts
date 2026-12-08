import "server-only";
import { isoWeekday } from "@/lib/driftsdato";
import { openingDayRepository } from "@/server/repositories/opening-day.repository";
import { organizerRepository } from "@/server/repositories/organizer.repository";
import { perGuest } from "./calc/ratios";
import { ValidationError } from "./errors";
import { assertBoundedPeriod } from "./period";
import { nightFigures, type NightFigures } from "./stats.service";

// Evenings side by side on the same weekday in a period and/or per organizer (US-24,
// FR-026, FR-028), oldest first. Ratios are only computed when bar sales and the guest
// count exist and the guest count is not 0 (data-model.md, Beregnede værdier).

export type CompareInput = {
  from: string;
  to: string;
  weekday?: number;
  organizerId?: number;
  excludeSpecial?: boolean;
};

/** CompareNight in contracts/openapi.yaml. */
export type CompareNight = Omit<NightFigures, "doorAndBarOre" | "nightReportExists"> & {
  weekday: number;
  barPerPayingGuestOre: number | null;
  barPerGuestOre: number | null;
};

/** CompareReport in contracts/openapi.yaml. */
export type CompareReport = {
  from: string;
  to: string;
  weekday: number | null;
  organizerId: number | null;
  excludeSpecial: boolean;
  nights: CompareNight[];
};

async function validate(input: CompareInput): Promise<void> {
  if (input.weekday === undefined && input.organizerId === undefined) {
    throw new ValidationError([{ path: "weekday", message: "Vælg en ugedag, en arrangør eller begge." }]);
  }
  assertBoundedPeriod(input);
  if (input.organizerId !== undefined && !(await organizerRepository.findById(input.organizerId))) {
    throw new ValidationError([{ path: "organizerId", message: "Arrangøren findes ikke." }]);
  }
}

export const compareService = {
  async compareNights(input: CompareInput): Promise<CompareReport> {
    await validate(input);
    const days = await openingDayRepository.list(
      {
        from: input.from,
        to: input.to,
        weekday: input.weekday,
        organizerId: input.organizerId,
        excludeSpecial: input.excludeSpecial,
      },
      "asc",
    );

    return {
      from: input.from,
      to: input.to,
      weekday: input.weekday ?? null,
      organizerId: input.organizerId ?? null,
      excludeSpecial: input.excludeSpecial ?? false,
      nights: days.map((day) => {
        const n = nightFigures(day);
        return {
          date: n.date,
          weekday: isoWeekday(n.date),
          events: n.events,
          specialCondition: n.specialCondition,
          payingGuests: n.payingGuests,
          totalGuests: n.totalGuests,
          entranceOre: n.entranceOre,
          barOre: n.barOre,
          barPerPayingGuestOre: perGuest(n.barOre, n.payingGuests),
          barPerGuestOre: perGuest(n.barOre, n.totalGuests),
        };
      }),
    };
  },
};
