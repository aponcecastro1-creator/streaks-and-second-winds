import {
  ArrowUpRight,
  Car,
  Flame,
  Gamepad2,
  HeartPulse,
  PiggyBank,
  ShoppingBag,
  Tag,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { playCompletionSound, prepareCompletionSound } from "@/lib/completion-sound";
import {
  useCreateFinanceTransaction,
  useSaveFinanceSettings,
  type FinanceSettingsRow,
  type FinanceTransactionType,
} from "@/lib/finance-api";
import {
  FINANCE_CATEGORIES,
  FINANCE_TYPE_META,
  type FinanceCategoryKey,
} from "@/lib/finance-engine";
import { localToday } from "@/lib/habit-engine";
import { cn } from "@/lib/utils";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  comida: Utensils,
  transporte: Car,
  servicios: Zap,
  ocio: Gamepad2,
  salud: HeartPulse,
  ahorro: PiggyBank,
  ingreso: Wallet,
  otro: Tag,
};

export function FinanceCategoryIcon({
  category,
  className,
}: {
  category: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICONS[category] ?? Tag;
  return <Icon className={className} aria-hidden="true" />;
}

const TX_TYPES: {
  key: FinanceTransactionType;
  label: string;
  icon: LucideIcon;
  activeClass: string;
}[] = [
  {
    key: "expense_necessary",
    label: "Gasto necesario",
    icon: ShoppingBag,
    activeClass: "border-midpoint/60 bg-midpoint/15 text-midpoint",
  },
  {
    key: "expense_impulse",
    label: "Gasto impulsivo",
    icon: Flame,
    activeClass: "border-regress/60 bg-regress/15 text-regress",
  },
  {
    key: "savings",
    label: "Ahorro",
    icon: PiggyBank,
    activeClass: "border-progress/60 bg-progress/15 text-progress",
  },
  {
    key: "income",
    label: "Ingreso",
    icon: ArrowUpRight,
    activeClass: "border-progress/60 bg-progress/15 text-progress",
  },
];

export function NewTransactionDialog({
  open,
  onOpenChange,
  currencySymbol,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currencySymbol: string;
}) {
  const createTx = useCreateFinanceTransaction();
  const [type, setType] = useState<FinanceTransactionType>("expense_necessary");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<FinanceCategoryKey>("comida");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    setType("expense_necessary");
    setAmount("");
    setCategory("comida");
    setDescription("");
  }, [open]);

  const handleSelectType = (nextType: FinanceTransactionType) => {
    setType(nextType);
    if (nextType === "savings") setCategory("ahorro");
    else if (nextType === "income") setCategory("ingreso");
    else if (category === "ahorro" || category === "ingreso") setCategory("comida");
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    prepareCompletionSound();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Ingresa un monto válido mayor a 0.");
      return;
    }
    const catLabel =
      FINANCE_CATEGORIES.find((c) => c.key === category)?.label ?? FINANCE_TYPE_META[type].label;
    const cleanDesc = description.trim() || catLabel;

    try {
      await createTx.mutateAsync({
        amount: Math.round(numericAmount * 100) / 100,
        type,
        category,
        description: cleanDesc,
        transaction_date: localToday(),
      });
      playCompletionSound();
      toast.success(`${FINANCE_TYPE_META[type].label} registrado.`);
      onOpenChange(false);
    } catch {
      toast.error("No se pudo guardar el movimiento.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle>Nuevo movimiento</DialogTitle>
          <DialogDescription className="text-left">
            Registra cómo se mueve tu balanza financiera hoy.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1.5">
            <Label>Tipo de movimiento</Label>
            <div className="grid grid-cols-2 gap-2">
              {TX_TYPES.map((item) => {
                const Icon = item.icon;
                const active = type === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectType(item.key)}
                    className={cn(
                      "flex min-w-0 touch-manipulation items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors",
                      active
                        ? item.activeClass
                        : "border-border bg-muted/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finance-amount">Monto ({currencySymbol})</Label>
            <Input
              id="finance-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-11 font-mono text-base"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label>Categoría</Label>
            <div className="grid grid-cols-4 gap-1.5">
              {FINANCE_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.key] ?? Tag;
                const active = category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setCategory(cat.key)}
                    className={cn(
                      "flex min-w-0 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] font-medium transition-colors",
                      active
                        ? "border-progress/50 bg-progress/15 text-progress"
                        : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="w-full truncate text-center">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="finance-desc">Descripción (opcional)</Label>
            <Input
              id="finance-desc"
              maxLength={80}
              placeholder="Ej. Comida del día, café, traslado..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="text-base sm:text-sm"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="hero" disabled={createTx.isPending}>
              {createTx.isPending ? "Guardando..." : "Guardar movimiento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FinanceSettingsDialog({
  open,
  onOpenChange,
  settings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: FinanceSettingsRow;
}) {
  const saveSettings = useSaveFinanceSettings();
  const [dailyBudget, setDailyBudget] = useState(String(settings.daily_budget));
  const [monthlyGoal, setMonthlyGoal] = useState(String(settings.monthly_savings_goal));
  const [currency, setCurrency] = useState(settings.currency_symbol);

  useEffect(() => {
    if (!open) return;
    setDailyBudget(String(settings.daily_budget));
    setMonthlyGoal(String(settings.monthly_savings_goal));
    setCurrency(settings.currency_symbol);
  }, [open, settings]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedBudget = Math.max(0, Number(dailyBudget) || 0);
    const parsedGoal = Math.max(0, Number(monthlyGoal) || 0);
    try {
      await saveSettings.mutateAsync({
        daily_budget: Math.round(parsedBudget * 100) / 100,
        monthly_savings_goal: Math.round(parsedGoal * 100) / 100,
        currency_symbol: currency || "$",
      });
      toast.success("Configuración financiera guardada.");
      onOpenChange(false);
    } catch {
      toast.error("No se pudo guardar la configuración.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-sm overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle>Configurar Finanzas</DialogTitle>
          <DialogDescription className="text-left">
            Ajusta tu límite diario de gasto y tu meta mensual de ahorro.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="min-w-0 space-y-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="daily-budget">Presupuesto diario ({currency})</Label>
            <Input
              id="daily-budget"
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              required
              value={dailyBudget}
              onChange={(e) => setDailyBudget(e.target.value)}
              className="font-mono text-base"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="monthly-goal">Meta de ahorro mensual ({currency})</Label>
            <Input
              id="monthly-goal"
              type="number"
              inputMode="decimal"
              min="0"
              step="1"
              required
              value={monthlyGoal}
              onChange={(e) => setMonthlyGoal(e.target.value)}
              className="font-mono text-base"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="currency-symbol">Moneda</Label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger id="currency-symbol" className="w-full min-w-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="$">$ (Pesos / Dólares)</SelectItem>
                <SelectItem value="MX$">MX$ (Peso mexicano)</SelectItem>
                <SelectItem value="US$">US$ (Dólar)</SelectItem>
                <SelectItem value="€">€ (Euro)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="hero" disabled={saveSettings.isPending}>
              {saveSettings.isPending ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}