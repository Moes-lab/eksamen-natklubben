import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-title";

// The page is a Client Component, so its title (WCAG 2.4.2) is set by this layout. The child
// segments set their own titles, so the layout passes the template on to them. The title is
// static: with Cache Components, metadata that reads the date would block the prerender.
export const metadata: Metadata = { title: sectionTitle("Aften") };

export default function EveningLayout({ children }: LayoutProps<"/aftener/[dato]">) {
  return children;
}
