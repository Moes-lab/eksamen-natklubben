"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, api, unwrap } from "@/lib/api/client";
import { invalidateEveningLists } from "@/lib/api/evening-queries";
import { saveErrorMessage } from "@/lib/api/field-errors";
import type { components } from "@/lib/api/schema";
import { capitalize, formatDate, weekdayName } from "@/lib/format";

// Deleting a planned evening, e.g. one that is called off (US-19, data-model.md, Tilstande →
// Åbningsdag). Its events and lineup go with it, and the deletion is in the history. The server
// refuses an evening with registrations and says which (409); the dialog shows that, and the
// evening stays.

type OpeningDay = components["schemas"]["OpeningDay"];

/** The evening's own queries, which go from the cache when the page is left after the deletion. */
const dayQueries = (date: string) => [
  ["opening-day", date],
  ["result", date],
  ["history", date],
  ["night-report", date],
  ["revenues", date],
];

export function DeleteDay({ day }: { day: OpeningDay }) {
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [deleted, setDeleted] = useState(false);

  // Not at once: while the page is still shown, it would ask for the evening again and show
  // "not found" for a moment.
  useEffect(() => {
    if (!deleted) return;
    return () => {
      for (const queryKey of dayQueries(day.date)) queryClient.removeQueries({ queryKey });
    };
  }, [deleted, queryClient, day.date]);

  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/opening-days/{date}", { params: { path: { date: day.date } } })),
    onSuccess: async () => {
      setDeleted(true);
      setOpen(false);
      toast.success("Aftenen er slettet.");
      router.push("/aftener");
      await invalidateEveningLists(queryClient);
    },
  });
  // 409: the evening has registrations or has been closed – trying again will not help.
  const refused = remove.error instanceof ApiError && remove.error.status === 409;

  return (
    <Card role="region" aria-labelledby={`${id}-title`}>
      <CardHeader>
        <CardTitle>
          <h2 id={`${id}-title`}>Slet aftenen</h2>
        </CardTitle>
        <CardDescription>
          En planlagt aften uden registreringer kan slettes, fx hvis den er aflyst. Events og lineup slettes
          med, og sletningen står i historikken.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="destructive"
          size="lg"
          className="h-11"
          onClick={() => {
            remove.reset();
            setOpen(true);
          }}
        >
          <Trash2Icon aria-hidden /> Slet aften
        </Button>
      </CardContent>

      <Dialog open={open} onOpenChange={(next) => (remove.isPending ? undefined : setOpen(next))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Slet aftenen?</DialogTitle>
            <DialogDescription>
              {capitalize(weekdayName(day.weekday))} {formatDate(day.date)} slettes med events og lineup. Sletningen
              står i historikken.
            </DialogDescription>
          </DialogHeader>
          {remove.isError ? (
            <Alert variant="destructive">
              <AlertTitle>{saveErrorMessage(remove.error)}</AlertTitle>
              {refused ? <AlertDescription>Aftenen bliver stående, så dens tal ikke forsvinder.</AlertDescription> : null}
            </Alert>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" className="h-11" disabled={remove.isPending}>
                Annullér
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              className="h-11"
              disabled={remove.isPending || refused}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? "Sletter…" : "Slet aften"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
