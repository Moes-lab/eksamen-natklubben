import { expenseService } from "@/server/services/expense.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { DatePathParams, responses } from "../_schemas/common";
import {
  Expense,
  ExpenseCreate,
  ExpenseCreateResult,
  ExpenseIdParams,
  ExpenseList,
  ExpenseUpdate,
  toExpenseCreateResultJson,
  toExpenseJson,
  toExpenseListJson,
} from "../_schemas/expenses";

// Expenses for an evening (US-20, US-07, FR-012, FR-013, FR-015). Shift managers have no
// access; the booker only registers and sees the group artist.

const tags = ["Udgifter"];
const roles = ["manager", "booker"] as const;
const artistOnly = "booker: kun udgifter i gruppen artist.";
const json = <T>(schema: T) => ({ "application/json": { schema } });

const listExpensesForDay = defineRoute(
  { roles },
  {
    method: "get",
    path: "/opening-days/{date}/expenses",
    operationId: "listExpensesForDay",
    tags,
    summary: "Aftenens udgifter",
    "x-scope": artistOnly,
    "x-requirements": ["US-07", "US-20", "FR-012", "FR-013"],
    request: { params: DatePathParams },
    responses: {
      200: { description: "Aftenens udgifter.", content: json(ExpenseList) },
      403: responses[403],
      404: responses[404],
    },
  },
);

const createExpense = defineRoute(
  { roles },
  {
    method: "post",
    path: "/expenses",
    operationId: "createExpense",
    tags,
    summary: "Registrér udgift på én eller flere aftener",
    description:
      "Med flere datoer fordeles beløbet ligeligt efter dato. De første aftener får evt. 1 øre ekstra, så summen passer præcis (antagelse Å-08).",
    "x-scope":
      "booker: kun kategorier i gruppen artist. Kategorier i gruppen fixed og skjulte kategorier kan ikke bruges.",
    "x-requirements": ["US-07", "US-20", "FR-012", "FR-013", "FR-015"],
    request: { body: { required: true, content: json(ExpenseCreate) } },
    responses: {
      201: { description: "Udgiften er registreret (én række pr. aften).", content: json(ExpenseCreateResult) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const updateExpense = defineRoute(
  { roles },
  {
    method: "patch",
    path: "/expenses/{expenseId}",
    operationId: "updateExpense",
    tags,
    summary: "Ret udgift",
    "x-scope": artistOnly,
    "x-requirements": ["US-07", "US-20", "FR-012", "FR-013"],
    request: { params: ExpenseIdParams, body: { required: true, content: json(ExpenseUpdate) } },
    responses: {
      200: { description: "Opdateret udgift.", content: json(Expense) },
      403: responses[403],
      404: responses[404],
      422: responses[422],
    },
  },
);

const deleteExpense = defineRoute(
  { roles },
  {
    method: "delete",
    path: "/expenses/{expenseId}",
    operationId: "deleteExpense",
    tags,
    summary: "Slet udgift (fx ved afbud)",
    "x-scope": artistOnly,
    "x-requirements": ["US-20", "FR-012", "FR-013"],
    request: { params: ExpenseIdParams },
    responses: {
      204: { description: "Slettet. Sletningen står i historikken." },
      403: responses[403],
      404: responses[404],
    },
  },
);

export const expensesRouter = createRouter()
  .openapi(listExpensesForDay, async (c) => {
    const { date } = c.req.valid("param");
    return c.json(toExpenseListJson(await expenseService.listForDay(currentUser(c), date)), 200);
  })
  .openapi(createExpense, async (c) => {
    const created = await expenseService.create(currentUser(c), c.req.valid("json"));
    return c.json(toExpenseCreateResultJson(created), 201);
  })
  .openapi(updateExpense, async (c) => {
    const { expenseId } = c.req.valid("param");
    const saved = await expenseService.update(currentUser(c), expenseId, c.req.valid("json"));
    return c.json(toExpenseJson(saved), 200);
  })
  .openapi(deleteExpense, async (c) => {
    const { expenseId } = c.req.valid("param");
    await expenseService.delete(currentUser(c), expenseId);
    return c.body(null, 204);
  });
