import "server-only";
import {
  hashPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/server/auth/password";
import { sessionRepository } from "@/server/repositories/session.repository";
import { runInTransaction } from "@/server/repositories/tx";
import {
  userRepository,
  type Role,
  type User,
} from "@/server/repositories/user.repository";
import { auditService } from "./audit.service";
import { USERNAME_PATTERN } from "./auth.service";
import { ConflictError, NotFoundError, ValidationError } from "./errors";

// User administration for the manager (US-05, FR-002). Users are never deleted, only
// deactivated. Passwords and hashes never reach the history (SC-008).

export type CreateUserInput = {
  username: string;
  displayName?: string | null;
  role: Role;
  initialPassword: string;
};

export type UpdateUserInput = {
  displayName?: string | null;
  role?: Role;
  isActive?: boolean;
  newPassword?: string;
};

function checkPassword(password: string, path: string) {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    throw new ValidationError([
      {
        path,
        message: `Adgangskoden skal være ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} tegn.`,
      },
    ]);
  }
}

/** The fields that are written to the history for a user (never the hash). */
function auditView(user: User) {
  return {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
  };
}

export const userService = {
  listUsers(): Promise<User[]> {
    return userRepository.list();
  },

  async createUser(actor: User, input: CreateUserInput): Promise<User> {
    const username = input.username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(username)) {
      throw new ValidationError([
        {
          path: "username",
          message:
            "Brugernavnet skal være 3-64 tegn: bogstaver, tal, punktum, bindestreg og understreg.",
        },
      ]);
    }
    checkPassword(input.initialPassword, "initialPassword");
    const passwordHash = await hashPassword(input.initialPassword);

    return runInTransaction(async (tx) => {
      if (await userRepository.findByUsername(username, tx)) {
        throw new ConflictError("Brugernavnet er allerede i brug.");
      }
      const user = await userRepository.create(
        {
          username,
          displayName: input.displayName?.trim() || null,
          role: input.role,
          passwordHash,
          mustChangePassword: true,
        },
        tx,
      );
      await auditService.create(
        { userId: actor.id, entityType: "user", entityId: user.id },
        auditView(user),
        tx,
      );
      return user;
    });
  },

  async updateUser(
    actor: User,
    id: number,
    input: UpdateUserInput,
  ): Promise<User> {
    if (input.newPassword !== undefined)
      checkPassword(input.newPassword, "newPassword");
    const passwordHash =
      input.newPassword !== undefined
        ? await hashPassword(input.newPassword)
        : undefined;

    return runInTransaction(async (tx) => {
      const before = await userRepository.findById(id, tx);
      if (!before) throw new NotFoundError("Brugeren findes ikke.");

      const nextRole = input.role ?? before.role;
      const nextActive = input.isActive ?? before.isActive;
      const losesManager =
        before.role === "manager" &&
        before.isActive &&
        (nextRole !== "manager" || !nextActive);
      if (losesManager && (await userRepository.countActiveManagers(tx)) <= 1) {
        throw new ConflictError(
          "Den sidste aktive manager kan ikke deaktiveres eller miste rollen.",
        );
      }

      const changes = {
        ...(input.displayName !== undefined && {
          displayName: input.displayName?.trim() || null,
        }),
        ...(input.role !== undefined && { role: input.role }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
        // A password set by the manager is a start password: the user must replace it
        ...(passwordHash !== undefined && {
          passwordHash,
          mustChangePassword: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        }),
      };
      const after = (await userRepository.update(id, changes, tx)) ?? before;

      // Deactivation and a new password end the user's sessions at once
      if ((before.isActive && !after.isActive) || passwordHash !== undefined) {
        await sessionRepository.deleteAllForUser(id, tx);
      }

      await auditService.update(
        { userId: actor.id, entityType: "user", entityId: id },
        auditView(before),
        auditView(after),
        tx,
      );
      return after;
    });
  },
};
