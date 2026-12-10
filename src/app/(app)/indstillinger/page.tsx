import type { Metadata } from "next";
import Link from "next/link";

// The manager's settings: users, expense categories (US-08) and goals per weekday (US-09).

export const metadata: Metadata = { title: "Indstillinger" };

const SETTINGS = [
  { href: "/indstillinger/brugere", title: "Brugere", description: "Opret brugere, skift rolle og deaktivér." },
  {
    href: "/indstillinger/kategorier",
    title: "Udgiftskategorier",
    description: "Opret, omdøb og skjul kategorier. Ubrugte kategorier kan slettes.",
  },
  {
    href: "/indstillinger/maal",
    title: "Mål",
    description: "Mål pr. ugedag for betalende gæster, dækningsbidrag og fuldt resultat.",
  },
] as const;

export default function SettingsPage() {
  return (
    <section className="grid gap-3">
      <h1 className="text-xl font-semibold">Indstillinger</h1>
      <ul className="grid gap-3">
        {SETTINGS.map((setting) => (
          <li key={setting.href}>
            <Link href={setting.href} className="grid gap-1 rounded-lg border p-4 hover:bg-muted">
              <span className="font-medium">{setting.title}</span>
              <span className="text-sm text-muted-foreground">{setting.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
