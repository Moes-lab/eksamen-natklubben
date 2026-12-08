import { defineConfig } from "drizzle-kit";

// Run through `npm run db:generate`, which sets the react-server condition so
// `import "server-only"` in the schema files resolves to an empty module.
export default defineConfig({
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
  strict: true,
  verbose: true,
});
