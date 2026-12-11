import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_FINANCE_SETTINGS } from "./finance-engine";
import { localToday } from "./habit-engine";
import {
  createFinanceTransactionOffline,
  deleteFinanceTransactionOffline,
  getCurrentUserId,
  isOfflineOrNetworkError,
  readOfflineFinanceSettings,
  readOfflineFinanceTransactions,
  saveOfflineFinanceSettings,
  saveOfflineFinanceTransactions,
  syncOfflineQueue,
  upsertFinanceSettingsOffline,
  type FinanceSettingsRow,
  type FinanceTransactionRow,
  type FinanceTransactionType,
} from "./offline-sync";

export type { FinanceSettingsRow, FinanceTransactionRow, FinanceTransactionType };

export interface CreateFinanceTxInput {
  amount: number;
  type: FinanceTransactionType;
  category: string;
  description: string;
  transaction_date?: string;
}

export interface SaveFinanceSettingsInput {
  daily_budget: number;
  monthly_savings_goal: number;
  currency_symbol: string;
}

function buildFallbackSettings(userId: string): FinanceSettingsRow {
  return {
    id: "default",
    user_id: userId,
    daily_budget: DEFAULT_FINANCE_SETTINGS.daily_budget,
    monthly_savings_goal: DEFAULT_FINANCE_SETTINGS.monthly_savings_goal,
    currency_symbol: DEFAULT_FINANCE_SETTINGS.currency_symbol,
    updated_at: new Date().toISOString(),
  };
}

export const financeTransactionsQueryOptions = () =>
  queryOptions({
    queryKey: ["finance-transactions"],
    queryFn: async (): Promise<FinanceTransactionRow[]> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return userId ? readOfflineFinanceTransactions(userId) : [];
      }

      try {
        await syncOfflineQueue();
        const yearStart = `${new Date().getFullYear()}-01-01`;
        const { data, error } = await supabase
          .from("finance_transactions")
          .select("*")
          .gte("transaction_date", yearStart)
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(2000);
        if (error) throw error;
        const rows = (data ?? []) as FinanceTransactionRow[];
        if (userId) saveOfflineFinanceTransactions(userId, rows);
        return rows;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineFinanceTransactions(userId);
        }
        throw error;
      }
    },
  });

export const financeSettingsQueryOptions = () =>
  queryOptions({
    queryKey: ["finance-settings"],
    queryFn: async (): Promise<FinanceSettingsRow> => {
      const userId = await getCurrentUserId();
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return (userId ? readOfflineFinanceSettings(userId) : null) ?? buildFallbackSettings(userId ?? "");
      }

      try {
        await syncOfflineQueue();
        const { data, error } = await supabase.from("finance_settings").select("*").maybeSingle();
        if (error) throw error;
        const resolved = (data as FinanceSettingsRow | null) ?? buildFallbackSettings(userId ?? "");
        if (userId) saveOfflineFinanceSettings(userId, resolved);
        return resolved;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return readOfflineFinanceSettings(userId) ?? buildFallbackSettings(userId);
        }
        throw error;
      }
    },
  });

export function useCreateFinanceTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFinanceTxInput): Promise<FinanceTransactionRow> => {
      const userId = await getCurrentUserId();
      const txDate = input.transaction_date ?? localToday();

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        const created = createFinanceTransactionOffline(userId, {
          ...input,
          transaction_date: txDate,
        });
        qc.setQueryData<FinanceTransactionRow[]>(["finance-transactions"], (old) => [
          created,
          ...(old ?? []),
        ]);
        return created;
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }

      try {
        const { data, error } = await supabase
          .from("finance_transactions")
          .insert({
            amount: input.amount,
            type: input.type,
            category: input.category,
            description: input.description,
            transaction_date: txDate,
          })
          .select("*")
          .single();
        if (error) throw error;
        const row = data as FinanceTransactionRow;
        qc.setQueryData<FinanceTransactionRow[]>(["finance-transactions"], (old) => {
          const next = [row, ...(old ?? []).filter((item) => item.id !== row.id)];
          if (userId) saveOfflineFinanceTransactions(userId, next);
          return next;
        });
        return row;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return runOffline();
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["finance-transactions"] });
      }
    },
  });
}

export function useDeleteFinanceTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = await getCurrentUserId();
      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        deleteFinanceTransactionOffline(userId, id);
        qc.setQueryData<FinanceTransactionRow[]>(["finance-transactions"], (old) =>
          old?.filter((t) => t.id !== id),
        );
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        runOffline();
        return;
      }

      try {
        const { error } = await supabase.from("finance_transactions").delete().eq("id", id);
        if (error) throw error;
        qc.setQueryData<FinanceTransactionRow[]>(["finance-transactions"], (old) => {
          const next = old?.filter((t) => t.id !== id);
          if (userId && next) saveOfflineFinanceTransactions(userId, next);
          return next;
        });
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          runOffline();
          return;
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["finance-transactions"] });
      }
    },
  });
}

export function useSaveFinanceSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: SaveFinanceSettingsInput): Promise<FinanceSettingsRow> => {
      const userId = await getCurrentUserId();

      const runOffline = () => {
        if (!userId) throw new Error("Sin sesión local");
        const saved = upsertFinanceSettingsOffline(userId, values);
        qc.setQueryData<FinanceSettingsRow>(["finance-settings"], saved);
        return saved;
      };

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return runOffline();
      }

      try {
        const updatedAt = new Date().toISOString();
        const { data, error } = await supabase
          .from("finance_settings")
          .upsert(
            {
              user_id: userId ?? undefined,
              daily_budget: values.daily_budget,
              monthly_savings_goal: values.monthly_savings_goal,
              currency_symbol: values.currency_symbol,
              updated_at: updatedAt,
            },
            { onConflict: "user_id" },
          )
          .select("*")
          .single();
        if (error) throw error;
        const row = data as FinanceSettingsRow;
        qc.setQueryData<FinanceSettingsRow>(["finance-settings"], row);
        if (userId) saveOfflineFinanceSettings(userId, row);
        return row;
      } catch (error) {
        if (userId && isOfflineOrNetworkError(error)) {
          return runOffline();
        }
        throw error;
      }
    },
    onSuccess: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void qc.invalidateQueries({ queryKey: ["finance-settings"] });
      }
    },
  });
}