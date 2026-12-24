import { createSign } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { ApiError } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { writeAudit } from "../lib/audit.js";
import { requireAuth, requireRoles, type AuthContext } from "../middleware/auth.js";
import { authorizePrintStation } from "./print-stations.js";

export const printJobsRouter = Router();
printJobsRouter.use(requireAuth);

function branchScope(auth: AuthContext) {
  return auth.role === "STAFF" ? { branchId: auth.branchId ?? "__unassigned__" } : {};
}

function canPrintBranch(auth: AuthContext, branchId: string) {
  return auth.role === "OWNER" || auth.branchId === branchId;
}

printJobsRouter.get("/settings", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const parsed = z.object({ branchId: z.string().optional() }).safeParse(request.query);
  if (!parsed.success) throw new ApiError(400, "Invalid receipt settings branch.", "VALIDATION_ERROR", parsed.error.issues);
  const branchId = auth.role === "STAFF" ? auth.branchId : parsed.data.branchId;
  if (!branchId) throw new ApiError(400, "Select a shop to view receipt settings.", "BRANCH_REQUIRED");
  const branch = await prisma.branch.findFirst({ where: { id: branchId, businessId: auth.businessId } });
  if (!branch) throw new ApiError(404, "Branch not found.", "BRANCH_NOT_FOUND");
  const data = await prisma.branchPrintSettings.upsert({ where: { branchId }, create: { branchId }, update: {} });
  response.json({ data });
});

printJobsRouter.get("/qz-certificate", async (_request, response) => {
  const certificate = process.env.QZ_CERTIFICATE?.replace(/\\n/g, "\n");
  if (!certificate) throw new ApiError(503, "QZ Tray signing certificate is not configured.", "QZ_SIGNING_NOT_CONFIGURED");
  response.type("text/plain").send(certificate);
});

printJobsRouter.post("/qz-sign", async (request, response) => {
  const parsed = z.object({ toSign: z.string().min(1).max(100_000) }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, "Invalid QZ signing request.", "VALIDATION_ERROR", parsed.error.issues);
  const key = process.env.QZ_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!key) throw new ApiError(503, "QZ Tray signing key is not configured.", "QZ_SIGNING_NOT_CONFIGURED");
  const signer = createSign("RSA-SHA512");
  signer.update(parsed.data.toSign);
  signer.end();
  response.type("text/plain").send(signer.sign(key, "base64"));
});

printJobsRouter.patch("/settings", requireRoles("OWNER"), async (request, response) => {
  const parsed = z.object({
    branchId: z.string().min(1),
    receiptPrintingEnabled: z.boolean().optional(),
    automaticReceiptPrinting: z.boolean().optional(),
    receiptPrinterName: z.string().trim().max(180).nullable().optional(),
    receiptFooter: z.string().trim().max(500).nullable().optional(),
  }).safeParse(request.body);
  if (!parsed.success || !Object.keys(parsed.success ? parsed.data : {}).length) throw new ApiError(400, "Provide valid receipt settings.", "VALIDATION_ERROR", parsed.success ? undefined : parsed.error.issues);
  const auth = response.locals.auth as AuthContext;
  if (!await prisma.branch.findFirst({ where: { id: parsed.data.branchId, businessId: auth.businessId } })) throw new ApiError(404, "Branch not found.", "BRANCH_NOT_FOUND");
  const data = await prisma.$transaction(async (transaction) => {
    const { branchId, ...settings } = parsed.data;
    const updated = await transaction.branchPrintSettings.upsert({ where: { branchId }, create: { branchId, ...settings }, update: settings });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: "RECEIPT_SETTINGS_UPDATED", entityType: "Branch", entityId: branchId, after: settings });
    return { receiptPrintingEnabled: updated.receiptPrintingEnabled, automaticReceiptPrinting: updated.automaticReceiptPrinting, receiptPrinterName: updated.receiptPrinterName, receiptFooter: updated.receiptFooter };
  });
  response.json({ data });
});

printJobsRouter.get("/", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const parsed = z.object({ branchId: z.string().optional(), status: z.enum(["QUEUED", "SUBMITTED", "COMPLETED", "FAILED", "CANCELLED", "UNKNOWN"]).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }).safeParse(request.query);
  if (!parsed.success) throw new ApiError(400, "Invalid print history filters.", "VALIDATION_ERROR", parsed.error.issues);
  if (auth.role === "STAFF" && parsed.data.branchId && parsed.data.branchId !== auth.branchId) throw new ApiError(403, "You can only view print jobs for your assigned branch.", "BRANCH_ACCESS_DENIED");
  const data = await prisma.printJob.findMany({
    where: { businessId: auth.businessId, ...branchScope(auth), ...(parsed.data.branchId ? { branchId: parsed.data.branchId } : {}), ...(parsed.data.status ? { status: parsed.data.status } : {}) },
    include: { branch: { select: { name: true } }, cashier: { select: { name: true } }, sale: { select: { number: true } }, station: { select: { name: true } }, printer: { select: { name: true } } },
    orderBy: { requestedAt: "desc" }, take: parsed.data.limit,
  });
  response.json({ data });
});

printJobsRouter.get("/receipts", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const parsed = z.object({
    q: z.string().trim().max(100).optional(),
    branchId: z.string().optional(),
    cashierId: z.string().optional(),
    cashier: z.string().trim().max(120).optional(),
    customer: z.string().trim().max(120).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    amount: z.coerce.number().nonnegative().optional(),
    status: z.enum(["UNPRINTED", "SUBMITTED", "FAILED", "UNKNOWN"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }).safeParse(request.query);
  if (!parsed.success) throw new ApiError(400, "Invalid receipt search filters.", "VALIDATION_ERROR", parsed.error.issues);
  const input = parsed.data;
  if (input.from && input.to && input.from > input.to) throw new ApiError(400, "The start date must be before the end date.", "INVALID_DATE_RANGE");
  if (auth.role === "STAFF" && input.branchId && input.branchId !== auth.branchId) throw new ApiError(403, "You can only search receipts for your assigned branch.", "BRANCH_ACCESS_DENIED");
  if (input.branchId && !await prisma.branch.findFirst({ where: { id: input.branchId, businessId: auth.businessId }, select: { id: true } })) throw new ApiError(404, "Branch not found.", "BRANCH_NOT_FOUND");
  const q = input.q;
  const where = {
    businessId: auth.businessId,
    channel: "POS" as const,
    status: { not: "CANCELLED" as const },
    ...(auth.role === "STAFF" ? { branchId: auth.branchId ?? "__unassigned__" } : input.branchId ? { branchId: input.branchId } : {}),
    ...(input.cashierId ? { userId: input.cashierId } : {}),
    ...(input.cashier ? { user: { is: { name: { contains: input.cashier, mode: "insensitive" as const } } } } : {}),
    ...(input.customer ? { customer: { is: { name: { contains: input.customer, mode: "insensitive" as const } } } } : {}),
    ...(input.from || input.to ? { createdAt: { ...(input.from ? { gte: input.from } : {}), ...(input.to ? { lt: input.to } : {}) } } : {}),
    ...(input.amount !== undefined ? { total: input.amount } : {}),
    ...(q ? { OR: [
      { number: { contains: q, mode: "insensitive" as const } },
      { id: q },
      { customer: { is: { name: { contains: q, mode: "insensitive" as const } } } },
      { customer: { is: { phone: { contains: q } } } },
      { user: { is: { name: { contains: q, mode: "insensitive" as const } } } },
    ] } : {}),
    ...(input.status === "UNPRINTED" ? { printJobs: { none: { jobType: { in: ["SALE_RECEIPT" as const, "REPRINT" as const] }, status: { in: ["SUBMITTED" as const, "COMPLETED" as const] } } } } : {}),
    ...(input.status === "SUBMITTED" ? { printJobs: { some: { status: "SUBMITTED" as const } } } : {}),
    ...(input.status === "FAILED" ? { printJobs: { some: { status: "FAILED" as const } } } : {}),
    ...(input.status === "UNKNOWN" ? { printJobs: { some: { status: "UNKNOWN" as const } } } : {}),
  };
  const [total, sales] = await Promise.all([
    prisma.sale.count({ where }),
    prisma.sale.findMany({ where, include: { business: { select: { currency: true } }, branch: { select: { name: true } }, user: { select: { id: true, name: true } }, customer: { select: { name: true } }, payments: { include: { payment: { select: { status: true } } } }, printJobs: { orderBy: { requestedAt: "desc" }, take: 1, select: { status: true, requestedAt: true, station: { select: { name: true } } } } }, orderBy: input.status === "UNPRINTED" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }], skip: (input.page - 1) * input.limit, take: input.limit }),
  ]);
  response.json({ data: sales.map((sale) => {
    const paid = sale.payments.filter((allocation) => allocation.payment.status === "SUCCEEDED").reduce((sum, allocation) => sum + Number(allocation.amount), 0);
    return { id: sale.id, number: sale.number, branchId: sale.branchId, branchName: sale.branch.name, cashierId: sale.user?.id ?? null, cashierName: sale.user?.name ?? "Staff", customerName: sale.customer?.name ?? null, total: Number(sale.total), currency: sale.business.currency, paymentStatus: paid >= Number(sale.total) ? "PAID" : paid > 0 ? "PARTIALLY PAID" : "UNPAID", createdAt: sale.createdAt, status: sale.printJobs[0]?.status ?? "UNPRINTED", lastPrintRequestedAt: sale.printJobs[0]?.requestedAt ?? null, lastStationName: sale.printJobs[0]?.station?.name ?? null };
  }), pagination: { page: input.page, limit: input.limit, total, pages: Math.ceil(total / input.limit) } });
});

printJobsRouter.get("/receipts/:saleId", async (request, response) => {
  const auth = response.locals.auth as AuthContext;
  const sale = await prisma.sale.findFirst({
    where: { id: request.params.saleId as string, businessId: auth.businessId, ...branchScope(auth), channel: "POS", status: { not: "CANCELLED" } },
    include: { business: { select: { name: true, currency: true } }, branch: { select: { name: true, address: true, printSettings: true } }, user: { select: { name: true } }, customer: { select: { name: true, phone: true } }, lines: { select: { productName: true, sku: true, quantity: true, unitPrice: true, lineTotal: true } }, payments: { include: { payment: { select: { method: true, status: true, amount: true, reference: true, paidAt: true } } } }, returns: { select: { total: true } }, printJobs: { orderBy: { requestedAt: "desc" }, take: 20, include: { cashier: { select: { name: true } }, station: { select: { name: true } } } } },
  });
  if (!sale) throw new ApiError(404, "No completed receipt was found for this branch.", "SALE_NOT_FOUND");
  response.json({ data: { receipt: buildReceipt(sale), printHistory: sale.printJobs.map((job) => ({ id: job.id, status: job.status, jobType: job.jobType, requestedAt: job.requestedAt, cashierName: job.cashier.name, stationName: job.station?.name ?? null, errorMessage: job.errorMessage })) } });
});

printJobsRouter.post("/sales/:saleId", async (request, response) => {
  const parsed = z.object({ stationId: z.string().uuid(), jobType: z.enum(["SALE_RECEIPT", "REPRINT"]).default("SALE_RECEIPT"), reprintReason: z.string().trim().max(500).optional() }).safeParse(request.body);
  const key = request.get("Idempotency-Key")?.trim();
  if (!parsed.success || !key || key.length > 120) throw new ApiError(400, "A registered station and idempotency key are required.", "VALIDATION_ERROR", parsed.success ? undefined : parsed.error.issues);
  if (parsed.data.jobType === "REPRINT" && !parsed.data.reprintReason) throw new ApiError(400, "Enter a reason for reprinting this receipt.", "REPRINT_REASON_REQUIRED");
  const auth = response.locals.auth as AuthContext;
  const station = await authorizePrintStation(request, parsed.data.stationId, auth.businessId);
  if (!canPrintBranch(auth, station.branchId)) throw new ApiError(403, "You cannot use a print station assigned to another branch.", "BRANCH_ACCESS_DENIED");
  const sale = await prisma.sale.findFirst({
    where: { id: request.params.saleId as string, businessId: auth.businessId, ...branchScope(auth), status: { not: "CANCELLED" }, channel: "POS" },
    include: {
      business: { select: { name: true, currency: true } },
      branch: { select: { name: true, address: true, printSettings: true } }, user: { select: { name: true } }, customer: { select: { name: true, phone: true } },
      lines: { select: { productName: true, sku: true, quantity: true, unitPrice: true, lineTotal: true } },
      payments: { include: { payment: { select: { method: true, status: true, amount: true, reference: true, paidAt: true } } } },
      returns: { select: { total: true } },
    },
  });
  if (!sale) throw new ApiError(404, "Completed sale not found for this branch.", "SALE_NOT_FOUND");
  if (sale.branchId !== station.branchId) throw new ApiError(403, "This station cannot print receipts for another branch.", "BRANCH_ACCESS_DENIED");
  if (sale.branch.printSettings && !sale.branch.printSettings.receiptPrintingEnabled) throw new ApiError(409, "Receipt printing is disabled for this shop.", "RECEIPT_PRINTING_DISABLED");
  const printerName = station.printer.name;
  if (!station.printer.isActive) throw new ApiError(409, "The printer assigned to this station is disabled.", "PRINTER_NOT_CONFIGURED");
  const prior = await prisma.printJob.findUnique({ where: { businessId_idempotencyKey: { businessId: auth.businessId, idempotencyKey: key } } });
  if (prior) {
    if (prior.saleId !== sale.id) throw new ApiError(409, "This request key was already used for another sale.", "PRINT_JOB_KEY_CONFLICT");
    return response.json({ data: { job: prior, receipt: buildReceipt(sale) }, replayed: true });
  }
  const job = await prisma.$transaction(async (transaction) => {
    const created = await transaction.printJob.create({ data: {
      businessId: auth.businessId, branchId: sale.branchId, saleId: sale.id, cashierId: auth.userId,
      deviceId: station.deviceId, printerId: station.printerId, stationId: station.id, printerName, jobType: parsed.data.jobType, reprintReason: parsed.data.reprintReason, idempotencyKey: key,
    } });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: parsed.data.jobType === "REPRINT" ? "RECEIPT_REPRINT_REQUESTED" : "RECEIPT_PRINT_REQUESTED", entityType: "PrintJob", entityId: created.id, after: { saleId: sale.id, saleNumber: sale.number, printerName, deviceId: station.deviceId, stationId: station.id, printerId: station.printerId }, reason: parsed.data.reprintReason });
    return created;
  });
  response.status(201).json({ data: { job, receipt: buildReceipt(sale) } });
});

printJobsRouter.patch("/:jobId/status", async (request, response) => {
  const parsed = z.object({ stationId: z.string().uuid(), status: z.enum(["SUBMITTED", "FAILED", "CANCELLED", "UNKNOWN"]), errorMessage: z.string().trim().max(1000).optional() }).safeParse(request.body);
  if (!parsed.success) throw new ApiError(400, "Provide a valid print status.", "VALIDATION_ERROR", parsed.error.issues);
  const auth = response.locals.auth as AuthContext;
  const station = await authorizePrintStation(request, parsed.data.stationId, auth.businessId, true);
  const job = await prisma.printJob.findFirst({ where: { id: request.params.jobId as string, businessId: auth.businessId, ...branchScope(auth) } });
  if (!job || job.stationId !== station.id) throw new ApiError(404, "Print job not found for this station.", "PRINT_JOB_NOT_FOUND");
  if (station.status !== "ACTIVE" && job.jobType !== "TEST_RECEIPT") throw new ApiError(403, "Only a test print is allowed before station activation.", "PRINT_STATION_UNAVAILABLE");
  const transitionAllowed = job.status === "QUEUED" || (job.status === "UNKNOWN" && ["SUBMITTED", "FAILED", "CANCELLED"].includes(parsed.data.status)) || (job.status === "FAILED" && ["SUBMITTED", "UNKNOWN"].includes(parsed.data.status));
  if (!transitionAllowed) throw new ApiError(409, "This print job can no longer change to that status.", "INVALID_PRINT_JOB_TRANSITION");
  const data = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.printJob.update({ where: { id: job.id }, data: {
      status: parsed.data.status,
      errorMessage: parsed.data.status === "FAILED" || parsed.data.status === "UNKNOWN" ? parsed.data.errorMessage ?? null : null,
      submittedAt: parsed.data.status === "SUBMITTED" ? new Date() : job.submittedAt,
      attemptCount: parsed.data.status === "SUBMITTED" ? { increment: 1 } : undefined,
    } });
    await writeAudit(transaction, { businessId: auth.businessId, userId: auth.userId, action: "RECEIPT_PRINT_STATUS_UPDATED", entityType: "PrintJob", entityId: updated.id, before: { status: job.status }, after: { status: updated.status, errorMessage: updated.errorMessage } });
    return updated;
  });
  response.json({ data });
});

function buildReceipt(sale: {
  id: string; number: string; createdAt: Date; subtotal: unknown; discount: unknown; tax: unknown; total: unknown; business: { name: string; currency: string };
  branch: { name: string; address: string | null; printSettings: { receiptFooter: string | null } | null }; user: { name: string } | null; customer: { name: string; phone: string | null } | null;
  lines: { productName: string; sku: string; quantity: unknown; unitPrice: unknown; lineTotal: unknown }[];
  payments: { amount: unknown; payment: { method: string; status: string; amount: unknown; reference: string; paidAt: Date | null } }[]; returns: { total: unknown }[];
}) {
  const successfulPayments = sale.payments.filter((allocation) => allocation.payment.status === "SUCCEEDED");
  const paid = successfulPayments.reduce((sum, allocation) => sum + Number(allocation.amount), 0);
  return {
    businessName: sale.business.name, currency: sale.business.currency, branchName: sale.branch.name, branchAddress: sale.branch.address,
    saleId: sale.id, saleNumber: sale.number, createdAt: sale.createdAt.toISOString(), cashierName: sale.user?.name ?? "Staff",
    customerName: sale.customer?.name ?? null, customerPhone: sale.customer?.phone ?? null,
    lines: sale.lines.map((line) => ({ ...line, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice), lineTotal: Number(line.lineTotal) })),
    subtotal: Number(sale.subtotal), discount: Number(sale.discount), tax: Number(sale.tax), total: Number(sale.total), paid,
    balance: Math.max(0, Number(sale.total) - paid), returned: sale.returns.reduce((sum, row) => sum + Number(row.total), 0),
    payments: successfulPayments.map(({ amount, payment }) => ({ amount: Number(amount), method: payment.method, reference: payment.reference })),
    footer: sale.branch.printSettings?.receiptFooter ?? null,
  };
}
