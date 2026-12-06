import { Router, Response } from 'express';
import { randomUUID } from 'node:crypto';
import prisma from '../db.js';
import { authenticateToken, requireModuleAccess, recordAudit, AuthenticatedRequest } from '../auth.js';
import { calculateDeliveryAmounts, validateDeliveryQuantities } from '../delivery-calculations.js';

const router = Router();

class DeliveryWorkflowError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

// GET /api/delivery-runs
router.get('/', authenticateToken, requireModuleAccess('orders-delivery', 'sales-reports'), async (req, res: Response) => {
  const { status, route, area, date } = req.query;
  try {
    const where: any = {};
    if (status && status !== 'all') {
      where.status = String(status);
    }
    if (route && route !== 'all') {
      where.route = String(route);
    }
    if (area && area !== 'all') where.area = String(area);
    if (date) {
      const d = new Date(String(date));
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      where.deliveryDate = { gte: start, lte: end };
    }

    const runs = await prisma.deliveryRun.findMany({
      where,
      include: {
        stops: {
          include: {
            items: true,
            customer: { select: { currentBalance: true, ownerName: true, contact: true, address: true, area: true, subArea: true, purok: true } },
            invoice: {
              include: { payments: true },
            },
          },
          orderBy: { stopOrder: 'asc' },
        },
        reconciliation: true,
      },
      orderBy: { deliveryDate: 'desc' },
    });

    res.json(runs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/delivery-runs/:id
router.get('/:id', authenticateToken, requireModuleAccess('orders-delivery', 'sales-reports'), async (req, res: Response) => {
  const { id } = req.params;
  try {
    const run = await prisma.deliveryRun.findUnique({
      where: { id },
      include: {
        stops: {
          include: {
            items: true,
            customer: { select: { currentBalance: true, ownerName: true, contact: true, address: true, area: true, subArea: true, purok: true } },
            invoice: {
              include: { payments: true },
            },
          },
          orderBy: { stopOrder: 'asc' },
        },
        reconciliation: true,
      },
    });

    if (!run) {
      return res.status(404).json({ error: 'Delivery run not found.' });
    }

    // Consolidated picking totals for warehouse crew
    const pickingMap = new Map<string, {
      productId: string;
      productName: string;
      totalLoadedQty: number;
      availableStock: number;
      isShort: boolean;
    }>();

    for (const stop of run.stops) {
      for (const item of stop.items) {
        if (!pickingMap.has(item.productId)) {
          const prod = await prisma.product.findUnique({ where: { id: item.productId } });
          const avail = prod ? Math.max(0, prod.stock - prod.reservedStock) : 0;
          pickingMap.set(item.productId, {
            productId: item.productId,
            productName: item.productName,
            totalLoadedQty: 0,
            availableStock: avail,
            isShort: false,
          });
        }
        const record = pickingMap.get(item.productId)!;
        record.totalLoadedQty += item.loadedQty;
        record.isShort = record.totalLoadedQty > record.availableStock;
      }
    }

    const pickingList = Array.from(pickingMap.values());

    res.json({
      run,
      pickingList,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/delivery-runs (Prepare & Load run)
router.post('/', authenticateToken, requireModuleAccess('orders-delivery'), async (req: AuthenticatedRequest, res: Response) => {
  const { route, area, deliveryDate, vehicle, driver, loader1, loader2, helper, collector, bookingIds, notes } = req.body;
  try {
    const deliveryArea = area || route;
    if (!deliveryArea || !driver || !loader1 || !loader2 || !bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
      return res.status(400).json({
        error: 'Area, driver, two loaders, and at least one booking are required to prepare a delivery run.',
      });
    }

    const bookings = await prisma.booking.findMany({
      where: { id: { in: bookingIds }, area: deliveryArea, status: 'Booked' },
      include: { items: true, customer: true },
    });

    if (bookings.length !== new Set(bookingIds).size) {
      return res.status(400).json({ error: 'Every selected booking must still be unassigned and belong to the selected area.' });
    }

    const runId = `RUN-${Date.now().toString().slice(-6)}`;
    const runNumber = `RUN-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

    const stopsData: any[] = [];
    let stopIndex = 1;

    for (const b of bookings) {
      const deliveryItems = b.items.map((it) => ({
        productId: it.productId,
        productName: it.productName,
        category: it.category,
        orderedQty: it.quantity,
        loadedQty: it.quantity,
        acceptedQty: it.quantity, // Default to ordered, updated upon delivery
        missingQty: 0,
        boRefusedQty: 0,
        intactReturnedQty: 0,
        unitPrice: it.unitPrice,
      }));

      stopsData.push({
        bookingId: b.id,
        customerId: b.customerId,
        storeName: b.storeName,
        stopOrder: stopIndex++,
        status: 'Pending',
        items: {
          create: deliveryItems,
        },
      });
    }

    const [run] = await prisma.$transaction([
      prisma.deliveryRun.create({
        data: {
          id: runId,
          runNumber,
          route: deliveryArea,
          area: deliveryArea,
          deliveryDate: deliveryDate ? new Date(deliveryDate) : new Date(),
          vehicle: vehicle || 'Bongo Refrigerated Van',
          driver: driver.trim(),
          loader1: loader1.trim(),
          loader2: loader2.trim(),
          helper: helper ? helper.trim() : null,
          collector: collector ? collector.trim() : driver.trim(),
          status: 'Prepared',
          notes: notes || null,
          stops: { create: stopsData },
        },
        include: { stops: { include: { items: true } } },
      }),
      prisma.booking.updateMany({ where: { id: { in: bookingIds }, status: 'Booked', area: deliveryArea }, data: { status: 'Prepared' } }),
    ]);

    await recordAudit('Prepare Delivery Run', 'Prepare & Load', req.user?.name || 'Staff', {
      runNumber,
      route: deliveryArea,
      stopsCount: bookings.length,
    });

    res.status(201).json(run);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/delivery-runs/:id/dispatch (Check stock & dispatch vehicle)
router.post('/:id/dispatch', authenticateToken, requireModuleAccess('orders-delivery'), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  try {
    const run = await prisma.deliveryRun.findUnique({
      where: { id },
      include: {
        stops: { include: { items: true } },
      },
    });

    if (!run) {
      return res.status(404).json({ error: 'Delivery run not found.' });
    }

    if (run.status !== 'Prepared') {
      return res.status(409).json({ error: `Only a prepared run can be dispatched (current status: ${run.status}).` });
    }

    // Consolidated required quantities
    const neededMap = new Map<string, number>();
    for (const stop of run.stops) {
      for (const item of stop.items) {
        neededMap.set(item.productId, (neededMap.get(item.productId) || 0) + item.loadedQty);
      }
    }

    // Fetch all needed products outside the transaction so the write phase can
    // use a batch $transaction([...]), which is compatible with both PgBouncer
    // transaction pooling (port 6543) and direct connections (port 5432).
    const productIds = Array.from(neededMap.keys());
    const fetchedProducts = productIds.length
      ? await prisma.product.findMany({ where: { id: { in: productIds } } })
      : [];
    const productMap = new Map(fetchedProducts.map((p: any) => [p.id, p]));

    // Check stock sufficiency and prepare updates + ledger entries
    const shortages: { productId: string; productName: string; needed: number; available: number }[] = [];
    const productUpdates: { id: string; neededQty: number }[] = [];
    const ledgerEntries: any[] = [];

    for (const [prodId, neededQty] of neededMap.entries()) {
      const product = productMap.get(prodId);
      if (!product) {
        shortages.push({
          productId: prodId,
          productName: prodId,
          needed: neededQty,
          available: 0,
        });
        continue;
      }
      const available = Math.max(0, Number(product.stock) - Number(product.reservedStock));
      if (neededQty > available) {
        shortages.push({
          productId: prodId,
          productName: product.name,
          needed: neededQty,
          available,
        });
        continue;
      }
      if (neededQty > 0) {
        productUpdates.push({ id: prodId, neededQty });
        ledgerEntries.push({
          productId: prodId,
          productName: product.name,
          category: product.category,
          movementType: 'Delivery Reservation',
          changeQty: -neededQty,
          runningSaleable: Math.max(0, Number(product.stock) - (Number(product.reservedStock) + neededQty)),
          runningQuarantine: Number(product.quarantineStock) || 0,
          reference: run.runNumber,
          staffName: req.user?.name || 'Staff',
          notes: `Dispatched in delivery van (Trip: ${run.runNumber})`,
        });
      }
    }

    if (shortages.length > 0) {
      const summary = shortages
        .map((s) => `${s.productName} (need ${s.needed}, available ${s.available})`)
        .join('; ');
      return res.status(400).json({
        error: `Dispatch blocked — insufficient available stock for: ${summary}`,
        shortages,
      });
    }

    const bookingIds = [...new Set(run.stops.map((s) => s.bookingId).filter(Boolean))];
    const dispatchedAt = new Date();
    const writeBatch: any[] = productUpdates.map((u) =>
      prisma.product.update({
        where: { id: u.id },
        data: { reservedStock: { increment: u.neededQty } },
      }),
    );
    if (ledgerEntries.length) {
      writeBatch.push(prisma.inventoryLedger.createMany({ data: ledgerEntries }));
    }
    const runUpdateIndex = writeBatch.length;
    writeBatch.push(
      prisma.deliveryRun.update({
        where: { id, status: 'Prepared' },
        data: { status: 'In Transit', dispatchedAt },
      }),
    );
    if (bookingIds.length) {
      writeBatch.push(
        prisma.booking.updateMany({
          where: { id: { in: bookingIds } },
          data: { status: 'In Transit' },
        }),
      );
    }

    const batchResults = await prisma.$transaction(writeBatch);
    const updatedRun = batchResults[runUpdateIndex];

    await recordAudit('Dispatch Delivery Run', 'Delivery', req.user?.name || 'Staff', {
      runNumber: run.runNumber,
      shortagesChecked: shortages.length,
    });

    res.json({ success: true, run: updatedRun });
  } catch (err: any) {
    if (err?.code === 'P2025') {
      return res.status(409).json({ error: 'Only a prepared run can be dispatched (it may have already been dispatched).' });
    }
    res.status(500).json({ error: err.message });
  }
});

// POST /api/delivery-stops/:stopId/fail (Record failed / backload stop)
router.post('/stops/:stopId/fail', authenticateToken, requireModuleAccess('orders-delivery'), async (req: AuthenticatedRequest, res: Response) => {
  const { stopId } = req.params;
  const reason = String(req.body.reason || '').trim();
  if (!reason) return res.status(400).json({ error: 'Enter why this store could not receive the delivery.' });
  try {
    const now = new Date();
    const stop = await prisma.deliveryStop.findUnique({ where: { id: stopId }, include: { items: true, deliveryRun: true } });
    if (!stop) throw new DeliveryWorkflowError(404, 'Delivery stop not found.');
    if (stop.deliveryRun.status !== 'In Transit') throw new DeliveryWorkflowError(409, 'Backloads can only be recorded for a dispatched run.');
    if (stop.status !== 'Pending' && stop.status !== 'In Progress') {
      throw new DeliveryWorkflowError(409, `This stop has already been recorded as ${stop.status}.`);
    }

    const otherPendingCount = await prisma.deliveryStop.count({
      where: { deliveryRunId: stop.deliveryRunId, id: { not: stopId }, status: { in: ['Pending', 'In Progress'] } },
    });

    // Use batch $transaction([...]) for PgBouncer (port 6543) compatibility.
    const writeBatch: any[] = stop.items.map((item) =>
      prisma.deliveryItem.update({
        where: { id: item.id },
        data: { acceptedQty: 0, missingQty: 0, boRefusedQty: 0, intactReturnedQty: item.loadedQty },
      }),
    );
    const stopUpdateIndex = writeBatch.length;
    writeBatch.push(
      prisma.deliveryStop.update({
        where: { id: stopId, status: stop.status },
        data: { status: 'Failed', notes: reason, deliveredAt: now },
        include: { items: true },
      }),
    );
    writeBatch.push(
      prisma.booking.update({
        where: { id: stop.bookingId },
        data: { status: 'Backload' },
      }),
    );
    if (otherPendingCount === 0) {
      writeBatch.push(
        prisma.deliveryRun.update({
          where: { id: stop.deliveryRunId },
          data: { status: 'Delivered', completedAt: now },
        }),
      );
    }

    const batchResults = await prisma.$transaction(writeBatch);
    const failedStop = batchResults[stopUpdateIndex];

    // Safety check in case two stops on the same run finished concurrently.
    const remainingAfter = await prisma.deliveryStop.count({
      where: { deliveryRunId: stop.deliveryRunId, status: { in: ['Pending', 'In Progress'] } },
    });
    if (remainingAfter === 0) {
      await prisma.deliveryRun.updateMany({
        where: { id: stop.deliveryRunId, status: 'In Transit' },
        data: { status: 'Delivered', completedAt: now },
      });
    }

    await recordAudit('Delivery Failed / Backload', 'Delivery', req.user?.name || 'Staff', { stopId, reason });
    res.json({ success: true, stop: failedStop, backloadUnits: failedStop.items.reduce((sum: number, item: any) => sum + item.intactReturnedQty, 0) });
  } catch (err: any) {
    if (err instanceof DeliveryWorkflowError) return res.status(err.statusCode).json({ error: err.message });
    if (err?.code === 'P2025') return res.status(409).json({ error: 'This delivery stop has already been recorded or modified.' });
    console.error('Failed to record delivery backload:', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/stops/:stopId/record', authenticateToken, requireModuleAccess('orders-delivery'), async (req: AuthenticatedRequest, res: Response) => {
  const { stopId } = req.params;
  const {
    items: deliveredLines,
    recipientName,
    paymentMethod = 'Cash',
    amountPaid = 0,
    paymentReference,
    bankName,
    checkDate,
    notes,
    shortDeductionAmount: submittedShortDeduction = 0,
    boAmount: submittedBoAmount,
  } = req.body;

  try {
    const recipient = typeof recipientName === 'string' ? recipientName.trim() : '';
    if (!recipient) throw new DeliveryWorkflowError(400, 'Enter who received the delivery.');
    const paid = amountPaid === undefined || amountPaid === null || amountPaid === '' ? 0 : Number(amountPaid);
    if (!Number.isFinite(paid) || paid < 0 || Math.round(paid * 100) !== paid * 100) {
      throw new DeliveryWorkflowError(400, 'Amount collected must be a nonnegative amount with no more than two decimal places.');
    }
    const resolvedMethod = ['Cash', 'GCash', 'Check', 'Bank Transfer'].includes(paymentMethod) ? paymentMethod : 'Cash';
    const reference = typeof paymentReference === 'string' ? paymentReference.trim() : '';
    const bank = typeof bankName === 'string' ? bankName.trim() : '';
    const checkDateValue = typeof checkDate === 'string' ? checkDate.trim() : '';
    if (paid > 0 && resolvedMethod !== 'Cash' && !reference) {
      throw new DeliveryWorkflowError(400, `Enter the ${resolvedMethod} payment reference.`);
    }
    if (paid > 0 && resolvedMethod === 'Check'
      && (!bank || !checkDateValue || !Number.isFinite(new Date(checkDateValue).getTime()))) {
      throw new DeliveryWorkflowError(400, 'Enter the bank name and a valid check date.');
    }
    const shortDeduction = Number(submittedShortDeduction ?? 0);
    const isValidMoney = (value: number) => Number.isFinite(value) && value >= 0 && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
    if (!isValidMoney(shortDeduction)) {
      throw new DeliveryWorkflowError(400, 'Short total must be a non-negative amount with up to two decimal places.');
    }

    let directBoAmount: number | undefined = undefined;
    if (submittedBoAmount !== undefined && submittedBoAmount !== null && submittedBoAmount !== '') {
      const parsedBo = Number(submittedBoAmount);
      if (!isValidMoney(parsedBo)) {
        throw new DeliveryWorkflowError(400, 'Total BO amount must be a non-negative amount with up to two decimal places.');
      }
      directBoAmount = parsedBo;
    }

    if (!Array.isArray(deliveredLines)) {
      return res.status(400).json({ error: 'Enter delivery results for every loaded product.' });
    }

    const stop = await prisma.deliveryStop.findUnique({
      where: { id: stopId },
      include: { deliveryRun: true, items: true, invoice: true },
    });
    if (!stop) throw new DeliveryWorkflowError(404, 'Delivery stop not found.');
    if (stop.deliveryRun.status !== 'In Transit') {
      throw new DeliveryWorkflowError(409, 'Delivery results can only be recorded for a dispatched run.');
    }
    if (stop.status !== 'Pending' && stop.status !== 'In Progress') {
      throw new DeliveryWorkflowError(409, `This stop has already been recorded as ${stop.status}.`);
    }
    if (stop.invoice) throw new DeliveryWorkflowError(409, 'This stop already has an invoice and cannot be recorded again.');
    if (deliveredLines.length !== stop.items.length) {
      throw new DeliveryWorkflowError(400, 'Enter delivery results for every loaded product.');
    }

    const customer = await prisma.customer.findUnique({ where: { id: stop.customerId } });
    if (!customer) throw new DeliveryWorkflowError(404, 'Customer not found.');

    const submittedLines = new Map<string, any>();
    for (const line of deliveredLines) {
      const itemId = String(line?.id || line?.deliveryItemId || line?.productId || '');
      if (!itemId || submittedLines.has(itemId)) {
        throw new DeliveryWorkflowError(400, 'Each loaded product must be recorded exactly once.');
      }
      submittedLines.set(itemId, line);
    }

    const itemUpdates: { id: string; acceptedQty: number; boRefusedQty: number; intactReturnedQty: number; notes: string | null }[] = [];
    const boDiscrepanciesToCreate: any[] = [];
    const amountLines: { acceptedQty: number; boRefusedQty: number; unitPrice: number }[] = [];
    let grossDeliveryAmount = 0;
    let intactReturnDeductionAmount = 0;

    for (const existingItem of stop.items) {
      const line = submittedLines.get(existingItem.id) || submittedLines.get(existingItem.productId);
      if (!line) throw new DeliveryWorkflowError(400, 'Each loaded product must be recorded exactly once.');

      const quantities = {
        acceptedQty: line.acceptedQty,
        boRefusedQty: line.boRefusedQty ?? 0,
      };
      const quantityError = validateDeliveryQuantities(existingItem.productName, existingItem.loadedQty, quantities);
      if (quantityError) throw new DeliveryWorkflowError(400, quantityError);

      const acceptedQty = quantities.acceptedQty as number;
      const boRefusedQty = Number(quantities.boRefusedQty ?? 0);
      const intactReturnedQty = existingItem.loadedQty - acceptedQty;
      const unitPrice = Number(existingItem.unitPrice);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new DeliveryWorkflowError(400, `The catalog price for ${existingItem.productName} is invalid.`);
      }

      itemUpdates.push({
        id: existingItem.id,
        acceptedQty,
        boRefusedQty,
        intactReturnedQty,
        notes: typeof line.notes === 'string' ? line.notes.trim() || null : null,
      });
      amountLines.push({ acceptedQty, boRefusedQty, unitPrice });
      grossDeliveryAmount += existingItem.loadedQty * unitPrice;
      intactReturnDeductionAmount += intactReturnedQty * unitPrice;

      if (directBoAmount === undefined && boRefusedQty > 0) {
        const boCredit = Number((boRefusedQty * unitPrice).toFixed(2));
        boDiscrepanciesToCreate.push({
          id: `BO-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          customerId: customer.id,
          deliveryRef: stop.deliveryRun.runNumber,
          storeName: stop.storeName,
          productId: existingItem.productId,
          productName: existingItem.productName,
          category: existingItem.category || 'Unspecified',
          quantity: boRefusedQty,
          unitPrice,
          totalDeduction: boCredit,
          reason: `BO/melted refused by ${stop.storeName} and brought back in van`,
          reportedBy: stop.deliveryRun.collector || req.user?.name || 'Collector',
          disposition: 'Refunded',
          dispositionBy: 'SELECTA',
          dispositionAt: new Date(),
          notes: `BO damaged goods deduction of ₱${boCredit.toFixed(2)} was applied to the delivery bill for run ${stop.deliveryRun.runNumber}.`,
        });
      }
    }

    if (submittedLines.size !== stop.items.length) {
      throw new DeliveryWorkflowError(400, 'A submitted product does not belong to this delivery stop.');
    }

    const totals = calculateDeliveryAmounts(
      amountLines,
      Number(customer.currentBalance) || 0,
      resolvedMethod,
      paid,
      shortDeduction,
      directBoAmount,
    );

    if (totals.boDeductionAmount > totals.productBillAmount) {
      throw new DeliveryWorkflowError(400, 'The total BO amount cannot exceed the gross product bill.');
    }
    if (shortDeduction > Math.max(0, totals.productBillAmount - totals.boDeductionAmount)) {
      throw new DeliveryWorkflowError(400, 'The short total cannot exceed the product bill after BO deductions.');
    }
    if (paid > totals.totalAmountDue) {
      throw new DeliveryWorkflowError(400, 'Amount collected cannot exceed the delivery bill plus the previous balance.');
    }
    if (paid > 0 && reference) {
      const duplicatePayment = await prisma.paymentTransaction.findFirst({ where: { referenceNumber: reference } });
      if (duplicatePayment) throw new DeliveryWorkflowError(409, `Payment reference "${reference}" was already recorded previously.`);
    }

    // If direct whole BO amount was entered, record discrepancy record
    if (directBoAmount !== undefined && directBoAmount > 0) {
      boDiscrepanciesToCreate.push({
        id: `BO-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`,
        customerId: customer.id,
        deliveryRef: stop.deliveryRun.runNumber,
        storeName: stop.storeName,
        productId: stop.items[0]?.productId || 'BO-TOTAL',
        productName: stop.items.length === 1 ? stop.items[0].productName : 'Bad Order (Total BO Returned)',
        category: stop.items[0]?.category || 'General',
        quantity: 1,
        unitPrice: directBoAmount,
        totalDeduction: directBoAmount,
        reason: `Total BO deduction of ₱${directBoAmount.toFixed(2)} applied for ${stop.storeName} on run ${stop.deliveryRun.runNumber}`,
        reportedBy: stop.deliveryRun.collector || req.user?.name || 'Collector',
        disposition: 'Refunded',
        dispositionBy: 'SELECTA',
        dispositionAt: new Date(),
        notes: `Total BO amount of ₱${directBoAmount.toFixed(2)} deducted from bill for run ${stop.deliveryRun.runNumber}.`,
      });
    }

    const otherPendingCount = await prisma.deliveryStop.count({
      where: { deliveryRunId: stop.deliveryRunId, id: { not: stop.id }, status: { in: ['Pending', 'In Progress'] } },
    });

    const now = new Date();
    // Batch transaction — compatible with both PgBouncer (port 6543) and direct connections (port 5432).
    const writeBatch: any[] = itemUpdates.map((itemUpdate) =>
      prisma.deliveryItem.update({
        where: { id: itemUpdate.id },
        data: {
          acceptedQty: itemUpdate.acceptedQty,
          missingQty: 0,
          boRefusedQty: itemUpdate.boRefusedQty,
          intactReturnedQty: itemUpdate.intactReturnedQty,
          notes: itemUpdate.notes,
        },
      }),
    );
    if (boDiscrepanciesToCreate.length) {
      writeBatch.push(prisma.boDiscrepancy.createMany({ data: boDiscrepanciesToCreate }));
    }
    const invoiceIndex = writeBatch.length;
    writeBatch.push(
      prisma.customerInvoice.create({
        data: {
          invoiceNumber: `OR-${stop.storeName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'INV'}-${randomUUID().slice(0, 8).toUpperCase()}`,
          deliveryStopId: stop.id,
          customerId: stop.customerId,
          storeName: stop.storeName,
          invoiceDate: now,
          grossDeliveryAmount: Number(grossDeliveryAmount.toFixed(2)),
          billableProductAmount: totals.productBillAmount,
          boDeductionAmount: totals.boDeductionAmount,
          shortDeductionAmount: Number(shortDeduction.toFixed(2)),
          intactReturnDeductionAmount: Number(intactReturnDeductionAmount.toFixed(2)),
          otherCharges: 0,
          approvedDiscounts: 0,
          priorBalance: totals.previousBalance,
          netAmountDue: totals.totalAmountDue,
          totalPaid: totals.clearedPaymentAmount,
          balanceRemaining: totals.balanceRemaining,
          paymentStatus: totals.paymentStatus,
          collectorName: stop.deliveryRun.collector,
          customerSignature: recipient,
          notes: typeof notes === 'string' ? notes.trim() || null : null,
          ...(paid > 0
            ? {
                payments: {
                  create: {
                    customerId: stop.customerId,
                    amount: paid,
                    paymentMethod: resolvedMethod,
                    referenceNumber: reference || null,
                    bankName: bank || null,
                    checkDate: resolvedMethod === 'Check' ? new Date(checkDateValue) : null,
                    checkStatus: resolvedMethod === 'Check' ? 'Pending' : 'Cleared',
                    collectedBy: stop.deliveryRun.collector || req.user?.name || 'Collector',
                    notes: `Collected during delivery stop at ${stop.storeName}`,
                  },
                },
              }
            : {}),
        },
        include: { payments: true },
      }),
    );
    writeBatch.push(
      prisma.customer.update({
        where: { id: stop.customerId },
        data: { currentBalance: totals.balanceRemaining },
      }),
    );
    const stopUpdateIndex = writeBatch.length;
    writeBatch.push(
      prisma.deliveryStop.update({
        where: { id: stop.id, status: stop.status },
        data: {
          status: 'Delivered',
          recipientName: recipient,
          deliveredAt: now,
          notes: typeof notes === 'string' ? notes.trim() || null : null,
        },
        include: { items: true, invoice: { include: { payments: true } } },
      }),
    );
    writeBatch.push(
      prisma.booking.update({
        where: { id: stop.bookingId },
        data: { status: 'Delivered' },
      }),
    );
    if (otherPendingCount === 0) {
      writeBatch.push(
        prisma.deliveryRun.update({
          where: { id: stop.deliveryRunId },
          data: { status: 'Delivered', completedAt: now },
        }),
      );
    }

    const batchResults = await prisma.$transaction(writeBatch);
    const invoice = batchResults[invoiceIndex];
    const updatedStop = batchResults[stopUpdateIndex];

    // Safety check in case two stops on the same run finished concurrently.
    const remainingAfter = await prisma.deliveryStop.count({
      where: { deliveryRunId: stop.deliveryRunId, status: { in: ['Pending', 'In Progress'] } },
    });
    if (remainingAfter === 0) {
      await prisma.deliveryRun.updateMany({
        where: { id: stop.deliveryRunId, status: 'In Transit' },
        data: { status: 'Delivered', completedAt: now },
      });
    }

    const result = { invoice, updatedStop, totals };

    await recordAudit('Deliver Stop', 'Delivery', req.user?.name || 'Collector', {
      stopId,
      netAmountDue: result.totals.totalAmountDue,
      amountPaid: result.totals.amountCollected,
      balanceRemaining: result.totals.balanceRemaining,
    });

    res.json({
      success: true,
      stop: result.updatedStop,
      invoice: result.invoice,
      totals: result.totals,
    });
  } catch (err: any) {
    if (err instanceof DeliveryWorkflowError) return res.status(err.statusCode).json({ error: err.message });
    if (err?.code === 'P2025') return res.status(409).json({ error: 'This delivery stop has already been recorded or modified.' });
    if (err?.code === 'P2002') return res.status(409).json({ error: 'This delivery stop already has an invoice or duplicate payment reference.' });
    console.error('Failed to record delivery and payment:', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
