import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Flame, PiggyBank, Plus, Scale, Settings, Trash2, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  FinanceCategoryIcon,
  FinanceSettingsDialog,
  NewTransactionDialog,
} from "@/components/finance/FinanceDialogs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  financeSettingsQueryOptions,
  financeTransactionsQueryOptions,
  useDeleteFinanceTransaction,
} from "@/lib/finance-api";
import {
  computeFinanceSummary,
  FINANCE_TYPE_META,
  formatCurrency,
  type FinanceTransactionType,
} from "@/lib/finance-engine";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/finanzas")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(financeTransactionsQueryOptions()),
      context.queryClient.ensureQueryData(financeSettingsQueryOptions()),
    ]),
  head: () => ({
    meta: [
      { title: "Finanzas — Balance" },
      {
        name: "description",
        content: "Controla tu presupuesto diario, gastos impulsivos y meta de ahorro en Balance.",
      },
      { property: "og:title", content: "Finanzas — Balance" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content: "Controla tu presupuesto diario, gastos impulsivos y meta de ahorro en Balance.",
      },
    ],
  }),
  pendingComponent: () => (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="h-40 animate-pulse rounded-2xl bg-card" />
    </main>
  ),
  component: FinanceView,
});

export function FinanceView() {
  const { data: transactions } = useSuspenseQuery(financeTransactionsQueryOptions());
  const { data: settings } = useSuspenseQuery(financeSettingsQueryOptions());
  const { today } = useToday();
  const deleteTx = useDeleteFinanceTransaction();

  const [newOpen, setNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listFilter, setListFilter] = useState<"today" | "month">("today");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(
    () => computeFinanceSummary({ transactions, settings, today }),
    [transactions, settings, today],
  );

  const symbol = settings.currency_symbol || "$";
  const monthPrefix = today.slice(0, 7);
  const visibleTransactions = useMemo(
    () =>
      listFilter === "today"
        ? summary.todayTransactions
        : transactions.filter((t) => t.transaction_date.startsWith(monthPrefix)),
    [listFilter, monthPrefix, summary.todayTransactions, transactions],
  );

  const statusConfig = {
    progress: {
      badge: "En margen",
      textClass: "text-progress",
      barClass: "bg-progress",
      badgeClass: "border-progress/40 bg-progress/15 text-progress",
    },
    midpoint: {
      badge: summary.todayImpulse > 0 ? "Con gasto impulsivo" : "Cerca del límite",
      textClass: "text-midpoint",
      barClass: "bg-midpoint",
      badgeClass: "border-midpoint/40 bg-midpoint/15 text-midpoint",
    },
    regress: {
      badge: "Límite superado",
      textClass: "text-regress",
      barClass: "bg-regress",
      badgeClass: "border-regress/40 bg-regress/15 text-regress",
    },
  }[summary.dailyStatus];

  const barPct = Math.min(100, Math.max(0, Math.round(summary.budgetUsedRatio * 100)));

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    try {
      await deleteTx.mutateAsync(confirmDeleteId);
      toast.success("Movimiento eliminado.");
    } catch {
      toast.error("No se pudo eliminar el movimiento.");
    } finally {
      setConfirmDeleteId(null);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6 sm:pt-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            <Scale className="h-3.5 w-3.5 text-midpoint" /> Balanza de Moneda
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Cuida tu margen diario
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSettingsOpen(true)}
            className="h-10 px-3"
          >
            <Settings className="h-4 w-4" />
            <span>Presupuesto</span>
          </Button>
          <Button
            type="button"
            variant="hero"
            size="sm"
            onClick={() => setNewOpen(true)}
            className="h-10 px-4"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo movimiento</span>
          </Button>
        </div>
      </div>

      {/* Daily Balance Card */}
      <section className="mt-6 rounded-3xl border bg-card p-5 shadow-card sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Disponible hoy
            </p>
            <p className={cn("mt-1 font-mono text-4xl font-extrabold tracking-tight sm:text-5xl", statusConfig.textClass)}>
              {formatCurrency(summary.remainingDailyBudget, symbol)}
            </p>
          </div>
          <Badge variant="outline" className={cn("rounded-full px-3 py-1 text-xs font-semibold", statusConfig.badgeClass)}>
            {statusConfig.badge}
          </Badge>
        </div>

        <div className="mt-5 space-y-2">
          <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn("h-full rounded-full transition-all duration-300", statusConfig.barClass)}
              style={{ width: `${barPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Gastado hoy: <strong className="font-mono text-foreground">{formatCurrency(summary.todaySpent, symbol)}</strong>
              {summary.todaySpent > 0 && (
                <>
                  {" "}
                  ({formatCurrency(summary.todayNecessary, symbol)} necesario ·{" "}
                  <span className={summary.todayImpulse > 0 ? "text-regress" : ""}>
                    {formatCurrency(summary.todayImpulse, symbol)} impulsivo
                  </span>
                  )
                </>
              )}
            </span>
            <span className="font-mono">
              Límite: {formatCurrency(settings.daily_budget, symbol)}
            </span>
          </div>
        </div>
      </section>

      {/* Quick Counters */}
      <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4 shadow-card sm:p-5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            <Wallet className="h-3.5 w-3.5 text-midpoint" /> Gastado hoy
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-foreground sm:text-3xl">
            {formatCurrency(summary.todaySpent, symbol)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.todayTransactions.length === 1
              ? "1 movimiento hoy"
              : `${summary.todayTransactions.length} movimientos hoy`}
          </p>
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-card sm:p-5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            <Flame className="h-3.5 w-3.5 text-regress" /> Impulsos hoy
          </p>
          <p
            className={cn(
              "mt-2 font-mono text-2xl font-bold sm:text-3xl",
              summary.todayImpulseCount === 0 ? "text-progress" : "text-regress",
            )}
          >
            {summary.todayImpulseCount === 0 ? "0 impulsos" : formatCurrency(summary.todayImpulse, symbol)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.todayImpulseCount === 0
              ? "¡Control total hoy!"
              : `${summary.monthImpulseCount} en este mes`}
          </p>
        </div>

        <div className="col-span-2 rounded-2xl border bg-card p-4 shadow-card sm:col-span-1 sm:p-5">
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            <PiggyBank className="h-3.5 w-3.5 text-progress" /> Ahorro del mes
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-progress sm:text-3xl">
            {formatCurrency(summary.monthSavings, symbol)}
          </p>
          <Progress value={summary.savingsProgressRatio * 100} className="mt-2 h-1.5" />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Meta: {formatCurrency(settings.monthly_savings_goal, symbol)}
          </p>
        </div>
      </section>

      {/* Transactions List */}
      <section className="mt-6 rounded-2xl border bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Movimientos</h2>
          <div className="flex rounded-xl border bg-muted/60 p-1">
            <button
              type="button"
              onClick={() => setListFilter("today")}
              className={cn(
                "touch-manipulation rounded-lg px-3 py-1 text-xs font-semibold transition-colors",
                listFilter === "today"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => setListFilter("month")}
              className={cn(
                "touch-manipulation rounded-lg px-3 py-1 text-xs font-semibold transition-colors",
                listFilter === "month"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Este mes
            </button>
          </div>
        </div>

        {visibleTransactions.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {listFilter === "today"
              ? "No hay movimientos registrados hoy. Toca «Nuevo movimiento» para empezar."
              : "Aún no tienes movimientos registrados en este mes."}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border/70">
            {visibleTransactions.map((tx) => {
              const txType = (
                tx.type in FINANCE_TYPE_META ? tx.type : "expense_necessary"
              ) as FinanceTransactionType;
              const meta = FINANCE_TYPE_META[txType];
              const toneBadge =
                meta.tone === "progress"
                  ? "border-progress/30 bg-progress/10 text-progress"
                  : meta.tone === "regress"
                    ? "border-regress/30 bg-regress/10 text-regress"
                    : "border-midpoint/30 bg-midpoint/10 text-midpoint";

              return (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-muted/50 text-foreground">
                      <FinanceCategoryIcon category={tx.category} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {tx.description || meta.label}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.2 text-[10px] font-semibold",
                            toneBadge,
                          )}
                        >
                          {meta.shortLabel}
                        </span>
                        {listFilter === "month" && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {tx.transaction_date}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={cn(
                        "font-mono text-sm font-bold",
                        meta.tone === "progress"
                          ? "text-progress"
                          : meta.tone === "regress"
                            ? "text-regress"
                            : "text-foreground",
                      )}
                    >
                      {meta.sign}
                      {formatCurrency(Number(tx.amount) || 0, symbol)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Eliminar movimiento"
                      onClick={() => setConfirmDeleteId(tx.id)}
                      className="h-8 w-8 text-muted-foreground hover:text-regress"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <NewTransactionDialog open={newOpen} onOpenChange={setNewOpen} currencySymbol={symbol} />
      <FinanceSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
      />

      <AlertDialog
        open={Boolean(confirmDeleteId)}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar movimiento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción quitará el registro y recalculará tu balance de hoy y del mes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}