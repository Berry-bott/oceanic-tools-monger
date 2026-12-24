import { apiRequest } from "@/lib/api";

export const salesKeys = {
  all: ["sales"] as const,
  workspace: (branchId: string, includeShift: boolean) =>
    [...salesKeys.all, "workspace", branchId, includeShift] as const,
};

export async function getSalesWorkspace<Sale, Shift>(branchId: string, includeShift: boolean) {
  const salesPath = branchId ? `/sales?branchId=${encodeURIComponent(branchId)}` : "/sales";
  const [sales, shift] = await Promise.all([
    apiRequest<{ data: Sale[] }>(salesPath),
    includeShift
      ? apiRequest<{ data: Shift }>("/sales/shifts/current")
      : Promise.resolve({ data: null as Shift }),
  ]);
  return { sales: sales.data, shift: shift.data };
}

export function openCashShift(input: Record<string, unknown>) {
  return apiRequest("/sales/shifts/open", { method: "POST", body: JSON.stringify(input) });
}

export function closeCashShift<CloseResult>(shiftId: string, closingCash: number) {
  return apiRequest<CloseResult>(`/sales/shifts/${encodeURIComponent(shiftId)}/close`, {
    method: "POST",
    body: JSON.stringify({ closingCash }),
  });
}

export function createPosSale<Sale>(input: Record<string, unknown>, idempotencyKey: string) {
  return apiRequest<{ data: Sale }>("/sales", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export const printJobKeys = { all: ["print-jobs"] as const };

export type PrintReceipt = {
  businessName: string; currency: string; branchName: string; branchAddress: string | null;
  saleId: string; saleNumber: string; createdAt: string; cashierName: string;
  customerName: string | null; customerPhone: string | null;
  lines: { productName: string; sku: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number; discount: number; tax: number; total: number; paid: number; balance: number; returned: number;
  payments: { amount: number; method: string; reference: string }[]; footer: string | null;
};
export type PrintJob = { id: string; saleId: string | null; stationId?: string | null; printerId?: string | null; printerName: string; jobType: string; status: string; attemptCount: number; errorMessage: string | null; requestedAt: string; sale?: { number: string } | null; cashier?: { name: string }; branch?: { name: string }; station?: { name: string } | null; printer?: { name: string } | null };
export type ReceiptSearchRow = { id: string; number: string; branchId: string; branchName: string; cashierId: string | null; cashierName: string; customerName: string | null; total: number; currency: string; paymentStatus: string; createdAt: string; status: string; lastPrintRequestedAt: string | null; lastStationName: string | null };
export type ReceiptPrintHistoryEntry = { id: string; status: string; jobType: string; requestedAt: string; cashierName: string; stationName: string | null; errorMessage: string | null };
export type RegisteredPrintStation = { id: string; name: string; status: "PENDING" | "ACTIVE" | "DISABLED"; branchId: string; branch: { name: string }; printerId: string; printer: { id: string; name: string; sharedPath: string | null; paperWidth: number; isActive: boolean }; registeredBy: { name: string }; registeredAt: string; lastSeenAt: string | null; connectionStatus: "ONLINE" | "OFFLINE" | "DISABLED" | "NEEDS_ATTENTION"; lastQzConnected: boolean; lastPrinterFound: boolean; lastSuccessfulSubmissionAt: string | null };
export type RegisteredPrinter = { id: string; businessId: string; branchId: string; name: string; sharedPath: string | null; paperWidth: number; branch: { name: string } };

export async function getReceiptPrintingSettings(branchId?: string) {
  return (await apiRequest<{ data: { receiptPrintingEnabled: boolean; automaticReceiptPrinting: boolean; receiptPrinterName: string | null; receiptFooter: string | null } }>(`/print-jobs/settings${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`)).data;
}

export async function updateReceiptPrintingSettings(input: Record<string, unknown>) {
  return apiRequest<{ data: { receiptPrintingEnabled: boolean; automaticReceiptPrinting: boolean; receiptPrinterName: string | null; receiptFooter: string | null } }>("/print-jobs/settings", { method: "PATCH", body: JSON.stringify(input) });
}

export async function getPrintJobs() {
  return (await apiRequest<{ data: PrintJob[] }>("/print-jobs?limit=100")).data;
}

export async function createReceiptPrintJob(saleId: string, input: { stationId: string; jobType?: "SALE_RECEIPT" | "REPRINT"; reprintReason?: string }, idempotencyKey: string) {
  return apiRequest<{ data: { job: PrintJob; receipt: PrintReceipt }; replayed?: boolean }>(`/print-jobs/sales/${encodeURIComponent(saleId)}`, { method: "POST", headers: { "Idempotency-Key": idempotencyKey }, body: JSON.stringify(input) });
}

export async function updatePrintJobStatus(jobId: string, input: { stationId: string; status: "SUBMITTED" | "FAILED" | "UNKNOWN"; errorMessage?: string }) {
  return apiRequest<{ data: PrintJob }>(`/print-jobs/${encodeURIComponent(jobId)}/status`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function searchReceipts(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") query.set(key, String(value));
  return apiRequest<{ data: ReceiptSearchRow[]; pagination: { page: number; limit: number; total: number; pages: number } }>(`/print-jobs/receipts?${query.toString()}`);
}

export async function getReceiptDetails(saleId: string) {
  return (await apiRequest<{ data: { receipt: PrintReceipt; printHistory: ReceiptPrintHistoryEntry[] } }>(`/print-jobs/receipts/${encodeURIComponent(saleId)}`)).data;
}

export async function getRegisteredPrintStations(branchId?: string) {
  const query = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return (await apiRequest<{ data: RegisteredPrintStation[] }>(`/print-stations${query}`)).data;
}

export async function getRegisteredPrinters(branchId?: string) {
  const query = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
  return (await apiRequest<{ data: RegisteredPrinter[] }>(`/print-stations/printers${query}`)).data;
}

export async function registerPrintStation(input: { deviceId: string; name: string; branchId: string; printerName: string; sharedPath?: string }) {
  return (await apiRequest<{ data: { id: string; name: string; status: string; branchId: string; printerId: string } }>("/print-stations/register", { method: "POST", body: JSON.stringify(input) })).data;
}

export async function createPrintStationTest(stationId: string) {
  return apiRequest<{ data: { job: PrintJob; receipt: PrintReceipt } }>(`/print-stations/${encodeURIComponent(stationId)}/test`, { method: "POST" });
}

export async function activatePrintStation(stationId: string) {
  return apiRequest<{ data: { id: string; status: string } }>(`/print-stations/${encodeURIComponent(stationId)}/activate`, { method: "POST" });
}

export async function heartbeatPrintStation(stationId: string, input: { qzConnected: boolean; printerFound: boolean }) {
  return apiRequest<{ data: { id: string; lastSeenAt: string; qzConnected: boolean; printerFound: boolean } }>(`/print-stations/${encodeURIComponent(stationId)}/heartbeat`, { method: "POST", body: JSON.stringify(input) });
}

export async function updatePrintStation(stationId: string, input: { name?: string; branchId?: string; printerId?: string; status?: "DISABLED" }) {
  return apiRequest<{ data: { id: string; name: string; status: string; branchId: string; printerId: string } }>(`/print-stations/${encodeURIComponent(stationId)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function createSaleReturn<ReturnResult>(saleId: string, input: Record<string, unknown>) {
  return apiRequest<ReturnResult>(`/sales/${encodeURIComponent(saleId)}/returns`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function lookupSaleForReturn<Sale>(reference: string) {
  return apiRequest<{ data: Sale }>(`/sales/lookup?reference=${encodeURIComponent(reference)}`);
}

export function approveSaleRefund(returnId: string) {
  return apiRequest(`/sales/returns/${encodeURIComponent(returnId)}/approve-refund`, {
    method: "POST",
  });
}

export function getCustomerReturnRequests<ReturnRequest>() {
  return apiRequest<{ data: ReturnRequest[] }>("/sales/return-requests");
}

export function resolveCustomerReturnRequest(returnId: string, input: { decision: "APPROVE" | "REJECT"; method?: "BANK_TRANSFER" | "CASH" | "OTHER" | "PAYSTACK"; note?: string }) {
  return apiRequest<{ data: { status: string; refundAmount?: number; refundStatus?: string } }>(`/sales/returns/${encodeURIComponent(returnId)}/resolve-request`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function switchFailedRefundToManual(returnId: string, method: "BANK_TRANSFER" | "CASH" | "OTHER") {
  return apiRequest(`/sales/returns/${encodeURIComponent(returnId)}/fallback-refund`, {
    method: "POST",
    body: JSON.stringify({ method }),
  });
}
