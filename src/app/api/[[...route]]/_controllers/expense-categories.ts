import { expenseService } from "@/server/services/expense.service";
import { currentUser, defineRoute } from "../_middleware/define-route";
import { createRouter } from "../_middleware/router";
import { responses } from "../_schemas/common";
import { ExpenseCategory, IncludeHiddenQuery, toExpenseCategoryJson } from "../_schemas/expenses";

// Expense categories (US-08, FR-014). Creating, renaming, hiding and deleting categories
// comes in US8; US3 only needs the list for the expense form.

const tags = ["Udgifter"];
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
    "x-requirements": ["US-08", "FR-014"],
    request: { query: IncludeHiddenQuery },
    responses: {
      200: { description: "Kategorier sorteret efter gruppe og navn.", content: json(ExpenseCategory.array()) },
      403: responses[403],
    },
  },
);

export const expenseCategoriesRouter = createRouter().openapi(listExpenseCategories, async (c) => {
  const { includeHidden } = c.req.valid("query");
  const categories = await expenseService.listCategories(currentUser(c), includeHidden ?? false);
  return c.json(categories.map(toExpenseCategoryJson), 200);
});
