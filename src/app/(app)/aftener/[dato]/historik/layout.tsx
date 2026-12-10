import type { Metadata } from "next";

// The page is a Client Component, so its title (WCAG 2.4.2) is set by this layout.
export const metadata: Metadata = { title: "Historik" };

export default function HistoryLayout({ children }: LayoutProps<"/aftener/[dato]/historik">) {
  return children;
}
