// Runs once when the Next.js server starts (research R-05, R-16):
// migrations → seed → first manager. If a step fails, the error propagates and the
// server does not start.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Pages are prerendered during `next build` without a database.
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const [{ getDb }, { runMigrations }, { seed }, { authService }] = await Promise.all([
    import("./server/db/client"),
    import("./server/db/migrate"),
    import("./server/db/seed"),
    import("./server/services/auth.service"),
  ]);

  const db = getDb();
  await runMigrations(db);
  console.info("[startup] migrations applied");
  await seed(db);
  console.info("[startup] seed checked");
  if (await authService.ensureInitialManager()) {
    console.info("[startup] first manager created; the password must be changed at first login");
  }
}
