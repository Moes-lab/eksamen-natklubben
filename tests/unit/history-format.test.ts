import { describe, expect, it } from "vitest";
import { describeEntry, type HistoryNames, type RawEntry } from "@/server/services/history-format";

// The history in words (US-06, T121): what each entry is about, the field and the old and new
// value formatted the Danish way, with amounts in kroner.

const names: HistoryNames = {
  categories: new Map([
    [1, "Hotel"],
    [2, "Husleje"],
    [3, "DJ-honorar"],
  ]),
  organizers: new Map([[7, "Crew A"]]),
  djs: new Map([
    [3, "DJ Alfa"],
    [4, "DJ Beta"],
  ]),
};

function entry(e: Partial<RawEntry> & Pick<RawEntry, "action" | "entityType">): RawEntry {
  return { openingDayDate: "2026-01-03", field: null, oldValue: null, newValue: null, ...e };
}

const created = (entityType: string, newValue: unknown) => entry({ action: "create", entityType, newValue });
const updated = (entityType: string, field: string, oldValue: unknown, newValue: unknown) =>
  entry({ action: "update", entityType, field, oldValue, newValue });

describe("revenues", () => {
  it("a first registration shows the amount; closed and missing sources say so", () => {
    expect(
      describeEntry(
        created("revenue", { source: "entrance", status: "registered", amountOre: 2242000, missingReason: null }),
        undefined,
        names,
      ),
    ).toEqual({ subject: "Entré", fieldLabel: null, oldText: null, newText: "22.420,00 kr." });
    expect(
      describeEntry(created("revenue", { source: "backyard", status: "closed", amountOre: 0 }), undefined, names)
        .newText,
    ).toBe("Lukket (0,00 kr.)");
    expect(
      describeEntry(
        created("revenue", {
          source: "wardrobe",
          status: "missing",
          amountOre: null,
          missingReason: "Kassen kunne ikke printe",
        }),
        undefined,
        names,
      ),
    ).toEqual({ subject: "Garderobe", fieldLabel: null, oldText: null, newText: "Mangler: Kassen kunne ikke printe" });
  });

  it("a correction shows the field and the old and new value; the source comes from the identity", () => {
    expect(describeEntry(updated("revenue", "amountOre", 2242000, 2252000), { source: "entrance" }, names)).toEqual({
      subject: "Entré",
      fieldLabel: "Beløb",
      oldText: "22.420,00 kr.",
      newText: "22.520,00 kr.",
    });
    expect(describeEntry(updated("revenue", "status", "registered", "missing"), { source: "wardrobe" }, names)).toEqual(
      { subject: "Garderobe", fieldLabel: "Status", oldText: "Registreret", newText: "Mangler" },
    );
    expect(describeEntry(updated("revenue", "amountOre", 594000, null), { source: "wardrobe" }, names)).toMatchObject({
      oldText: "5.940,00 kr.",
      newText: "–",
    });
    expect(describeEntry(updated("revenue", "missingReason", null, "Printer i stykker"), undefined, names)).toEqual({
      subject: "Indtægt",
      fieldLabel: "Begrundelse",
      oldText: "–",
      newText: "Printer i stykker",
    });
  });
});

describe("guest counts, cash count and night report", () => {
  it("summarises the first registration in the order of the form", () => {
    expect(
      describeEntry(
        created("guest_counts", { companions: 8, guestList: 35, paying: 520, regularPlusOne: 20 }),
        undefined,
        names,
      ),
    ).toEqual({
      subject: "Gæstetal",
      fieldLabel: null,
      oldText: null,
      newText: "Betalende gæster: 520 · Gæsteliste: 35 · Bakkemønt: 20 · Ledsagere: 8",
    });
    expect(
      describeEntry(
        created("cash_count", { cashTotalOre: 167000, differenceOre: -7000, floatStartOre: 69000 }),
        undefined,
        names,
      ).newText,
    ).toBe("Kassedifference: -70,00 kr. · Byttepenge ved start: 690,00 kr. · Kontant i alt: 1.670,00 kr.");
    expect(
      describeEntry(
        created("night_report", {
          damages: null,
          followUpNotes: "Skift pære i garderoben.",
          moodComment: null,
          moodScore: 4,
          narrative: "Fuldt hus fra midnat.",
          problems: "",
        }),
        undefined,
        names,
      ),
    ).toEqual({
      subject: "Night report",
      fieldLabel: null,
      oldText: null,
      newText: "Stemning: 4 af 5 · Aftenens forløb: Fuldt hus fra midnat. · Noter til opfølgning: Skift pære i garderoben.",
    });
  });

  it("formats counts, moods and texts in a correction", () => {
    expect(describeEntry(updated("guest_counts", "paying", 999, 1250), undefined, names)).toEqual({
      subject: "Gæstetal",
      fieldLabel: "Betalende gæster",
      oldText: "999",
      newText: "1.250",
    });
    expect(describeEntry(updated("night_report", "moodScore", 4, 5), undefined, names)).toMatchObject({
      fieldLabel: "Stemning",
      oldText: "4 af 5",
      newText: "5 af 5",
    });
    expect(describeEntry(updated("cash_count", "differenceOre", -7000, null), undefined, names)).toMatchObject({
      subject: "Kasseopgørelse",
      fieldLabel: "Kassedifference",
      oldText: "-70,00 kr.",
      newText: "–",
    });
  });

  it("shortens long texts in a summary but keeps the whole text in a correction", () => {
    const long = `${"Lang aften. ".repeat(20)}Slut.`;
    const summary = describeEntry(created("night_report", { moodScore: 3, narrative: long }), undefined, names).newText!;
    expect(summary.startsWith("Stemning: 3 af 5 · Aftenens forløb: Lang aften.")).toBe(true);
    expect(summary.endsWith("…")).toBe(true);
    expect(summary.length).toBeLessThan(long.length);

    const correction = describeEntry(updated("night_report", "narrative", null, long), undefined, names);
    expect(correction).toMatchObject({ fieldLabel: "Aftenens forløb", oldText: "–", newText: long });
  });
});

describe("opening days", () => {
  it("summarises the creation without date and status, which the subject and badge show", () => {
    expect(
      describeEntry(
        created("opening_day", {
          date: "2026-01-03",
          ageLimit: 18,
          entrancePriceOre: 6000,
          specialCondition: null,
          specialConditionNote: null,
          status: "planned",
        }),
        undefined,
        names,
      ),
    ).toEqual({
      subject: "Åbningsdag 03.01.2026",
      fieldLabel: null,
      oldText: null,
      newText: "Aldersgrænse: 18 år · Entrépris: 60,00 kr.",
    });
  });

  it("shows special conditions with their names and closing as a change of status", () => {
    expect(describeEntry(updated("opening_day", "specialCondition", null, "public_holiday"), undefined, names)).toEqual(
      { subject: "Åbningsdag 03.01.2026", fieldLabel: "Særlige forhold", oldText: "Intet", newText: "Helligdag" },
    );
    expect(describeEntry(updated("opening_day", "ageLimit", 21, 18), undefined, names)).toMatchObject({
      fieldLabel: "Aldersgrænse",
      oldText: "21 år",
      newText: "18 år",
    });
    expect(
      describeEntry(entry({ action: "close", entityType: "opening_day", newValue: { status: "closed" } }), undefined, names),
    ).toEqual({ subject: "Åbningsdag 03.01.2026", fieldLabel: "Status", oldText: "Planlagt", newText: "Afsluttet" });
  });
});

describe("events", () => {
  it("uses the names of the organizer and the DJs", () => {
    expect(
      describeEntry(
        created("event", {
          name: "Klubaften",
          type: "club_night",
          genre: null,
          organizerId: 7,
          position: 0,
          djIds: [3],
        }),
        undefined,
        names,
      ),
    ).toEqual({
      subject: "Event: Klubaften",
      fieldLabel: null,
      oldText: null,
      newText: "Navn: Klubaften · Type: Klubaften · Arrangør: Crew A · Lineup: DJ Alfa",
    });
    expect(describeEntry(updated("event", "djIds", [3], [3, 4, 99]), { name: "Klubaften" }, names)).toEqual({
      subject: "Event: Klubaften",
      fieldLabel: "Lineup",
      oldText: "DJ Alfa",
      newText: "DJ Alfa, DJ Beta, Ukendt DJ",
    });
    expect(describeEntry(updated("event", "organizerId", 7, null), { name: "Klubaften" }, names)).toMatchObject({
      fieldLabel: "Arrangør",
      oldText: "Crew A",
      newText: "Ingen",
    });
    expect(describeEntry(updated("event", "type", "club_night", "concert"), undefined, names)).toEqual({
      subject: "Event",
      fieldLabel: "Type",
      oldText: "Klubaften",
      newText: "Koncert",
    });
    expect(describeEntry(updated("event", "position", 0, 1), undefined, names)).toMatchObject({
      fieldLabel: "Rækkefølge",
      oldText: "1",
      newText: "2",
    });
  });

  it("a deletion shows what was deleted; the identity gives the newest name", () => {
    expect(
      describeEntry(
        entry({
          action: "delete",
          entityType: "event",
          oldValue: { name: "Aflyst koncert", type: "concert", organizerId: null, djIds: [] },
        }),
        undefined,
        names,
      ),
    ).toEqual({ subject: "Event: Aflyst koncert", fieldLabel: null, oldText: "Navn: Aflyst koncert · Type: Koncert", newText: null });
    expect(
      describeEntry(created("event", { name: "Metalkoncert", type: "early_event" }), { name: "Metalaften" }, names),
    ).toEqual({
      subject: "Event: Metalaften",
      fieldLabel: null,
      oldText: null,
      newText: "Navn: Metalkoncert · Type: Early event",
    });
  });
});

describe("expenses and fixed costs", () => {
  it("an expense has its category in the subject", () => {
    expect(
      describeEntry(
        created("expense", {
          date: "2026-01-03",
          categoryId: 1,
          amountOre: 75000,
          description: null,
          djId: null,
          allocationGroupId: "8a5a0f8e-4d55-4e43-9d1b-3a1d2c9c1a11",
        }),
        undefined,
        names,
      ),
    ).toEqual({
      subject: "Udgift: Hotel",
      fieldLabel: null,
      oldText: null,
      newText: "Beløb: 750,00 kr. · Fordeling: Fordelt på flere aftener",
    });
    expect(describeEntry(updated("expense", "categoryId", 1, 3), { categoryId: 3 }, names)).toEqual({
      subject: "Udgift: DJ-honorar",
      fieldLabel: "Kategori",
      oldText: "Hotel",
      newText: "DJ-honorar",
    });
    expect(describeEntry(updated("expense", "djId", null, 3), { categoryId: 3 }, names)).toMatchObject({
      fieldLabel: "DJ",
      oldText: "Ingen",
      newText: "DJ Alfa",
    });
    expect(describeEntry(updated("expense", "amountOre", 100, 200), { categoryId: 42 }, names).subject).toBe(
      "Udgift: Ukendt kategori",
    );
    expect(describeEntry(updated("expense", "amountOre", 100, 200), undefined, names).subject).toBe("Udgift");
  });

  it("a fixed cost names its category and month", () => {
    expect(
      describeEntry(
        entry({
          action: "create",
          entityType: "fixed_cost",
          openingDayDate: null,
          newValue: { month: "2026-01-01", categoryId: 2, amountOre: 6000000, note: null },
        }),
        undefined,
        names,
      ),
    ).toEqual({
      subject: "Fast udgift: Husleje (januar 2026)",
      fieldLabel: null,
      oldText: null,
      newText: "Beløb: 60.000,00 kr.",
    });
    expect(
      describeEntry(
        { ...updated("fixed_cost", "note", null, "Ny kontrakt"), openingDayDate: null },
        { categoryId: 2, month: "2026-01-01" },
        names,
      ),
    ).toEqual({ subject: "Fast udgift: Husleje (januar 2026)", fieldLabel: "Note", oldText: "–", newText: "Ny kontrakt" });
    expect(describeEntry(updated("fixed_cost", "amountOre", 1, 2), undefined, names).subject).toBe("Fast udgift");
  });
});

describe("unknown entries", () => {
  it("fall back to the raw names and readable values", () => {
    expect(describeEntry(updated("goal", "target", 10, 20), undefined, names)).toEqual({
      subject: "goal",
      fieldLabel: "target",
      oldText: "10",
      newText: "20",
    });
    expect(describeEntry(updated("goal", "active", false, true), undefined, names)).toMatchObject({
      oldText: "Nej",
      newText: "Ja",
    });
    expect(describeEntry(updated("goal", "rule", null, { min: 1 }), undefined, names)).toMatchObject({
      oldText: "–",
      newText: '{"min":1}',
    });
    expect(describeEntry(created("goal", { weekday: 6, target: 500 }), undefined, names).newText).toBe(
      "target: 500 · weekday: 6",
    );
  });
});
