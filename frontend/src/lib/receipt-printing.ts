import { API_BASE_URL, getWorkspaceRole } from "@/lib/api";
import type { PrintReceipt } from "@/services/sales/sales.service";

type QzConfig = { setCopies: (copies: number) => void };
type QzApi = {
  websocket: { isActive: () => boolean; connect: () => Promise<void>; disconnect: () => Promise<void> };
  printers: { find: (name?: string) => Promise<string | string[]> };
  configs: { create: (printer: string, options?: Record<string, unknown>) => QzConfig };
  print: (config: QzConfig, data: unknown[]) => Promise<unknown>;
  security: {
    setCertificatePromise: (fn: (resolve: (certificate: string) => void, reject: (error: unknown) => void) => void) => void;
    setSignatureAlgorithm: (algorithm: string) => void;
    setSignaturePromise: (fn: (toSign: string) => (resolve: (signature: string) => void, reject: (error: unknown) => void) => void) => void;
  };
};

declare global {
  interface Window { qz?: QzApi; }
}

let qzLoad: Promise<QzApi> | null = null;
const qzScript = "https://cdn.jsdelivr.net/npm/qz-tray@2.3.0/qz-tray.min.js";

async function readQzApiError(response: Response) {
  const raw = await response.text();
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: string; message?: string } };
    if (parsed.error?.code === "QZ_SIGNING_NOT_CONFIGURED") {
      return new Error("QZ Tray signing is not configured. Set QZ_CERTIFICATE and QZ_PRIVATE_KEY in the backend environment, then restart the API.");
    }
    return new Error(parsed.error?.message ?? raw);
  } catch {
    return new Error(raw || `QZ signing request failed (${response.status}).`);
  }
}

async function loadQz(): Promise<QzApi> {
  if (typeof window === "undefined") throw new Error("Receipt printing is available in the POS browser.");
  if (!window.qz) {
    qzLoad ??= new Promise<QzApi>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${qzScript}"]`);
      const script = existing ?? document.createElement("script");
      script.src = qzScript;
      script.async = true;
      script.onload = () => window.qz ? resolve(window.qz) : reject(new Error("QZ Tray library did not load."));
      script.onerror = () => reject(new Error("Could not load the QZ Tray browser library."));
      if (!existing) document.head.appendChild(script);
    }).catch((error) => { qzLoad = null; throw error; });
    await qzLoad;
  }
  const qz = window.qz;
  if (!qz) throw new Error("QZ Tray library is unavailable.");
  qz.security.setCertificatePromise((resolve, reject) => {
    void fetch(`${API_BASE_URL}/print-jobs/qz-certificate`, { credentials: "include", cache: "no-store", headers: { "X-Oceanic-Workspace": getWorkspaceRole() } })
      .then(async (response) => response.ok ? resolve(await response.text()) : reject(await readQzApiError(response))).catch(reject);
  });
  qz.security.setSignatureAlgorithm("SHA512");
  qz.security.setSignaturePromise((toSign) => (resolve, reject) => {
    void fetch(`${API_BASE_URL}/print-jobs/qz-sign`, {
      method: "POST", credentials: "include", cache: "no-store",
      headers: { "Content-Type": "application/json", "X-Oceanic-Workspace": getWorkspaceRole() },
      body: JSON.stringify({ toSign }),
    }).then(async (response) => response.ok ? resolve((await response.text()).trim()) : reject(await readQzApiError(response))).catch(reject);
  });
  return qz;
}

export async function connectReceiptPrinter(printerName: string) {
  const qz = await loadQz();
  if (!qz.websocket.isActive()) await qz.websocket.connect();
  const found = await qz.printers.find(printerName);
  if (!found) throw new Error(`Printer “${printerName}” is not available from this computer.`);
  return qz;
}

export async function getAvailableReceiptPrinters() {
  const qz = await loadQz();
  if (!qz.websocket.isActive()) await qz.websocket.connect();
  const found = await qz.printers.find();
  return (Array.isArray(found) ? found : [found]).filter(Boolean);
}

function safeText(value: string) {
  return value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "?").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
}

function wrap(text: string, width = 32) {
  const words = safeText(text).split(/\s+/);
  const output: string[] = [];
  let line = "";
  for (const word of words) {
    if (!word) continue;
    if (word.length > width) {
      if (line) output.push(line);
      line = "";
      for (let offset = 0; offset < word.length; offset += width) output.push(word.slice(offset, offset + width));
    } else if (!line) line = word;
    else if (`${line} ${word}`.length <= width) line += ` ${word}`;
    else { output.push(line); line = word; }
  }
  if (line) output.push(line);
  return output.join("\n");
}

function receiptTableRow(serial: string, item: string, quantity: string, amount: string) {
  const serialWidth = 3;
  const itemWidth = 18;
  const quantityWidth = 5;
  const amountWidth = 13;
  const name = safeText(item).slice(0, itemWidth).padEnd(itemWidth, " ");
  const qty = safeText(quantity).slice(0, quantityWidth).padStart(quantityWidth, " ");
  const total = safeText(amount).slice(0, amountWidth).padStart(amountWidth, " ");
  return `${safeText(serial).slice(0, serialWidth).padEnd(serialWidth, " ")} | ${name} | ${qty} | ${total}`;
}

export function wrapReceiptItemName(name: string, width = 18) {
  const chunks: string[] = [];
  let current = "";
  for (const word of safeText(name).trim().split(/\s+/).filter(Boolean)) {
    if (word.length > width) {
      if (current) chunks.push(current);
      current = "";
      for (let offset = 0; offset < word.length; offset += width) chunks.push(word.slice(offset, offset + width));
    } else if (!current) current = word;
    else if (current.length + word.length + 1 <= width) current += ` ${word}`;
    else { chunks.push(current); current = word; }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [""];
}

function receiptItemRows(serial: number, name: string, quantity: string, amount: string) {
  const chunks = wrapReceiptItemName(name);
  return chunks.map((chunk, index) => receiptTableRow(index === 0 ? String(serial) : "", chunk, index === 0 ? quantity : "", index === 0 ? amount : ""));
}

export function formatEscPosReceipt(receipt: PrintReceipt, duplicate = false) {
  const money = (amount: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: receipt.currency, maximumFractionDigits: 2 }).format(amount).replace(/[^\x20-\x7E]/g, "");
  const lines = [
    "\x1B@", "\x1Ba\x01", "\x1BE\x01", "\x1D!\x11", safeText(receipt.businessName).replace(/\s+/g, " ").slice(0, 24), "\x1D!\x00", "\x1BE\x00",
    ...(receipt.branchAddress ? [wrap(receipt.branchAddress, 48)] : []), "------------------------------------------------",
    "\x1Ba\x00", `Receipt: ${receipt.saleNumber}${duplicate ? " (DUPLICATE)" : ""}`,
    `Date: ${new Intl.DateTimeFormat("en-NG", { dateStyle: "short", timeStyle: "short" }).format(new Date(receipt.createdAt))}`,
    `Cashier: ${wrap(receipt.cashierName, 20)}`,
    ...(receipt.customerName ? [`Customer: ${wrap(receipt.customerName, 22)}`] : []),
    ...(receipt.customerPhone ? [`Phone: ${safeText(receipt.customerPhone)}`] : []),
    "------------------------------------------------",
    `${"S/N".padEnd(3)} | ${"Item".padEnd(18)} | ${"Qty".padStart(5)} | ${"Amount".padStart(13)}`,
    "------------------------------------------------",
  ];
  for (const [index, item] of receipt.lines.entries()) {
    lines.push(...receiptItemRows(index + 1, item.productName, item.quantity.toLocaleString(), money(item.lineTotal)));
    lines.push("------------------------------------------------");
  }
  lines.push(`Subtotal: ${money(receipt.subtotal)}`);
  if (receipt.discount) lines.push(`Discount: -${money(receipt.discount)}`);
  if (receipt.tax) lines.push(`Tax: ${money(receipt.tax)}`);
  lines.push("\x1BE\x01", `TOTAL: ${money(receipt.total)}`, "\x1BE\x00", `Paid: ${money(receipt.paid)}`);
  if (receipt.balance > 0) lines.push(`Balance due: ${money(receipt.balance)}`);
  for (const payment of receipt.payments) lines.push(`${payment.method.replaceAll("_", " ")}: ${money(payment.amount)}`);
  lines.push("------------------------------------------------", "\x1Ba\x01", wrap(receipt.footer || "Thank you for shopping with us!", 48), "\n\n\n", "\x1DVA0");
  return lines.join("\n");
}

export async function sendEscPosReceipt(printerName: string, receipt: PrintReceipt, duplicate = false) {
  const qz = await connectReceiptPrinter(printerName);
  const config = qz.configs.create(printerName, { encoding: "UTF-8", forceRaw: true });
  await qz.print(config, [{ type: "raw", format: "command", data: formatEscPosReceipt(receipt, duplicate) }]);
}

export function getPrintDeviceId() {
  const key = "oceanic-pos-device-id";
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

export type StoredPrintStation = { id: string; deviceId: string };

export function getStoredPrintStation(): StoredPrintStation | null {
  try {
    const value = window.localStorage.getItem("oceanic-print-station");
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<StoredPrintStation>;
    return typeof parsed.id === "string" && typeof parsed.deviceId === "string" ? { id: parsed.id, deviceId: parsed.deviceId } : null;
  } catch {
    return null;
  }
}

export function storePrintStation(station: StoredPrintStation) {
  window.localStorage.setItem("oceanic-print-station", JSON.stringify(station));
}

export function clearStoredPrintStation() {
  window.localStorage.removeItem("oceanic-print-station");
}
