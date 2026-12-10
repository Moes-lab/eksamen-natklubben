import type { Metadata } from "next";

export const metadata: Metadata = { title: "Night report" };

export default function NightReportLayout({ children }: LayoutProps<"/aftener/[dato]/night-report">) {
  return children;
}
