import "server-only";
import { djRepository, type Dj, type DjOrigin } from "@/server/repositories/dj.repository";
import {
  organizerRepository,
  type Organizer,
} from "@/server/repositories/organizer.repository";
import { runInTransaction } from "@/server/repositories/tx";
import { auditService } from "./audit.service";
import type { SessionUser } from "./auth.service";
import { ConflictError, NotFoundError } from "./errors";

// Organizers and DJs are picked from lists, so names are spelled the same way (US-19).

const ORGANIZER_EXISTS = "Der findes allerede en arrangør med det navn.";
const DJ_EXISTS = "Der findes allerede en DJ med det navn.";

export type { Dj, Organizer, DjOrigin };

export const directoryService = {
  listOrganizers(q?: string): Promise<Organizer[]> {
    return organizerRepository.list(q);
  },

  async createOrganizer(user: SessionUser, name: string): Promise<Organizer> {
    const trimmed = name.trim();
    return runInTransaction(async (tx) => {
      if (await organizerRepository.findByName(trimmed, tx)) throw new ConflictError(ORGANIZER_EXISTS);
      const organizer = await organizerRepository.create(trimmed, tx);
      await auditService.create(
        { userId: user.id, entityType: "organizer", entityId: organizer.id },
        { name: organizer.name },
        tx,
      );
      return organizer;
    });
  },

  async updateOrganizer(user: SessionUser, id: number, name: string): Promise<Organizer> {
    const trimmed = name.trim();
    return runInTransaction(async (tx) => {
      const existing = await organizerRepository.findById(id, tx);
      if (!existing) throw new NotFoundError("Arrangøren findes ikke.");
      const clash = await organizerRepository.findByName(trimmed, tx);
      if (clash && clash.id !== id) throw new ConflictError(ORGANIZER_EXISTS);
      const updated = (await organizerRepository.update(id, { name: trimmed }, tx))!;
      await auditService.update(
        { userId: user.id, entityType: "organizer", entityId: id },
        { name: existing.name },
        { name: updated.name },
        tx,
      );
      return updated;
    });
  },

  listDjs(q?: string): Promise<Dj[]> {
    return djRepository.list(q);
  },

  async createDj(
    user: SessionUser,
    input: { name: string; origin?: DjOrigin | null },
  ): Promise<Dj> {
    const name = input.name.trim();
    return runInTransaction(async (tx) => {
      if (await djRepository.findByName(name, tx)) throw new ConflictError(DJ_EXISTS);
      const dj = await djRepository.create({ name, origin: input.origin ?? null }, tx);
      await auditService.create(
        { userId: user.id, entityType: "dj", entityId: dj.id },
        { name: dj.name, origin: dj.origin },
        tx,
      );
      return dj;
    });
  },

  async updateDj(
    user: SessionUser,
    id: number,
    input: { name?: string; origin?: DjOrigin | null },
  ): Promise<Dj> {
    const changes = {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.origin !== undefined ? { origin: input.origin } : {}),
    };
    return runInTransaction(async (tx) => {
      const existing = await djRepository.findById(id, tx);
      if (!existing) throw new NotFoundError("DJ'en findes ikke.");
      if (changes.name !== undefined) {
        const clash = await djRepository.findByName(changes.name, tx);
        if (clash && clash.id !== id) throw new ConflictError(DJ_EXISTS);
      }
      const updated = (await djRepository.update(id, changes, tx))!;
      await auditService.update(
        { userId: user.id, entityType: "dj", entityId: id },
        { name: existing.name, origin: existing.origin },
        changes,
        tx,
      );
      return updated;
    });
  },
};
