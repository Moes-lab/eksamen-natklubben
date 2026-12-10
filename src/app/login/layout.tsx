import type { Metadata } from "next";

// The page is a Client Component, so its title (WCAG 2.4.2) is set by this layout.
export const metadata: Metadata = { title: "Log ind" };

export default function LoginLayout({ children }: LayoutProps<"/login">) {
  return children;
}
