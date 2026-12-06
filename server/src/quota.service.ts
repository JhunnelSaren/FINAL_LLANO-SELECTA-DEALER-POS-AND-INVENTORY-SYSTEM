import prisma from './db.js';
import { manilaMonthRange } from './business-time.js';

/**
 * Loads (or creates) the monthly Selecta POS quota and combines confirmed
 * manual POS entries with net billable delivered invoice totals for that month.
 */
export async function getMonthlyQuotaSummary(monthYear: string) {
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

  const { start, nextMonthStart } = manilaMonthRange(monthYear);
  const deliveredInvoices = await prisma.customerInvoice.findMany({
    where: {
      invoiceDate: { gte: start, lt: nextMonthStart },
      deliveryStop: { is: { status: 'Delivered' } },
    },
    select: {
      netAmountDue: true,
      priorBalance: true,
    },
  });

  const deliveredSales = Number(
    deliveredInvoices
      .reduce((sum, inv) => sum + Math.max(0, Number(inv.netAmountDue || 0) - Number(inv.priorBalance || 0)), 0)
      .toFixed(2),
  );
  const manualSales = Number(Number(quota.recordedSales || 0).toFixed(2));
  const target = Number(quota.targetAmount);
  const achieved = Number((deliveredSales + manualSales).toFixed(2));
  const percentage = target > 0 ? Number(((achieved / target) * 100).toFixed(1)) : 0;
  const remaining = Math.max(0, Number((target - achieved).toFixed(2)));

  return {
    ...quota,
    target,
    achieved,
    deliveredSales,
    deliveredOrdersCount: deliveredInvoices.length,
    manualSales,
    percentage,
    remaining,
  };
}
