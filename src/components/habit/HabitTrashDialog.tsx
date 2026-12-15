import { useQuery } from "@tanstack/react-query";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatDay, formatShort, plural } from "@/lib/format";
import { localToday } from "@/lib/habit-engine";
import { HabitIcon } from "@/lib/habit-icons";
import type { DeletedHabitEntry } from "@/lib/habit-trash";
import {
  habitTrashQueryOptions,
  useClearHabitTrash,
  useRemoveTrashHabit,
  useRestoreHabit,
} from "@/lib/habits-api";

export function HabitTrashDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { data: trash = [] } = useQuery(habitTrashQueryOptions());
  const restore = useRestoreHabit();
  const remove = useRemoveTrashHabit();
  const clear = useClearHabitTrash();

  const onRestore = async (entry: DeletedHabitEntry) => {
    try {
      await restore.mutateAsync(entry);
      toast.success(`"${entry.habit.name}" restablecido con todo su avance`);
    } catch {
      toast.error("No se pudo restablecer el hábito.");
    }
  };

  const onRemove = async (entry: DeletedHabitEntry) => {
    try {
      await remove.mutateAsync(entry.trashId);
      toast("Hábito eliminado definitivamente de la papelera");
    } catch {
      toast.error("No se pudo quitar de la papelera.");
    }
  };

  const onClearAll = async () => {
    try {
      await clear.mutateAsync();
      toast("Papelera vaciada");
    } catch {
      toast.error("No se pudo vaciar la papelera.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl flex-col gap-4 overflow-hidden rounded-2xl">
        <DialogHeader className="min-w-0 pr-8 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="font-display text-xl sm:text-2xl">
              Papelera de hábitos
            </DialogTitle>
            {trash.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearAll}
                disabled={clear.isPending}
                className="h-8 text-xs text-muted-foreground hover:text-destructive"
              >
                Vaciar papelera
              </Button>
            )}
          </div>
          <DialogDescription className="text-left">
            Los hábitos que borres se guardan aquí para restablecerlos con su fecha de inicio y días
            marcados.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {trash.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card/50 p-6 text-center">
              <p className="text-sm font-medium text-foreground">Tu papelera está vacía</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Si borras un hábito por error, aparecerá aquí para que puedas recuperarlo.
              </p>
            </div>
          ) : (
            trash.map((entry) => {
              const checks = entry.habit.habit_checks.length;
              const deletedDay = localToday(new Date(entry.deletedAt));
              const busy = restore.isPending || remove.isPending || clear.isPending;

              return (
                <div
                  key={entry.trashId}
                  className="flex flex-col gap-3 rounded-2xl border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-progress">
                      <HabitIcon name={entry.habit.icon} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        className="truncate font-semibold text-foreground"
                        title={entry.habit.name}
                      >
                        {entry.habit.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {plural(checks, "marca", "marcas")} · Meta {entry.habit.goal_days} d ·
                        Inicio {formatDay(entry.habit.start_date, "d MMM yyyy")}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">
                        Borrado el {formatShort(deletedDay)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Eliminar definitivamente ${entry.habit.name}`}
                      onClick={() => onRemove(entry)}
                      disabled={busy}
                      className="h-9 w-9 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="progress"
                      size="sm"
                      onClick={() => onRestore(entry)}
                      disabled={busy}
                      className="gap-1.5"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restablecer
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
