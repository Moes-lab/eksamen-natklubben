import { app } from "./_hono";

// Catch-all Route Handler that hands every /api request to the Hono app (research R-02).
// Hono 5 removed the hono/vercel adapter; app.fetch takes a standard Request, which is
// exactly what Next.js passes to a Route Handler. Route Handlers run in the Node.js
// runtime by default (the `runtime` segment config is not allowed with cacheComponents).

const handler = (request: Request) => app.fetch(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
