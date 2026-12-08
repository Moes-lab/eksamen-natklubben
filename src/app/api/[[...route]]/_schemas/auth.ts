import { z } from "@hono/zod-openapi";
import type { SessionUser } from "@/server/services/auth.service";
import { Role } from "./common";

export const LoginRequest = z
  .strictObject({
    username: z.string().min(1).max(64),
    password: z.string().min(1).max(128),
  })
  .openapi("LoginRequest");

export const CurrentUser = z
  .object({
    id: z.number().int(),
    username: z.string(),
    displayName: z.string().nullable(),
    role: Role,
    mustChangePassword: z.boolean(),
  })
  .openapi("CurrentUser");

export function toCurrentUser(user: SessionUser): z.infer<typeof CurrentUser> {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}
