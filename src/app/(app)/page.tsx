"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/components/states";
import { useCurrentUser } from "@/lib/api/use-current-user";
import { driftsdato } from "@/lib/driftsdato";

// "/" has no content of its own: each role is sent to its starting page.
export default function HomePage() {
  const router = useRouter();
  const { data: user } = useCurrentUser();

  useEffect(() => {
    if (!user) return;
    if (user.mustChangePassword) router.replace("/skift-adgangskode");
    else if (user.role === "manager") router.replace("/dashboard");
    else if (user.role === "booker") router.replace("/aftener");
    else router.replace(`/aftener/${driftsdato()}/registrering`);
  }, [user, router]);

  return <Loading />;
}
