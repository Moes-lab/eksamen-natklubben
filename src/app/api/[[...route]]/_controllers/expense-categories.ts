import { expenseCategoryService } from "@/server/services/expense-category.service";
import { expenseService } from "@/server/services/expense.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import {
  CategoryIdParams,
  ExpenseCategory,
  ExpenseCategoryCreate,
  ExpenseCategoryUpdate,
  IncludeHiddenQuery,
  toExpenseCategoryJson,
} from "../_schemas/expenses";

// Expense categories (US-08, FR-014). Everybody with expenses gets the list for the expense
// form; only the manager adds, renames, hides and deletes categories (US8).

const tags = ["Udgifter"];
const requirements = ["US-08", "FR-014"];
const json = <T>(schema: T) => ({ "application/json": { schema } });

const listExpenseCategories = defineRoute(
  { roles: ["manager", "booker"] },
  {
    method: "get",
    path: "/expense-categories",
    operationId: "listExpenseCategories",
    tags,
    summary: "List udgiftskategorier",
    "x-scope": "booker: kun gruppen artist.",
    "x-requirements": requirements,
    request: { query: IncludeHiddenQuery },
    responses: {
      200: { description: "Kategorier sorteret efter gruppe og navn.", content: json(ExpenseCategory.array()) },
      403: responses[403],
    },
  },
);

const createExpenseCategory = defineRoute(
  { roles: ["manager"] },
  {
    method: "post",
    path: "/expense-categories",
    operationId: "createExpenseCategory",
    tags,
    summary: "Tilføj udgiftskategori",
    "x-requirements": requirements,
    request: { body: { required: true, content: json(ExpenseCategoryCreate) } },
    responses: {
      201: { description: "Kategorien er oprettet og kan bruges med det samme.", content: json(ExpenseCategory) },
      403: responses[403],
      409: responses[409],
      422: responses[422],
    },
  },
);

const updateExpenseCategory = defineRoute(
  { roles: ["manager"] },
  {
    method: "patch",
    path: "/expense-categories/{categoryId}",
    operationId: "updateExpenseCategory",
    tags,
    summary: "Omdøb, skjul eller vis udgiftskategori",
    "x-requirements": requirements,
    request: { params: CategoryIdParams, body: { required: true, content: json(ExpenseCategoryUpdate) } },
    responses: {
      200: { description: "Opdateret kategori.", content: json(ExpenseCategory) },
      403: responses[403],
      404: responses[404],
      409: responses[409],
      422: responses[422],
    },
  },
);

const deleteExpenseCategory = defineRoute(
  { roles: ["manager"] },
  {
    method: "delete",
    path: "/expense-categories/{categoryId}",
    operationId: "deleteExpenseCategory",
    tags,
    summary: "Slet en ubrugt udgiftskategori",
    description: "En brugt kategori eller en systemkategori kan kun skjules (409).",
    "x-requirements": requirements,
    request: { params: CategoryIdParams },
    responses: {
      204: { description: "Slettet." },
      403: responses[403],
      404: responses[404],
      409: responses[409],
    },
  },
);

export const expenseCategoriesRouter = createRouter()
  .openapi(listExpenseCategories, async (c) => {
    const { includeHidden } = c.req.valid("query");
    const categories = await expenseService.listCategories(currentUser(c), includeHidden ?? false);
    return c.json(categories.map(toExpenseCategoryJson), 200);
  })
  .openapi(createExpenseCategory, async (c) => {
    const created = await expenseCategoryService.create(currentUser(c), c.req.valid("json"));
    return c.json(toExpenseCategoryJson(created), 201);
  })
  .openapi(updateExpenseCategory, async (c) => {
    const { categoryId } = c.req.valid("param");
    const saved = await expenseCategoryService.update(currentUser(c), categoryId, c.req.valid("json"));
    return c.json(toExpenseCategoryJson(saved), 200);
  })
  .openapi(deleteExpenseCategory, async (c) => {
    const { categoryId } = c.req.valid("param");
    await expenseCategoryService.delete(currentUser(c), categoryId);
    return c.body(null, 204);
  });
