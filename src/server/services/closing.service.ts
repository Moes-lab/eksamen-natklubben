import "server-only";
import { monthOf } from "@/lib/driftsdato";
import { expenseRepository } from "@/server/repositories/expense.repository";
import { fixedCostRepository } from "@/server/repositories/fixed-cost.repository";
import { openingDayRepository, type OpeningDayDetails } from "@/server/repositories/opening-day.repository";
import { runInTransaction } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { completenessItems, type CostCompletenessInput, type DayCompletenessInput } from "./calc/day-summary";
import { ConflictError, ForbiddenError, NotFoundError, type MissingItem } from "./errors";
import { toOpeningDayView, type OpeningDayView } from "./opening-day.service";
import { assertDayAccess } from "./scope";

// "Hvad mangler" and closing an evening (US-17, US-18, FR-010, FR-011, FR-019, data-model.md
// Tilstande → Komplet and Afsluttet). Once closed, only the manager may change the evening (Å-04).

/** Completeness in contracts/openapi.yaml. */
export type CompletenessView = {
  date: string;
  /** The evening is planned and nothing that blocks closing is missing */
  canClose: boolean;
  missing: MissingItem[];
};

const DAY_NOT_FOUND = "Åbningsdagen findes ikke.";
const INCOMPLETE = "Aftenen kan ikke afsluttes, før det manglende er udfyldt.";
const ALREADY_CLOSED = "Aftenen er allerede afsluttet.";

function registrationOf(day: OpeningDayDetails): DayCompletenessInput {
  return {
    revenues: day.revenues,
    guestCounts: day.guestCounts,
    cashCount: day.cashCount,
    nightReport: day.nightReport,
    eventCount: day.events.length,
  };
}

/** The booker does not register or close evenings (contracts: x-roles). */
function assertMayRegister(user: SessionUser) {
  if (user.role === "booker") throw new ForbiddenError();
}

export const closingService = {
  /**
   * What is missing before the evening can be closed, in a fixed order with the blocking items
   * first. The manager also sees the staff expense and the month's fixed costs (Å-12); they make
   * the result provisional but never block closing.
   */
  async getCompleteness(user: SessionUser, date: string): Promise<CompletenessView> {
    assertMayRegister(user);
    const day = await openingDayRepository.findByDate(date);
    if (!day) throw new NotFoundError(DAY_NOT_FOUND);
    assertDayAccess(user, day, "read");

    let costs: CostCompletenessInput | undefined;
    if (user.role === "manager") {
      const [staff, fixedCosts] = await Promise.all([
        expenseRepository.listForDay(day.id, { groups: ["staff"] }),
        fixedCostRepository.listForMonth(monthOf(date)),
      ]);
      costs = { date, hasStaffExpense: staff.length > 0, hasFixedCosts: fixedCosts.length > 0 };
    }

    const missing = completenessItems(registrationOf(day), costs);
    return {
      date,
      canClose: day.status === "planned" && missing.every((item) => !item.blocksClosing),
      missing,
    };
  },

  /**
   * Closes the evening with user and time and writes a history entry. 409 with the blocking
   * items if something is missing, and 409 if the evening is already closed.
   */
  async closeOpeningDay(user: SessionUser, date: string): Promise<OpeningDayView> {
    assertMayRegister(user);
    return runInTransaction(async (tx) => {
      // The row lock makes a second closing wait and then see "closed". Registrations lock the
      // row too (for share), so nothing is changed between the check below and the closing.
      const row = await openingDayRepository.findRowByDate(date, tx, "update");
      if (!row) throw new NotFoundError(DAY_NOT_FOUND);
      assertDayAccess(user, row, "update");
      if (row.status === "closed") throw new ConflictError(ALREADY_CLOSED);

      const day = (await openingDayRepository.findByDate(date, tx))!;
      const blocking = completenessItems(registrationOf(day)).filter((item) => item.blocksClosing);
      if (blocking.length > 0) throw new ConflictError(INCOMPLETE, blocking);

      await openingDayRepository.close(row.id, user.id, tx);
      await auditService.close(
        { userId: user.id, entityType: "opening_day", entityId: row.id, openingDayDate: date },
        tx,
      );
      return toOpeningDayView((await openingDayRepository.findByDate(date, tx))!);
    });
  },
};
