import { z } from "@hono/zod-openapi";
import type { SessionUser } from "@/server/services/auth.service";
import { Id, Role, Timestamp } from "./common";

// Mirrors User, UserCreate, UserUpdate and ChangePasswordRequest in contracts/openapi.yaml.

const Password = z
  .string()
  .min(12, "Adgangskoden skal være mindst 12 tegn.")
  .max(128, "Adgangskoden må højst være 128 tegn.");
const DisplayName = z
  .string()
  .max(80, "Visningsnavnet må højst være 80 tegn.")
  .nullable();

export const User = z
  .object({
    id: z.number().int(),
    username: z.string(),
    displayName: z.string().nullable(),
    role: Role,
    isActive: z.boolean(),
    mustChangePassword: z.boolean(),
    lastLoginAt: z.string().nullable(),
    createdAt: Timestamp,
  })
  .openapi("User");

export const UserCreate = z
  .strictObject({
    username: z
      .string()
      .regex(
        /^[A-Za-z0-9._-]{3,64}$/,
        "Brugernavnet skal være 3-64 tegn: bogstaver, tal, punktum, bindestreg og understreg.",
      )
      .openapi({
        description:
          "Gemmes med små bogstaver. Unik uden forskel på store og små bogstaver.",
      }),
    displayName: DisplayName.optional(),
    role: Role,
    initialPassword: Password,
  })
  .openapi("UserCreate");

export const UserUpdate = z
  .strictObject({
    displayName: DisplayName.optional(),
    role: Role.optional(),
    isActive: z.boolean().optional(),
    newPassword: Password.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Angiv mindst ét felt.")
  .openapi("UserUpdate");

export const ChangePasswordRequest = z
  .strictObject({
    currentPassword: z.string().min(1).max(128),
    newPassword: Password,
  })
  .openapi("ChangePasswordRequest");

export const UserIdParams = z.object({
  userId: Id.openapi({ param: { name: "userId", in: "path" } }),
});

export function toUserJson(u: SessionUser): z.infer<typeof User> {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  };
}
