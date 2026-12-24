import { apiRequest } from "@/lib/api";

export const financeKeys = {
  all: ["finance"] as const,
  overview: (branchId?: string) => [...financeKeys.all, "overview", branchId ?? "all-branches"] as const,
};

export async function getFinanceOverview<Expense, Invoice, ProfitLoss, BalanceSheet, Account, Journal>(branchId?: string) {
  const branchQuery = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  const [expenses, payables, profitLoss, balanceSheet, accounts, journals] =
    await Promise.all([
      apiRequest<{ data: Expense[] }>(`/expenses${branchQuery}`),
      apiRequest<{ data: Invoice[]; summary: { totalOutstanding: number } }>(`/payments/payables${branchQuery}`),
      apiRequest<ProfitLoss>(`/reports/profit-loss${branchQuery}`),
      apiRequest<BalanceSheet>(`/reports/balance-sheet${branchQuery ? `${branchQuery}&asOf=${new Date().toISOString().slice(0, 10)}` : ""}`),
      apiRequest<{ data: Account[] }>("/accounting/accounts"),
      apiRequest<{ data: Journal[] }>(`/accounting/journal-entries${branchQuery}`),
    ]);

  return {
    expenses: expenses.data,
    invoices: payables.data,
    profitLoss,
    balanceSheet,
    accounts: accounts.data,
    journals: journals.data,
  };
}

export function recordExpense(input: Record<string, unknown>) {
  return apiRequest("/expenses", { method: "POST", body: JSON.stringify(input) });
}

export function createJournalEntry(input: Record<string, unknown>) {
  return apiRequest("/accounting/journal-entries", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function postJournalEntry(id: string) {
  return apiRequest(`/accounting/journal-entries/${encodeURIComponent(id)}/post`, {
    method: "POST",
  });
}

export function paySupplierInvoice(id: string, input: Record<string, unknown>) {
  return apiRequest(`/payments/supplier-invoices/${encodeURIComponent(id)}/payments`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
