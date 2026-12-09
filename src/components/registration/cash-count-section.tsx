"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/forms/amount-input";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, unwrap } from "@/lib/api/client";
import { fieldErrors, saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";

type CashCount = components["schemas"]["CashCount"];

export function CashCountSection({ date }: { date: string }) {
  const cash = useQuery({
    queryKey: ["cash-count", date],
    queryFn: () => unwrap(api.GET("/opening-days/{date}/cash-count", { params: { path: { date } } })),
  });
  if (cash.isPending) return <Loading />;
  if (cash.isError) return <ErrorState error={cash.error} onRetry={() => cash.refetch()} />;
  return <CashCountForm date={date} data={cash.data} />;
}

function CashCountForm({ date, data }: { date: string; data: CashCount }) {
  const queryClient = useQueryClient();
  const [differenceOre, setDifferenceOre] = useState(data.differenceOre);
  const [floatStartOre, setFloatStartOre] = useState(data.floatStartOre);
  const [cashTotalOre, setCashTotalOre] = useState(data.cashTotalOre);

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/opening-days/{date}/cash-count", {
          params: { path: { date } },
          body: { differenceOre, floatStartOre, cashTotalOre },
        }),
      ),
    onSuccess: async (saved) => {
      queryClient.setQueryData(["cash-count", date], saved);
      // The day and "Hvad mangler" (["opening-day", date, "completeness"]) depend on it.
      await queryClient.invalidateQueries({ queryKey: ["opening-day", date] });
      toast.success("Kasseopgørelse gemt.");
    },
  });
  const errors = fieldErrors(save.error);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Kasseopgørelse (indebar)</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Kasseopgørelsen indgår ikke i omsætningen. Kassedifferencen må være negativ.
        </p>
        <AmountInput
          label="Kassedifference"
          allowNegative
          valueOre={differenceOre}
          onChange={setDifferenceOre}
          error={errors.differenceOre}
        />
        <AmountInput
          label="Byttepenge ved start"
          valueOre={floatStartOre}
          onChange={setFloatStartOre}
          error={errors.floatStartOre}
        />
        <AmountInput
          label="Kontant i alt"
          valueOre={cashTotalOre}
          onChange={setCashTotalOre}
          error={errors.cashTotalOre}
        />
        {save.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Kasseopgørelsen blev ikke gemt</AlertTitle>
            <AlertDescription>{saveErrorMessage(save.error)}</AlertDescription>
          </Alert>
        ) : null}
        <Button size="lg" className="h-11" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Gemmer…" : "Gem kasseopgørelse"}
        </Button>
      </CardContent>
    </Card>
  );
}
