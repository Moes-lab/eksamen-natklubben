import "server-only";
import { driftsdato } from "@/lib/driftsdato";
import { djRepository } from "@/server/repositories/dj.repository";
import {
  openingDayRepository,
  type EventType,
  type OpeningDayDetails,
  type SpecialCondition,
} from "@/server/repositories/opening-day.repository";
import { organizerRepository } from "@/server/repositories/organizer.repository";
import { guestTotal, revenueAmount } from "./calc/day-summary";
import { barSales, divideRoundHalfUp } from "./calc/ratios";
import { NotFoundError } from "./errors";
import { assertPeriodOrder } from "./period";

// Key figures for an organizer or a DJ across earlier evenings (US-23, FR-025, FR-028). An
// evening counts once, even if the organizer or DJ is in several of its events. Averages use
// the evenings where the figure exists; guest averages have one decimal, amounts are whole øre.

/** EventBrief in contracts/openapi.yaml. */
export type EventBrief = {
  id: number;
  name: string;
  type: EventType;
  organizer: { id: number; name: string } | null;
};

/** The figures of one evening that the stats and comparisons use. */
export type NightFigures = {
  date: string;
  events: EventBrief[];
  specialCondition: SpecialCondition | null;
  payingGuests: number | null;
  totalGuests: number | null;
  entranceOre: number | null;
  /** Main bar + backyard; missing if one of them is missing */
  barOre: number | null;
  /** Entrance + bar; missing if one of them is missing */
  doorAndBarOre: number | null;
  nightReportExists: boolean;
};

/** StatsNight in contracts/openapi.yaml. */
export type StatsNight = Pick<
  NightFigures,
  "date" | "events" | "specialCondition" | "payingGuests" | "entranceOre" | "barOre" | "nightReportExists"
>;

/** EntityStats in contracts/openapi.yaml. */
export type EntityStats = {
  nightCount: number;
  avgPayingGuests: number | null;
  avgDoorAndBarRevenueOre: number | null;
  basedOnSingleNight: boolean;
  nights: StatsNight[];
};

export type StatsFilter = { from?: string; to?: string; excludeSpecial?: boolean };

export function nightFigures(day: OpeningDayDetails): NightFigures {
  const entranceOre = revenueAmount(day.revenues, "entrance");
  const barOre = barSales(revenueAmount(day.revenues, "main_bar"), revenueAmount(day.revenues, "backyard"));
  return {
    date: day.date,
    events: day.events.map((e) => ({ id: e.id, name: e.name, type: e.type, organizer: e.organizer })),
    specialCondition: day.specialCondition,
    payingGuests: day.guestCounts?.paying ?? null,
    totalGuests: guestTotal(day.guestCounts),
    entranceOre,
    barOre,
    doorAndBarOre: entranceOre === null || barOre === null ? null : entranceOre + barOre,
    nightReportExists: day.nightReport !== null,
  };
}

const present = (values: (number | null)[]): number[] => values.filter((v): v is number => v !== null);
const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

/** Average with one decimal, rounded half up; null when there are no values. */
function averageOneDecimal(values: (number | null)[]): number | null {
  const known = present(values);
  const tenths = divideRoundHalfUp(sum(known) * 10, known.length);
  return tenths === null ? null : tenths / 10;
}

/** Average in whole øre, rounded half up; null when there are no values. */
function averageOre(values: (number | null)[]): number | null {
  const known = present(values);
  return divideRoundHalfUp(sum(known), known.length);
}

/** The key figures for the evenings, which must be sorted newest first. */
export function entityStats(days: OpeningDayDetails[]): EntityStats {
  const nights = days.map(nightFigures);
  return {
    nightCount: nights.length,
    avgPayingGuests: averageOneDecimal(nights.map((n) => n.payingGuests)),
    avgDoorAndBarRevenueOre: averageOre(nights.map((n) => n.doorAndBarOre)),
    basedOnSingleNight: nights.length === 1,
    nights: nights.map((n) => ({
      date: n.date,
      events: n.events,
      specialCondition: n.specialCondition,
      payingGuests: n.payingGuests,
      entranceOre: n.entranceOre,
      barOre: n.barOre,
      nightReportExists: n.nightReportExists,
    })),
  };
}

/**
 * The organizer's or DJ's evenings for the key figures, newest first. Only evenings up to the
 * driftsdato count: the figures evaluate earlier evenings (US5: "tidligere aftener"), and a
 * planned evening has no figures yet. Upcoming evenings are found with the search instead.
 */
function nightsFor(filter: StatsFilter & ({ organizerId: number } | { djId: number })) {
  return openingDayRepository.list({ ...filter, maxDate: driftsdato() }, "desc");
}

export const statsService = {
  async organizerStats(organizerId: number, filter: StatsFilter) {
    assertPeriodOrder(filter);
    const organizer = await organizerRepository.findById(organizerId);
    if (!organizer) throw new NotFoundError("Arrangøren findes ikke.");
    const days = await nightsFor({ ...filter, organizerId });
    return { organizer: { id: organizer.id, name: organizer.name }, ...entityStats(days) };
  },

  async djStats(djId: number, filter: StatsFilter) {
    assertPeriodOrder(filter);
    const dj = await djRepository.findById(djId);
    if (!dj) throw new NotFoundError("DJ'en findes ikke.");
    const days = await nightsFor({ ...filter, djId });
    return { dj: { id: dj.id, name: dj.name, origin: dj.origin }, ...entityStats(days) };
  },
};
