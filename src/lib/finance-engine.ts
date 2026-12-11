import type { FinanceTransactionRow, FinanceTransactionType } from "./offline-sync";

export interface FinanceSettingsValues {
  daily_budget: number;
  monthly_savings_goal: number;
  currency_symbol: string;
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettingsValues = {
  daily_budget: 300,
  monthly_savings_goal: 2000,
  currency_symbol: "$",
};

export const FINANCE_TYPE_META: Record<
  FinanceTransactionType,
  { label: string; shortLabel: string; sign: "+" | "−"; tone: "progress" | "regress" | "midpoint" }
> = {
  expense_necessary: {
    label: "Gasto necesario",
    shortLabel: "Necesario",
    sign: "−",
    tone: "midpoint",
  },
  expense_impulse: {
    label: "Gasto impulsivo",
    shortLabel: "Impulsivo",
    sign: "−",
    tone: "regress",
  },
  savings: {
    label: "Ahorro",
    shortLabel: "Ahorro",
    sign: "+",
    tone: "progress",
  },
  income: {
    label: "Ingreso",
    shortLabel: "Ingreso",
    sign: "+",
    tone: "progress",
  },
};

export const FINANCE_CATEGORIES = [
  { key: "comida", label: "Comida" },
  { key: "transporte", label: "Transporte" },
  { key: "servicios", label: "Servicios" },
  { key: "ocio", label: "Ocio" },
  { key: "salud", label: "Salud" },
  { key: "ahorro", label: "Ahorro" },
  { key: "ingreso", label: "Ingreso" },
  { key: "otro", label: "Otro" },
] as const;

export type FinanceCategoryKey = (typeof FINANCE_CATEGORIES)[number]["key"];

export type DailyBalanceStatus = "progress" | "midpoint" | "regress";

export interface FinanceSummary {
  todaySpent: number;
  todayNecessary: number;
  todayImpulse: number;
  todayImpulseCount: number;
  todayIncome: number;
  todaySavings: number;
  remainingDailyBudget: number;
  budgetUsedRatio: number;
  dailyStatus: DailyBalanceStatus;
  monthSpent: number;
  monthIncome: number;
  monthSavings: number;
  monthImpulseSpent: number;
  monthImpulseCount: number;
  savingsProgressRatio: number;
  todayTransactions: FinanceTransactionRow[];
}

export function formatCurrency(amount: number, symbol: string = "$"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const hasDecimals = Math.abs(abs - Math.round(abs)) >= 0.005;
  const formatted = abs.toLocaleString("es-MX", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `−${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function computeFinanceSummary(input: {
  transactions: FinanceTransactionRow[];
  settings: FinanceSettingsValues;
  today: string;
}): FinanceSummary {
  const { transactions, settings, today } = input;
  const monthPrefix = today.slice(0, 7);

  let todayNecessary = 0;
  let todayImpulse = 0;
  let todayImpulseCount = 0;
  let todayIncome = 0;
  let todaySavings = 0;
  let monthSpent = 0;
  let monthIncome = 0;
  let monthSavings = 0;
  let monthImpulseSpent = 0;
  let monthImpulseCount = 0;
  const todayTransactions: FinanceTransactionRow[] = [];

  for (const tx of transactions) {
    const amount = Math.max(0, Number(tx.amount) || 0);
    const isToday = tx.transaction_date === today;
    const isThisMonth = tx.transaction_date.startsWith(monthPrefix);

    if (isToday) {
      todayTransactions.push(tx);
      if (tx.type === "expense_necessary") todayNecessary += amount;
      else if (tx.type === "expense_impulse") {
        todayImpulse += amount;
        todayImpulseCount += 1;
      } else if (tx.type === "income") todayIncome += amount;
      else if (tx.type === "savings") todaySavings += amount;
    }

    if (isThisMonth) {
      if (tx.type === "expense_necessary") {
        monthSpent += amount;
      } else if (tx.type === "expense_impulse") {
        monthSpent += amount;
        monthImpulseSpent += amount;
        monthImpulseCount += 1;
      } else if (tx.type === "income") {
        monthIncome += amount;
      } else if (tx.type === "savings") {
        monthSavings += amount;
      }
    }
  }

  const todaySpent = Math.round((todayNecessary + todayImpulse) * 100) / 100;
  const dailyBudget = Math.max(0, Number(settings.daily_budget) || 0);
  const remainingDailyBudget = Math.round((dailyBudget - todaySpent) * 100) / 100;
  const budgetUsedRatio =
    dailyBudget > 0 ? todaySpent / dailyBudget : todaySpent > 0 ? 1.5 : 0;

  let dailyStatus: DailyBalanceStatus = "progress";
  if (todaySpent > dailyBudget) {
    dailyStatus = "regress";
  } else if (todayImpulse > 0 && todayImpulse >= todayNecessary && budgetUsedRatio > 0.7) {
    dailyStatus = "regress";
  } else if (budgetUsedRatio >= 0.85 || todayImpulse > 0) {
    dailyStatus = "midpoint";
  }

  const monthlyGoal = Math.max(0, Number(settings.monthly_savings_goal) || 0);
  const savingsProgressRatio =
    monthlyGoal > 0 ? Math.min(1, monthSavings / monthlyGoal) : 0;

  return {
    todaySpent,
    todayNecessary: Math.round(todayNecessary * 100) / 100,
    todayImpulse: Math.round(todayImpulse * 100) / 100,
    todayImpulseCount,
    todayIncome: Math.round(todayIncome * 100) / 100,
    todaySavings: Math.round(todaySavings * 100) / 100,
    remainingDailyBudget,
    budgetUsedRatio,
    dailyStatus,
    monthSpent: Math.round(monthSpent * 100) / 100,
    monthIncome: Math.round(monthIncome * 100) / 100,
    monthSavings: Math.round(monthSavings * 100) / 100,
    monthImpulseSpent: Math.round(monthImpulseSpent * 100) / 100,
    monthImpulseCount,
    savingsProgressRatio,
    todayTransactions,
  };
}