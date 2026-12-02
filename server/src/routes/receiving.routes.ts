import { Router, Response } from 'express';
import prisma from '../db.js';
import { authenticateToken, recordAudit, AuthenticatedRequest } from '../auth.js';
import { storeUploadedFile, upload } from '../upload.js';

const router = Router();

export function parseReceiptPhotoPaths(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      }
    } catch {
      // Treat non-JSON values as a single legacy file path
    }
  }
  return [trimmed];
}

export function serializeReceiptPhotoPaths(paths: string[]): string | null {
  const cleaned = paths.map((p) => p.trim()).filter(Boolean);
  if (cleaned.length === 0) return null;
  if (cleaned.length === 1) return cleaned[0];
  return JSON.stringify(cleaned);
}

function isAllowedPhotoUrl(url: string): boolean {
  return url.startsWith('/uploads/')
    || /^https?:\/\//i.test(url)
    || url.startsWith('data:image/')
    || url.startsWith('data:application/pdf');
}

// GET /api/stock-receiving
router.get('/', authenticateToken, async (_req, res: Response) => {
  try {
    const records = await prisma.stockReceiving.findMany({
      include: {
        items: true,
        photos: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { arrivalDate: 'desc' },
    });
    res.json(
      records.map((record) => {
        const tablePhotos = (record.photos || []).map((p) => p.photoPath);
        const fallbackPhotos = parseReceiptPhotoPaths(record.receiptPhotoPath);
        const merged = [...new Set([...tablePhotos, ...fallbackPhotos])];
        return {
          ...record,
          receiptPhotoPaths: merged,
        };
      }),
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/stock-receiving/upload (Upload a single receipt photo and return its stored URL)
router.post('/upload', authenticateToken, upload.single('file'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Choose an image or PDF receipt file to upload.' });
    }
    const url = await storeUploadedFile(req.file);
    res.status(201).json({ url, fileName: req.file.originalname });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const uploadReceivingPhotos = upload.fields([
  { name: 'receiptPhotos', maxCount: 20 },
  { name: 'receiptPhoto', maxCount: 20 },
]);

// POST /api/stock-receiving (Record freezer van stock and atomically update inventory)
router.post('/', authenticateToken, uploadReceivingPhotos, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { poNumber, bodegaOrderId, truckPlate, driverInfo, receiverName, checkerName, arrivalDate, remarks } = req.body;
    if (!poNumber?.trim() || !truckPlate?.trim()) {
      return res.status(400).json({ error: 'Receipt reference and freezer van details are required.' });
    }

    const uploadedFiles: Express.Multer.File[] = [];
    if (req.file) uploadedFiles.push(req.file);
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    if (filesMap?.receiptPhotos) uploadedFiles.push(...filesMap.receiptPhotos);
    if (filesMap?.receiptPhoto) uploadedFiles.push(...filesMap.receiptPhoto);

    let preUploadedUrls: { photoPath: string; fileName: string | null }[] = [];
    if (req.body.receiptPhotoUrls !== undefined) {
      let rawUrls = req.body.receiptPhotoUrls;
      if (typeof rawUrls === 'string') {
        try {
          rawUrls = JSON.parse(rawUrls);
        } catch {
          return res.status(400).json({ error: 'Invalid receipt photo URLs payload.' });
        }
      }
      if (!Array.isArray(rawUrls)) {
        return res.status(400).json({ error: 'Invalid receipt photo URLs list.' });
      }
      preUploadedUrls = rawUrls
        .map((entry) => {
          if (typeof entry === 'string') return { photoPath: entry.trim(), fileName: null };
          if (entry && typeof entry === 'object' && typeof entry.url === 'string') {
            return { photoPath: entry.url.trim(), fileName: typeof entry.fileName === 'string' ? entry.fileName : null };
          }
          return null;
        })
        .filter((entry): entry is { photoPath: string; fileName: string | null } => Boolean(entry && isAllowedPhotoUrl(entry.photoPath)));
    }

    if (uploadedFiles.length === 0 && preUploadedUrls.length === 0) {
      return res.status(400).json({ error: 'Attach at least one photo or PDF of the supplier receipt.' });
    }

    let lines = req.body.items;
    if (typeof lines === 'string') {
      try { lines = JSON.parse(lines); } catch { return res.status(400).json({ error: 'Invalid received product list.' }); }
    }
    if (!Array.isArray(lines) || lines.length === 0) return res.status(400).json({ error: 'Select at least one received product.' });
    if (new Set(lines.map((line: any) => String(line.productId))).size !== lines.length) {
      return res.status(400).json({ error: 'Each product can only be listed once per receipt.' });
    }

    const receivedDate = arrivalDate ? new Date(arrivalDate) : new Date();
    if (!Number.isFinite(receivedDate.getTime())) return res.status(400).json({ error: 'Enter a valid date and time received.' });
    const receivingId = `RCV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const storedFromFiles = await Promise.all(
      uploadedFiles.map(async (file) => ({
        photoPath: await storeUploadedFile(file),
        fileName: file.originalname || null,
      })),
    );
    const allPhotos = [...preUploadedUrls, ...storedFromFiles];
    const photoPaths = allPhotos.map((p) => p.photoPath);
    const serializedPhotoPath = serializeReceiptPhotoPaths(photoPaths);

    const record = await prisma.$transaction(async tx => {
      const receiveItems: any[] = [];
      const ledgerEntries: any[] = [];
      const discrepancies: any[] = [];
      let totalReceivedValue = 0;

      for (const line of lines) {
        const product = await tx.product.findUnique({ where: { id: String(line.productId) } });
        if (!product) throw new Error(`Product ${line.productId} is not in the active catalog.`);
        const quantities = [line.expectedQty, line.receivedGoodQty, line.damagedMeltedQty, line.missingQty].map((value: any) => Number(value ?? 0));
        if (quantities.some((value: number) => !Number.isInteger(value) || value < 0)) {
          throw new Error(`Enter non-negative whole quantities for ${product.name}.`);
        }
        const [enteredExpected, goodQty, damagedQty, enteredMissing] = quantities;
        if (goodQty + damagedQty + enteredMissing <= 0) {
          throw new Error(`Enter a received, damaged, or missing quantity for ${product.name}.`);
        }
        const totalPhysicalAndMissing = goodQty + damagedQty + enteredMissing;
        const expectedQty = enteredExpected > 0
          ? Math.max(enteredExpected, totalPhysicalAndMissing)
          : totalPhysicalAndMissing;
        const missingQty = enteredExpected > 0
          ? Math.max(enteredMissing, Math.max(0, enteredExpected - goodQty - damagedQty))
          : enteredMissing;
        const unitPrice = Number(product.dealerPrice) || Number(product.sellingPrice);
        totalReceivedValue += goodQty * unitPrice;
        receiveItems.push({
          productId: product.id,
          productName: product.name,
          category: product.category,
          expectedQty,
          receivedGoodQty: goodQty,
          damagedMeltedQty: damagedQty,
          missingQty,
          unitPrice,
          notes: line.notes || null,
        });

        const updated = await tx.product.update({
          where: { id: product.id },
          data: { stock: { increment: goodQty }, quarantineStock: { increment: damagedQty } },
        });
        if (goodQty > 0) {
          ledgerEntries.push({
            productId: product.id,
            productName: product.name,
            category: product.category,
            movementType: 'Supplier Receiving',
            changeQty: goodQty,
            runningSaleable: updated.stock,
            runningQuarantine: updated.quarantineStock,
            reference: receivingId,
            staffName: receiverName?.trim() || req.user?.name || 'Receiver',
            notes: `Freezer van receipt ${poNumber.trim()}`,
          });
        }
        if (damagedQty > 0) {
          const discrepancyId = `BO-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
          discrepancies.push({
            id: discrepancyId,
            deliveryRef: receivingId,
            storeName: 'Supplier Freezer Van',
            productId: product.id,
            productName: product.name,
            category: product.category,
            quantity: damagedQty,
            unitPrice,
            totalDeduction: Number((damagedQty * unitPrice).toFixed(2)),
            reason: 'Received damaged or melted from supplier freezer van',
            reportedBy: checkerName?.trim() || req.user?.name || 'Checker',
            disposition: 'Pending',
            notes: `Quarantined at receipt ${poNumber.trim()}`,
          });
          ledgerEntries.push({
            productId: product.id,
            productName: product.name,
            category: product.category,
            movementType: 'BO Quarantine',
            changeQty: damagedQty,
            runningSaleable: updated.stock,
            runningQuarantine: updated.quarantineStock,
            reference: receivingId,
            staffName: checkerName?.trim() || req.user?.name || 'Checker',
            notes: `Quarantined on receipt ${poNumber.trim()}`,
          });
        }
      }

      const received = await tx.stockReceiving.create({
        data: {
          id: receivingId,
          poNumber: poNumber.trim(),
          bodegaOrderId: bodegaOrderId || null,
          truckPlate: truckPlate.trim(),
          driverInfo: driverInfo?.trim() || null,
          receiverName: receiverName?.trim() || req.user?.name || 'Warehouse Staff',
          checkerName: checkerName?.trim() || req.user?.name || 'Checker',
          arrivalDate: receivedDate,
          status: receiveItems.some(item => item.damagedMeltedQty || item.missingQty) ? 'Discrepancy Found' : 'Completed',
          totalReceivedValue,
          receiptPhotoPath: serializedPhotoPath,
          remarks: remarks || null,
          items: { create: receiveItems },
          photos: {
            create: allPhotos.map((p) => ({
              photoPath: p.photoPath,
              fileName: p.fileName,
            })),
          },
        },
        include: { items: true, photos: { orderBy: { createdAt: 'asc' } } },
      });
      if (ledgerEntries.length) await tx.inventoryLedger.createMany({ data: ledgerEntries });
      if (discrepancies.length) await tx.boDiscrepancy.createMany({ data: discrepancies });
      if (bodegaOrderId) await tx.bodegaOrder.update({ where: { id: bodegaOrderId }, data: { status: 'Received' } });
      return received;
    });

    await recordAudit('Receive Stock', 'Stock Receiving', req.user?.name || 'Staff', {
      receivingId,
      poNumber,
      truckPlate,
      totalReceivedValue: record.totalReceivedValue,
      products: record.items.length,
      receiptPhotosCount: photoPaths.length,
    });
    res.status(201).json({ ...record, receiptPhotoPaths: photoPaths });
  } catch (err: any) {
    if (err.message?.startsWith('Product ') || err.message?.startsWith('Enter ') || err.message?.startsWith('Received ')) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
