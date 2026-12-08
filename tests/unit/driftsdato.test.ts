import { afterEach, describe, expect, it } from "vitest";
import { addDays, driftsdato, isoWeekday, monthOf } from "@/lib/driftsdato";
import { suggestAgeLimit } from "@/lib/opening-day";

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("driftsdato (FR-004, research R-06)", () => {
  it("05:00 Danish time on 2026-01-31 belongs to 2026-01-30", () => {
    // 05:00 CET = 04:00 UTC
    expect(driftsdato(new Date("2026-01-31T04:00:00Z"))).toBe("2026-01-30");
  });

  it("08:00 Danish time on 2026-01-31 is 2026-01-31", () => {
    // 08:00 CET = 07:00 UTC
    expect(driftsdato(new Date("2026-01-31T07:00:00Z"))).toBe("2026-01-31");
    // 07:59 is still the evening before
    expect(driftsdato(new Date("2026-01-31T06:59:00Z"))).toBe("2026-01-30");
  });

  it("is correct on the day summer time starts (2026-03-29)", () => {
    // 07:59 CEST = 05:59 UTC → still Saturday's evening
    expect(driftsdato(new Date("2026-03-29T05:59:00Z"))).toBe("2026-03-28");
    // 08:00 CEST = 06:00 UTC → Sunday
    expect(driftsdato(new Date("2026-03-29T06:00:00Z"))).toBe("2026-03-29");
  });

  it("is correct on the day winter time starts (2026-10-25)", () => {
    // 07:59 CET = 06:59 UTC → still Saturday's evening
    expect(driftsdato(new Date("2026-10-25T06:59:00Z"))).toBe("2026-10-24");
    // 08:00 CET = 07:00 UTC → Sunday
    expect(driftsdato(new Date("2026-10-25T07:00:00Z"))).toBe("2026-10-25");
  });

  it("does not depend on the process' TZ", () => {
    const instant = new Date("2026-01-31T04:00:00Z");
    for (const tz of ["UTC", "America/New_York", "Asia/Tokyo", "Europe/Copenhagen"]) {
      process.env.TZ = tz;
      expect(driftsdato(instant)).toBe("2026-01-30");
    }
  });
});

describe("date helpers", () => {
  it("isoWeekday: 1 = Monday … 7 = Sunday", () => {
    expect(isoWeekday("2026-01-26")).toBe(1); // Monday
    expect(isoWeekday("2026-01-29")).toBe(4); // Thursday
    expect(isoWeekday("2026-01-30")).toBe(5); // Friday
    expect(isoWeekday("2026-01-31")).toBe(6); // Saturday
    expect(isoWeekday("2026-02-01")).toBe(7); // Sunday
  });

  it("addDays crosses months and years", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("monthOf gives the first day of the month", () => {
    expect(monthOf("2026-01-30")).toBe("2026-01-01");
  });
});

describe("suggestAgeLimit (FR-004)", () => {
  it("suggests 21 on Friday and Saturday, otherwise 18", () => {
    expect(suggestAgeLimit("2026-01-30")).toBe(21); // Friday
    expect(suggestAgeLimit("2026-01-31")).toBe(21); // Saturday
    expect(suggestAgeLimit("2026-01-29")).toBe(18); // Thursday
    expect(suggestAgeLimit("2026-02-01")).toBe(18); // Sunday
  });
});
