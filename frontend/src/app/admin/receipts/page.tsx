"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AdminPageSkeleton } from "@/components/admin-loading-skeleton";
import { useCurrentUser } from "@/hooks/queries/use-current-user";
import { useBranchStore } from "@/stores/branch.store";
import { connectReceiptPrinter, getStoredPrintStation, type StoredPrintStation, sendEscPosReceipt, wrapReceiptItemName } from "@/lib/receipt-printing";
import { createReceiptPrintJob, getReceiptDetails, getReceiptPrintingSettings, getRegisteredPrintStations, heartbeatPrintStation, searchReceipts, updatePrintJobStatus, type PrintReceipt, type ReceiptPrintHistoryEntry, type ReceiptSearchRow } from "@/services/sales/sales.service";

const money = (amount: number, currency = "NGN") => new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
const formatDate = (value: string) => new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const localDateBoundary = (value: string, nextDay = false) => {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day + (nextDay ? 1 : 0)).toISOString();
};

export default function ReceiptQueuePage() {
  const userQuery = useCurrentUser();
  const user = userQuery.data?.user;
  const branchId = useBranchStore((state) => state.selectedBranchId);
  const settingsQuery = useQuery({ queryKey: ["print-jobs", "settings", branchId], queryFn: () => getReceiptPrintingSettings(branchId), enabled: !!user && Boolean(branchId) });
  const stationsQuery = useQuery({ queryKey: ["print-stations", branchId], queryFn: () => getRegisteredPrintStations(branchId), enabled: !!user && !!branchId, refetchInterval: 30_000 });
  const [stationOnThisComputer, setStationOnThisComputer] = useState<StoredPrintStation | null>(null);
  const [reference, setReference] = useState("");
  const [cashier, setCashier] = useState("");
  const [customer, setCustomer] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [filter, setFilter] = useState({ q: "", cashier: "", customer: "", from: "", to: "", branchId, status: "", page: 1 });
  const [selectedSale, setSelectedSale] = useState<ReceiptSearchRow | null>(null);
  const [receipt, setReceipt] = useState<PrintReceipt | null>(null);
  const [printHistory, setPrintHistory] = useState<ReceiptPrintHistoryEntry[]>([]);
  const [loadingReceipt, setLoadingReceipt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const station = useMemo(() => stationsQuery.data?.find((entry) => entry.id === stationOnThisComputer?.id), [stationsQuery.data, stationOnThisComputer]);
  const searchQuery = useQuery({ queryKey: ["receipt-search", filter], queryFn: () => searchReceipts({ ...filter, q: filter.q || undefined, cashier: filter.cashier || undefined, customer: filter.customer || undefined, from: localDateBoundary(filter.from), to: localDateBoundary(filter.to, true), status: filter.status || undefined, branchId: filter.branchId || undefined }), enabled: !!user && !!branchId });

  useEffect(() => {
    setFilter((current) => current.branchId === branchId ? current : { ...current, branchId, page: 1 });
  }, [branchId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get("q") ?? "";
    if (initial) {
      setReference(initial);
      setFilter((current) => ({ ...current, q: initial, page: 1 }));
    }
  }, []);

  useEffect(() => setStationOnThisComputer(getStoredPrintStation()), []);
  useEffect(() => {
    if (!station || station.status !== "ACTIVE" || !stationOnThisComputer) return;
    let active = true;
    const beat = async () => {
      let qzConnected = false;
      let printerFound = false;
      try { await connectReceiptPrinter(station.printer.name); qzConnected = true; printerFound = true; } catch { /* report connection problems without blocking the receipt queue */ }
      if (active) await heartbeatPrintStation(station.id, { qzConnected, printerFound }).catch(() => undefined);
    };
    void beat();
    const timer = window.setInterval(() => void beat(), 45_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [station?.id, station?.status, station?.printer.name, stationOnThisComputer]);

  async function openReceipt(sale: ReceiptSearchRow) {
    setSelectedSale(sale); setReceipt(null); setError(""); setLoadingReceipt(true);
    try { const details = await getReceiptDetails(sale.id); setReceipt(details.receipt); setPrintHistory(details.printHistory); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Receipt details could not be loaded."); }
    finally { setLoadingReceipt(false); }
  }

  async function printSelected(reprint: boolean) {
    if (!selectedSale || !station || !stationOnThisComputer || !receipt) return;
    if (station.status !== "ACTIVE") { setError("This computer is not an active print station. Ask the owner to register it in Hardware & printing."); return; }
    if (station.branchId !== selectedSale.branchId) { setError("This computer is registered to another branch and cannot print this receipt."); return; }
    if (!settingsQuery.data?.receiptPrintingEnabled) { setError("Receipt printing is disabled for this business. Ask the owner to enable it in Hardware & printing."); return; }
    if (reprint && !window.confirm("This will submit a duplicate copy. Continue?")) return;
    setBusy(true); setError(""); setNotice("");
    let jobId = "";
    let submissionStarted = false;
    let replayed = false;
    try {
      const idempotencyKey = reprint ? `reprint-${crypto.randomUUID()}` : `receipt-${selectedSale.id}`;
      const result = await createReceiptPrintJob(selectedSale.id, { stationId: station.id, jobType: reprint ? "REPRINT" : "SALE_RECEIPT", ...(reprint ? { reprintReason: "Manual reprint from receipt queue" } : {}) }, idempotencyKey);
      jobId = result.data.job.id; replayed = Boolean(result.replayed);
      if (replayed) throw new Error("This print request was already submitted. Check the printer before trying again.");
      submissionStarted = true;
      await sendEscPosReceipt(station.printer.name, result.data.receipt, reprint);
      await updatePrintJobStatus(jobId, { stationId: station.id, status: "SUBMITTED" });
      setNotice(`Receipt ${result.data.receipt.saleNumber} was submitted to ${station.printer.name}. Check the printer for paper output.`);
      setSelectedSale(null); setReceipt(null); setPrintHistory([]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Receipt printing failed.";
      if (jobId && !replayed) await updatePrintJobStatus(jobId, { stationId: station.id, status: submissionStarted ? "UNKNOWN" : "FAILED", errorMessage: message }).catch(() => undefined);
      setError(submissionStarted ? `${message} The outcome may be uncertain; check the printer before retrying.` : message);
    } finally {
      setBusy(false);
      await Promise.all([searchQuery.refetch(), stationsQuery.refetch()]);
    }
  }

  if (userQuery.isPending) return <AdminPageSkeleton variant="table" />;
  const rows = searchQuery.data?.data ?? [];
  const pagination = searchQuery.data?.pagination;

  return <main className="mx-auto max-w-screen-xl p-4 py-7 sm:p-8">
    <p className="mb-1 text-xs font-semibold tracking-[.14em] text-[#718b79]">SALES</p>
    <h1 className="m-0 text-2xl font-bold text-[#1a2a22]">Receipt queue &amp; history</h1>
    <p className="mb-5 mt-2 text-sm text-[#75827a]">Sales are saved independently of printing. Search a receipt and print it from a registered computer for the same branch.</p>
    {error && <p role="alert" className="mb-4 rounded-lg border border-[#f0d2c8] bg-[#fff7f4] p-3 text-sm text-[#9c4f40]">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-[#dcebe0] bg-[#f1f8f3] p-3 text-sm text-[#4b7557]">{notice}</p>}
    <section className="mb-5 rounded-xl border border-line bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div><h2 className="m-0 text-base font-semibold text-[#26372d]">This computer</h2><p className="mb-0 mt-1 text-xs text-muted">{station ? `${station.name} · ${station.branch.name} · ${station.printer.name}` : "Not registered as a print station"}</p></div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${station?.connectionStatus === "ONLINE" ? "bg-[#eaf5ed] text-[#3d7450]" : "bg-[#f5f2e8] text-[#886f36]"}`}>{station?.connectionStatus ?? "UNREGISTERED"}</span>
      </div>
      {!station && <p className="mb-0 mt-3 text-sm text-muted">A registered Windows computer is required to print. Ask the owner to register this computer from <a className="text-brand underline" href="/admin/printing">Hardware &amp; printing</a>.</p>}
      {station?.connectionStatus === "NEEDS_ATTENTION" && <p className="mb-0 mt-3 text-sm text-[#9c4f40]">QZ Tray or the assigned printer is unavailable. Sales and receipts remain saved; reconnect the station before printing.</p>}
      {station?.connectionStatus === "OFFLINE" && <p className="mb-0 mt-3 text-sm text-muted">Station heartbeat is not current. Printing will work only when this computer and its assigned printer are available.</p>}
    </section>
    <section className="mb-4 grid gap-2 rounded-xl border border-line bg-white p-3 shadow-sm sm:grid-cols-[minmax(15rem,2fr)_repeat(3,minmax(8rem,1fr))_auto]">
      <label className="grid gap-1 text-xs text-muted">Search receipts<input value={reference} onChange={(event) => { const value = event.target.value; setReference(value); setFilter((current) => ({ ...current, q: value.trim(), page: 1 })); }} placeholder="Receipt, sale number, cashier, or customer" className="h-10 rounded-lg border border-line px-3 text-sm text-[#26372d]" /></label>
      <label className="grid gap-1 text-xs text-muted">Cashier<input value={cashier} onChange={(event) => { const value = event.target.value; setCashier(value); setFilter((current) => ({ ...current, cashier: value.trim(), page: 1 })); }} placeholder="Any cashier" className="h-10 rounded-lg border border-line px-3 text-sm text-[#26372d]" /></label>
      <label className="grid gap-1 text-xs text-muted">Customer<input value={customer} onChange={(event) => { const value = event.target.value; setCustomer(value); setFilter((current) => ({ ...current, customer: value.trim(), page: 1 })); }} placeholder="Any customer" className="h-10 rounded-lg border border-line px-3 text-sm text-[#26372d]" /></label>
      <label className="grid gap-1 text-xs text-muted">Sale date<input type="date" value={date} onChange={(event) => { const value = event.target.value; setDate(value); setFilter((current) => ({ ...current, from: value, to: value, page: 1 })); }} className="h-10 rounded-lg border border-line px-3 text-sm text-[#26372d]" /></label>
      <label className="grid gap-1 text-xs text-muted">Print status<select value={status} onChange={(event) => { const value = event.target.value; setStatus(value); setFilter((current) => ({ ...current, status: value, page: 1 })); }} className="h-10 rounded-lg border border-line bg-white px-3 text-sm text-[#26372d]"><option value="">All</option><option value="UNPRINTED">Unprinted</option><option value="SUBMITTED">Submitted</option><option value="FAILED">Failed</option><option value="UNKNOWN">Needs review</option></select></label>
    </section>
    <section className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:p-5"><div><h2 className="m-0 text-base font-semibold text-[#26372d]">Receipts</h2><p className="mb-0 mt-1 text-xs text-muted">Oldest unprinted receipts appear first. A submitted status means the Windows print queue accepted the request.</p></div><span className="text-sm text-muted">{pagination?.total ?? 0} result{pagination?.total === 1 ? "" : "s"}</span></div>
      {searchQuery.isError && <p className="p-4 text-sm text-[#9c4f40]">{searchQuery.error instanceof Error ? searchQuery.error.message : "Receipt search failed."}</p>}
      <div className="overflow-x-auto"><table className="w-full min-w-[880px] text-left text-sm"><thead className="bg-[#fafbfa] text-xs text-muted"><tr>{["RECEIPT", "DATE", "CASHIER", "CUSTOMER", "BRANCH", "TOTAL", "PAYMENT", "PRINT STATUS", ""].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-t border-[#f0f3f0]"><td className="px-4 py-3 font-medium text-[#26372d]">{row.number}</td><td className="px-4 py-3">{formatDate(row.createdAt)}</td><td className="px-4 py-3">{row.cashierName}</td><td className="px-4 py-3">{row.customerName ?? "Walk-in"}</td><td className="px-4 py-3">{row.branchName}</td><td className="px-4 py-3">{money(row.total, row.currency)}</td><td className="px-4 py-3">{row.paymentStatus}</td><td className="px-4 py-3">{row.status}{row.lastStationName ? ` · ${row.lastStationName}` : ""}</td><td className="px-4 py-3"><button type="button" onClick={() => void openReceipt(row)} className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-brand">Preview / print</button></td></tr>)}</tbody></table></div>
      {!searchQuery.isPending && !rows.length && <p className="p-6 text-center text-sm text-muted">No matching receipts. Completed sales remain searchable after the sale date.</p>}
      {pagination && pagination.pages > 1 && <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm"><span>Page {pagination.page} of {pagination.pages}</span><div className="flex gap-2"><button disabled={pagination.page <= 1} onClick={() => setFilter((current) => ({ ...current, page: current.page - 1 }))} className="rounded border border-line px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={pagination.page >= pagination.pages} onClick={() => setFilter((current) => ({ ...current, page: current.page + 1 }))} className="rounded border border-line px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}
    </section>
    {selectedSale && <div className="fixed inset-0 z-[90] grid place-items-center bg-black/40 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { setSelectedSale(null); setReceipt(null); setPrintHistory([]); } }}><section role="dialog" aria-modal="true" aria-labelledby="receipt-preview-title" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><p className="m-0 text-xs uppercase tracking-wide text-muted">Receipt preview</p><h2 id="receipt-preview-title" className="mb-0 mt-1 text-xl font-bold">{selectedSale.number}</h2><p className="mb-4 mt-1 text-sm text-muted">{formatDate(selectedSale.createdAt)} · {selectedSale.cashierName}</p></div><button type="button" disabled={busy} onClick={() => { setSelectedSale(null); setReceipt(null); setPrintHistory([]); }} className="rounded-md border border-line px-2 py-1 text-sm">Close</button></div>
      {loadingReceipt && <p className="py-8 text-center text-sm text-muted">Loading receipt…</p>}
      {receipt && <div className="mx-auto w-[72mm] max-w-full border-y border-dashed border-line py-4 font-mono text-[10px] leading-[1.45]"><div className="text-center"><strong className="block overflow-hidden text-ellipsis whitespace-nowrap text-xl font-black leading-tight">{receipt.businessName}</strong>{receipt.branchAddress ? <><br />{receipt.branchAddress}</> : null}<br />{receipt.saleNumber}<br />{formatDate(receipt.createdAt)}<br />Cashier: {receipt.cashierName}{receipt.customerName ? <><br />Customer: {receipt.customerName}</> : null}</div><div className="my-3 border-t border-dashed border-line" /><div className="grid grid-cols-[2rem_minmax(0,1fr)_2.5rem_5.5rem] gap-1 pb-1 font-bold"><span className="border-r border-line pr-1">S/N</span><span className="border-r border-line px-1">Item</span><span className="border-r border-line px-1 text-right">Qty</span><span className="pl-1 text-right">Amount</span></div>{receipt.lines.flatMap((line, index) => wrapReceiptItemName(line.productName).map((namePart, partIndex) => <div key={`${line.sku}-${index}-${partIndex}`} className={`grid grid-cols-[2rem_minmax(0,1fr)_2.5rem_5.5rem] gap-1 ${partIndex === wrapReceiptItemName(line.productName).length - 1 ? "border-b border-[#aeb9b0]" : ""} ${partIndex === 0 ? "py-1" : "py-0"}`}><span className="border-r border-[#e5e9e6] pr-1">{partIndex === 0 ? index + 1 : ""}</span><span className="min-w-0 border-r border-[#e5e9e6] px-1">{namePart}</span><span className="border-r border-[#e5e9e6] px-1 text-right tabular-nums">{partIndex === 0 ? Number(line.quantity).toLocaleString() : ""}</span><span className="pl-1 text-right tabular-nums">{partIndex === 0 ? money(line.lineTotal, receipt.currency) : ""}</span></div>))}<div className="my-2 border-t border-dashed border-line" /><div className="flex justify-between"><span>Subtotal</span><span>{money(receipt.subtotal, receipt.currency)}</span></div>{receipt.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{money(receipt.discount, receipt.currency)}</span></div>}{receipt.tax > 0 && <div className="flex justify-between"><span>Tax</span><span>{money(receipt.tax, receipt.currency)}</span></div>}<div className="mt-1 flex justify-between text-sm font-bold"><span>TOTAL</span><span>{money(receipt.total, receipt.currency)}</span></div><div className="mt-1 flex justify-between"><span>Paid</span><span>{money(receipt.paid, receipt.currency)}</span></div>{receipt.balance > 0 && <div className="flex justify-between"><span>Balance due</span><span>{money(receipt.balance, receipt.currency)}</span></div>}{receipt.payments.map((payment, index) => <div key={`${payment.method}-${index}`} className="flex justify-between"><span>{payment.method.replaceAll("_", " ")}</span><span>{money(payment.amount, receipt.currency)}</span></div>)}<div className="mt-3 text-center">{receipt.footer ?? "Thank you for shopping with us!"}</div></div>}
      {printHistory.length > 0 && <section className="mt-5 border-t border-line pt-3"><h3 className="m-0 text-sm font-semibold">Print history</h3><ul className="mb-0 mt-2 grid gap-2 pl-0 text-xs text-muted">{printHistory.map((entry) => <li key={entry.id} className="list-none rounded-md bg-[#fafcfb] p-2"><strong className="text-[#26372d]">{entry.jobType.replaceAll("_", " ")} · {entry.status}</strong><br />{formatDate(entry.requestedAt)} · {entry.cashierName}{entry.stationName ? ` · ${entry.stationName}` : " · station unavailable"}{entry.errorMessage ? <><br /><span className="text-[#9c4f40]">{entry.errorMessage}</span></> : null}</li>)}</ul></section>}
      <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy || loadingReceipt || !receipt || !station} onClick={() => void printSelected(true)} className="h-10 rounded-lg border border-line px-4 text-sm disabled:opacity-40">Reprint duplicate</button><button type="button" disabled={busy || loadingReceipt || !receipt || !station} onClick={() => void printSelected(false)} className="h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Submitting…" : "Print receipt"}</button></div>{!station && <p className="mb-0 mt-3 text-right text-xs text-muted">Open this page on a registered Windows print station to print.</p>}</section></div>}
  </main>;
}
