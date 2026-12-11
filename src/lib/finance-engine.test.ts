import { describe, expect, it } from "vitest";
import { computeFinanceSummary, DEFAULT_FINANCE_SETTINGS, formatCurrency } from "./finance-engine";
import type { FinanceTransactionRow } from "./offline-sync";

function makeTx(
  overrides: Partial<FinanceTransactionRow> & Pick<FinanceTransactionRow, "amount" | "type">,
): FinanceTransactionRow {
  return {
    id: "tx-1",
    user_id: "user-1",
    category: "comida",
    description: "Prueba",
    transaction_date: "2026-12-10",
    created_at: "2026-12-10T12:00:00.000Z",
    ...overrides,
  };
}

describe("finance engine", () => {
  it("computes remaining budget and green status when under budget with necessary spending", () => {
    const summary = computeFinanceSummary({
      transactions: [makeTx({ amount: 120, type: "expense_necessary" })],
      settings: DEFAULT_FINANCE_SETTINGS,
      today: "2026-12-10",
    });

    expect(summary.todaySpent).toBe(120);
    expect(summary.remainingDailyBudget).toBe(180);
    expect(summary.dailyStatus).toBe("progress");
  });

  it("switches to regress when spending exceeds daily budget", () => {
    const summary = computeFinanceSummary({
      transactions: [makeTx({ amount: 350, type: "expense_necessary" })],
      settings: DEFAULT_FINANCE_SETTINGS,
      today: "2026-12-10",
    });

    expect(summary.remainingDailyBudget).toBe(-50);
    expect(summary.dailyStatus).toBe("regress");
  });

  it("accumulates monthly savings and formats currency cleanly", () => {
    const summary = computeFinanceSummary({
      transactions: [
        makeTx({ id: "1", amount: 500, type: "savings", transaction_date: "2026-12-02" }),
        makeTx({ id: "2", amount: 500, type: "savings", transaction_date: "2026-12-10" }),
        makeTx({ id: "3", amount: 400, type: "savings", transaction_date: "2026-11-28" }),
      ],
      settings: DEFAULT_FINANCE_SETTINGS,
      today: "2026-12-10",
    });

    expect(summary.monthSavings).toBe(1000);
    expect(summary.savingsProgressRatio).toBe(0.5);
    expect(formatCurrency(-50, "$")).toBe("−$50");
  });
});