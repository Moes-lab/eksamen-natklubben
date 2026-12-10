import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-title";

// The page is a Client Component, so its title (WCAG 2.4.2) is set by this layout. The child
// segments set their own titles, so the layout passes the template on to them.
export const metadata: Metadata = { title: sectionTitle("Aftener") };

export default function EveningsLayout({ children }: LayoutProps<"/aftener">) {
  return children;
}
