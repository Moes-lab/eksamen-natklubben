"use client";

import { useRouter } from "next/navigation";
import { OpeningDayForm } from "@/components/forms/opening-day-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NewOpeningDayPage() {
  const router = useRouter();
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold">Opret aften</h1>
      <Card>
        <CardHeader>
          <CardTitle>Aftenens oplysninger</CardTitle>
        </CardHeader>
        <CardContent>
          <OpeningDayForm onCreated={(date) => router.push(`/aftener/${date}`)} />
        </CardContent>
      </Card>
    </div>
  );
}
