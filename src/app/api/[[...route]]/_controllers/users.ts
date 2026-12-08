import { userService } from "@/server/services/user.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import { toUserJson, User, UserCreate, UserIdParams, UserUpdate } from "../_schemas/users";

// User administration, manager only (US-05, FR-002).

const tags = ["Brugere"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const listUsers = defineRoute(
  { roles: ["manager"] },
  {
    method: "get",
    path: "/users",
    operationId: "listUsers",
    tags,
    summary: "List brugere",
    "x-requirements": ["US-05", "FR-002"],
    responses: {
      200: { description: "Alle brugere, også deaktiverede.", content: json(User.array()) },
      403: responses[403],
    },
  },
);

const createUser = defineRoute(
  { roles: ["manager"] },
  {
    method: "post",
    path: "/users",
    operationId: "createUser",
    tags,
    summary: "Opret bruger med rolle",
    "x-requirements": ["US-05", "FR-002"],
    request: { body: { required: true, content: json(UserCreate) } },
    responses: {
      201: {
        description: "Brugeren er oprettet og skal skifte adgangskode ved første login.",
        content: json(User),
      },
      403: responses[403],
      409: responses[409],
      422: responses[422],
    },
  },
);

const updateUser = defineRoute(
  { roles: ["manager"] },
  {
    method: "patch",
    path: "/users/{userId}",
    operationId: "updateUser",
    tags,
    summary: "Ret bruger (navn, rolle, aktiv, ny adgangskode)",
    description:
      "Deaktivering logger brugeren ud med det samme. Brugerens registreringer bevares. Den sidste aktive manager kan ikke deaktiveres eller miste rollen (409).",
    "x-requirements": ["US-05", "FR-002"],
    request: { params: UserIdParams, body: { required: true, content: json(UserUpdate) } },
    responses: {
      200: { description: "Opdateret bruger.", content: json(User) },
      403: responses[403],
      404: responses[404],
      409: responses[409],
      422: responses[422],
    },
  },
);

export const usersRouter = createRouter()
  .openapi(listUsers, async (c) => {
    const users = await userService.listUsers();
    return c.json(users.map(toUserJson), 200);
  })
  .openapi(createUser, async (c) => {
    const user = await userService.createUser(currentUser(c), c.req.valid("json"));
    return c.json(toUserJson(user), 201);
  })
  .openapi(updateUser, async (c) => {
    const { userId } = c.req.valid("param");
    const user = await userService.updateUser(currentUser(c), userId, c.req.valid("json"));
    return c.json(toUserJson(user), 200);
  });
