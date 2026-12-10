import type { Metadata } from "next";
import { sectionTitle } from "@/lib/page-title";

// The page is a Client Component, so its title (WCAG 2.4.2) is set by this layout. The child
// segment sets its own title, so the layout passes the template on to it.
export const metadata: Metadata = { title: sectionTitle("Arrangører") };

export default function OrganizersLayout({ children }: LayoutProps<"/arrangorer">) {
  return children;
}
