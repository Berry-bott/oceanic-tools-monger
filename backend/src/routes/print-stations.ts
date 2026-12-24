import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { ApiError } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { writeAudit } from "../lib/audit.js";
import { getCookie, requireAuth, requireRoles, type AuthContext } from "../middleware/auth.js";

export const printStationsRouter = Router();
printStationsRouter.use(requireAuth);

const tokenCookie = (stationId: string) => `oceanic_print_station_${stationId.replaceAll("-", "")}`;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function setStationCookie(request: Request, response: Response, stationId: string, token: string) {
  const secure = request.protocol === "https" || request.get("x-forwarded-proto") === "https";
  const attributes = [`${tokenCookie(stationId)}=${encodeURIComponent(token)}`, "Path=/api/v1", "HttpOnly", "Max-Age=31536000", secure ? "SameSite=None; Secure" : "SameSite=Lax"];
  response.append("Set-Cookie", attributes.join("; "));
}

export async function authorizePrintStation(request: Request, stationId: string, businessId: string, allowPending = false) {
  const token = getCookie(request, tokenCookie(stationId));
  if (!token) throw new ApiError(403, "Register this computer as a print station before printing.", "PRINT_STATION_CREDENTIAL_REQUIRED");
  const station = await prisma.printStation.findFirst({
    where: { id: stationId, businessId, credentialHash: hashToken(token) },
    include: { printer: true, branch: { select: { id: true, name: true } } },
  });
  if (!station || (station.status !== "ACTIVE" && !(allowPending && station.status === "PENDING"))) {
    throw new ApiError(403, "This print station is not active or its registration has been revoked.", "PRINT_STATION_UNAVAILABLE");
  }
  return station;
}

function canAccessBranch(auth: AuthContext, branchId: string) {
  return auth.role === "OWNER" || auth.branchId === branchId;
}

printStationsRouter.get("/", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const requestedBranchId = typeof request.query.branchId === "string" ? request.query.branchId : undefined;
  if (auth.role === "STAFF" && requestedBranchId && requestedBranchId !== auth.branchId) throw new ApiError(403, "You can only view print stations for your assigned branch.", "BRANCH_ACCESS_DENIED");
  const branchId = auth.role === "STAFF" ? auth.branchId ?? "__unassigned__" : requestedBranchId;
  if (branchId && !await prisma.branch.findFirst({ where: { id: branchId, businessId: auth.businessId }, select: { id: true } })) throw new ApiError(404, "Branch not found.", "BRANCH_NOT_FOUND");
  const stations = await prisma.printStation.findMany({
    where: { businessId: auth.businessId, ...(branchId ? { branchId } : {}) },
    select: { id: true, businessId: true, branchId: true, printerId: true, registeredById: true, deviceId: true, name: true, status: true, lastSeenAt: true, lastQzConnected: true, lastPrinterFound: true, registeredAt: true, updatedAt: true, branch: { select: { name: true } }, printer: { select: { id: true, name: true, sharedPath: true, paperWidth: true, isActive: true } }, registeredBy: { select: { name: true } }, printJobs: { where: { status: "SUBMITTED" }, orderBy: { submittedAt: "desc" }, take: 1, select: { submittedAt: true } } },
    orderBy: { registeredAt: "desc" },
  });
  const now = Date.now();
  response.json({ data: stations.map(({ printJobs, lastSeenAt, lastQzConnected, lastPrinterFound, ...station }) => {
    const fresh = Boolean(lastSeenAt && now - lastSeenAt.getTime() <= 90_000);
    const connectionStatus = station.status === "DISABLED" ? "DISABLED" : !fresh ? "OFFLINE" : lastQzConnected && lastPrinterFound ? "ONLINE" : "NEEDS_ATTENTION";
    return { ...station, lastSeenAt, connectionStatus, lastQzConnected, lastPrinterFound, lastSuccessfulSubmissionAt: printJobs[0]?.submittedAt ?? null };
  }) });
});

printStationsRouter.get("/printers", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const branchId = typeof request.query.branchId === "string" ? request.query.branchId : undefined;
  if (auth.role === "STAFF" && branchId && branchId !== auth.branchId) throw new ApiError(403, "You can only view printers for your assigned branch.", "BRANCH_ACCESS_DENIED");
  const printers = await prisma.printer.findMany({ where: { businessId: auth.businessId, isActive: true, ...(auth.role === "STAFF" ? { branchId: auth.branchId ?? "__unassigned__" } : branchId ? { branchId } : {}) }, include: { branch: { select: { name: true } } }, orderBy: [{ branch: { name: "asc" } }, { name: "asc" }] });
  response.json({ data: printers });
});

printStationsRouter.post("/register", requireRoles("OWNER"), async (request, response) => {
  const parsed = z.object({
    deviceId: z.string().trim().min(12).max(120),
    name: z.string().trim().min(2).max(120),
    branchId: z.string().min(1),
    printerName: z.string().trim().min(1).max(180),
    sharedPath: z.string().trim().max(240).optional(),
  }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, "Enter a station name, branch, and printer.", "VALIDATION_ERROR", parsed.error.issues);
  const auth = response.locals.auth as AuthContext;
  const branch = await prisma.branch.findFirst({ where: { id: parsed.data.branchId, businessId: auth.businessId }, select: { id: true } });
  if (!branch) throw new ApiError(404, "Branch not found for this business.", "BRANCH_NOT_FOUND");
  const token = randomBytes(32).toString("base64url");
  const existing = await prisma.printStation.findFirst({ where: { businessId: auth.businessId, deviceId: parsed.data.deviceId } });
  const station = await prisma.$transaction(async (transaction) => {
    const printer = await transaction.printer.upsert({
      where: { businessId_branchId_name: { businessId: auth.businessId, branchId: branch.id, name: parsed.data.printerName } },
      create: { businessId: auth.businessId, branchId: branch.id, name: parsed.data.printerName, sharedPath: parsed.data.sharedPath || parsed.data.printerName },
      update: { isActive: true, sharedPath: parsed.data.sharedPath || parsed.data.printerName },
    });
    const registered = existing
      ? await transaction.printStation.update({ where: { id: existing.id }, data: { branchId: branch.id, printerId: printer.id, registeredById: auth.userId, name: parsed.data.name, credentialHash: hashToken(token), status: "PENDING", lastSeenAt: null, lastQzConnected: false, lastPrinterFound: false } })
      : await transaction.printStation.create({ data: { businessId: auth.businessId, branchId: branch.id, printerId: printer.id, registeredById: auth.userId, deviceId: parsed.data.deviceId, name: parsed.data.name, credentialHash: hashToken(token), status: "PENDING" } });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: existing ? "PRINT_STATION_REGISTRATION_RESTARTED" : "PRINT_STATION_REGISTERED", entityType: "PrintStation", entityId: registered.id, after: { branchId: branch.id, printerId: printer.id, name: parsed.data.name, status: "PENDING" } });
    return registered;
  });
  setStationCookie(request, response, station.id, token);
  response.status(201).json({ data: { id: station.id, name: station.name, status: station.status, branchId: station.branchId, printerId: station.printerId } });
});

printStationsRouter.post("/:stationId/heartbeat", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const parsed = z.object({ qzConnected: z.boolean(), printerFound: z.boolean() }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, "Report QZ Tray and printer availability.", "VALIDATION_ERROR", parsed.error.issues);
  const station = await authorizePrintStation(request, request.params.stationId as string, auth.businessId);
  if (!canAccessBranch(auth, station.branchId)) throw new ApiError(403, "You cannot report status for another branch's print station.", "BRANCH_ACCESS_DENIED");
  const updated = await prisma.printStation.update({ where: { id: station.id }, data: { lastSeenAt: new Date(), lastQzConnected: parsed.data.qzConnected, lastPrinterFound: parsed.data.printerFound } });
  response.json({ data: { id: updated.id, lastSeenAt: updated.lastSeenAt, qzConnected: updated.lastQzConnected, printerFound: updated.lastPrinterFound } });
});

printStationsRouter.post("/:stationId/test", requireRoles("OWNER"), async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const station = await authorizePrintStation(request, request.params.stationId as string, auth.businessId, true);
  const [business, branch] = await Promise.all([
    prisma.business.findUniqueOrThrow({ where: { id: auth.businessId }, select: { name: true, currency: true } }),
    prisma.branch.findUniqueOrThrow({ where: { id: station.branchId }, select: { id: true, name: true, address: true, printSettings: true } }),
  ]);
  const job = await prisma.$transaction(async (transaction) => {
    const created = await transaction.printJob.create({ data: { businessId: auth.businessId, branchId: branch.id, cashierId: auth.userId, deviceId: station.deviceId, printerId: station.printerId, stationId: station.id, printerName: station.printer.name, jobType: "TEST_RECEIPT" } });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: "RECEIPT_TEST_REQUESTED", entityType: "PrintJob", entityId: created.id, after: { branchId: branch.id, stationId: station.id, printerId: station.printerId } });
    return created;
  });
  response.status(201).json({ data: { job, receipt: {
    businessName: business.name, currency: business.currency, branchName: branch.name, branchAddress: branch.address,
    saleId: "TEST", saleNumber: "PRINTER TEST", createdAt: new Date().toISOString(), cashierName: auth.name,
    customerName: null, customerPhone: null, lines: [{ productName: "QZ Tray / ESC-POS connection", sku: "TEST", quantity: 1, unitPrice: 0, lineTotal: 0 }],
    subtotal: 0, discount: 0, tax: 0, total: 0, paid: 0, balance: 0, returned: 0, payments: [], footer: branch.printSettings?.receiptFooter ?? null,
  } } });
});

printStationsRouter.post("/:stationId/activate", requireRoles("OWNER"), async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const station = await authorizePrintStation(request, request.params.stationId as string, auth.businessId, true);
  if (station.status !== "PENDING") throw new ApiError(409, "This print station is not awaiting activation.", "PRINT_STATION_NOT_PENDING");
  const updated = await prisma.$transaction(async (transaction) => {
    const active = await transaction.printStation.update({ where: { id: station.id }, data: { status: "ACTIVE", lastSeenAt: new Date(), lastQzConnected: true, lastPrinterFound: true } });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: "PRINT_STATION_ACTIVATED", entityType: "PrintStation", entityId: active.id, after: { branchId: active.branchId, printerId: active.printerId } });
    return active;
  });
  response.json({ data: { id: updated.id, status: updated.status } });
});

printStationsRouter.patch("/:stationId", requireRoles("OWNER"), async (request, response) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(120).optional(), branchId: z.string().min(1).optional(), printerId: z.string().min(1).optional(), status: z.literal("DISABLED").optional() }).safeParse(request.body);
  if (!parsed.success || !Object.keys(parsed.success ? parsed.data : {}).length) throw new ApiError(400, "Provide a valid station update.", "VALIDATION_ERROR", parsed.success ? undefined : parsed.error.issues);
  const auth = response.locals.auth as AuthContext;
  const station = await prisma.printStation.findFirst({ where: { id: request.params.stationId as string, businessId: auth.businessId } });
  if (!station) throw new ApiError(404, "Print station not found.", "PRINT_STATION_NOT_FOUND");
  const branchId = parsed.data.branchId ?? station.branchId;
  const printerId = parsed.data.printerId ?? station.printerId;
  const [branch, printer] = await Promise.all([
    prisma.branch.findFirst({ where: { id: branchId, businessId: auth.businessId }, select: { id: true } }),
    prisma.printer.findFirst({ where: { id: printerId, businessId: auth.businessId, branchId, isActive: true }, select: { id: true } }),
  ]);
  if (!branch || !printer) throw new ApiError(400, "Choose a printer assigned to the selected branch.", "PRINTER_BRANCH_MISMATCH");
  const updated = await prisma.$transaction(async (transaction) => {
    const value = await transaction.printStation.update({ where: { id: station.id }, data: { ...parsed.data, branchId, printerId, ...(parsed.data.status === "DISABLED" ? { credentialHash: hashToken(randomBytes(32).toString("base64url")) } : {}) } });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: parsed.data.status === "DISABLED" ? "PRINT_STATION_REVOKED" : "PRINT_STATION_UPDATED", entityType: "PrintStation", entityId: value.id, before: { branchId: station.branchId, printerId: station.printerId, status: station.status }, after: { branchId: value.branchId, printerId: value.printerId, status: value.status, name: value.name } });
    return value;
  });
  response.json({ data: { id: updated.id, name: updated.name, status: updated.status, branchId: updated.branchId, printerId: updated.printerId } });
});
