import Link from "next/link";

export default function SettingsPage() {
  return (
    <section className="grid gap-3">
      <h1 className="text-xl font-semibold">Indstillinger</h1>
      <Link
        href="/indstillinger/brugere"
        className="rounded-lg border p-4 font-medium hover:bg-muted"
      >
        Brugere
      </Link>
    </section>
  );
}
