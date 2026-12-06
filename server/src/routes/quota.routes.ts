import { Router, Response } from 'express';
import prisma from '../db.js';
import { authenticateToken, requireModuleAccess, recordAudit, AuthenticatedRequest } from '../auth.js';
import { manilaMonthYear } from '../business-time.js';

const router = Router();
router.use(authenticateToken, requireModuleAccess('sales-quota'));

const MONTH_YEAR_RE = /^\d{4}-\d{2}$/;

async function getOrCreateQuota(monthYear: string) {
  let quota = await prisma.selectaPosQuota.findUnique({
    where: { monthYear },
    include: {
      entries: { orderBy: { entryDate: 'desc' } },
    },
  });

  if (!quota) {
    const settings = await prisma.systemSetting.findFirst();
    const defaultTarget = Number(settings?.defaultQuotaTarget) || 1000000.00;

    quota = await prisma.selectaPosQuota.upsert({
      where: { monthYear },
      update: {},
      create: {
        monthYear,
        targetAmount: defaultTarget,
        recordedSales: 0.0,
      },
      include: {
        entries: { orderBy: { entryDate: 'desc' } },
      },
    });
  }

  const target = Number(quota.targetAmount);
  const achieved = Number(quota.recordedSales);
  const percentage = target > 0 ? Number(((achieved / target) * 100).toFixed(1)) : 0;
  const remaining = Math.max(0, Number((target - achieved).toFixed(2)));

  return {
    ...quota,
    target,
    achieved,
    percentage,
    remaining,
  };
}

// GET /api/quota (current month or query ?month=)
router.get('/', async (req, res: Response) => {
  const currentMonth = manilaMonthYear();
  const monthYear = (req.query.month as string)?.trim() || (req.query.monthYear as string)?.trim() || currentMonth;
  if (!MONTH_YEAR_RE.test(monthYear)) {
    return res.status(400).json({ error: 'Month-Year must be in YYYY-MM format.' });
  }
  try {
    res.json(await getOrCreateQuota(monthYear));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/quota/:monthYear
router.get('/:monthYear', async (req, res: Response) => {
  const monthYear = String(req.params.monthYear || '').trim();
  if (!MONTH_YEAR_RE.test(monthYear)) {
    return res.status(400).json({ error: 'Month-Year must be in YYYY-MM format.' });
  }
  try {
    res.json(await getOrCreateQuota(monthYear));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/quota/target (Admin update monthly quota target)
router.post('/target', async (req: AuthenticatedRequest, res: Response) => {
  const { monthYear, targetAmount, notes } = req.body;
  try {
    const cleanMonth = typeof monthYear === 'string' ? monthYear.trim() : '';
    const numTarget = Number(targetAmount);
    if (!MONTH_YEAR_RE.test(cleanMonth) || targetAmount === undefined || !Number.isFinite(numTarget) || numTarget <= 0) {
      return res.status(400).json({ error: 'Month-Year (YYYY-MM) and a target amount greater than zero are required.' });
    }

    const updated = await prisma.selectaPosQuota.upsert({
      where: { monthYear: cleanMonth },
      update: {
        targetAmount: numTarget,
        notes: notes || undefined,
      },
      create: {
        monthYear: cleanMonth,
        targetAmount: numTarget,
        recordedSales: 0.0,
        notes: notes || null,
      },
      include: { entries: { orderBy: { entryDate: 'desc' } } },
    });

    await recordAudit('Update Quota Target', 'Quota', req.user?.name || 'Admin', { monthYear: cleanMonth, target: numTarget });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/quota/entry (Record official Selecta POS sales figure)
router.post('/entry', async (req: AuthenticatedRequest, res: Response) => {
  const { monthYear, selectaPosRef, amount, entryDate, remarks } = req.body;
  try {
    const cleanMonth = typeof monthYear === 'string' ? monthYear.trim() : '';
    const cleanRef = typeof selectaPosRef === 'string' ? selectaPosRef.trim() : '';
    if (!MONTH_YEAR_RE.test(cleanMonth) || !cleanRef || amount === undefined) {
      return res.status(400).json({ error: 'Month-Year (YYYY-MM), official Selecta POS reference, and amount are required.' });
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Sales amount must be greater than zero.' });
    }

    let parsedDate = new Date();
    if (typeof entryDate === 'string' && entryDate.trim()) {
      const rawDate = entryDate.trim();
      parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? new Date(`${rawDate}T12:00:00+08:00`)
        : new Date(rawDate);
      if (!Number.isFinite(parsedDate.getTime())) {
        return res.status(400).json({ error: 'Enter a valid entry date.' });
      }
    }

    const quota = await getOrCreateQuota(cleanMonth);

    const entry = await prisma.selectaPosQuotaEntry.create({
      data: {
        quotaId: quota.id,
        entryDate: parsedDate,
        selectaPosRef: cleanRef,
        amount: numAmount,
        enteredBy: req.user?.name || 'Staff',
        remarks: typeof remarks === 'string' ? remarks.trim() || null : null,
      },
    });

    // Update sum of confirmed Selecta entries
    const allEntries = await prisma.selectaPosQuotaEntry.findMany({ where: { quotaId: quota.id } });
    const newTotal = Number(allEntries.reduce((sum, e) => sum + Number(e.amount), 0).toFixed(2));

    const updatedQuota = await prisma.selectaPosQuota.update({
      where: { id: quota.id },
      data: { recordedSales: newTotal },
      include: { entries: { orderBy: { entryDate: 'desc' } } },
    });

    await recordAudit('Record Selecta POS Sales', 'Quota', req.user?.name || 'Staff', {
      monthYear: cleanMonth,
      ref: cleanRef,
      amount: numAmount,
    });

    res.status(201).json({
      entry,
      quota: updatedQuota,
      percentage: Number(updatedQuota.targetAmount) > 0
        ? Number(((newTotal / Number(updatedQuota.targetAmount)) * 100).toFixed(1))
        : 0,
      remaining: Math.max(0, Number((Number(updatedQuota.targetAmount) - newTotal).toFixed(2))),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
