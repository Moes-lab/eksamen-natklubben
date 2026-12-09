import { describe, expect, it } from "vitest";
import {
  completenessItems,
  costMissingItems,
  isComplete,
  registrationMissingItems,
  revenueMissingItems,
  type DayCompletenessInput,
} from "@/server/services/calc/day-summary";

// "Hvad mangler" (US-17, FR-010, data-model.md Tilstande → Komplet): which items block closing,
// the wording of each item and the order they are listed in.

/** Quickstart V2 when everything is registered: the wardrobe is missing with a reason. */
const v2: DayCompletenessInput = {
  revenues: [
    { source: "entrance", status: "registered", amountOre: 2605000 },
    { source: "main_bar", status: "registered", amountOre: 4450700 },
    { source: "backyard", status: "registered", amountOre: 722500 },
    { source: "wardrobe", status: "missing", amountOre: null, missingReason: "Kassen kunne ikke printe" },
  ],
  guestCounts: { paying: 600, guestList: 40, regularPlusOne: 25, companions: 10 },
  cashCount: { differenceOre: 16500, floatStartOre: 58000, cashTotalOre: 80000 },
  nightReport: { moodScore: 4, narrative: "Rolig start, fyldt efter midnat." },
  eventCount: 1,
};

const nothing: DayCompletenessInput = {
  revenues: [],
  guestCounts: null,
  cashCount: null,
  nightReport: null,
  eventCount: 0,
};

describe("revenueMissingItems", () => {
  it("a source without a row blocks closing", () => {
    expect(revenueMissingItems(v2.revenues.slice(0, 2))).toEqual([
      { code: "revenue_not_registered", label: "Udebar: ikke registreret", source: "backyard", blocksClosing: true },
      { code: "revenue_not_registered", label: "Garderobe: ikke registreret", source: "wardrobe", blocksClosing: true },
    ]);
  });

  it("a source registered as missing does not block and shows the reason with a small first letter", () => {
    expect(revenueMissingItems(v2.revenues)).toEqual([
      {
        code: "revenue_missing",
        label: "Garderobe: mangler (kassen kunne ikke printe)",
        source: "wardrobe",
        blocksClosing: false,
      },
    ]);
    expect(
      revenueMissingItems([{ source: "entrance", status: "missing", amountOre: null, missingReason: "  " }])[0],
    ).toMatchObject({ label: "Entré: mangler", blocksClosing: false });
  });

  it("registered and closed sources are not missing", () => {
    expect(
      revenueMissingItems([
        { source: "entrance", status: "registered", amountOre: 0 },
        { source: "main_bar", status: "registered", amountOre: 100 },
        { source: "backyard", status: "closed", amountOre: 0 },
        { source: "wardrobe", status: "registered", amountOre: 100 },
      ]),
    ).toEqual([]);
  });
});

describe("registrationMissingItems", () => {
  it("is empty when everything is filled in", () => {
    expect(registrationMissingItems(v2)).toEqual([]);
  });

  it("says what has not been registered at all; every item blocks closing", () => {
    expect(registrationMissingItems(nothing)).toEqual([
      { code: "guest_counts_incomplete", label: "Gæstetal: ikke registreret", blocksClosing: true },
      { code: "cash_count_incomplete", label: "Kasseopgørelse: ikke registreret", blocksClosing: true },
      { code: "no_event", label: "Event: ikke tilføjet", blocksClosing: true },
      { code: "night_report_incomplete", label: "Night report: ikke udfyldt", blocksClosing: true },
    ]);
  });

  it("a row where every field is empty counts as not registered", () => {
    const empty = registrationMissingItems({
      ...v2,
      guestCounts: { paying: null, guestList: null, regularPlusOne: null, companions: null },
      cashCount: { differenceOre: null, floatStartOre: null, cashTotalOre: null },
      nightReport: { moodScore: null, narrative: " " },
    });
    expect(empty.map((m) => m.label)).toEqual([
      "Gæstetal: ikke registreret",
      "Kasseopgørelse: ikke registreret",
      "Night report: ikke udfyldt",
    ]);
  });

  it("names the missing fields of a part that is only partly filled in", () => {
    const labels = (input: Partial<DayCompletenessInput>) =>
      registrationMissingItems({ ...v2, ...input }).map((m) => m.label);

    expect(labels({ guestCounts: { paying: 600, guestList: 40, regularPlusOne: 25, companions: null } })).toEqual([
      "Gæstetal: mangler ledsagere",
    ]);
    expect(labels({ guestCounts: { paying: 600, guestList: null, regularPlusOne: 25, companions: null } })).toEqual([
      "Gæstetal: mangler gæsteliste og ledsagere",
    ]);
    expect(labels({ guestCounts: { paying: null, guestList: null, regularPlusOne: null, companions: 10 } })).toEqual([
      "Gæstetal: mangler betalende gæster, gæsteliste og bakkemønt",
    ]);
    expect(labels({ cashCount: { differenceOre: null, floatStartOre: 58000, cashTotalOre: 80000 } })).toEqual([
      "Kasseopgørelse: mangler kassedifference",
    ]);
    expect(labels({ cashCount: { differenceOre: -7000, floatStartOre: null, cashTotalOre: null } })).toEqual([
      "Kasseopgørelse: mangler byttepenge ved start og kontant i alt",
    ]);
  });

  it("a night report needs a mood and a narrative that is not blank", () => {
    const label = (nightReport: DayCompletenessInput["nightReport"]) =>
      registrationMissingItems({ ...v2, nightReport }).map((m) => m.label);

    expect(label({ moodScore: null, narrative: "Rolig aften." })).toEqual(["Night report: mangler stemning"]);
    expect(label({ moodScore: 3, narrative: "   " })).toEqual(["Night report: mangler aftenens forløb"]);
    expect(label({ moodScore: 3, narrative: null })).toEqual(["Night report: mangler aftenens forløb"]);
  });

  it("a negative cash difference and zero guests count as filled in", () => {
    expect(
      registrationMissingItems({
        ...v2,
        guestCounts: { paying: 0, guestList: 0, regularPlusOne: 0, companions: 0 },
        cashCount: { differenceOre: -7000, floatStartOre: 0, cashTotalOre: 0 },
      }),
    ).toEqual([]);
  });
});

describe("costMissingItems", () => {
  it("lists the staff expense and the month's fixed costs; neither blocks closing", () => {
    expect(costMissingItems({ date: "2026-02-07", hasStaffExpense: false, hasFixedCosts: false })).toEqual([
      { code: "no_staff_expense", label: "Personaleudgift: ikke registreret", blocksClosing: false },
      {
        code: "fixed_costs_not_registered",
        label: "Faste udgifter for februar 2026: ikke registreret",
        blocksClosing: false,
      },
    ]);
    expect(costMissingItems({ date: "2026-12-31", hasStaffExpense: true, hasFixedCosts: false })).toEqual([
      {
        code: "fixed_costs_not_registered",
        label: "Faste udgifter for december 2026: ikke registreret",
        blocksClosing: false,
      },
    ]);
    expect(costMissingItems({ date: "2026-01-03", hasStaffExpense: true, hasFixedCosts: true })).toEqual([]);
  });
});

describe("completenessItems", () => {
  it("V2 has only the missing wardrobe, which does not block closing (quickstart V2)", () => {
    expect(completenessItems(v2).map((m) => [m.code, m.blocksClosing])).toEqual([["revenue_missing", false]]);
    expect(isComplete(v2)).toBe(true);
  });

  it("lists revenues, guests, cash count, event, night report and costs in that order", () => {
    const items = completenessItems(nothing, { date: "2026-02-07", hasStaffExpense: false, hasFixedCosts: false });
    expect(items.map((m) => m.code)).toEqual([
      "revenue_not_registered",
      "revenue_not_registered",
      "revenue_not_registered",
      "revenue_not_registered",
      "guest_counts_incomplete",
      "cash_count_incomplete",
      "no_event",
      "night_report_incomplete",
      "no_staff_expense",
      "fixed_costs_not_registered",
    ]);
    expect(items.map((m) => m.source)).toEqual([
      "entrance",
      "main_bar",
      "backyard",
      "wardrobe",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(isComplete(nothing)).toBe(false);
  });

  it("without cost input only the items of the registration are listed", () => {
    expect(completenessItems({ ...v2, revenues: v2.revenues.slice(0, 3) }).map((m) => m.code)).toEqual([
      "revenue_not_registered",
    ]);
  });
});
