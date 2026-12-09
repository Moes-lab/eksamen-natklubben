"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, CircleDashedIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { ErrorState, Loading } from "@/components/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, api, unwrap, type MissingItem } from "@/lib/api/client";
import { saveErrorMessage } from "@/lib/api/field-errors";
import { cn } from "@/lib/utils";

// "Hvad mangler" and "Afslut aften" (US-17, FR-010, T123). The list comes from the server, so
// the screen and the API always agree on what blocks closing. It lives under the day's key, so
// every save in the registration (which invalidates ["opening-day", date]) refreshes it.

const INCOMPLETE = "Aftenen kan ikke afsluttes, før det manglende er udfyldt.";

export const completenessKey = (date: string) => ["opening-day", date, "completeness"] as const;

function MissingList({
  title,
  items,
  blocking,
}: {
  title: string;
  items: MissingItem[];
  blocking: boolean;
}) {
  const id = useId();
  const Icon = blocking ? CircleAlertIcon : CircleDashedIcon;
  return (
    <div className="grid gap-2">
      <h3 id={id} className="font-medium">
        {title}
      </h3>
      <ul aria-labelledby={id} className="grid gap-1.5">
        {items.map((item) => (
          <li key={`${item.code}-${item.source ?? ""}`} className="flex items-start gap-2">
            <Icon
              aria-hidden
              className={cn("mt-0.5 size-4 shrink-0", blocking ? "text-destructive" : "text-muted-foreground")}
            />
            <span className="min-w-0 break-words">{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompletenessPanel({ date }: { date: string }) {
  const headingId = useId();
  const queryClient = useQueryClient();
  const [triedToClose, setTriedToClose] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<unknown>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const completeness = useQuery({
    queryKey: completenessKey(date),
    queryFn: () => unwrap(api.GET("/opening-days/{date}/completeness", { params: { path: { date } } })),
  });

  const close = useMutation({
    mutationFn: () => unwrap(api.POST("/opening-days/{date}/close", { params: { path: { date } } })),
    onSuccess: async (closed) => {
      setConfirmOpen(false);
      // The page switches to the closed evening at once; the panel is not shown any more.
      queryClient.setQueryData(["opening-day", date], closed);
      toast.success("Aftenen er afsluttet.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["result", date] }),
        queryClient.invalidateQueries({ queryKey: ["history", date] }),
        queryClient.invalidateQueries({ queryKey: ["opening-days"] }),
        queryClient.invalidateQueries({ queryKey: ["period-report"] }),
      ]);
    },
    onError: async (error) => {
      if (!(error instanceof ApiError) || error.status !== 409) return; // shown in the dialog
      setConfirmOpen(false);
      if (error.missing.length > 0) {
        // Something was removed since the list was read: show what is missing now.
        setTriedToClose(true);
        await completeness.refetch();
      } else {
        // Someone else closed the evening in the meantime.
        toast(error.title);
        await queryClient.invalidateQueries({ queryKey: ["opening-day", date] });
      }
    },
  });

  /** Reads the list again; closing is only offered when nothing that blocks it is missing. */
  async function startClosing() {
    setChecking(true);
    setCheckError(null);
    try {
      const result = await completeness.refetch();
      if (result.isError) {
        setCheckError(result.error);
        return;
      }
      if (result.data?.missing.some((item) => item.blocksClosing)) {
        setTriedToClose(true);
        return;
      }
      setTriedToClose(false);
      close.reset();
      setConfirmOpen(true);
    } finally {
      setChecking(false);
    }
  }

  const items = completeness.data?.missing ?? [];
  const blocking = items.filter((item) => item.blocksClosing);
  const notBlocking = items.filter((item) => !item.blocksClosing);
  const closeFailed = close.isError && !(close.error instanceof ApiError && close.error.status === 409);

  return (
    <Card role="region" aria-labelledby={headingId}>
      <CardHeader>
        <CardTitle>
          <h2 id={headingId}>Hvad mangler</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {completeness.isPending ? (
          <Loading label="Henter, hvad der mangler…" />
        ) : completeness.isError && !completeness.data ? (
          <ErrorState error={completeness.error} onRetry={() => completeness.refetch()} />
        ) : (
          <>
            {items.length === 0 ? <p>Alt er registreret.</p> : null}
            {blocking.length > 0 ? (
              <MissingList title="Skal udfyldes, før aftenen kan afsluttes" items={blocking} blocking />
            ) : null}
            {notBlocking.length > 0 ? (
              <MissingList title="Mangler, men forhindrer ikke afslutning" items={notBlocking} blocking={false} />
            ) : null}
          </>
        )}

        {triedToClose && blocking.length > 0 ? (
          <Alert variant="destructive">
            <AlertTitle>{INCOMPLETE}</AlertTitle>
            <AlertDescription>Udfyld punkterne ovenfor, og prøv igen.</AlertDescription>
          </Alert>
        ) : checkError ? (
          <Alert variant="destructive">
            <AlertTitle>Aftenen blev ikke afsluttet</AlertTitle>
            <AlertDescription>{saveErrorMessage(checkError)}</AlertDescription>
          </Alert>
        ) : null}

        <Button
          size="lg"
          className="h-11 sm:justify-self-start"
          disabled={checking || close.isPending}
          onClick={startClosing}
        >
          {checking ? "Tjekker…" : "Afslut aften"}
        </Button>
      </CardContent>

      <Dialog open={confirmOpen} onOpenChange={(open) => (close.isPending ? undefined : setConfirmOpen(open))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Afslut aftenen?</DialogTitle>
            <DialogDescription>Når aftenen er afsluttet, kan kun en manager rette tallene.</DialogDescription>
          </DialogHeader>
          {notBlocking.length > 0 ? (
            <div className="grid gap-1">
              <p className="font-medium">Mangler stadig, men forhindrer ikke afslutning:</p>
              <ul className="list-disc pl-5">
                {notBlocking.map((item) => (
                  <li key={`${item.code}-${item.source ?? ""}`}>{item.label}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {closeFailed ? <p className="text-sm text-destructive">{saveErrorMessage(close.error)}</p> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" className="h-11" disabled={close.isPending}>
                Annullér
              </Button>
            </DialogClose>
            <Button className="h-11" disabled={close.isPending} onClick={() => close.mutate()}>
              {close.isPending ? "Afslutter…" : "Afslut aften"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
