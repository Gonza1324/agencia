"use client";

import { Plus, X } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { CashMovementForm } from "./cash-movement-form";

export function CashMovementDialog(
  props: Omit<ComponentProps<typeof CashMovementForm>, "dialog">,
) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);

  function close() {
    ref.current?.close();
    setOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setSaved(false);
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Nuevo movimiento
      </Button>
      <dialog
        ref={ref}
        aria-labelledby="movement-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!pending) close();
        }}
        className="cash-dialog m-auto max-h-[92dvh] w-[min(94vw,44rem)] overflow-y-auto overscroll-contain rounded-2xl border bg-card p-0 text-foreground shadow-2xl backdrop:bg-slate-950/35 backdrop:backdrop-blur-sm"
      >
        <div className="sticky top-0 z-10 mb-4 flex items-center justify-between gap-2 border-b bg-card py-3 pl-5 pr-3 sm:pl-6">
          <h2 id="movement-title" className="text-xl font-semibold">
            Nuevo movimiento
          </h2>
          <Button
            variant="secondary"
            size="icon"
            type="button"
            className="border-0"
            disabled={pending}
            aria-label="Cerrar"
            onClick={close}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
        {open && (
          <CashMovementForm
            {...props}
            dialog={{
              cancel: close,
              saving: setPending,
              saved: () => {
                close();
                setSaved(true);
              },
            }}
          />
        )}
      </dialog>
      {saved && (
        <p
          role="status"
          className="basis-full text-sm font-medium text-primary md:text-right"
        >
          Movimiento registrado.
        </p>
      )}
    </>
  );
}
