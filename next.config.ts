import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Security headers for the pages (research R-09). The API under /api sets its own
// headers with Hono's secureHeaders(), so it is excluded here.
// upgrade-insecure-requests is left out: HTTPS is handled by the reverse proxy in
// production, and the directive breaks plain http://localhost during development.
// 'unsafe-inline' for scripts follows the Next.js CSP guide ("Without Nonces"): a nonce needs
// every page rendered per request, which Cache Components and partial prerendering rule out.
// The risk is accepted in docs/security-review.md (React escapes all text; no user HTML).
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  // No "X-Powered-By: Next.js": it only tells an attacker which framework to target (OWASP A02).
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/((?!api/).*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          // The app uses no camera, microphone, location or payment in the browser.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
