import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { Loading } from "@/components/states";

// The shell reads the URL and the session at runtime (client hooks), so it must sit inside
// a Suspense boundary for the build to prerender the static parts (cacheComponents).
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
