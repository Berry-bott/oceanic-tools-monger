"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminPageSkeleton } from "@/components/admin-loading-skeleton";
import { useCurrentUser } from "@/hooks/queries/use-current-user";
import { useBranches } from "@/hooks/queries/use-branches";
import { useBranchStore } from "@/stores/branch.store";
import { clearStoredPrintStation, connectReceiptPrinter, getAvailableReceiptPrinters, getPrintDeviceId, getStoredPrintStation, sendEscPosReceipt, storePrintStation } from "@/lib/receipt-printing";
import { activatePrintStation, createPrintStationTest, getReceiptPrintingSettings, getRegisteredPrinters, getRegisteredPrintStations, heartbeatPrintStation, printJobKeys, registerPrintStation, updatePrintJobStatus, updatePrintStation, updateReceiptPrintingSettings, type RegisteredPrintStation } from "@/services/sales/sales.service";

type Branch = { id: string; name: string; isDefault: boolean };
type StationEdit = { name: string; branchId: string; printerId: string };

export default function PrintingSettingsPage() {
  const userQuery = useCurrentUser();
  const user = userQuery.data?.user;
  const queryClient = useQueryClient();
  const branchId = useBranchStore((state) => state.selectedBranchId);
  const branchesQuery = useBranches<Branch>();
  const branches = branchesQuery.data?.data ?? [];
  const currentBranch = branches.find((branch) => branch.id === branchId);
  const settingsQuery = useQuery({ queryKey: ["print-jobs", "settings", branchId], queryFn: () => getReceiptPrintingSettings(branchId), enabled: user?.role === "OWNER" && Boolean(branchId) });
  const stationsQuery = useQuery({ queryKey: ["print-stations", branchId], queryFn: () => getRegisteredPrintStations(branchId), enabled: user?.role === "OWNER" && Boolean(branchId), refetchInterval: 30_000 });
  const printersQuery = useQuery({ queryKey: ["registered-printers", branchId], queryFn: () => getRegisteredPrinters(branchId), enabled: user?.role === "OWNER" && Boolean(branchId) });
  const stations = useMemo(() => stationsQuery.data ?? [], [stationsQuery.data]);
  const [stationName, setStationName] = useState("");
  const [printerName, setPrinterName] = useState("");
  const [availablePrinters, setAvailablePrinters] = useState<string[]>([]);
  const [footer, setFooter] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [stationEdits, setStationEdits] = useState<Record<string, StationEdit>>({});
  const [localStationId, setLocalStationId] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyStationId, setBusyStationId] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [connectionStatus, setConnectionStatus] = useState("Not checked");
  const localStation = useMemo(() => stations.find((station) => station.id === localStationId), [stations, localStationId]);

  useEffect(() => {
    if (settingsQuery.data) { setFooter(settingsQuery.data.receiptFooter ?? ""); setEnabled(settingsQuery.data.receiptPrintingEnabled); }
  }, [settingsQuery.data]);
  useEffect(() => {
    setLocalStationId(getStoredPrintStation()?.id ?? "");
  }, []);
  useEffect(() => {
    setStationEdits(Object.fromEntries(stations.map((station) => [station.id, { name: station.name, branchId: station.branchId, printerId: station.printerId }])));
  }, [stations]);
  useEffect(() => {
    if (!localStation || localStation.status !== "ACTIVE") return;
    let active = true;
    const beat = async () => {
      let qzConnected = false;
      let printerFound = false;
      try { await connectReceiptPrinter(localStation.printer.name); qzConnected = true; printerFound = true; } catch { /* report station attention state */ }
      if (active) await heartbeatPrintStation(localStation.id, { qzConnected, printerFound }).catch(() => undefined);
      if (active) await stationsQuery.refetch();
    };
    void beat();
    const timer = window.setInterval(() => void beat(), 45_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [localStation?.id, localStation?.status, localStation?.printer.name]);

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (!branchId) throw new Error("Choose a shop from Overview first.");
      await updateReceiptPrintingSettings({ branchId, receiptPrintingEnabled: enabled, receiptFooter: footer.trim() || null });
      await queryClient.invalidateQueries({ queryKey: ["print-jobs", "settings", branchId] });
      setNotice("Receipt settings saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save receipt settings."); }
    finally { setBusy(false); }
  }

  async function discoverPrinters() {
    setBusy(true); setError(""); setConnectionStatus("Checking QZ Tray and Windows printers…");
    try {
      const found = await getAvailableReceiptPrinters();
      setAvailablePrinters(found);
      if (found.length && !found.includes(printerName)) setPrinterName(found[0]);
      setConnectionStatus(found.length ? `${found.length} printer queue${found.length === 1 ? "" : "s"} available on this computer` : "QZ Tray connected, but no printers were found");
    } catch (cause) { setConnectionStatus("Unavailable"); setError(cause instanceof Error ? cause.message : "QZ Tray could not be reached."); }
    finally { setBusy(false); }
  }

  async function registerThisComputer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!branchId || !stationName.trim() || !printerName.trim()) { setError("Choose a shop from Overview, then enter a station name and select a printer."); return; }
    setBusy(true); setError(""); setNotice("");
    let jobId = "";
    let submissionStarted = false;
    let stationId = "";
    try {
      await connectReceiptPrinter(printerName);
      const registered = await registerPrintStation({ deviceId: getPrintDeviceId(), name: stationName.trim(), branchId, printerName, sharedPath: printerName });
      stationId = registered.id;
      storePrintStation({ id: registered.id, deviceId: getPrintDeviceId() });
      setLocalStationId(registered.id);
      const test = await createPrintStationTest(registered.id);
      jobId = test.data.job.id;
      submissionStarted = true;
      await sendEscPosReceipt(printerName, test.data.receipt);
      const printed = window.confirm("QZ Tray submitted the test receipt. Did the Xprinter produce the test receipt on paper?");
      if (!printed) {
        await updatePrintJobStatus(jobId, { stationId, status: "UNKNOWN", errorMessage: "The operator could not confirm paper output during station registration." });
        throw new Error("Station remains pending until a test receipt is confirmed. Check the printer and register again to retry.");
      }
      await updatePrintJobStatus(jobId, { stationId, status: "SUBMITTED" });
      await activatePrintStation(registered.id);
      setNotice("This computer is registered and active as a print station.");
      await Promise.all([stationsQuery.refetch(), printersQuery.refetch(), queryClient.invalidateQueries({ queryKey: printJobKeys.all })]);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Print station registration failed.";
      if (jobId && submissionStarted && !message.startsWith("Station remains pending") ) {
        await updatePrintJobStatus(jobId, { stationId, status: "UNKNOWN", errorMessage: message }).catch(() => undefined);
      }
      setError(message);
      if (stationId) await stationsQuery.refetch();
    } finally { setBusy(false); }
  }

  async function saveStation(station: RegisteredPrintStation) {
    const edit = stationEdits[station.id];
    if (!edit) return;
    setBusyStationId(station.id); setError(""); setNotice("");
    try {
      await updatePrintStation(station.id, edit);
      await stationsQuery.refetch();
      setNotice(`Station “${edit.name}” updated.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Station update failed."); }
    finally { setBusyStationId(""); }
  }

  async function toggleStation(station: RegisteredPrintStation) {
    if (station.status === "DISABLED") { setError("A revoked station must be registered and test-printed again on that computer before it can print."); return; }
    setBusyStationId(station.id); setError(""); setNotice("");
    try {
      await updatePrintStation(station.id, { status: "DISABLED" });
      if (station.id === localStationId) { clearStoredPrintStation(); setLocalStationId(""); }
      await stationsQuery.refetch();
      setNotice("Station revoked. Its credential can no longer print; register and test it again to reactivate.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Station status could not be changed."); }
    finally { setBusyStationId(""); }
  }

  if (userQuery.isPending) return <AdminPageSkeleton variant="form" />;
  if (user?.role !== "OWNER") return <main className="mx-auto max-w-2xl p-8"><h1>Owner access required</h1><p>Only the owner can register stations and manage receipt settings.</p></main>;
  const registeredPrinters = printersQuery.data ?? [];

  return <main className="mx-auto max-w-screen-xl p-4 py-7 sm:p-8">
    <p className="mb-1 text-xs font-semibold tracking-[.14em] text-[#718b79]">BUSINESS ADMINISTRATION</p>
    <h1 className="m-0 text-2xl font-bold text-[#1a2a22]">Print stations &amp; receipts</h1>
    <p className="mb-6 mt-2 text-sm text-[#75827a]">Register each Windows computer that is authorized to print. Phone sales are saved centrally and printed later from the branch receipt queue.</p>
    {error && <p role="alert" className="mb-4 rounded-lg border border-[#f0d2c8] bg-[#fff7f4] p-3 text-sm text-[#9c4f40]">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-[#dcebe0] bg-[#f1f8f3] p-3 text-sm text-[#4b7557]">{notice}</p>}
    {settingsQuery.isError && <p role="alert" className="mb-4 rounded-lg border border-[#f0d2c8] bg-[#fff7f4] p-3 text-sm text-[#9c4f40]">{settingsQuery.error instanceof Error ? settingsQuery.error.message : "Receipt settings could not be loaded."}</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="m-0 text-lg font-semibold text-[#26372d]">Register this computer</h2>
        <p className="mb-4 mt-1 text-sm text-muted">Registration stays pending until this computer submits a test and you confirm paper output. Desktop mode on a phone does not register it as a station.</p>
        <div className="mb-4 flex flex-wrap items-center gap-3"><button type="button" disabled={busy} onClick={() => void discoverPrinters()} className="h-9 rounded-lg border border-line px-3 text-sm disabled:opacity-50">Find printers on this computer</button><span role="status" className="text-xs text-muted">{connectionStatus}</span></div>
        <form onSubmit={(event) => void registerThisComputer(event)} className="grid gap-3">
          <label className="grid gap-1 text-sm">Station name<input required minLength={2} maxLength={120} value={stationName} onChange={(event) => setStationName(event.target.value)} placeholder="Main counter computer" className="h-10 rounded-lg border border-line px-3" /></label>
          <p className="m-0 rounded-lg border border-line bg-[#fafcfb] p-3 text-sm text-muted">Selected shop: <strong className="text-ink">{currentBranch?.name ?? "Choose a shop from Overview"}</strong></p>
          <label className="grid gap-1 text-sm">Printer found by QZ Tray<select required value={printerName} onChange={(event) => setPrinterName(event.target.value)} className="h-10 rounded-lg border border-line bg-white px-3"><option value="">Choose a printer</option>{availablePrinters.map((printer) => <option key={printer} value={printer}>{printer}</option>)}</select></label>
          {!availablePrinters.length && <p className="m-0 text-xs text-[#886f36]">Run “Find printers on this computer” before registering. Install QZ Tray and the Windows printer driver first.</p>}
          <button disabled={busy || !availablePrinters.includes(printerName)} className="h-10 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Testing and registering…" : "Register and test this computer"}</button>
        </form>
      </section>
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="m-0 text-lg font-semibold text-[#26372d]">Receipt settings</h2>
        <p className="mb-4 mt-1 text-sm text-muted">Printing is manual in this release. The cashier completes a sale on any device, then searches and prints it from a registered station.</p>
        <form onSubmit={(event) => void saveSettings(event)} className="grid gap-4">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Enable receipt printing</label>
          <label className="grid gap-1.5 text-sm">Receipt footer<textarea value={footer} onChange={(event) => setFooter(event.target.value)} maxLength={500} rows={3} className="rounded-lg border border-line p-3" placeholder="Thank you for shopping with us!" /></label>
          <button disabled={busy || settingsQuery.isPending} className="h-10 w-fit rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-60">Save receipt settings</button>
        </form>
        <p className="mb-0 mt-4 rounded-lg bg-[#fafcfb] p-3 text-xs leading-relaxed text-muted">QZ Tray reports queue submission, not confirmed paper output. During registration, confirm that the Xprinter M5809 actually produced the test receipt.</p>
      </section>
    </div>
    <section className="mt-5 overflow-hidden rounded-xl border border-line bg-white shadow-sm">
      <div className="border-b border-line p-5"><h2 className="m-0 text-lg font-semibold text-[#26372d]">Registered print stations</h2><p className="mb-0 mt-1 text-sm text-muted">Online means the station has sent a recent heartbeat and reported QZ Tray and its assigned queue available. It does not prove paper is loaded.</p></div>
      {stationsQuery.isError && <p className="p-4 text-sm text-[#9c4f40]">{stationsQuery.error instanceof Error ? stationsQuery.error.message : "Stations could not be loaded."}</p>}
      <div className="grid gap-3 p-4 sm:p-5">{stations.map((station) => {
        const edit = stationEdits[station.id] ?? { name: station.name, branchId: station.branchId, printerId: station.printerId };
        const branchPrinters = registeredPrinters.filter((printer) => printer.branchId === station.branchId);
        return <article key={station.id} className="rounded-lg border border-line p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><strong className="text-sm text-[#26372d]">{station.name}</strong><p className="mb-0 mt-1 text-xs text-muted">{station.branch.name} · {station.printer.name} · Registered by {station.registeredBy.name}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${station.connectionStatus === "ONLINE" ? "bg-[#eaf5ed] text-[#3d7450]" : station.connectionStatus === "DISABLED" ? "bg-[#f5e9e7] text-[#9c4f40]" : "bg-[#f5f2e8] text-[#886f36]"}`}>{station.connectionStatus}</span></div>
          <p className="mb-3 mt-0 text-xs text-muted">State: {station.status} · Last seen: {station.lastSeenAt ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(station.lastSeenAt)) : "Never"}{station.lastSuccessfulSubmissionAt ? ` · Last submission: ${new Intl.DateTimeFormat("en-NG", { dateStyle: "short", timeStyle: "short" }).format(new Date(station.lastSuccessfulSubmissionAt))}` : ""}</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
            <input aria-label={`${station.name} station name`} value={edit.name} onChange={(event) => setStationEdits((current) => ({ ...current, [station.id]: { ...edit, name: event.target.value } }))} className="h-9 min-w-0 rounded border border-line px-2 text-sm" />
            <select aria-label={`${station.name} printer`} value={edit.printerId} onChange={(event) => setStationEdits((current) => ({ ...current, [station.id]: { ...edit, printerId: event.target.value } }))} className="h-9 min-w-0 rounded border border-line bg-white px-2 text-sm"><option value="">Choose printer</option>{branchPrinters.map((printer) => <option key={printer.id} value={printer.id}>{printer.name}</option>)}</select>
            <button type="button" disabled={busyStationId === station.id || !edit.printerId || !edit.name.trim()} onClick={() => void saveStation(station)} className="h-9 rounded border border-line px-3 text-xs disabled:opacity-40">{busyStationId === station.id ? "Saving…" : "Save"}</button>
            <button type="button" disabled={busyStationId === station.id || station.status !== "ACTIVE"} onClick={() => void toggleStation(station)} className="h-9 rounded border border-[#e9c8be] px-3 text-xs text-[#9c4f40] disabled:opacity-40">{station.status === "ACTIVE" ? "Revoke" : station.status === "PENDING" ? "Awaiting test" : "Revoked"}</button>
          </div>
          {station.status === "PENDING" && <p className="mb-0 mt-3 text-xs text-[#886f36]">Registration is pending. Re-register this computer and confirm a successful test receipt to activate it.</p>}
        </article>;
      })}{!stations.length && !stationsQuery.isPending && <p className="m-0 rounded-lg bg-[#fafcfb] p-5 text-center text-sm text-muted">No print stations registered yet.</p>}</div>
    </section>
    <section className="mt-5 rounded-xl border border-line bg-white p-5 shadow-sm"><h2 className="m-0 text-base font-semibold text-[#26372d]">Windows 10 setup</h2><ol className="mb-0 mt-3 grid gap-2 pl-5 text-sm leading-relaxed text-[#536159]"><li>Connect the Xprinter to the host computer, install its driver, and share it in Windows.</li><li>Install and run QZ Tray on each Windows computer that should print.</li><li>Open this page on each computer, find its shared printer, register it to the correct branch, and confirm the test receipt.</li><li>Staff can then open Receipt Queue on any registered computer and print a sale made from a phone.</li></ol></section>
  </main>;
}
