import "server-only";
import {
  hashPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  verifyDummyPassword,
  verifyPassword,
} from "@/server/auth/password";
import { generateSessionToken, hashSessionToken } from "@/server/auth/token";
import { sessionRepository } from "@/server/repositories/session.repository";
import { runInTransaction } from "@/server/repositories/tx";
import { userRepository, type Role, type User } from "@/server/repositories/user.repository";
import { auditService } from "./audit.service";
import { LockedError, UnauthenticatedError, ValidationError } from "./errors";
import { logSecurityEvent } from "./security-log";

// Login with own sessions in the database (research R-07).

export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,64}$/;

/** Same text for unknown user and wrong password, so usernames cannot be guessed. */
export const LOGIN_FAILED_MESSAGE = "Forkert brugernavn eller adgangskode.";

/** The logged-in user as the rest of the app sees it. */
export type SessionUser = User;
export type { Role };

export type LoginResult = { token: string; user: User; expiresAt: Date };

export const authService = {
  async login(username: string, password: string, now = new Date()): Promise<LoginResult> {
    const user = await userRepository.findByUsername(username.trim().toLowerCase());
    if (!user || !user.isActive) {
      await verifyDummyPassword(password);
      // Not the typed name: it could be a password typed into the wrong field.
      logSecurityEvent("login failed: unknown or inactive user");
      throw new UnauthenticatedError(LOGIN_FAILED_MESSAGE);
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      const seconds = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000);
      logSecurityEvent(`login refused: account ${user.username} is locked`);
      throw new LockedError(seconds);
    }

    if (!(await verifyPassword(user.passwordHash, password))) {
      const attempts = user.failedLoginAttempts + 1;
      const locks = attempts >= MAX_FAILED_ATTEMPTS;
      await userRepository.update(
        user.id,
        locks
          ? { failedLoginAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MS) }
          : { failedLoginAttempts: attempts },
      );
      logSecurityEvent(`login failed: user ${user.username} (attempt ${attempts}/${MAX_FAILED_ATTEMPTS})`);
      if (locks) {
        logSecurityEvent(
          `account ${user.username} locked for ${LOCK_MS / 60_000} minutes after ${MAX_FAILED_ATTEMPTS} failed logins`,
        );
      }
      throw new UnauthenticatedError(LOGIN_FAILED_MESSAGE);
    }

    const token = generateSessionToken();
    const expiresAt = new Date(now.getTime() + SESSION_IDLE_MS);
    const updated = await runInTransaction(async (tx) => {
      await sessionRepository.create(
        { id: hashSessionToken(token), userId: user.id, expiresAt },
        tx,
      );
      return userRepository.update(
        user.id,
        { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now },
        tx,
      );
    });
    logSecurityEvent(`login ok: user ${user.username}`);
    return { token, user: updated ?? user, expiresAt };
  },

  async logout(token: string): Promise<void> {
    await sessionRepository.delete(hashSessionToken(token));
  },

  /**
   * Changes the user's own password (US-05, NF-01). Other sessions are logged out and the
   * requirement to change password is cleared. The password never reaches the history.
   */
  async changePassword(
    user: User,
    token: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    if (newPassword.length < PASSWORD_MIN_LENGTH || newPassword.length > PASSWORD_MAX_LENGTH) {
      throw new ValidationError([
        {
          path: "newPassword",
          message: `Adgangskoden skal være ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} tegn.`,
        },
      ]);
    }
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new ValidationError([
        { path: "currentPassword", message: "Den nuværende adgangskode er forkert." },
      ]);
    }
    if (newPassword === currentPassword) {
      throw new ValidationError([
        { path: "newPassword", message: "Den nye adgangskode skal være en anden end den nuværende." },
      ]);
    }

    const passwordHash = await hashPassword(newPassword);
    await runInTransaction(async (tx) => {
      await userRepository.update(user.id, { passwordHash, mustChangePassword: false }, tx);
      await sessionRepository.deleteOthersForUser(user.id, hashSessionToken(token), tx);
      await auditService.update(
        { userId: user.id, entityType: "user", entityId: user.id },
        { mustChangePassword: user.mustChangePassword },
        { mustChangePassword: false },
        tx,
      );
    });
  },

  /**
   * The user behind a session token, or null. Rejects unknown and expired sessions and
   * inactive users, and renews the expiry on use (12 hours of inactivity).
   */
  async resolveSession(token: string, now = new Date()): Promise<User | null> {
    const id = hashSessionToken(token);
    const found = await sessionRepository.findWithUser(id);
    if (!found) return null;

    if (found.session.expiresAt <= now) {
      await sessionRepository.delete(id);
      return null;
    }
    if (!found.user.isActive) return null;

    await sessionRepository.renew(id, new Date(now.getTime() + SESSION_IDLE_MS));
    return found.user;
  },

  /**
   * Creates the first manager from INITIAL_MANAGER_USERNAME and INITIAL_MANAGER_PASSWORD
   * when there are no users. The manager must change the password at first login.
   * Returns true if a manager was created.
   */
  async ensureInitialManager(env = process.env): Promise<boolean> {
    return runInTransaction(async (tx) => {
      if ((await userRepository.countAll(tx)) > 0) return false;

      const username = env.INITIAL_MANAGER_USERNAME?.trim().toLowerCase() ?? "";
      const password = env.INITIAL_MANAGER_PASSWORD ?? "";
      if (!USERNAME_PATTERN.test(username)) {
        throw new Error("INITIAL_MANAGER_USERNAME must be 3-64 characters [a-z0-9._-]");
      }
      if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
        throw new Error(
          `INITIAL_MANAGER_PASSWORD must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters`,
        );
      }

      const user = await userRepository.create(
        {
          username,
          role: "manager",
          passwordHash: await hashPassword(password),
          mustChangePassword: true,
        },
        tx,
      );
      await auditService.create(
        { userId: null, entityType: "user", entityId: user.id },
        { username: user.username, role: user.role, mustChangePassword: true },
        tx,
      );
      return true;
    });
  },
};
