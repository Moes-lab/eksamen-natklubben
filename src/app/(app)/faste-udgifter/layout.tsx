import type { Metadata } from "next";

// The page is a Client Component, so its title (WCAG 2.4.2) is set by this layout.
export const metadata: Metadata = { title: "Faste udgifter" };

export default function FixedCostsLayout({ children }: LayoutProps<"/faste-udgifter">) {
  return children;
}
